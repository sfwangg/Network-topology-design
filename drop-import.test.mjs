import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,start);
  return html.slice(a,b);
}

// Exercise the offline app's drop listeners without a browser or a real diagram.
function canvas(){
  const events={},grid={},names={},opened=[],stage=new EventTarget(),dialog=new EventTarget();
  stage.classList={toggle(_,on){stage.ready=on},remove(){stage.ready=false}};
  dialog.showModal=()=>{dialog.open=true};
  const suggestion={},choices=['cfg','lldp','san'].map(kind=>({kind,classList:new Set()}));
  for(const button of choices)button.classList.remove=button.classList.delete;
  const recommended=()=>choices.filter(b=>b.classList.has('recommended'));
  const elements={'#stage':stage,'#gridbg':grid,'#dropImport':dialog,'#dropChoices':{},'#dropSuggestion':suggestion,
    '#dropNames':names,'#modal':{hidden:true}};
  for(const b of choices)elements['#dropChoices [data-imp="'+b.kind+'"]']=b;
  const select=(s,root)=>s==='#dropChoices .recommended'?recommended()[0]:s==='.drop-name'?{textContent:root.kind}:elements[s];
  const S={mode:'draw'},live={readonly:false};
  Function('document','window','$','S','live','opened',[
    'const cv={},act=null,importButtons=()=>"",closeFly=()=>{},closePop=()=>{},showMore=()=>{};',
    'let kind;function openCfg(){kind="cfg"}function openLldp(){kind="lldp"}',
    'function loadCfgFiles(files){opened.push([kind,files])}',
    'function openSanImport(files){opened.push(["san",files])}',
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

test('only file drags over blank editable drawing space offer import',()=>{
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
