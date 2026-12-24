import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,start);
  return html.slice(a,b);
}

function naming(docs){
  return Function('idx','uid',[
    section('function docNameOrNext(', 'const aux='),
    section('const blank=', 'let previewDoc='),
    'return {blank,docNameOrNext};'
  ].join('\n'))(()=>docs,()=>String(docs.length));
}

test('空白架構圖接續清單最大編號，略過舊名稱、副本及自訂圖名',()=>{
  const docs=[{name:'未命名架構圖'},{name:'未命名架構圖'},{name:'未命名架構圖 99 副本'}];
  const {blank,docNameOrNext}=naming(docs);
  const first=blank();
  assert.equal(first.name,'未命名架構圖 1');
  docs.push(first);
  assert.equal(blank().name,'未命名架構圖 2');
  docs.push({name:'未命名架構圖 10'},{name:'未命名架構圖 9'});
  assert.equal(blank().name,'未命名架構圖 11');
  assert.equal(docNameOrNext('總部 12'),'總部 12');
  assert.equal(docs[0].name,'未命名架構圖');
});

test('清空圖名及匯入舊版圖面會避開重複編號，重新編輯同一張時保留自己的編號',()=>{
  const {docNameOrNext}=naming([{id:'a',name:'未命名架構圖 2'},{id:'b',name:'未命名架構圖 3'}]);
  for(const name of [undefined,null,' ','未命名架構圖','未命名架構圖 2','未命名架構圖03']){
    assert.equal(docNameOrNext(name),'未命名架構圖 4');
  }
  assert.equal(docNameOrNext('未命名架構圖 2','a'),'未命名架構圖 2');
  assert.equal(docNameOrNext('未命名架構圖 6'),'未命名架構圖 6');
});

function sampleDoc(){
  const tag='<script id="sampleJson" type="application/json">';
  return JSON.parse(section(tag,'</script>').slice(tag.length));
}

// Exercise the offline app's drop listeners without a browser or a real diagram.
function canvas(){
  const events={},grid={},names={},opened=[],stage=new EventTarget(),dialog=new EventTarget();
  stage.classList={toggle(_,on){stage.ready=on},remove(){stage.ready=false}};
  dialog.showModal=()=>{dialog.open=true};
  const suggestion={},choices=['cfg','lldp','san','hds','netapp','ontap'].map(kind=>({kind,classList:new Set()}));
  for(const button of choices)button.classList.remove=button.classList.delete;
  const recommended=()=>choices.filter(b=>b.classList.has('recommended'));
  const elements={'#stage':stage,'#gridbg':grid,'#dropImport':dialog,'#dropChoices':{},'#dropSuggestion':suggestion,
    '#dropNames':names,'#modal':{hidden:true}};
  for(const b of choices)elements['#dropChoices [data-imp="'+b.kind+'"]']=b;
  const select=(s,root)=>s==='#dropChoices .recommended'?recommended()[0]:s==='.drop-name'?{textContent:root.kind}:elements[s];
  const S={mode:'draw'},live={readonly:false};
  Function('document','window','$','S','live','opened',[
    'const cv={contains:e=>!!e.onCanvas},act=null,jsonImportBusy=false,importButtons=()=>"",closeFly=()=>{},closePop=()=>{},showMore=()=>{};',
    'let kind;function openCfg(){kind="cfg"}function openLldp(){kind="lldp"}',
    'function loadCfgFiles(files){opened.push([kind,files])}',
    'function importJsonFile(file){opened.push(["json",file])}function toast(msg){opened.push(["toast",msg])}',
    'function openSanImport(files){opened.push(["san",files])}',
    'function openHdsImport(files,netapp,ontap){opened.push([ontap?"ontap":netapp?"netapp":"hds",files])}',
    section('const cfgClean=', 'function parseNeighbors('),
    section('function openImport(', '/* ---------- pointer interaction')
  ].join('\n'))({addEventListener:(k,f)=>events[k]=f},new EventTarget(),select,S,live,opened);
  function send(type,files,target=grid,types=['Files']){
    const dataTransfer={types,files};
    events[type]({type,target,dataTransfer,preventDefault(){dataTransfer.handled=true}});
    return dataTransfer;
  }
  function close(value){
    dialog.returnValue=value;
    dialog.open=false;
    dialog.dispatchEvent(new Event('close'));
  }
  return {send,close,dialog,stage,names,opened,S,live,suggestion,recommended:()=>recommended().map(b=>b.kind)};
}

test('only a consistent batch highlights a choice and the user can override it',async()=>{
  const {send,close,opened,recommended,suggestion}=canvas();
  const file=name=>new File([readFileSync(new URL('guide/'+name+'.txt',import.meta.url))],name);
  const cdp=file('cisco-cdp'),lldp=file('neighbors'),cfg=file('core-a'),san=file('san-switch');
  for(const [files,expected] of [[[cdp,lldp],['lldp']],[[cfg],['cfg']],[[san],['san']],[[cfg,cdp],[]],[[new File(['?'],'unknown')],[]]]){
    send('drop',files);
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(recommended(),expected);
    if(files.includes(cfg)&&files.includes(cdp))assert.match(suggestion.textContent,/分批匯入/);
    close(expected[0]==='lldp'?'cfg':'cancel');
  }
  assert.deepEqual(opened,[['cfg',[cdp,lldp]]]);
});

test('Dell OS10 診斷檔開頭尚未出現設定時仍建議設備 Config，純鄰居表建議 LLDP',async()=>{
 const header='Leaf# show tech-support\n ----- show version -----\nDell SmartFabric OS10 Enterprise\n';
 const table='Loc PortID  Rem Host Name  Rem Port Id  Rem Chassis Id';
 for(const [text,kind] of [[header+' '.repeat(17000)+table,'cfg'],[table,'lldp']]){
  const c=canvas();
  c.send('drop',[new File([text],'putty.log')]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(c.recommended(),[kind]);
 }
});

test('Cisco 設定及鄰居表在同一份 LOG 時，先建議確認設備設定',async()=>{
 const c=canvas();
 const file=new File(['Core-B#show run\n',readFileSync(new URL('guide/cisco-core.txt',import.meta.url)),
  '\nCore-B#show cdp neighbors\n',readFileSync(new URL('guide/cisco-cdp.txt',import.meta.url))],'mixed.log');
 c.send('drop',[file]);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(c.recommended(),['cfg']);
});

test('拖放 NetApp 7z 或同批兩份報表，在確認選項後才傳入原始檔案',async()=>{
 const {send,close,opened,recommended}=canvas();
 const archive=[new File(['7z'],'array.7Z')];
 const reports=['storage-array-profile.txt','state-capture-data.txt'].map(n=>new File(['support'],n));
 for(const list of [archive,reports]){
  send('drop',list);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(recommended(),['netapp']);
  close('netapp');
 }
 assert.deepEqual(opened,[['netapp',archive],['netapp',reports]]);
});

test('HUS150 的多份文字報表依內容推薦 HDS，檔名 config.txt 本身不影響其他匯入',async()=>{
  const {send,close,opened,recommended}=canvas();
  const files=['config','bootopt','parts','sysp','lan'].map(k=>new File(['Array Unit Type : HUS150\r\n'],k+'.TXT'));
  send('drop',files);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(recommended(),['hds']);
  close('hds');
  assert.deepEqual(opened,[['hds',files]]);
  send('drop',[new File(['plain text'],'config.txt')]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(recommended(),[]);
});

for(const name of ['report.TAR','report.tgz','report.TAR.GZ'])test('拖曳 '+name+' 建議 HDS Storage 並傳遞原始檔案',async()=>{
  const {send,close,opened,recommended}=canvas();
  const file=new File(['ARCHIVE/'],name);
  send('drop',[file]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(recommended(),['hds']);
  close('hds');
  assert.deepEqual(opened,[['hds',[file]]]);
});

test('a late file read or close event cannot affect the next dialog',async()=>{
  const {send,close,recommended,dialog,names}=canvas();
  let finish;
  send('drop',[{name:'slow',slice:()=>({text:()=>new Promise(resolve=>{finish=resolve})})}]);
  close('cancel');
  send('drop',[new File(['switchName: SAN-A'],'san')]);
  dialog.dispatchEvent(new Event('close'));
  assert.match(names.textContent,/san/);
  finish('show cdp neighbors');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(recommended(),['san']);
  close('cancel');
});

test('only file drags over editable drawing space offer import',()=>{
  const {send,dialog,stage,S,live}=canvas(),files=[{name:'core.txt'}];
  assert.equal(send('dragover',[]).dropEffect,'copy'); // FileList is protected until drop.
  assert.ok(stage.ready);
  assert.equal(send('dragover',[],{}).dropEffect,'none');
  assert.ok(!stage.ready);
  assert.ok(!send('drop',[],undefined,['text/plain']).handled);
  assert.ok(send('drop',files,{}).handled);
  for(const mode of ['disc','rack']){S.mode=mode;send('drop',files)}
  S.mode='draw';live.readonly=true;send('drop',files);
  assert.ok(!dialog.open);
});

test('one JSON on the grid or a device goes directly to preview, mixed drops stay closed',()=>{
  const {send,opened,dialog}=canvas();
  const file=new File(['{}'],'backup.JSON'),mime=new File(['{}'],'backup',{type:'application/json'});
  send('drop',[file]);
  send('drop',[mime],{onCanvas:true});
  assert.deepEqual(opened,[['json',file],['json',mime]]);
  for(const files of [[file,mime],[{name:'switch.txt'},file]]){
    send('drop',files);
    assert.equal(opened.at(-1)[0],'toast');
    assert.equal(!!dialog.open,false);
  }
  assert.equal(opened.length,4);
});

test('the sample connects SMS to the core and uses matching VLANs on both ends of fifteen LACP trunks',()=>{
  const {nodes,links}=sampleDoc();
  const node=id=>nodes.find(n=>n.id===id);
  const iface=(id,name)=>node(id).ifs.find(i=>i.n===name);
  assert.equal(links.length,184);
  assert.equal(nodes.flatMap(n=>n.ifs).filter(i=>i.bondMode==='lacp').length,30);
  const sms=links.filter(l=>[l.a,l.b].includes('TPE_SMS'));
  assert.deepEqual(sms.map(l=>[l.a,l.ai,l.b,l.bi]),[['TPE_CORE_A','Gi1/0/4','TPE_SMS','Mgmt']]);
  assert.match(iface('TPE_CORE_A','Gi1/0/4').vlan,/VLAN 90/);
  for(const layout of [n=>n,n=>n.networkLayout]){
    const mgmt=layout(node('TPE_SMS')),core=layout(node('TPE_CORE_A'));
    assert.equal(mgmt.x,core.x);
    assert.ok(mgmt.y>core.y);
  }
  for(const site of ['TPE','TXG','KHH']){
    for(const [src,dst,po,vlans,speed] of [
      ['CORE_A','SW1','Po11','20,21,90','10G'],
      ['CORE_A','SW2','Po12','20,30,90','1G'],
      ['CORE_B','SW5','Po15','40,90','1G'],
      ['CORE_B','SW6','Po16','20,21,90','10G'],
      ['SW5','NAS','Po40','40,90','1G']
    ]){
      const a=site+'_'+src,b=site+'_'+dst;
      const cables=links.filter(l=>l.a===a&&l.b===b);
      assert.equal(cables.length,2);
      assert.ok(cables.every(l=>l.speed===speed));
      for(const [id,side] of [[a,'ai'],[b,'bi']]){
        const port=iface(id,id===b&&dst==='NAS'?'bond0':po);
        assert.equal(port.bondMode,'lacp');
        assert.deepEqual(port.members,cables.map(l=>l[side]));
        assert.ok(port.members.every(m=>!iface(id,m).ip));
        if(port.n==='bond0'){
          assert.equal(port.ip,'');
          assert.equal(port.vlan,'Trunk');
          for(const tag of vlans.split(',')){
            const child=iface(id,'bond0.'+tag);
            assert.equal(child.vlan,'VLAN '+tag);
            assert.ok(child.ip.includes('.'+tag+'.'));
          }
        }else assert.equal(port.vlan,'Trunk VLAN '+vlans);
      }
    }
  }
});

test('the rack sample has distinct positions, valid next hops and disjoint fabrics',()=>{
  const doc=sampleDoc();
  const {nodes,links,rackExtras}=doc;
  assert.equal(nodes.length,89);
  assert.equal(new Set(nodes.map(n=>n.rackId)).size,9);
  assert.equal(new Set(nodes.map(n=>n.sn)).size,89);
  assert.equal(nodes.filter(n=>n.type==='server').length,13);
  assert.equal(rackExtras.filter(n=>n.rackKind==='blocked').length,3);
  const ports=new Set();
  for(const l of links)for(const end of ['a','b']){
    const n=nodes.find(n=>n.id===l[end]),port=l[end+'i'];
    assert.ok(n);
    if(!port)continue;
    const i=n.ifs.find(i=>i.n===port);
    assert.ok(i);
    if(l.media==='fc')assert.ok(i.wwn);
    assert.ok(!ports.has(n.id+'/'+port));
    ports.add(n.id+'/'+port);
  }
  const used=new Set();
  for(const r of [...nodes,...rackExtras]){
    const [lo,hi=lo]=r.rackUnit.match(/\d+/g).map(Number);
    for(let u=lo;u<=hi;u++)for(const half of ['左','右']) {
      if(['左','右'].includes(r.rackSide)&&r.rackSide!==half)continue;
      const key=[r.rackId,half,u].join('/');
      assert.ok(!used.has(key),key);
      used.add(key);
    }
  }
  const addresses=new Set([...nodes.flatMap(n=>n.ifs.map(i=>i.ip)),...doc.groups.flatMap(g=>Object.values(g.vips))].filter(Boolean).map(ip=>ip.split('/')[0]));
  assert.equal(nodes.filter(n=>n.routes.length).length,18);
  for(const n of nodes)for(const r of n.routes){
    assert.ok(n.ifs.some(i=>i.n===r.ifn&&i.ip));
    assert.ok(r.gw==='connected'||addresses.has(r.gw));
  }
  const fabrics=nodes.filter(n=>n.san?.cfg);
  assert.equal(fabrics.length,2);
  for(const {san} of fabrics){
    const fabric=nodes.filter(n=>n.san?.cfgId===san.cfgId);
    const members=new Set(fabric.flatMap(n=>n.san.ports.filter(p=>p.kind==='F-Port').map(p=>p.wwn)));
    assert.equal(fabric.length,3);
    assert.equal(san.cfg.effective.length,19);
    for(const zone of san.cfg.effective)assert.ok(zone.members.every(m=>members.has(m)));
    for(const n of fabric)for(const p of n.san.ports.filter(p=>p.kind==='E-Port'))assert.ok(fabric.some(peer=>peer.san.wwn===p.wwn));
  }
});

test('escape and cancellation discard the drop, each choice forwards the original batch once',()=>{
  const {send,close,dialog,names,opened}=canvas();
  const batch=[{name:'one.txt'},{name:'<two>.txt'}];
  for(const value of ['cfg','','cancel','lldp','san']){
    const files=[...batch],before=opened.length;
    send('drop',files);
    files.length=0; // The browser no longer exposes the dropped files after the event.
    assert.ok(dialog.open);
    assert.match(names.textContent,/one\.txt、<two>\.txt/);
    assert.equal(opened.length,before);
    close(value);
    assert.equal(names.textContent,'');
  }
  assert.deepEqual(opened,[['cfg',batch],['lldp',batch],['san',batch]]);
});

test('read errors keep the rest of the batch, closing a preview discards a pending read',async()=>{
  const read=Function(section('async function readImportFiles(', 'async function loadCfgFiles(')+'return readImportFiles')();
  const rows=[],errors=[],add=(text,name)=>rows.push([name,text]);
  const files=[{name:'bad.txt',async text(){throw Error()}},{name:'ok.txt',async text(){return 'sample'}}];
  await read(files,add,errors,()=>true);
  let active=true;
  const pending=read([files[1]],add,errors,()=>active);
  active=false;
  await pending;
  assert.deepEqual(errors,['bad.txt：讀取失敗']);
  assert.deepEqual(rows,[['ok.txt','sample']]);
});

test('suggestions distinguish all three import paths and leave unrelated text undecided',()=>{
  const suggest=Function(section('const cfgClean=', 'function parseNeighbors(')+
    section('function suggestKind(', 'async function showSuggestion(')+'return suggestKind')();
  for(const [name,kind] of [['core-a','cfg'],['cisco-core','cfg'],['cisco-cdp','lldp'],['neighbors','lldp'],['san-switch','san']]){
    const sample=readFileSync(new URL('guide/'+name+'.txt',import.meta.url),'utf8');
    assert.equal(suggest(sample),kind,name);
  }
  assert.equal(suggest('SAN-A:admin> supportshow\nNon-VF\nDate:'),'san');
  assert.equal(suggest('SAN-B:admin> chassisshow'),'san');
  assert.equal(suggest('SAN-B:admin> ipaddrshow'),'san');
  assert.equal(suggest('SAN-B:admin> fabricshow'),'san');
  assert.equal(suggest('plain text'),'');
});

test('連續編輯會重設計時，最後一次編輯後 2 秒才自動儲存',()=>{
  const timers=new Map(),doc={fileInfo:{}};
  let next=0,saves=0;
  const schedule=Function('D','saveLocal','setTimeout','clearTimeout',[
    'let live=null,returnUntouched=false,pendingPublish=null,saveT=null,cloudDirty=false;',
    'const S={};function refreshFileInfo(){}function pushCloud(){}',
    section('function scheduleSave()', 'async function pushCloud('),
    'return scheduleSave;'
  ].join('\n'))(()=>doc,()=>saves++,(fn,delay)=>{timers.set(++next,{fn,delay});return next},id=>timers.delete(id));
  schedule();
  schedule();
  assert.equal(saves,0);
  assert.equal(timers.size,1);
  assert.equal(timers.get(2).delay,2000);
  timers.get(2).fn();
  assert.equal(saves,1);
});

test('storage failures leave last saved name and index intact, retry saves and archives old content',()=>{
  const store=new Map(),backups=[],warning={},span={};
  let fail=false;
  const localStorage={
    getItem:k=>store.get(k)??null,
    setItem(k,v){if(fail&&k.startsWith('nds:doc:'))throw Error('QuotaExceededError');store.set(k,v)}
  };
  const doc={id:'A',name:'before',updated:10,nodes:[]};
  const save=Function('localStorage','D','$','keepPrevious',[
    section('const LS=', 'const F_UI='),
    'let live=null,pendingPublish=null,returnUntouched=false;function updSync(){}',
    section('function idx()', 'const aux='),
    section("let localError='';", "$('#retrySave').onclick"),
    'return saveLocal;'
  ].join('\n'))(localStorage,()=>doc,s=>s==='#saveAlert'?warning:span,(id,raw)=>backups.push(JSON.parse(raw)));
  assert.ok(save());
  const before=new Map(store);
  doc.name='after';doc.updated=20;fail=true;
  assert.equal(save(),false);
  assert.equal(warning.hidden,false);
  assert.deepEqual(store,before);
  assert.deepEqual(backups,[]);
  fail=false;assert.ok(save());assert.ok(save());
  assert.equal(warning.hidden,true);
  assert.equal(backups.length,1);
  assert.equal(backups[0].name,'before');
  assert.equal(JSON.parse(store.get('nds:index'))[0].name,'after');
});

test('FAS、AFF 診斷包與 ONTAP XML 拖放建議',async()=>{
 const {send,close,opened,recommended}=canvas();
 for(const names of [['SYSCONFIG-A.txt'],['sysconfig-a (1).txt'],['FAS-Test.7z'],['aff_node.7Z'],['nvme_A150.7z'],['node01.7z','node02.7z'],['ifgrps.xml','snapmirror-destination.xml'],['SYSCONFIG-A.txt','CLUSTER-INFO.xml','network-ports.xml'],['SYSCONFIG-R.txt','disk-partition-ownership.txt','CLUSTER-INFO.xml','network-ports.xml']]){
  const files=names.map(n=>new File(['test'],n));
  send('drop',files);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(recommended(),['ontap']);
  close('ontap');assert.deepEqual(opened.pop(),['ontap',files]);
 }
});
