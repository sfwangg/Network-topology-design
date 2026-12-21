import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync,deflateRawSync,crc32} from 'node:zlib';
import {capture,validate} from './live/changes.mjs';

// Exercise the same inline importer used by the offline HTML, without a browser.
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const sample=read('guide/san-switch.txt');
const html=read('index.html');
const section=(start,end)=>{
  const from=html.indexOf(start),to=html.indexOf(end,from+1);
  assert.ok(from>=0&&to>from,start);
  return html.slice(from,to);
};
function importer(){
  return Function([
    section('const cfgClean=', 'function cfgVendor('),
    section('const rng=', 'function glyph('),
    section('const esc=', 'const clamp='),
    section('function ip2n(', 'const maskOf='),
    section('const blank=', 'function pushUndo('),
    section('function deviceTags(', 'function tagChips('),
    section('function exportDetails(', '// The SVG is normally hidden'),
    section('function nextName(', '// Keep the device snapshot'),
    section('function usedIfs(', 'function ensureIf('),
    section('function ensureIf(', '// Bond is the logical'),
    section('const isPortChannel=', 'function addLacp('),
    section('function bondVlan(', 'const bondPorts='),
    section('const bondPorts=', 'const bondText='),
    section('function opt(', 'let ifEditTarget='),
    section('function wwnInput(', 'function editWWN('),
    section('const LGN=', 'function lgLine('),
    section('const CABLE_ROUTES=', 'function cableCurve('),
    section('function canDragPort(', 'function showPortLabel('),
    section('function linkInterfaceLabel(', 'function stackPortNumber('),
    section('function setBondPorts(', 'function removeLink('),
    section('function clearPortPosition(', 'function flipLink('),
    section('function canMoveFC(', 'function openFCMove('),
    section('function normalize(d)', 'function saveTpl('),
    section('function paGateway(', 'function parsePA('),
    section('function nextHopRoutes(', 'function convertNextHop('),
    section('function cfgHopIP(', 'function updateCfgOptions('),
    section('const HAV=', '/* ---------- routes'),
    section('function linkWarn(', '/* ---------- rendering'),
    section('const ifNote=', 'function renderWorld('),
    section('const FIBER_RE=', 'function mediaStyle('),
    section('function removeLink(', 'function canDelete('),
    section('const sanWWN=', 'const sanDialog='),
    section('const ALIAS=', 'function freeSpot('),
    section('const EP=', "$('#cmdGo').onclick"),
    `const S={doc:blank('SAN'),view:{x:0,y:0,k:1}},live=null,insp={},sanDialog={close(){}};
     const highlightImportedDevices=nodes=>{S.highlighted=nodes.map(n=>n.id)};
     const freeSpot=()=>({x:50,y:50}),cv={getBoundingClientRect:()=>({width:800,height:600})};
     const readFileInfo=d=>d.fileInfo||{},normalizeRackExtras=()=>{},cleanTagFilter=()=>{};
     const pushUndo=()=>{},changed=()=>{},toast=()=>{},fit=()=>{},nodeBottom=()=>60,
       ifGeom=()=>null,rtGeom=()=>null,snap=v=>Math.round(v/12)*12;
     return {otReadBatch,otStage,otPlan,otApply,readNetApp,parseNetApp,naPlan,readHdsReport,parseHds,hdsPlan,hdsApply,hdsHostPlan,hdsDrawHosts,hdsAccessView,hdsVolumes,hdsSize,visibleTopology,layoutStorage,nodeBy,byId,activeLayer,withExportLayer,exportDetails,exportNodeView,layerScope,layerDestinations,clearHiddenSelection,addDrawingNode,
       applyFCMove,canMoveFC,cableDragTarget,fcDragEnds,fcEndView,tagImportedIP,linkInterfaceLabel,linkPanel,grantPortChoice,insertNode,addNode,parseSanLog,sanBatch,sanLookup,sanWires,sanConfig,sanMatch,removeNode,D,S,
       addLink,nextWWNPort,runCommand,linkMedia,assignStoragePorts,storagePortMismatch,
       setCustomModel,customModelName,modelBy,modelsOf,mkIfs,
       readHusReports,husIssues,husShelves,hdsValid,
       otRaidChoices,otShelves,otStorageSummary,
       nextIfName,emptyInterface,appendInterface,ensureIf,normalizeSan,switchSanFields,sanInterfaceZones,
       sanEndpoints,sanEndpointType,normalize,makeHA,roleOf,shownIfs,usedIfs,
       load(switches,peers=false){
         const entries=new Map(peers?switches.map(s=>[s,sanEndpoints(s)]):[]);
         sanImport(switches,new Map(switches.map(s=>[s,sanMatch(s)])),true,entries);
       }}`
  ].join('\n'))();
}


// Synthetic, deliberately small report. No production WWPNs or serial numbers in fixtures.
// Synthetic HSNM2 reports. Keep real customer identifiers and drive inventories out of the repo.
function husFiles(edit=()=>{}){
 const table=(title,rows)=>'---- '+title+' ----\nColumns\n'+rows+'\n-- End\n';
 const drives=table('Drive Configuration Information',Array.from({length:6},(_,i)=>
  `Unit${i>>1} ,HDU${i%2} Normal Data TEST SAS-DISK 0100 SN${i} 600GB SAS 10000rpm`).join('\n'));
 const lan=(type,subnet)=>`---- ${type} LAN Parameter ----\n`+['0','1'].map(id=>`---- CTL${id} Parameter ----
   IPv4 Address = 192.0.${subnet}.1${id}
   IPv4 Subnet Mask = 255.255.255.0
   Ether Address = 02:00:00:00:0${subnet}:0${id}`).join('\n')+'\n';
 const bodies={
  parts:'Drive and Parts information list.\n'+drives+
    table('Controller Information','0 Normal\n1 Normal')+table('Cache Information','0 0 8192 Normal\n1 0 8192 Normal')+
    table('Unit Information','CTU Standard TEST\n0 S TEST1\n1 S TEST2\n2 S TEST3')+
    table('Host Connector Information','0A Normal\n1A Normal')+
    table('I/F Module Information','0 E I/O Module(Host(Fibre Channel)) Normal\n1 E I/O Module(Host(Fibre Channel)) Normal')+
    ['Battery','Fan','AC PS','ENC'].map(k=>table(k+' Information','0 Normal')).join(''),
  lan:'LAN parameter list.\n'+lan('User',2)+lan('Maintenance',3),
  config:'Array unit configuration information list.\n'+
    table('RAID Configuration','0 1+0 0 0 2 1 0 SAS N/A')+
    table('Drive Location of RAID Group','0 0-0 0-1')+
    table('DP Pool Configuration','0 N/A 5 2.0 TB 1.9 TB SAS N/A 32MB 97% 97% 99% Disable')+
    table('DP RAID Configuration','0 1 5 1 0 4 1 SAS N/A 1GB')+
    table('Drive Location of DP RAID Group','1 1-0 1-1\n    2-0 2-1')+
    table('LU Configuration','0 2097152 Normal 0 N/A 1+0 1 256 1.0 GB SAS N/A N/A 0 N/A\n1 2097152 Normal N/A 0 5 1 256 1.0 GB SAS Enable Enable 2 N/A')+
    drives,
  sysp:'System parameter list.\nAuto Reconstruction Mode = ON',
  bootopt:'Boot Option list.\nSystem Startup Attribute = Dual Active Mode'
 };
 const data={};
 for(const [key,body] of Object.entries(bodies)){
  data[key]=body.replace('\n','\nDF Name : Array Test\nDate : 2026/02/03 04:05:06\nFirmware Revision : TEST\nArray Unit Type : HUS150\nSerial Number : TEST\n#HSNM2 Version : 32.00\n');
 }
 edit(data);
 return Object.entries(data).map(([key,text])=>new File([text.replaceAll('\n','\r\n')],key+'.TXT'));
}
test('HUS150 依實際槽位串接跨櫃群組與 LU，辨認 Pool 0、直接配置及報表門檻',async()=>{
 const api=importer(),h=await api.readHusReports(husFiles());
 assert.ok(api.hdsValid(h));
 assert.equal(h.date,'2026-02-03');
 assert.equal(h.settings.length,2);
 assert.equal(h.controllers.length,2);
 assert.equal(h.ports.length,2);
 assert.equal(h.mgmt.length,4);
 assert.equal(h.mgmt[0].ip,'192.0.2.10/24');
 assert.equal(h.mgmt[3].mac,'02:00:00:00:03:01');
 assert.equal(h.volumes[0].ecc,'0');
 assert.equal(h.volumes[1].pool,'0');
 assert.equal(h.volumes[1].paths,'2');
 assert.equal(h.disks.filter(d=>d.pool==='0').length,4);
 assert.equal(h.disks.find(d=>d.slot==='2-1').ecc,'1');
 assert.match(api.husIssues(h).join(),/Pool 0.*97%/);
 assert.match(api.husShelves(h,h.raids.filter(g=>g.pool==='0')),/4 顆/);
 const partial=await api.readHusReports(husFiles(d=>{delete d.sysp;delete d.bootopt}));
 assert.equal(partial.settings.length,0);
 assert.deepEqual(partial.disks,h.disks);
});
test('HUS150 空白 WWPN 不會誤配或接線，重匯只依序號更新，保留手改的資料及接線',async()=>{
 const api=importer(),h=await api.readHusReports(husFiles());
 const other=api.addNode('storage',0,0);
 const plan=api.hdsPlan(h);
 assert.equal(plan.target,undefined);
 const n=api.hdsApply(h,plan,true,{mark:true});
 assert.notEqual(n.id,other.id);
 assert.equal(api.D().links.length,0);
 assert.deepEqual(n.tags,['Storage','L2']);
 assert.ok(n.issue);
 assert.deepEqual(n.ifs.filter(i=>i.wwn==='').map(i=>i.n),['FC 0A','FC 1A']);
 assert.equal(api.modelBy(n.type,n.model).n,'HUS150');
 validate(capture(api.D()));
 const copy=api.normalize(JSON.parse(JSON.stringify(api.D()))).nodes.find(d=>d.id===n.id);
 assert.deepEqual(copy.hds,h);
 n.name='手動修改';
 n.ifs[0].ip='192.0.2.70/24';
 n.ifs[4].n='A';n.ifs[4].wwn='50:00:00:00:00:00:00:01';
 const cable=api.addLink(n.id,other.id,'eth',{ai:'A',bi:'Fc0',media:'fc'});
 const fresh=await api.readHusReports(husFiles(d=>{d.lan=d.lan.replace('192.0.2.11','192.0.2.91')}));
 api.hdsApply(fresh,api.hdsPlan(fresh),false,{mark:false});
 assert.equal(api.D().nodes.length,2);
 assert.equal(n.name,'手動修改');
 assert.equal(n.ifs.length,6);
 assert.equal(n.ifs[0].ip,'192.0.2.70/24');
 assert.equal(n.ifs[1].ip,'192.0.2.91/24');
 assert.equal(n.ifs[4].wwn,'50:00:00:00:00:00:00:01');
 assert.equal(cable.ai,'A');
 assert.equal(api.D().links[0].id,cable.id);
 assert.equal(n.issue,false);
 other.sn=h.sn;
 assert.throws(()=>api.hdsPlan(h),/相同序號/);
});
test('HUS150 在預覽前攔截混機、缺表、重複檔、錯誤遮罩和槽位不一致',async()=>{
 const api=importer();
 const files=husFiles();
 await assert.rejects(api.readHusReports([...files,files[0]]),/重複/);
 for(const [edit,message] of [
  [d=>delete d.lan,/lan.txt/],
  [d=>d.parts=d.parts.replace('Number : TEST','Number : OTHER'),/序號或韌體/],
  [d=>d.config=d.config.replace('2-0 2-1','2-0'),/硬碟數/],
  [d=>d.parts=d.parts.replace('SN3','OTHER'),/硬碟位置或序號/],
  [d=>d.lan=d.lan.replace('255.255.255.0','255.0.255.0'),/遮罩/],
  [d=>d.parts=d.parts.replace('---- Unit Information','---- Broken'),/Unit Information/]
 ])await assert.rejects(api.readHusReports(husFiles(edit)),message);
 assert.equal(api.D().nodes.length,0);
});
function hdsFixture(overrides={}){
 const files={
  'ReportSummary.txt':'StartTime=20260102120000',
  'CSV/DkcInfo.csv':'Storage System Type,Serial Number#,IP Address,Subnet Mask\nVSP Test,123,192.0.2.7,255.255.255.0',
  'CSV/LunPortInfo.csv':'Port,WWN,CHB Location,Channel Speed\n1A,5000000000000001,CHB-1A,Auto\n2A,5000000000000002,CHB-2A,Auto',
  'CSV/WwnInfo.csv':'Port,Host Group,WWN,Nickname\n1A,G00,2100000000000001,"App, ""A"""\n2A,G00,2100000000000002,App',
  'CSV/LunInfo.csv':'Port,Host Group,LUN#,LDEV#\n1A,G00,0000,00:01:00\n2A,G00,0000,00:01:00',
  'CSV/LdevInfo.csv':'LDEV#,LDEV Name,Volume Size(MB),Pool ID,Pool Name,ECC Group,LDEV Attribute\n00:00:00,Basic,123,0,DATA,1-1,Pool\n00:01:00,LOG,1048576,0,DATA,-,Regular',
  'CSV/PdevInfo.csv':'PDEV Location,ECC Group,RAID Level,Device Capacity,Device Type\nS01,1-1,RAID5,1TB,SAS\nS02,Spare Drive,,1TB,SAS',
  'CSV/ChapUserInfo.csv':'do not retain',
  'HTML/index.html':'<script>unused</script>',
  ...overrides
 };
 const chunks=[];
 for(const [name,value] of Object.entries(files)){
  const body=Buffer.from(name.endsWith('.csv')?'<<Test>>\r\n'+value:value);
  const head=Buffer.alloc(512);
  head.write(name);head.write(body.length.toString(8).padStart(11,' ')+' ',124);
  head.fill(32,148,156);
  head.write(head.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148);
  chunks.push(head,body,Buffer.alloc((512-body.length%512)%512));
 }
 return Buffer.concat([...chunks,Buffer.alloc(1024)]);
}
function hdsSwitch(api){
 const log=sample.split('SAN-A:admin> cfgshow')[0].split('   0   0')[0]+
  ' 0 0 010000 id N16 Online FC F-Port 50:00:00:00:00:00:00:01\n 1 1 010100 id N16 Online FC F-Port 50:00:00:00:00:00:00:02\n';
 return api.sanBatch([api.parseSanLog(log)]).switches;
}
test('HDS TAR 僅保留拓樸資料，CSV 支援引號，兩條路徑共用一個 LDEV',()=>{
 const api=importer(),data=hdsFixture(),h=api.parseHds(data);
 assert.equal(h.ip,'192.0.2.7/24');
 assert.equal(h.date,'2026-01-02');
 assert.equal(h.hosts[0].name,'App, "A"');
 assert.equal(h.ports[1].wwn,'50:00:00:00:00:00:00:02');
 assert.equal(h.luns.length,2);
 assert.equal(api.hdsVolumes(h).length,1);
 assert.equal(api.hdsSize(api.hdsVolumes(h)[0]),'1.00 TiB');
 assert.doesNotMatch(JSON.stringify(h),/retain|unused/);
 assert.throws(()=>api.parseHds(data.subarray(0,744)),/不完整/);
 data[0]^=1;
 assert.throws(()=>api.parseHds(data),/TAR/);
});
test('HDS 依檔頭辨識 gzip，TAR、TGZ 和 TAR.GZ 解析結果相同',async()=>{
 const api=importer(),tar=hdsFixture(),expected=api.parseHds(tar),gzip=gzipSync(tar);
 for(const [data,name] of [[tar,'report.tar'],[gzip,'report.TGZ'],[gzip,'report.tar.gz'],[gzip,'report.tar']]){
  const result=await api.readHdsReport(new File([data],name));
  assert.deepEqual(result,expected);
 }
});
test('HDS TGZ 接受 CHA、Cache Location 與空白群組，保留沒有 WWPN 的有效 LUN',async()=>{
 const api=importer();
 const archive=hdsFixture({
  'CSV/LunPortInfo.csv':'Port,WWN,CHA Location,Channel Speed\n1A,5000000000000001,CHA-X,Auto\n2A,5000000000000002,CHA-Y,Auto',
  'CSV/CacheInfo.csv':'Module#,Cache Location,Cache Size(GB)\n0,CACHE-1,128\n1,CACHE-2,',
  'CSV/WwnInfo.csv':'Port,Host Group,WWN,Nickname\n1A,1A-G00,,\n2A,2A-G00,,\n1A,App,2100000000000001,',
  'CSV/LunInfo.csv':'Port,Host Group,LUN#,LDEV#\n1A,1A-G00,,\n2A,2A-G00,0000,00:01:00\n1A,App,0001,00:01:00'
 });
 const h=await api.readHdsReport(new File([gzipSync(archive)],'report.tgz'));
 assert.deepEqual(h.cache,[{ctl:'CACHE-1',gb:'128'}]);
 assert.deepEqual(h.ports.map(p=>p.chb),['CHA-X','CHA-Y']);
 assert.deepEqual(h.hosts.map(a=>a.group),['App']);
 assert.deepEqual(h.luns.map(l=>l.group),['2A-G00','App']);
 assert.equal(api.hdsVolumes(h).length,1);
 api.hdsApply(h,api.hdsPlan(h),true);
 assert.equal(api.D().nodes.length,2);
 assert.equal(api.D().links.length,1);
 assert.equal(api.D().links[0].label,'FC 授權 · 1A');
});
test('HDS 仍拒絕 LUN 或 LDEV 單邊缺值、錯誤 WWPN 與缺欄的報表',()=>{
 const {parseHds}=importer();
 for(const row of ['1A,G00,0001,','1A,G00,,00:01:00']){
  assert.throws(()=>parseHds(hdsFixture({'CSV/LunInfo.csv':'Port,Host Group,LUN#,LDEV#\n'+row})),/欄位不完整/);
 }
 for(const body of ['Port,Host Group,WWN\n1A,G00,bad','Port,Host Group,WWN,Nickname\n1A,G00,,Named','Port,Host Group\n1A,G00']){
  assert.throws(()=>parseHds(hdsFixture({'CSV/WwnInfo.csv':body})),/欄位不完整/);
 }
});
test('HDS 檢查壓縮前後的大小、截斷、校驗錯誤與非 TAR 內容',async()=>{
 const {readHdsReport}=importer(),tar=hdsFixture(),gzip=gzipSync(tar);
 const file=data=>new File([data],'input.tgz');
 await assert.rejects(readHdsReport(file(gzip),undefined,gzip.length-1),/報表超過/);
 await assert.rejects(readHdsReport(file(gzip),undefined,tar.length-1),/解壓後超過/);
 await assert.rejects(readHdsReport(file(gzip.subarray(0,-5))),/TGZ 解壓縮失敗/);
 const damaged=Buffer.from(gzip);
 damaged[damaged.length-8]^=1;
 await assert.rejects(readHdsReport(file(damaged)),/TGZ 解壓縮失敗/);
 await assert.rejects(readHdsReport(file(gzipSync('ordinary text'))),/TAR/);
});
test('HDS 匯入不根據授權建立實體接線，重匯保留手動管理位址及名稱',()=>{
 const api=importer(),h=api.parseHds(hdsFixture());
 const n=api.hdsApply(h,api.hdsPlan(h),true);
 assert.equal(api.D().links.filter(l=>l.kind==='eth').length,0);
 assert.equal(api.D().links.length,2);
 n.name='My array';n.ifs[0].ip='192.0.2.101/24';
 api.hdsApply(h,api.hdsPlan(h),true);
 assert.equal(api.D().nodes.length,3);
 assert.equal(n.name,'My array');
 assert.equal(n.ifs[0].ip,'192.0.2.101/24');
 assert.equal(n.ifs.length,3);
 assert.deepEqual(api.normalize(JSON.parse(JSON.stringify(api.D()))).nodes[0].hds,h);
 const edited=structuredClone(h);
 edited.ports[0].wwn='50:00:00:00:00:00:00:03';
 api.hdsApply(edited,api.hdsPlan(edited),true);
 assert.equal(n.ifs.length,3);
 assert.equal(n.ifs.find(i=>i.n==='FC 1A').wwn,edited.ports[0].wwn);
});
for(const order of ['HDS first','SAN first','SAN no peers']){
 test('HDS 與 Brocade 依實際 F-Port 配對，多埠共用一台設備 · '+order,()=>{
  const api=importer(),h=api.parseHds(hdsFixture()),sw=hdsSwitch(api);
  if(order!=='HDS first')api.load(sw,order==='SAN first');
  const ids=api.D().links.map(l=>l.id);
  const n=api.hdsApply(h,api.hdsPlan(h),true);
  if(order==='HDS first')api.load(sw,true);
  if(ids.length)assert.deepEqual(api.D().links.filter(l=>l.kind==='eth').map(l=>l.id),ids);
  api.load(sw,true);
  api.hdsApply(h,api.hdsPlan(h),true);
  assert.equal(api.D().nodes.length,4);
  assert.equal(api.D().links.filter(l=>l.hdsAccess).length,2);
  assert.deepEqual(api.D().links.filter(l=>l.kind==='eth').map(l=>[l.ai,l.bi,l.b,l.media]),[['fc0','FC 1A',n.id,'fc'],['fc1','FC 2A',n.id,'fc']]);
  assert.doesNotThrow(()=>validate(capture(api.D())));
 });
}
test('HDS 遇到多筆相同 WWPN、已占用線路或序號衝突不強制配對',()=>{
 const api=importer(),h=api.parseHds(hdsFixture()),sw=hdsSwitch(api);
 api.load(sw);
 const node=api.D().nodes[0];
 node.san.ports[1].wwn=node.san.ports[0].wwn;
 node.ifs[1].wwn=node.ifs[0].wwn;
 assert.ok(api.hdsPlan(h).ports.every(p=>!p.connect));
 node.san.ports.pop();
 const server=api.addNode('server',1,2);
 api.addLink(node.id,server.id,'eth',{ai:'fc0',bi:'Fc0',noMirror:true});
 assert.equal(api.hdsPlan(h).ports[0].connect,false);
 api.hdsApply(h,api.hdsPlan(h),true);
 assert.equal(api.D().links.filter(l=>l.kind==='eth').length,1);
 assert.throws(()=>api.hdsPlan({...h,sn:'different'}),/序號/);
});


function hostFixture(api){
 const h=api.parseHds(hdsFixture());
 h.hosts=[{port:'1A',group:'G00',wwn:'51:40:2e:c0:00:00:00:01',name:''},
  {port:'2A',group:'G00',wwn:'51:40:2e:c0:00:00:00:02',name:''},
  {port:'4A',group:'G01',wwn:'51:40:2e:c0:00:00:00:01',name:''}];
 return h;
}
test('FC 授權與實體線路共用介面、WWN 及連線欄位順序，授權資料唯讀',()=>{
 const api=importer(),h=hostFixture(api);
 api.S.mode='draw';
 h.ports.push({id:'4A',wwn:'50:00:00:00:00:00:00:04',speed:'32G'});
 h.ports[0].speed='16G';
 const array=api.hdsApply(h,api.hdsPlan(h),true);
 const [grant]=api.D().links;
 const host=api.nodeBy(grant.a);
 const physical=api.addLink(host.id,array.id,'eth');
 const before=structuredClone(api.D());
 const fields=markup=>Array.from(markup.matchAll(/<label class="f"[^>]*><span>([^<]+).*?<(input|select) /g),m=>m[1]+' '+m[2]);
 const normal=api.linkPanel(physical),panel=api.linkPanel(grant);
 assert.deepEqual(fields(panel),fields(normal));
 assert.deepEqual(fields(panel),['介面 select','WWN input','介面 select','WWN input','標籤 input','類型 select','走線 select','線材 select','速率 select','FC 備註 input']);
 assert.match(normal,/data-a="movefc"/);
 assert.doesNotMatch(panel,/data-lwwn=|data-l=|data-a="(?:flip|movefc)"/);
 assert.equal(panel.match(/readonly value=/g).length,2);
 assert.match(panel,/value="1A" selected/);
 assert.match(panel,/授權埠 1A[^<]*16G/);
 api.grantPortChoice.set(grant,'4A');
 const next=api.linkPanel(grant);
 assert.match(next,/value="4A" selected/);
 assert.match(next,/readonly value="50:00:00:00:00:00:00:04"/);
 assert.match(next,/授權埠 4A[^<]*32G/);
 assert.match(next,/LUN 0000 → LDEV/);
 assert.deepEqual(api.D(),before);
});

test('E-Series 沒有有效登入紀錄時顯示未確認，不會補上第一個儲存埠',()=>{
 const api=importer(),h=api.parseNetApp(naText,naState);
 const array=api.hdsApply(h,api.naPlan(h),true,{byAlias:true});
 const [,missing]=api.D().links.filter(l=>l.hdsAccess);
 const panel=api.linkPanel(missing);
 assert.match(panel,/沒有對應的有效登入紀錄/);
 assert.match(panel,/data-grant-port="b" disabled/);
 assert.match(panel,/readonly value=""[^>]*placeholder="未確認"/);
 assert.ok(h.ports.every(p=>!panel.includes(p.wwn)));
 assert.match(panel,/LUN 1 → DataA/);
 assert.equal(api.usedIfs(array.id).size,0);
});

test('HDS 授權顯示所有對應埠，混合速率與 Auto 不推定線速，重匯保留註記',()=>{
 const api=importer(),h=hostFixture(api);
 h.ports[0].speed='16 Gbps';
 h.ports.push({id:'4A',wwn:'50:00:00:00:00:00:00:04',speed:'32G'});
 h.hosts.push({...h.hosts[0],group:'G99'});
 const array=api.hdsApply(h,api.hdsPlan(h),true);
 const [l,second]=api.D().links,host=api.nodeBy(l.a);
 host.ifs[0].n='HBA-1';
 array.ifs.find(i=>i.wwn===h.ports[0].wwn).n='Front 1';
 const view=()=>api.hdsAccessView(l,host,array);
 const v=view();
 assert.equal(v.ai,'HBA-1');
 assert.equal(v.bi,'Front 1 / FC 4A');
 assert.deepEqual(v.targets.map(p=>[p.wwn,p.rate]),[[h.ports[0].wwn,'16G'],[h.ports[2].wwn,'32G']]);
 assert.equal(v.speed,'');
 assert.equal(api.hdsAccessView(second,api.nodeBy(second.a),array).speed,'');
 assert.ok(!l.ai&&!l.bi&&!api.usedIfs(array.id).size);
 h.ports[2].speed='16G';
 assert.equal(view().speed,'16G');
 Object.assign(l,{label:'Fabric B',speed:'8G',fcNote:'B01'});
 api.hdsApply(h,api.hdsPlan(h),true);
 assert.equal(api.D().links[0],l);
 assert.deepEqual([view().label,view().speed,view().fcNote],['Fabric B','8G','B01']);
 host.ifs[0].wwnInferred=true;
 assert.equal(view().ai,'');
});

test('E-Series 只用有效登入解析兩端 WWN，無登入時不指定儲存埠或速率',()=>{
 const api=importer(),h=api.parseNetApp(naText.replace('Link status:  Up','Link status:  Up\n Current data rate:  16 Gbps'),naState);
 const array=api.hdsApply(h,api.naPlan(h),true,{byAlias:true});
 const [a,b]=api.D().links.filter(l=>l.hdsAccess);
 const host=api.nodeBy(a.a);
 delete a.hdsAutoLabel; // 既有圖檔
 const v=api.hdsAccessView(a,host,array);
 assert.deepEqual([v.ai,v.bi,v.speed,v.targets[0].wwn],['FC0','FC A-0a','16G',h.ports[0].wwn]);
 const other=api.hdsAccessView(b,host,array);
 assert.deepEqual([other.ai,other.bi,other.speed,other.targets],['FC1','','',[]]);
 h.hosts[0].port='A-0a / B-0b / A-0a';
 assert.equal(api.hdsAccessView(a,host,array).bi,'FC A-0a / FC B-0b');
 assert.ok(!a.ai&&!a.bi&&!a.speed&&a.kind==='dash');
});

test('FC 對端按 WWPN 去重，授權線留在儲存層，不佔用實體埠',()=>{
 const api=importer(),h=hostFixture(api);
 const a=api.hdsApply(h,api.hdsPlan(h),true);
 const {links,nodes}=api.D(),servers=nodes.filter(n=>n.type==='server');
 assert.equal(servers.length,2);
 assert.ok(servers.every(n=>n.name.includes('HPE SER')&&n.name.includes('推定')&&n.ifs.length===1));
 assert.deepEqual(servers.map(n=>n.ifs[0].wwn),h.hosts.slice(0,2).map(t=>t.wwn));
 assert.deepEqual(links.map(l=>l.label),['FC 授權 · 1A / 4A','FC 授權 · 2A']);
 assert.ok(links.every(l=>l.kind==='dash'&&!l.ai&&!l.bi&&l.b===a.id));
 assert.ok(nodes.every(n=>api.usedIfs(n.id).size===0));
 assert.equal(api.visibleTopology(api.D(),'network').links.length,0);
 assert.equal(api.visibleTopology(api.D(),'storage').links.length,2);
 assert.equal(api.exportDetails(api.D(),['storage']).links.length,2);
 const ids=links.map(l=>l.id);
 servers[0].name='Renamed';
 api.hdsApply(h,api.hdsPlan(h),true);
 assert.deepEqual(api.D().links.map(l=>l.id),ids);
 assert.equal(servers[0].name,'Renamed');
 const reduced={...h,hosts:h.hosts.slice(0,1)};
 api.hdsApply(reduced,api.hdsPlan(reduced),true);
 assert.deepEqual(api.D().links.map(l=>l.label),['FC 授權 · 1A']);
 assert.equal(api.D().nodes.length,3);
});
test('FC 對端可選擇略過、從已儲存的 HDS 補畫或合併新 WWPN 為雙埠 Server',()=>{
 const api=importer(),h=hostFixture(api);
 const n=api.hdsApply(h,api.hdsPlan(h),true,{draw:false});
 assert.equal(api.D().nodes.length,1);
 assert.equal(api.D().links.length,0);
 api.hdsDrawHosts(n,api.hdsHostPlan(n.hds),{combine:true});
 const server=api.D().nodes.find(n=>n.type==='server');
 assert.equal(api.D().nodes.length,2);
 assert.deepEqual(server.ifs.map(i=>i.n),['Fc0','Fc1']);
 assert.deepEqual(api.D().links.map(l=>l.route),['arc1','arc2']);
 api.hdsApply(h,api.hdsPlan(h),true);
 assert.equal(api.D().nodes.length,2);
 assert.equal(api.D().links.length,2);
 assert.doesNotThrow(()=>validate(capture(api.D())));
});
test('FC 對端沿用唯一的既有設備，重複或僅靠 Alias 推定的 WWPN 不自動連線',()=>{
 const api=importer(),h=hostFixture(api);
 const n=api.addNode('server',10,20,{name:'App01'});
 n.ifs.push({n:'HBA1',wwn:h.hosts[0].wwn.replaceAll(':','').toUpperCase()});
 const alias=api.addNode('server',20,20,{name:'Alias'});
 alias.ifs.push({n:'Fc0',wwn:h.hosts[1].wwn,wwnInferred:true});
 const plan=api.hdsPlan(h);
 assert.ok(plan.peers[1].blocked);
 api.hdsApply(h,plan,true);
 assert.deepEqual(api.D().links.map(l=>l.a),[n.id]);
 assert.equal(n.name,'App01');
 assert.equal(api.D().nodes.length,3);
 alias.ifs.push({n:'Fc1',wwn:h.hosts[0].wwn});
 assert.ok(api.hdsPlan(h).peers[0].blocked);
});
for(const order of ['HDS first','SAN first','SAN no peers']){
 test('主機端 WWPN 僅接到相符的 F-Port，不重建已連線的 Server · '+order,()=>{
  const api=importer(),h=hostFixture(api);
  const sw=hdsSwitch(api);
  for(const [i,p] of sw[0].ports.entries())p.wwn=h.hosts[i].wwn;
  if(order!=='HDS first')api.load(sw,order==='SAN first');
  api.hdsApply(h,api.hdsPlan(h),true,{combine:order==='HDS first'});
  api.load(sw,true);
  api.hdsApply(h,api.hdsPlan(h),true);
  api.load(sw,true);
  const d=api.D(),cables=d.links.filter(l=>l.kind==='eth');
  assert.equal(d.nodes.filter(n=>n.type==='server').length,order==='HDS first'?1:2);
  assert.equal(d.nodes.filter(n=>n.type==='storage').length,1);
  assert.equal(cables.length,2);
  assert.equal(d.links.filter(l=>l.hdsAccess).length,2);
  for(const l of cables){
   const host=api.nodeBy(l.b);
   assert.equal(host.type,'server');
   assert.equal(host.ifs.find(i=>i.n===l.bi).wwn,api.nodeBy(l.a).ifs.find(i=>i.n===l.ai).wwn);
  }
 });
}

test('IP and route display controls live in the menu and retain HA and port choices while hidden',()=>{
  const {D,S,layerScope,activeLayer}=importer(),saved=new Map();
  const {controls,change}=Function('D','S','LS','pushUndo','changed','refreshHaTables','renderWorld','layerScope','activeLayer',
    section('const viewScopes=', 'function defaultView(')+
    section('function ipDisplayControls(', 'const viewSections=')+
    'return {controls:ipDisplayControls,change:changeIpDisplay};'
  )(D,S,saved,()=>{},()=>{},redraw=>redraw(),()=>{},layerScope,activeLayer);
  const panel=section('function docPanel()', '手寫筆顏色');
  assert.doesNotMatch(panel,/ipDisplayControls|rtShow|ip-display/);
  assert.match(panel,/fileInfoPanel[\s\S]*checkPanel/);
  const menu=section('function viewPop(', "pop.addEventListener('toggle'");
  assert.match(menu,/ipDisplayControls\(\)/);
  assert.match(menu,/toggle\('rtShow'/);
  const scope={},ha={};
  const box={querySelector:selector=>selector.includes('scope')?scope:{closest:()=>ha}};
  const choose=(ipChoice,value)=>change({dataset:{ipChoice},value,checked:true,closest:()=>box});
  const selected=()=>[...controls().matchAll(/value="(\w+)" checked/g)].map(m=>m[1]);
  assert.deepEqual(selected(),['filled','primary']);
  choose('scope','wwn');
  choose('ha','both');
  assert.equal(saved.get('nds:haBothIp'),'1');
  choose('mode','none');
  assert.ok(scope.disabled&&ha.disabled);
  assert.match(controls(),/<fieldset disabled>/);
  choose('ha','primary');
  choose('scope','ip');
  assert.deepEqual(selected(),['none','both']);
  choose('mode','all');
  assert.equal(scope.disabled,false);
  assert.equal(ha.disabled,false);
  assert.match(controls(),/value="wwn" selected/);
  assert.deepEqual(selected(),['all','both']);
  choose('ha','primary');
  assert.equal(saved.get('nds:haBothIp'),'0');
  assert.deepEqual(selected(),['all','primary']);
});

test('多 TAG 設備只要有一個 TAG 未勾選就隱藏設備與連線，重新勾選後還原',()=>{
  const {D,visibleTopology,addNode,addLink}=importer();
  const a=addNode('sw',0,0),b=addNode('sw',200,0),c=addNode('sw',400,0);
  a.tags=['台北總部','L2','HA'];b.tags=['L2'];c.tags=[];
  const line=addLink(a.id,b.id,'eth',{layer:'network'});
  for(const layer of ['all','network']){
    const view=()=>visibleTopology(D(),layer);
    const ids=()=>view().nodes.map(n=>n.id);
    for(const tag of ['台北總部','HA']){
      D().hiddenTags=[tag];
      assert.deepEqual(ids(),[b.id,c.id]);
      assert.equal(view().links.length,0);
    }
    D().hiddenTags=['L2'];
    assert.deepEqual(ids(),[c.id]);
    D().hiddenTags=[''];
    assert.deepEqual(ids(),[a.id,b.id]);
    assert.deepEqual(view().links.map(l=>l.id),[line.id]);
    delete D().hiddenTags;
    assert.deepEqual(ids(),[a.id,b.id,c.id]);
  }
});

test('同一台設備依介面出現在兩層，雙端共用也能分別追蹤 IP 與 WWN 連線',()=>{
  const {S,D,visibleTopology,addNode,addLink,shownIfs,clearHiddenSelection}=importer();
  const host=addNode('server',0,0),disk=addNode('storage',400,0);
  const net=addNode('sw',200,-200),fc=addNode('sansw',200,200),empty=addNode('users',0,400);
  host.ifs.push({n:'HBA1',ip:'',wwn:''});
  disk.ifs.push({n:'mgmt',ip:'192.0.2.1/24'});
  const ip=addLink(host.id,disk.id,'eth',{layer:'network'});
  const san=addLink(host.id,disk.id,'eth',{layer:'storage'});
  assert.deepEqual([ip.ai,ip.bi,san.ai,san.bi],['eth0','mgmt','HBA1','Fc0']);
  const ids=xs=>xs.map(o=>o.id);
  const view=()=>visibleTopology();
  S.mode='draw';S.drawingLayer='network';D().ifMode='all';S.ifScope='wwn';
  S.sel=new Set([host.id,fc.id,san.id]);S.pendingLink=fc.id;
  assert.deepEqual(ids(view().nodes),[host.id,disk.id,net.id,empty.id]);
  assert.deepEqual(ids(view().links),[ip.id]);
  assert.deepEqual(shownIfs(host,new Set()).map(i=>i.n),['eth0']);
  clearHiddenSelection();
  assert.deepEqual([...S.sel],[host.id]);assert.equal(S.pendingLink,null);
  S.drawingLayer='storage';S.ifScope='ip';
  assert.deepEqual(ids(view().nodes),[host.id,disk.id,fc.id]);
  assert.deepEqual(ids(view().links),[san.id]);
  assert.deepEqual(shownIfs(host,new Set()).map(i=>i.n),['HBA1']);
  S.connectedOnly={storage:true};
  assert.deepEqual(ids(view().nodes),[host.id,disk.id]);
  D().hiddenTags=['Storage'];
  assert.equal(view().nodes.length,0);
  delete D().hiddenTags;
  S.drawingLayer='network';
  assert.equal(view().nodes.length,4);
  S.drawingLayer='all';
  assert.equal(view(),D());assert.equal(view().nodes.length,5);
  assert.equal(view().links.length,2);
  S.drawingLayer='storage';S.mode='disc';
  assert.deepEqual(ids(view().nodes),[host.id,disk.id]);
  assert.deepEqual(ids(view().links),[san.id]);
  assert.deepEqual(shownIfs(host,new Set()).map(i=>i.n),['HBA1']);
  S.mode='rack';assert.equal(view(),D());
});

test('討論模式依圖層顯示筆跡、討論點與共用設備，切換不改原圖',()=>{
  const {S,D,visibleTopology,addNode,activeLayer,nodeBy,withExportLayer}=importer();
  const host=addNode('server',0,0);
  host.ifs.push({n:'FC0',ip:'',wwn:''});
  host.networkLayout={x:50,y:60};host.storageLayout={x:200,y:300};
  const disc=D().disc;
  disc.pins.push({id:'old',target:host.id},{id:'free',target:null},{id:'general',noPos:true});
  disc.ink.push({id:'overview'});
  for(const drawingLayer of ['network','storage']){
    disc.pins.push({id:drawingLayer,target:host.id,drawingLayer});
    disc.ink.push({id:drawingLayer+'-ink',drawingLayer});
  }
  S.mode='disc';S.drawingLayer='network';
  const saved=JSON.stringify(D());
  const ids=items=>items.map(i=>i.id);
  assert.equal(activeLayer(),'network');
  assert.equal(nodeBy(host.id).x,50);
  assert.deepEqual(ids(visibleTopology().disc.pins),['old','general','network']);
  assert.deepEqual(ids(visibleTopology().disc.ink),['network-ink']);
  S.drawingLayer='storage';
  assert.equal(nodeBy(host.id).x,200);
  assert.deepEqual(ids(visibleTopology().disc.pins),['old','general','storage']);
  assert.deepEqual(ids(visibleTopology().disc.ink),['storage-ink']);
  withExportLayer('network',()=>assert.deepEqual(ids(visibleTopology().disc.ink),['network-ink']));
  assert.equal(activeLayer(),'storage');
  S.drawingLayer='all';
  assert.equal(visibleTopology().disc.pins.length,5);
  assert.equal(visibleTopology().disc.ink.length,3);
  assert.equal(JSON.stringify(D()),saved);
});

test('跨層定位只提供共用節點的其他圖層，依 ID 置中且保留原本排版與篩選',()=>{
  const {S,D,visibleTopology,addNode,nodeBy,activeLayer,layerDestinations}=importer();
  const host=addNode('server',0,0),other=addNode('server',0,0),disk=addNode('storage',0,0);
  S.mode='draw';
  assert.deepEqual(layerDestinations(host),[]);
  assert.deepEqual(layerDestinations(disk),[]);
  assert.deepEqual(layerDestinations(null),[]);
  host.ifs.push({n:'FC0',wwn:''});
  host.networkLayout={x:20,y:80};host.storageLayout={x:450,y:-250};
  other.name=host.name;
  assert.deepEqual(layerDestinations(host),['network','storage']);
  const snapshot=JSON.stringify(D());
  const jump=Function('S','activeLayer','nodeBy','layerDestinations','visibleTopology',`
    const cv={getBoundingClientRect:()=>({width:900,height:600})},live=null,act=null;
    const closePop=()=>{},closeFly=()=>{},arm=()=>{},toast=()=>{};
    let tracePair=null,ifEditTarget=null,canvasView;
    const fit=()=>{},setTool=()=>{canvasView=visibleTopology()};
    ${section('function switchDrawingLayer(', "$('#drawingLayers').addEventListener")}
    return switchDrawingLayer;
  `)(S,activeLayer,nodeBy,layerDestinations,visibleTopology);
  S.view.k=.4;S.connectedOnly={network:true};
  jump('storage',host.id);
  assert.deepEqual(S.view,{k:1,x:0,y:550});
  assert.deepEqual(layerDestinations(nodeBy(host.id)),['network']);
  assert.deepEqual([...S.sel],[host.id]);
  S.view.k=2;
  jump('network',host.id);
  assert.deepEqual(S.view,{k:2,x:410,y:140});
  assert.deepEqual(visibleTopology().nodes.map(n=>n.id),[host.id]);
  assert.deepEqual(layerDestinations(nodeBy(host.id)),['storage']);
  jump('all');
  assert.equal(visibleTopology(D(),'network').nodes.length,0);
  assert.equal(S.connectedOnly.network,true);
  assert.equal(JSON.stringify(D()),snapshot);
  S.mode='disc';assert.deepEqual(layerDestinations(host),[]);
});

test('自選節點只匯出所選設備之間的線、群組及關聯討論點，保留孤立節點與原圖',()=>{
  const {D,addNode,addLink,exportDetails,exportNodeView}=importer();
  const a=addNode('sw',0,0),b=addNode('sw',100,0),c=addNode('sw',200,0);
  const ab=addLink(a.id,b.id),bc=addLink(b.id,c.id);
  const doc=D();
  doc.groups=[{id:'stack',members:[a.id,b.id,c.id]}];
  doc.disc.pins=[a,ab,c,bc].map((o,i)=>({id:'p'+i,target:o.id}));
  doc.disc.pins.push({id:'free'});
  doc.disc.summary='全圖討論';
  doc.zones=[{id:'zone'}];doc.ink=[{id:'ink'}];doc.notes=[{id:'note'}];
  const saved=JSON.stringify(doc),ids=new Set([a.id,b.id]);
  const view=exportNodeView(doc,ids);
  assert.equal(exportNodeView(doc,null),doc);
  assert.deepEqual(view.nodes,[a,b]);
  assert.deepEqual(view.links,[ab]);
  assert.deepEqual(view.groups[0].members,[a.id,b.id]);
  assert.deepEqual(view.disc.pins.map(p=>p.id),['p0','p1']);
  assert.equal(view.zones.length+view.ink.length+view.notes.length,0);
  const single=exportDetails(doc,['all'],new Set([c.id]));
  assert.deepEqual(single.nodes,[c]);
  assert.deepEqual(single.links,[]);
  assert.deepEqual(single.groups,[]);
  assert.equal(single.disc.summary,undefined);
  assert.deepEqual(single.disc.pins.map(p=>p.id),['p2']);
  assert.equal(JSON.stringify(doc),saved);
});

test('複選圖層匯出按介面與連線取聯集，保留完整機櫃資料及使用中的圖層',()=>{
  const {S,D,addNode,addLink,exportDetails,activeLayer,withExportLayer,nodeBy}=importer();
  const host=addNode('server',10,20),disk=addNode('storage',100,0),sw=addNode('sw',0,200);
  host.ifs.push({n:'HBA',wwn:''});
  host.routes=[{dst:'0.0.0.0/0',gw:'192.0.2.1'}];
  host.networkLayout={x:50,y:100};host.storageLayout={x:-130,y:20};
  disk.rackId='R1';disk.rackUnit='U3';
  const ip=addLink(sw.id,host.id,'eth',{layer:'network'});
  const fc=addLink(host.id,disk.id,'eth',{layer:'storage'});
  const doc=D(),saved=JSON.stringify(doc);
  S.mode='draw';S.drawingLayer='storage';
  const net=exportDetails(doc,['network']),san=exportDetails(doc,['storage']);
  const subset=exportDetails(doc,['network','storage'],new Set([host.id,disk.id]));
  assert.deepEqual(subset.nodes.map(n=>n.id),[host.id,disk.id]);
  assert.deepEqual(subset.links,[fc]);
  assert.deepEqual(net.links,[ip]);assert.deepEqual(san.links,[fc]);
  assert.deepEqual(net.nodes.map(n=>n.id),[host.id,sw.id]);
  assert.deepEqual(san.nodes.map(n=>n.id),[host.id,disk.id]);
  assert.deepEqual(net.nodes[0].ifs.map(i=>i.n),['eth0']);
  assert.deepEqual(san.nodes[0].ifs.map(i=>i.n),['HBA']);
  assert.deepEqual(san.nodes[0].routes,[]);
  assert.equal(exportDetails(doc,['network','storage']).nodes.length,3);
  assert.equal(exportDetails(doc,['all','storage','network']).links.length,2);
  assert.equal(exportDetails(doc,[]).nodes.length,0);
  assert.equal(withExportLayer('network',()=>nodeBy(host.id).x),50);
  assert.throws(()=>withExportLayer('all',()=>{throw new Error('aborted')}),/aborted/);
  assert.equal(activeLayer(),'storage');assert.equal(nodeBy(host.id).x,-130);
  assert.equal(JSON.stringify(doc),saved);
  doc.hiddenTags=['Storage'];
  assert.equal(exportDetails(doc,['storage']).links.length,0);
  assert.equal(doc.nodes[1].rackUnit,'U3');
});

test('各層位置、介面表與標註可分開編輯，設備資料與 JSON 維持單一來源',()=>{
  const {S,D,addNode,visibleTopology,byId,nodeBy,normalize}=importer();
  const host=addNode('server',12,36);
  host.ifs.push({n:'FC0',wwn:''});host.ifX=80;host.ifY=24;
  D().notes.push({id:'netNote',drawingLayer:'network',x:0,y:0,text:'IP'});
  D().ink.push({id:'fcInk',drawingLayer:'storage',w:1,pts:[2,4,1]});
  S.mode='draw';S.drawingLayer='network';
  const n=visibleTopology().nodes[0];
  assert.equal(n,byId(host.id));assert.equal(n,nodeBy(host.id));
  assert.equal(visibleTopology().ink.length,0);
  n.x=180;n.y=200;n.ifW=130;delete n.ifX;delete n.ifY;
  n.sn='demo';n.ifs[0].ip='192.0.2.20/24';
  S.drawingLayer='storage';
  const s=byId(host.id);
  assert.equal(s.ifs,n.ifs);assert.equal(s.sn,'demo');
  assert.deepEqual([s.x,s.y,s.ifX,s.ifW],[12,36,80,undefined]);
  assert.equal(visibleTopology().notes.length,0);assert.equal(visibleTopology().ink.length,1);
  s.x=-48;s.ifX=150;s.name='shared';
  assert.equal(n.name,'shared');assert.equal(n.x,180);
  assert.equal(host.x,12);assert.equal(host.ifX,80);
  validate(capture(D()));
  S.doc=normalize(JSON.parse(JSON.stringify(D())));
  assert.equal(D().nodes.length,1);
  assert.deepEqual([byId(host.id).x,byId(host.id).ifX],[-48,150]);
  S.drawingLayer='network';
  const restored=byId(host.id);
  assert.deepEqual([restored.x,restored.y,restored.ifX,restored.ifW],[180,200,undefined,130]);
  delete restored.ifs[1].wwn;
  assert.equal(visibleTopology().nodes.length,1);
  S.drawingLayer='storage';assert.equal(visibleTopology().nodes.length,0);
});

test('舊 FC 埠、合併 ISL 與 VE 線路保留在儲存層，管理及 GE 介面留在網路層',()=>{
  const {S,D,normalize,addNode,addLink,visibleTopology}=importer();
  const disk=addNode('storage',12,12),a=addNode('sansw',100,0),b=addNode('sansw',200,0);
  disk.ifs=[{n:'fc0',ip:''},{n:'fc1',ip:'192.0.2.9/24'}];
  for(const n of [a,b])n.ifs.push({n:'ge0',ip:'192.0.2.4/24'});
  const isl=addLink(a.id,b.id,'eth',{unassigned:true});
  isl.media='fc';
  const ve=addLink(a.id,b.id,'dash',{unassigned:true,label:'FCIP 2 × VE'});
  const ge=addLink(a.id,b.id,'eth',{ai:'ge0',bi:'ge0'});
  S.doc=normalize(D());
  assert.equal(disk.ifs[0].wwn,'');assert.equal(disk.ifs[1].wwn,undefined);
  assert.equal(disk.ifs[1].ip,'192.0.2.9/24');
  S.mode='draw';S.drawingLayer='network';
  assert.deepEqual(visibleTopology().links,[ge]);
  S.drawingLayer='storage';
  assert.deepEqual(visibleTopology().links,[isl,ve]);
});

test('在分層畫布放置設備或接第二條線時，新增正確的介面類型',()=>{
  const {S,addDrawingNode,addLink,visibleTopology}=importer();
  S.mode='draw';S.drawingLayer='storage';
  const host=addDrawingNode('server',0,0),sw=addDrawingNode('sansw',0,200);
  const connect=()=>addLink(host.id,sw.id,'eth',{layer:S.drawingLayer});
  assert.deepEqual([connect().ai,connect().ai],['FC0','FC1']);
  assert.equal(visibleTopology().links.length,2);
  S.drawingLayer='network';
  const disk=addDrawingNode('storage',100,0);
  const net=addLink(host.id,disk.id,'eth',{layer:S.drawingLayer});
  assert.equal(net.ai,'eth0');assert.equal(net.bi,'eth0');
  assert.deepEqual(visibleTopology().links,[net]);
});

test('儲存層自動排版將多台對端排在 SAN 兩側，不改動總覽或網路層',()=>{
  const {S,D,addNode,addLink,visibleTopology,layoutStorage}=importer();
  const switches=[addNode('sansw',30,0),addNode('sansw',500,0)];
  for(let i=0;i<20;i++){
    const n=addNode('server',25*i,20);
    addLink(switches[i%2].id,n.id,'eth',{ai:'fc1/'+(i+1),bi:'FC0'});
  }
  const coords=d=>d.nodes.map(n=>[n.x,n.y,n.sanLeft]);
  const original=coords(D());
  S.mode='draw';S.drawingLayer='storage';
  assert.ok(layoutStorage(visibleTopology()));
  const nodes=visibleTopology().nodes;
  assert.equal(new Set(nodes.map(n=>n.x)).size,4);
  assert.equal(new Set(nodes.map(n=>n.x+','+n.y)).size,22);
  assert.equal(nodes[2].sanLeft,true);assert.equal(nodes[3].sanLeft,false);
  assert.deepEqual(coords(D()),original);
  S.drawingLayer='network';
  assert.deepEqual(coords(visibleTopology()),original.slice(2));
});

test('IP table modes distinguish blank, connected and configured interfaces',()=>{
  const {D,addNode,shownIfs}=importer();
  const n=addNode('server',0,0,{name:'test',model:''});
  n.ifs=[{n:'eth0'},{n:'eth1'},{n:'eth2',ip:'192.0.2.4/24'}];
  const visible=()=>shownIfs(n,new Set(['eth1'])).map(i=>i.n);
  assert.deepEqual(visible(),['eth1','eth2']);
  D().ifMode='all';
  assert.deepEqual(visible(),['eth0','eth1','eth2']);
  D().ifMode='none';
  assert.deepEqual(visible(),[]);
});

test('only PA and FG HA peers follow the current primary for IP table visibility',()=>{
  for(const [type,mode] of [['pa','ap'],['pa','aa'],['fg','ap'],['fg','aa'],['cp','ha'],['fw','ap']]){
    const {S,D,addNode,makeHA,roleOf,shownIfs,usedIfs}=importer();
    const a=addNode(type,0,0,{name:'FW-A',model:''}),b=addNode(type,300,0,{name:'FW-B',model:''});
    a.ifs=[{n:'mgmt',ip:'192.0.2.1/24'}];b.ifs=[{n:'mgmt',ip:'192.0.2.2/24'}];
    const visible=()=>[a,b].map(n=>shownIfs(n,usedIfs(n.id)).some(i=>i.n==='mgmt'));
    assert.deepEqual(visible(),[true,true]);
    const g=makeHA(a,mode,b),both=!['pa','fg'].includes(type);
    assert.deepEqual(visible(),[true,both]);
    g.sync=false;g.swap=true;
    assert.equal(roleOf(b).active,true);
    assert.deepEqual(visible(),[both,true]);
    D().ifMode='all';
    assert.deepEqual(visible(),[both,true]);
    const snapshot=JSON.stringify(D());
    S.haBothIp=true;
    assert.deepEqual(visible(),[true,true]);
    assert.equal(JSON.stringify(D()),snapshot);
    D().ifMode='none';
    assert.deepEqual(visible(),[false,false]);
  }
});

function displayHarness(){
  const app=importer(),LS=new Map();
  const controls=Function('D','S','LS','pushUndo','changed','refreshHaTables','setCmdShow',
    section('const viewDefaults=', 'function viewPresets(')+
    section('function viewDisabled(', 'function viewToggle(')+
    'return {builtinViews,defaultView,applyDisplay,viewChecked,viewDisabled};'
  )(app.D,app.S,LS,()=>{},()=>{},redraw=>redraw(),()=>{});
  return {...app,...controls,LS};
}

test('visual presets filter mixed ports and keep the document TAG selection and edit preferences',()=>{
  const {S,D,addNode,shownIfs,builtinViews,applyDisplay,defaultView,viewDisabled}=displayHarness();
  const [full,deck,ops,san]=builtinViews();
  const n=addNode('server',0,0,{name:'srv',model:''});
  n.ifs=[{n:'eth0',ip:'192.0.2.1/24'},{n:'FC0',wwn:'10:00:00:00:00:00:00:01'},{n:'eth1'}];
  const visible=()=>shownIfs(n,new Set()).map(i=>i.n);
  S.lockNodes=S.portDrag=S.lagDrag=S.cmdOn=true;
  D().hiddenTags=['FW'];
  applyDisplay(full);
  assert.deepEqual(visible(),['eth0','FC0','eth1']);
  assert.equal(S.haBothIp,true);
  applyDisplay(deck);
  assert.deepEqual(visible(),[]);
  assert.equal(S.showSpeed,true);
  assert.equal(S.showCable,false);
  assert.equal(S.showLagVlan,false);
  assert.equal(S.hideDeviceVersion,true);
  assert.equal(viewDisabled('portDrag'),true);
  assert.equal(viewDisabled('hideFiber'),true);
  assert.equal(viewDisabled('mediaFrame'),false);
  applyDisplay(ops);
  assert.deepEqual(visible(),['eth0','FC0']);
  assert.equal(S.haBothIp,false);
  assert.equal(viewDisabled('portDrag'),false);
  applyDisplay(san);
  assert.deepEqual(visible(),['FC0']);
  assert.equal(D().rtShow,false);
  assert.ok(S.lockNodes&&S.portDrag&&S.lagDrag&&S.cmdOn);
  assert.ok(S.showLag&&S.showLagVlan&&S.showLagDetails);
  S.ifScope='ip';
  assert.deepEqual(visible(),['eth0']);
  applyDisplay(defaultView());
  assert.deepEqual(visible(),['eth0','FC0']);
  assert.deepEqual(D().hiddenTags,['FW']);
  assert.deepEqual([S.lockNodes,S.portDrag,S.cmdOn],[false,false,false]);
  assert.equal(S.lagDrag,false);
  assert.equal(n.ifs.length,3);
});

test('legacy display templates restore new visual defaults while keeping saved inverted preferences',()=>{
  const {S,LS,builtinViews,applyDisplay,viewChecked}=displayHarness();
  S.lockNodes=true;
  applyDisplay(builtinViews()[1]);
  applyDisplay({flags:{hideFiber:true,hideDeviceVersion:true,legendOn:false},ifMode:'filled'});
  assert.equal(S.ifScope,'both');
  assert.ok(S.showCable&&S.showPorts&&S.showSerial&&S.showGrid&&S.lockNodes);
  assert.equal(viewChecked('hideFiber'),false);
  assert.equal(viewChecked('hideDeviceVersion'),false);
  assert.equal(LS.get('nds:legend'),'0');
  assert.equal(LS.get('nds:hideFiber'),'1');
});

test('device version visibility keeps the serial number and stored version, without a blank caption row',()=>{
  const S={};
  const {snLine,deviceCaptionY}=Function('S','modelBy',
    section('const snLine=', 'function bondRings(')+'return {snLine,deviceCaptionY};'
  )(S,()=>null);
  const n={sn:'SN123',ver:'FortiOS 7.4.13'};
  assert.equal(snLine(n),'S/N SN123 · 版本 FortiOS 7.4.13');
  S.hideDeviceVersion=true;
  assert.equal(snLine(n),'S/N SN123');
  assert.equal(deviceCaptionY(n),62);
  assert.equal(snLine({ver:n.ver}),'');
  assert.equal(deviceCaptionY({ver:n.ver}),46);
  S.hideDeviceVersion=false;
  assert.equal(snLine({ver:n.ver}),'版本 FortiOS 7.4.13');
  S.showName=S.showSerial=false;
  assert.equal(snLine(n),'版本 FortiOS 7.4.13');
  assert.equal(deviceCaptionY(n),46);
  S.hideDeviceVersion=true;
  assert.equal(deviceCaptionY(n),30);
});

test('hiding fiber wording retains speeds, custom labels, FC and detailed media descriptions',()=>{
  const S={};
  const {midText,mediaText,linkMedia}=Function('S',[
    section('const FIBER_RE=', 'function canDragPort('),
    section('const LGN=', 'function lgLine('),
    'const nodeBy=()=>null;return {midText,mediaText,linkMedia};'
  ].join('\n'))(S);
  const lag={kind:'eth',media:'fiber',label:'lag10'};
  assert.equal(midText(lag),'光纖 · lag10');
  S.hideFiber=true;
  assert.equal(midText(lag),'lag10');
  assert.equal(linkMedia(lag),'fiber');
  assert.equal(midText({...lag,speed:'10G'}),'10G · lag10');
  assert.equal(midText({kind:'eth',ai:'Te1/0/1'}),'');
  assert.equal(midText({kind:'eth',ai:'Te1/0/1',speed:'10G'}),'10G');
  assert.equal(midText({kind:'eth',media:'fc',speed:'16G'}),'16G FC');
  assert.equal(midText({...lag,label:'備援光纖'}),'備援光纖');
  assert.equal(midText(lag,{}),'光纖 · lag10');
  S.hideFiber=false;S.showLag=false;
  const link={...lag,speed:'10G'};
  assert.equal(midText(link),'10G 光纖');
  S.showCable=false;
  assert.equal(midText(link),'10G');
  S.showSpeed=false;
  assert.equal(midText(link),'');
  assert.equal(midText({...link,label:'備援光纖'}),'備援光纖');
  assert.equal(midText({...link,media:'fc',fcNote:'SAN A'}),'SAN A');
  assert.equal(midText({kind:'vpn',label:'VPN A'}),'VPN A');
  assert.equal(mediaText(link,true),'10G 光纖');
  assert.equal(midText(link,{}),'10G 光纖 · lag10');
});

test('endpoint circles keep the port name and link target and adapt to the label width',()=>{
  const render=Function('S','tw','F_MONO',[
    section('const esc=', 'let _u='),
    section('function portLabelWidth(', 'function pillSVG('),
    'return portLabelSVG'
  ].join('\n'));
  const state={},label=render(state,t=>t.length*6,'monospace');
  const port=()=>label('link1','Gi1/0/3',[100,20],'a');
  const plain=port();
  assert.match(plain,/>Gi1\/0\/3<\/text>/);
  assert.doesNotMatch(plain,/port-circle/);
  assert.match(plain,/data-h="port-a"/);
  state.portCircle=true;
  assert.match(port(),/<rect class="port-circle" data-k="link" data-id="link1"/);
  assert.match(port(),/>Gi1\/0\/3<\/text>/);
  const width=svg=>Number(svg.match(/width="([\d.]+)"/)[1]);
  const other=label('link1','Fc0',[100,20],'b');
  assert.ok(width(port())>width(other));
  assert.equal(other.match(/data-h="port-b"/g).length,2);
  state.portCircle=false;
  assert.equal(port(),plain);
});

test('speed and cable frames default on and toggle independently in SVG and PowerPoint',()=>{
  const S={};
  const draw=Function('S',[
    section('const esc=', 'let _u='),
    section('const FIBER_RE=', 'function canDragPort('),
    section('function pillSVG(', 'function legendKinds('),
    section('const LGN=', 'function lgLine('),
    `const FN_SM='',tw=t=>t.length*6,nodeBy=()=>null;
     const ST={roundRect:'roundRect'},P={fc:'pink','fc-text':'rose',fiber:'orange',wireless:'green'};
     const hx=v=>v,X=hx,Y=hx,L=hx,PT=hx,showPortLabel=()=>false;
     return l=>{
       const ml=midText(l),style=mediaStyle(linkMedia(l));
       const geos=[{l,ml,style,mx:80,my:40}];
       let ppt;
       const T=(text,x,y,w,h,options)=>ppt={text,...options};`,
    section('// link labels on top','for(const {x,y,w,lines} of labels)'),
    `return {svg:pillSVG(ml,80,40,style||l.kind,showLinkFrame(l)),ppt};
     }`
  ].join('\n'))(S);
  const fc={kind:'eth',media:'fc',speed:'16G'};
  const original=draw(fc);
  assert.match(original.svg,/class="mlb fc"/);
  assert.equal(original.ppt.shape,'roundRect');
  S.mediaFrame=false;S.portCircle=true;
  for(const l of [fc,{kind:'eth',media:'fiber',speed:'10G'},
    {kind:'eth',media:'other',mediaName:'DAC'},{kind:'eth',media:'rj45',speed:'1G'}]){
    const {svg,ppt}=draw(l);
    assert.doesNotMatch(svg,/<rect/);
    assert.ok(svg.includes('>'+ppt.text+'</text>'));
    assert.equal(ppt.line,undefined);
    assert.equal(ppt.shape,undefined);
  }
  assert.match(draw(fc).svg,/class="ml fc halo" x="80" y="40">16G FC</);
  assert.equal(draw(fc).ppt.color,original.ppt.color);
  assert.match(draw({kind:'vpn'}).svg,/class="lock"/);
  assert.equal(draw({kind:'wireless',label:'Office'}).ppt.color,'green');
  for(const kind of ['ha','vpn','stack','eth','wireless']){
    assert.match(draw({kind,media:'rj45',label:'Standalone'}).svg,/class="mlb /);
  }
  S.mediaFrame=true;
  assert.deepEqual(draw(fc),original);
});

test('無線連線保留自訂標籤，圖例與 SVG 不沿用實體線材',()=>{
  const {legendKinds,legendSVG,midText}=Function('S',[
    section('const FIBER_RE=', 'function canDragPort('),
    section('function legendKinds(', 'function renderLegend('),
    'const nodeBy=()=>null;return {legendKinds,legendSVG,midText};'
  ].join('\n'))({});
  const wireless={kind:'wireless',media:'fiber',speed:'10G',label:'Office 5 GHz'};
  const view={links:[wireless,{...wireless,label:''},{kind:'eth',media:'rj45'}]};
  assert.equal(midText(wireless),'Office 5 GHz');
  assert.equal(midText(view.links[1]),'');
  assert.deepEqual(legendKinds(view),['rj45','wireless']);
  const {s}=legendSVG(0,0,view);
  assert.match(s,/class="lk wireless"/);
  assert.equal(s.match(/無線 Wireless/g).length,1);
});

test('無線短線兩端 wlan0 分開排列，手動位置優先',()=>{
  const {a,b,l,geometry}=labelEditor();
  l.kind='wireless';l.ai=l.bi='wlan0';
  for(const [dx,dy] of [[145,23],[-145,-23],[144,0],[0,145]]){
    b.x=a.x+dx;b.y=a.y+dy;
    const {pa,pb}=geometry();
    assert.ok(Math.abs(pa[0]-pb[0])>=40||Math.abs(pa[1]-pb[1])>=22);
  }
  l.aiX=40;l.aiY=20;
  assert.deepEqual(geometry().pa,[a.x+40,a.y+20]);
});

test('FC 授權與實體 FC 共用線型和圖例，保留原始授權及灰色鏡像虛線',()=>{
  const {l,geometry}=labelEditor();
  l.media='fc';
  const cable=geometry();
  Object.assign(l,{kind:'dash',hdsAccess:'2100000000000001',ai:'',bi:'',label:'FC 授權'});
  delete l.media;
  const original={...l},grant=geometry();
  assert.deepEqual([grant.kind,grant.style],[cable.kind,cable.style]);
  assert.deepEqual([grant.kind,grant.style],['eth','fc']);
  assert.deepEqual(l,original);
  const legend=Function('linkMedia',[
    'const S={};',
    section('function legendKinds(', 'function renderLegend('),
    'return legendSVG;'
  ].join('\n'))(importer().linkMedia);
  const view={links:[l,{kind:'eth',media:'fc'},{kind:'dash',naMirror:'Mirror'}]};
  const {s}=legend(0,0,view);
  assert.equal(s.match(/class="lk fc"/g).length,1);
  assert.doesNotMatch(s,/grant|FC 授權/);
  assert.match(s,/class="lk dash"/);
  delete l.hdsAccess;
  assert.equal(geometry().kind,'dash');
});

function labelEditor(){
  const {D,addNode,addLink,linkMedia}=importer();
  const a=addNode('sw',0,240,{name:'Aruba-A',model:''});
  const b=addNode('sw',320,0,{name:'Aruba-B',model:''});
  const l=addLink(a.id,b.id,'eth',{ai:'1/1/27',bi:'2/1/28'});
  const S={mode:'draw',tool:'select'},live={};
  const tools=Function('S','live','visibleTopology','linkMedia',[
    section('function canDragPort(', 'function portLabelSVG('),
    section('function mediaStyle(', 'function canDragPort('),
    section('const LGN=', 'function lgLine('),
    section('function normPort(', 'const isMac='),
    section('const isPortChannel=', 'function nextLacpName('),
    section('const bondPorts=', 'const bondText='),
    section('function bondVlan(', 'function syncBondVlan('),
    section('const CABLE_ROUTES=', 'function obstacles('),
    section('function bondRings(', 'function cablePath('),
    `const nodeBy=id=>visibleTopology().nodes.find(n=>n.id===id);
     const D=visibleTopology,canvasView=D(),FN_SM='',FN_MONO='',groupOf=()=>null,ifNote=i=>i.note||'';
     const clamp=(v,l,h)=>Math.min(h,Math.max(v,l)),F_MONO='',tw=t=>t.length*6,
       linkWarn=()=>'',nodeBottom=()=>60,deviceCaptionY=()=>46,obstacles=()=>[];
     return {canDragPort,portMoveItem,clearPortPosition,flipLink,showPortLabel,
       canDragLag,lagMoveItem,linkLayout,geometry:()=>linkLayout().geos[0]};`
  ].join('\n'))(S,live,D,linkMedia);
  return {a,b,l,D,S,live,addLink,...tools};
}

test('聚合標籤可分別顯示 Port-channel 與 VLAN，位置跟隨設備且不移動聚合圈',()=>{
  const {a,b,S,live,D,addLink,canDragLag,lagMoveItem,linkLayout}=labelEditor();
  const bond={n:'Po15',ip:'',vlan:'Trunk VLAN 40,90',members:['1/1/27','1/1/28'],bondMode:'lacp'};
  a.ifs.push(bond);
  addLink(a.id,b.id,'eth',{ai:'1/1/28',bi:'2/1/29'});
  const caption=()=>linkLayout().labels[0];
  assert.deepEqual(caption().lines,['Po15 · LACP · Trunk VLAN 40,90']);
  assert.equal(canDragLag(),false);
  S.lagDrag=true;assert.equal(canDragLag(),true);
  const ring=linkLayout().rings[0],item=lagMoveItem({h:'lag-bond-'+a.ifs.indexOf(bond),id:a.id});
  item.o[item.kx]=45;item.o[item.ky]=-35;
  assert.equal(linkLayout().rings[0].x,ring.x);
  S.lagDrag=false;S.showLag=false;
  assert.deepEqual(caption().lines,['Trunk VLAN 40,90']);
  a.x+=32;
  assert.equal(caption().x+caption().w/2,a.x+45);
  assert.equal(caption().y+caption().h/2,a.y-35);
  S.showLagVlan=false;assert.equal(caption(),undefined);
  S.showLag=true;assert.deepEqual(caption().lines,['Po15 · LACP']);
  S.lagDrag=true;live.readonly=true;assert.equal(canDragLag(),false);
  validate(capture(D()));
});

test('移動線路上的 LAG 標籤保留原速率位置，沒有 VLAN 不推測，切換顯示不改寫標籤',()=>{
  const {a,b,l,S,geometry,lagMoveItem}=labelEditor();
  Object.assign(l,{label:'lag30',speed:'10G',media:'fiber'});
  S.showLagVlan=true;
  assert.equal(geometry().ml,'10G 光纖 · lag30');
  a.ifs.push({n:'lag30',vlan:'Uplink · trunk 10,20 · 1/1/27+2/1/27'});
  assert.equal(geometry().ml,'10G 光纖 · lag30 · Trunk VLAN 10,20');
  const item=lagMoveItem({h:'lag-link',id:l.id});
  item.o[item.kx]=40;item.o[item.ky]=-60;
  S.showLag=false;
  const g=geometry();
  assert.equal(g.ml,'10G 光纖');assert.equal(g.lag.text,'Trunk VLAN 10,20');
  assert.deepEqual([g.lag.x,g.lag.y],[(a.x+b.x)/2+40,(a.y+b.y)/2-60]);
  S.showLagVlan=false;assert.equal(geometry().lag,undefined);
  assert.equal(l.label,'lag30');
  l.label='備援線路';assert.equal(geometry().ml,'10G 光纖 · 備援線路');
});

test('port dragging is opt-in and available only for editable drawing selections',()=>{
  const {S,live,canDragPort,showPortLabel,l}=labelEditor();
  assert.equal(canDragPort(),false);
  S.portDrag=true;
  assert.equal(canDragPort(),true);
  S.showPorts=false;
  assert.equal(canDragPort(),false);
  assert.equal(showPortLabel(l,'a',100),false);
  S.showPorts=true;
  assert.equal(canDragPort(),true);
  assert.equal(showPortLabel(l,'a',100),true);
  S.tool='link';
  assert.equal(canDragPort(),false);
  S.tool='select';S.mode='disc';
  assert.equal(canDragPort(),false);
  S.mode='draw';live.readonly=true;
  assert.equal(canDragPort(),false);
});

test('endpoint positions are independent, stay with their device and survive locking and reversal',()=>{
  const {a,b,l,D,S,geometry,portMoveItem,flipLink,clearPortPosition,showPortLabel}=labelEditor();
  S.portDrag=true;
  const initial=geometry();
  const item=portMoveItem(l,'a');
  item.o[item.kx]=item.x+40;
  item.o[item.ky]=item.y-20;
  assert.deepEqual(geometry().pa,[initial.pa[0]+40,initial.pa[1]-20]);
  assert.deepEqual(geometry().pb,initial.pb);
  Object.assign(l,{biX:-40,biY:25,route:'arc1'});
  S.portCircle=true;S.portDrag=false;
  a.x+=80;b.y-=30;
  const moved=geometry();
  assert.ok(moved.curve);
  assert.deepEqual(moved.pa,[initial.pa[0]+120,initial.pa[1]-20]);
  assert.deepEqual(moved.pb,[b.x-40,b.y+25]);
  validate(capture(D()));
  flipLink(l);
  assert.deepEqual(geometry().pa,moved.pb);
  assert.deepEqual(geometry().pb,moved.pa);
  clearPortPosition(l,'a');
  assert.equal(showPortLabel(l,'a',40),false);
  assert.equal(showPortLabel(l,'b',40),true);
  assert.deepEqual(geometry().pb,moved.pa);
  assert.notDeepEqual(geometry().pa,moved.pb);
  flipLink(l);
  assert.equal(l.ai,'1/1/27');
  assert.equal(Object.hasOwn(l,'biX'),false);
});

test('WWN 欄位可輸入、清空與檢查格式，手動修改後移除推定標記',()=>{
  const {wwnInput,editWWN}=Function([
    section('const esc=', 'let _u='),
    section('const sanWWN=', 'function sanPort('),
    section('function wwnInput(', 'function interfaceRows('),
    'return {wwnInput,editWWN}'
  ].join('\n'))();
  const port={wwn:'50:00:00:00:00:00:00:01',wwnInferred:true,zone:'Z1',ip:''};
  const input=()=>wwnInput(port,'data-lwwn="a"');
  assert.match(input(),/由 Alias 推定/);
  assert.doesNotMatch(input(),/readonly/);
  const el={value:'ab',classList:{toggle(_,bad){this.bad=bad}}};
  editWWN(port,el);
  assert.ok(el.classList.bad);
  assert.match(input(),/mono bad/);
  el.value='21:00:00:00:00:00:00:0A';
  editWWN(port,el);
  assert.equal(el.classList.bad,false);
  assert.equal(el.title,el.value);
  assert.deepEqual(port,{wwn:el.value,zone:'Z1',ip:''});
  el.value='';
  editWWN(port,el);
  assert.equal(port.wwn,'');
  assert.equal(el.classList.bad,false);
});

test('FC 拖拉以畫布座標選取最近的設備，縮小後保留可觸控範圍',()=>{
 const {cableDragTarget}=importer();
 const nodes=[{x:20,y:0},{x:100,y:0}];
 assert.equal(cableDragTarget(nodes,{x:55,y:0},1),null);
 assert.equal(cableDragTarget(nodes,{x:55,y:0},.25),nodes[0]);
 assert.equal(cableDragTarget(nodes,{x:66,y:0},.25),nodes[1]);
 assert.equal(cableDragTarget(nodes,{x:100,y:70},2),null);
 assert.equal(cableDragTarget(nodes,{x:130,y:-25},2),nodes[1]);
});

test('FC 拖拉只變更選定端，保留另一端及線路設定，可選擇是否遷移原 WWN',()=>{
 for(const side of ['a','b'])for(const migrate of [false,true]){
  const {S,D,addNode,addLink,fcDragEnds,applyFCMove}=importer();
  S.mode='draw';
  const [a,b,n]=['server','storage','sansw'].map(t=>addNode(t,0,0));
  const line=addLink(a.id,b.id),src=(side==='a'?a:b).ifs.find(i=>i.n===line[side+'i']);
  const dest=n.ifs.find(i=>i.wwn!=null);
  const wwn='50:00:00:00:00:00:00:01';
  Object.assign(line,{route:'arc1',label:'A',speed:'16G',fcNote:'P1'});
  src.wwn=wwn;
  const before=structuredClone(D());
  const change=fcDragEnds(line,side,n.id,dest.n,migrate?wwn:null);
  assert.deepEqual(D(),before);
  assert.equal(applyFCMove(line,change),'');
  assert.deepEqual(line,{...before.links[0],[side]:n.id,[side+'i']:dest.n});
  assert.equal(src.wwn,migrate?'':wwn);
  assert.equal(dest.wwn,migrate?wwn:'');
 }
});

test('FC 移動先核對兩端，保留原介面、線路與另一條 HA 線',()=>{
  const {D,S,addNode,addLink,applyFCMove,canMoveFC}=importer();
  S.mode='draw';
  const [a,b,c,d]=['server','storage','server','storage'].map(t=>addNode(t,0,0));
  const line=addLink(a.id,b.id),other=addLink(a.id,d.id);
  Object.assign(line,{label:'A',speed:'16G',route:'arc1',fcNote:'Lab',aiX:10,biY:20,twin:other.id});
  other.twin=line.id;
  const target={a:{id:c.id,port:null},b:{id:d.id,port:other.bi}};
  assert.ok(canMoveFC(line));
  assert.ok(!canMoveFC({...line,media:'fiber'}));
  assert.ok(!canMoveFC({...line,kind:'dash',hdsAccess:'host'}));
  const before=structuredClone(D());
  assert.match(applyFCMove(line,target),/占用/);
  assert.match(applyFCMove(line,{...target,b:target.a}),/不同/);
  assert.deepEqual(D(),before);
  const free=d.ifs.find(i=>i.wwn!=null&&i.n!==other.bi);
  target.b.port=free.n;
  assert.equal(applyFCMove(line,target),'');
  const [old,paired]=before.links;
  delete old.aiX;delete old.biY;
  assert.deepEqual(line,{...old,a:c.id,ai:'FC0',b:d.id,bi:free.n,twin:null});
  assert.deepEqual(other,{...paired,twin:null});
  assert.deepEqual([a.ifs,b.ifs],before.nodes.slice(0,2).map(n=>n.ifs));
  assert.equal(c.ifs.find(i=>i.n==='FC0').wwn,'');
  assert.equal(D().links.length,2);
});

test('FC 單端遷移時只移轉 WWN，原埠和目標埠保留自己的 Zone 與註記',()=>{
  const {S,addNode,addLink,applyFCMove}=importer();
  S.mode='draw';
  const [sw,host]=['sansw','storage'].map(t=>addNode(t,0,0));
  const line=addLink(sw.id,host.id),wwn='50:00:00:00:00:00:00:01';
  const src=sw.ifs.find(i=>i.n===line.ai),dest=sw.ifs.find(i=>i.n!==line.ai&&i.wwn!=null);
  Object.assign(src,{wwn,wwnInferred:true,zone:'Source',note:'SFP'});
  Object.assign(dest,{wwn:'',zone:'Destination',note:'spare'});
  const [before,after,ports]=structuredClone([src,dest,host.ifs]);
  const ends={a:{id:sw.id,port:dest.n,lockedWWN:wwn},b:{id:host.id,port:null}};
  assert.equal(applyFCMove(line,ends,()=>assert.fail('空埠不應要求覆蓋')),'');
  delete before.wwnInferred;
  assert.deepEqual(sw.ifs.find(i=>i.n===before.n),{...before,wwn:''});
  assert.deepEqual(sw.ifs.find(i=>i.n===after.n),{...after,wwn,wwnInferred:true});
  assert.deepEqual(host.ifs.slice(0,ports.length),ports);
  assert.equal(line.ai,after.n);
});

test('FC 兩端遷移時覆蓋前先核對，取消不改接也不建立新埠',()=>{
  const {S,D,addNode,addLink,applyFCMove}=importer();
  S.mode='draw';
  const [a,b,c,d]=['server','storage','server','storage'].map(t=>addNode(t,0,0));
  const l=addLink(a.id,b.id),src=a.ifs.find(i=>i.n===l.ai),other=b.ifs.find(i=>i.n===l.bi);
  src.wwn='21:00:00:00:00:00:00:01';other.wwn='50:00:00:00:00:00:00:02';
  const dest=d.ifs[0];
  dest.wwn='50:00:00:00:00:00:00:03';
  const ends={a:{id:c.id,port:null,lockedWWN:src.wwn},b:{id:d.id,port:dest.n,lockedWWN:other.wwn}};
  const before=structuredClone(D());
  assert.match(applyFCMove(l,ends,msg=>{
    assert.ok(msg.includes(dest.wwn)&&msg.includes(other.wwn));
    return false;
  }),/取消/);
  assert.deepEqual(D(),before);
  let calls=0;
  assert.equal(applyFCMove(l,ends,()=>{calls++;return true}),'');
  assert.equal(calls,1);
  assert.equal(c.ifs.find(i=>i.n===l.ai).wwn,ends.a.lockedWWN);
  assert.equal(dest.wwn,ends.b.lockedWWN);
  assert.equal(src.wwn,'');
  assert.equal(other.wwn,'');
  validate(capture(D()));
});

test('FC 選擇遷移後若原 WWN 變更或介面被其他線使用，不移動也不清空',()=>{
  const {S,D,addNode,addLink,applyFCMove}=importer();
  S.mode='draw';
  const [a,b,c]=['server','storage','storage'].map(t=>addNode(t,0,0));
  const l=addLink(a.id,b.id),src=a.ifs.find(i=>i.n===l.ai);
  src.wwn='21:00:00:00:00:00:00:01';
  const ends={a:{id:a.id,port:null,lockedWWN:'21:00:00:00:00:00:00:02'},b:{id:b.id,port:l.bi}};
  assert.match(applyFCMove(l,ends),/已變更/);
  ends.a.lockedWWN=src.wwn;
  addLink(a.id,c.id,'eth',{ai:l.ai});
  const before=structuredClone(D());
  assert.match(applyFCMove(l,ends),/其他連線/);
  assert.deepEqual(D(),before);
});

test('單端移動不替未指定的另一端指派介面，非繪圖模式拒絕修改',()=>{
  const {S,addNode,addLink,applyFCMove}=importer();
  const [a,b,c]=['server','storage','server'].map(t=>addNode(t,0,0));
  const l=addLink(a.id,b.id);
  Object.assign(l,{media:'fc',ai:'',biX:8});
  const ends={a:{id:a.id,port:''},b:{id:c.id,port:null}};
  S.mode='disc';
  assert.ok(applyFCMove(l,ends));
  assert.equal(l.b,b.id);
  S.mode='draw';
  assert.equal(applyFCMove(l,ends),'');
  assert.deepEqual([l.a,l.ai,l.b,l.bi],[a.id,'',c.id,'FC0']);
  assert.ok(!('biX' in l));
});

test('link choices place VLAN and Zone after the address and preserve bond information',()=>{
  const {linkInterfaceLabel}=importer();
  const pa={type:'pa',ifs:[]};
  const sub={n:'ethernet1/3.20',ip:'192.0.2.1/24',vlan:'VLAN 20 · dmz'};
  assert.equal(linkInterfaceLabel(pa,sub),'ethernet1/3.20  192.0.2.1/24 · VLAN 20 · dmz');
  assert.equal(linkInterfaceLabel(pa,{n:'tunnel.1',ip:'',vlan:'VPN'}),'tunnel.1 · VPN');
  assert.equal(linkInterfaceLabel(pa,{n:'port1',ip:'',vlan:''}),'port1');
  assert.equal(linkInterfaceLabel({type:'sansw',ifs:[]},{n:'fc1',wwn:'21:00:00:00:00:00:00:01',zone:'Lab'}),'fc1  21:00:00:00:00:00:00:01 · Lab');
  const cp={type:'cp',ifs:[{n:'bond1',members:['eth1']}]};
  assert.equal(linkInterfaceLabel(cp,{n:'eth1',vlan:'LAN'}),'eth1 · LACP bond1 · LAN');
  assert.equal(linkInterfaceLabel(cp,{...sub,n:'bond1.20'}),'bond1.20  192.0.2.1/24 · VLAN 20 · dmz');
  assert.equal(linkInterfaceLabel(cp,{n:'bond1.20',vlan:'LAN'}),'bond1.20 · VLAN 20 · LAN');
});

test('FC 改接預覽區分原接點、換埠、換設備、遷移與覆蓋，預覽不修改 WWN',()=>{
 const {fcEndView}=importer();
 const source={wwn:'10:00:00:00:00:00:00:01',busy:false};
 const from={id:'a',ifs:[{n:'fc1',wwn:source.wwn},{n:'fc2',wwn:''}]};
 const to={id:'c',ifs:[{n:'fc3',wwn:'10:00:00:00:00:00:00:02'}]};
 const view=(n,port,move=false)=>fcEndView(from,'fc1',source,n,{port,lockedWWN:move?source.wwn:null});
 assert.equal(view(from,'fc1',true).status,'維持原接點');
 assert.equal(view(from,'fc2').status,'更換介面');
 assert.equal(view(to,'fc3').status,'改接設備');
 assert.equal(view(to,'fc3').after,to.ifs[0].wwn);
 assert.equal(view(from,'fc2',true).state,'migrating');
 assert.equal(view(to,'fc3',true).state,'conflict');
 assert.equal(view(to,'fc3',true).after,source.wwn);
 assert.match(view(to,'fc3',true).hint,/10:00:00:00:00:00:00:02/);
 assert.equal(from.ifs[0].wwn,source.wwn);
 assert.equal(from.ifs[1].wwn,'');
});

test('匯入時只為有 IP 的設備補一次 L2，保留自訂 TAG，略過 WWN、空白與未指定位址',()=>{
 const {tagImportedIP}=importer();
 const n={tags:['Storage','Lab'],ifs:[{ip:''},{ip:'DHCP'},{ip:'0.0.0.0/0'},{ip:'::/0'},
  {wwn:'50:00:00:00:00:00:00:02'},{ip:'10:00:00:00:00:00:00:03'}]};
 assert.equal(tagImportedIP(n),false);
 assert.deepEqual(n.tags,['Storage','Lab']);
 n.ifs.push({ip:'192.0.2.2/24'},{ip:'192.0.2.3'});
 assert.equal(tagImportedIP(n),true);assert.equal(tagImportedIP(n),false);
 assert.deepEqual(n.tags,['Storage','Lab','L2']);
 const v6={ifs:[{ip:'2001:db8::123/64'}]};
 tagImportedIP(v6);assert.deepEqual(v6.tags,['L2']);
});

test('new device tags preserve custom tags without duplicates',()=>{
  const {addNode,insertNode}=importer();
  const defaults=[
    ['sw','L2'],['l3','L3'],['sansw','SAN-SW'],['storage','Storage'],['nas','Storage'],['server','Ser'],['vm','VM'],['router','Router'],['lb','LB'],['ap','AP'],['users','User'],['laptop','Mobile'],['mobile','Mobile'],
    ['cp','FW'],['pa','FW'],['fg','FW'],['fw','FW'],['mho','FW'],['sms','FW'],
    ['internet','Internet'],['wan','Internet'],['cloud','Internet']
  ];
  for(const [type,tag] of defaults){
    const n=addNode(type,0,0,{name:'Example',model:''});
    assert.deepEqual(n.tags,[tag]);
    const copy=insertNode({...n,tags:['Lab',tag]});
    assert.deepEqual(copy.tags,['Lab',tag]);
    assert.deepEqual(insertNode({...n,tags:['Lab']}).tags,['Lab',tag]);
  }
  assert.equal(addNode('mgmt',0,0,{model:'',name:'mgmt'}).tags,undefined);
});

test('VM主機有獨立類型、VM 標籤與 eth0，支援快速連線、共享及保留移除標籤的選擇',()=>{
  const {D,addDrawingNode,runCommand,nextIfName,normalize}=importer();
  const vm=addDrawingNode('vm',0,0);
  assert.deepEqual([vm.type,vm.name,vm.model,vm.tags],['vm','VM1','vm',['VM']]);
  assert.deepEqual(vm.ifs,[{n:'eth0',ip:'',vlan:''}]);
  assert.equal(nextIfName(vm),'eth1');
  assert.ok(runCommand('VM2 - SW1; Web01:vm'));
  const next=D().nodes.find(n=>n.name==='VM2');
  assert.equal(next.type,'vm');
  assert.deepEqual(next.tags,['VM']);
  const link=D().links.find(l=>l.a===next.id);
  assert.equal(link.ai,'eth0');
  assert.equal(D().nodes.find(n=>n.name==='Web01').type,'vm');
  validate(capture(D()));
  vm.tags=['Lab'];
  const doc=normalize(JSON.parse(JSON.stringify(D())));
  const copy=doc.nodes.find(n=>n.id===vm.id);
  assert.deepEqual([copy.type,copy.tags],['vm',['Lab']]);
});

test('自訂型號只改名稱，保留接線與介面設定，隨圖面儲存且不會變成範本',()=>{
  const {D,runCommand,normalize,setCustomModel,customModelName,modelBy,modelsOf,mkIfs}=importer();
  assert.ok(runCommand('R1:isr4331 - SW1'));
  const router=D().nodes.find(n=>n.name==='R1');
  assert.equal(modelBy(router.type,router.model).n,'Cisco ISR 4331');
  router.ifs[0].ip='203.0.113.6/30';
  const before=structuredClone(router.ifs),links=structuredClone(D().links),presets=modelsOf(router.type);
  assert.equal(links.length,1);
  const name='分公司 8200/A & "B"';
  setCustomModel(router,'  '+name+'  ');
  assert.equal(customModelName(router.model),name);
  assert.deepEqual(modelsOf(router.type),presets);
  validate(capture(D()));
  const doc=normalize(JSON.parse(JSON.stringify(D()))),copy=doc.nodes.find(n=>n.id===router.id);
  assert.equal(modelBy(copy.type,copy.model).n,name);
  assert.deepEqual(copy.ifs,before);
  assert.deepEqual(doc.links,links);
  setCustomModel(copy,'rt4');
  assert.equal(modelBy(copy.type,copy.model).n,'rt4');
  assert.deepEqual(mkIfs(copy.type,copy.model),[]);
  assert.equal(mkIfs(copy.type,'rt4').length,4);
  setCustomModel(copy,'  ');
  assert.equal(copy.model,'');
  assert.equal(modelBy(copy.type,copy.model),undefined);
  assert.deepEqual(copy.ifs,before);
});

test('Storage defaults start at Fc0 and new ports avoid duplicates after reordering',()=>{
  const {addNode,nextIfName}=importer();
  const disk=addNode('storage',0,0,{name:'Disk'});
  assert.deepEqual(disk.ifs.map(i=>i.n),['Fc0','Fc1']);
  assert.ok(disk.ifs.every(i=>i.wwn===''));
  disk.ifs.reverse();
  assert.equal(nextIfName(disk),'Fc2');
  disk.ifs=[];
  assert.equal(nextIfName(disk),'Fc0');
  assert.deepEqual(addNode('nas',0,0,{name:'NAS'}).ifs.map(i=>i.n),['eth0','eth1']);
});

test('new Servers start with only eth0 and add eth1 on demand',()=>{
  const {D,addNode,addLink,runCommand,nextIfName}=importer();
  const server=addNode('server',0,0,{name:'SRV1'});
  assert.ok(runCommand('SRV2'));
  for(const n of [server,D().nodes.find(n=>n.name==='SRV2')]){
    assert.deepEqual(n.ifs.map(i=>i.n),['eth0']);
    assert.equal(nextIfName(n),'eth1');
  }
  const sw=addNode('sw',0,0,{name:'SW1'});
  assert.equal(addLink(server.id,sw.id).ai,'eth0');
  assert.deepEqual(server.ifs.map(i=>i.n),['eth0']);
  assert.equal(addLink(sw.id,server.id).bi,'eth1');
  assert.deepEqual(server.ifs.map(i=>i.n),['eth0','eth1']);
});

test('Server and Storage use free WWN ports in both directions without consuming IP ports',()=>{
  const {addNode,addLink,ensureIf,nextWWNPort,nextIfName,linkMedia}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  const lan=addNode('sw',0,0,{name:'SW1'});
  const fc=ensureIf(srv,nextWWNPort(srv));
  assert.deepEqual(fc,{n:'FC0',ip:'',vlan:'',wwn:''});
  fc.wwn='21:00:00:00:00:00:00:01';
  srv.ifs.reverse();
  const l=addLink(disk.id,srv.id);
  assert.deepEqual([l.ai,l.bi,linkMedia(l)],['Fc0','FC0','fc']);
  assert.equal(nextIfName(srv),'eth1');
  const second=addLink(srv.id,disk.id);
  assert.deepEqual([second.ai,second.bi],['FC1','Fc1']);
  const third=addLink(srv.id,disk.id);
  assert.deepEqual([third.ai,third.bi],['FC2','Fc2']);
  assert.equal(srv.ifs.find(i=>i.n==='FC2').wwn,'');
  ensureIf(srv,'Fc3');
  assert.equal(addLink(srv.id,lan.id).ai,'eth0');
  assert.equal(addLink(lan.id,srv.id).bi,'eth1');
  assert.equal(addLink(srv.id,lan.id).ai,'eth2');
  assert.equal(fc.wwn,'21:00:00:00:00:00:00:01');
});

test('direct links default to Fc0 even after reordering, keeping occupied and explicitly selected ports',()=>{
  const {addNode,addLink,ensureIf}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  ensureIf(srv,'Fc2');
  ensureIf(srv,'Fc1');
  ensureIf(srv,'Fc0');
  disk.ifs.reverse();
  const first=addLink(srv.id,disk.id);
  assert.deepEqual([first.ai,first.bi],['Fc0','Fc0']);
  const second=addLink(disk.id,srv.id);
  assert.deepEqual([second.ai,second.bi],['Fc1','Fc1']);
  const srv2=addNode('server',0,0,{name:'SRV2'}),disk2=addNode('storage',0,0,{name:'Storage2'});
  const custom=addLink(srv2.id,disk2.id,'eth',{bi:'Fc1'});
  assert.deepEqual([custom.ai,custom.bi],['FC0','Fc1']);
});

test('switching an old direct cable to WWN preserves its IP ports and existing WWNs',()=>{
  const {addNode,addLink,ensureIf,assignStoragePorts,storagePortMismatch,linkMedia}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  srv.ifs[0].ip='192.0.2.1/24';
  ensureIf(srv,'eth1').ip='192.0.2.2/24';
  disk.ifs=[{n:'HBA-A',wwn:'50:00:00:00:00:00:00:01',ip:''}];
  const l=addLink(srv.id,disk.id,'eth',{unassigned:true});
  l.ai='eth0';l.bi='HBA-A';
  assert.ok(storagePortMismatch(l,srv,disk));
  assignStoragePorts(l,srv,disk);
  assert.deepEqual([l.ai,l.bi],['FC0','HBA-A']);
  assert.equal(srv.ifs[0].ip,'192.0.2.1/24');
  assert.equal(storagePortMismatch(l,srv,disk),false);
  assert.equal(srv.ifs.find(i=>i.n==='eth1').ip,'192.0.2.2/24');
  srv.ifs.find(i=>i.n==='FC0').n=l.ai='HBA-B';
  assert.equal(linkMedia(l),'fc');
  const next=addLink(srv.id,disk.id,'eth',{ai:'eth1'});
  assert.deepEqual([next.ai,next.bi],['FC0','Fc0']);
});

test('Server creates FC0 and FC1 before unrelated WWNs, preserving overrides and used ports',()=>{
  const {D,addNode,addLink,ensureIf}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  const other=addNode('storage',0,0,{name:'Storage2'});
  const custom=ensureIf(srv,'FC4');
  custom.wwn='21:00:00:00:00:00:00:04';
  const first=addLink(srv.id,disk.id);
  assert.equal(first.ai,'FC0');
  assert.equal(addLink(other.id,srv.id).bi,'FC1');
  assert.equal(addLink(srv.id,disk.id,'eth',{ai:'FC4'}).ai,'FC4');
  assert.equal(custom.wwn,'21:00:00:00:00:00:00:04');
  D().links=D().links.filter(l=>l.id!==first.id);
  assert.equal(addLink(other.id,srv.id).bi,'FC0');
  assert.equal(srv.ifs.filter(i=>i.n==='FC0').length,1);
  const legacy=addNode('server',0,0,{name:'SRV2'});
  legacy.ifs.push({n:'fc0',ip:'192.0.2.8/24',vlan:''});
  assert.equal(addLink(legacy.id,disk.id,'eth',{ai:'FC4'}).ai,'FC4');
  assert.equal(addLink(disk.id,legacy.id).bi,'FC1');
  assert.equal(legacy.ifs.find(i=>i.n==='fc0').ip,'192.0.2.8/24');
});

test('quick entry supports a second direct Server–Storage link and keeps LAN deduplication',()=>{
  const {D,runCommand}=importer();
  assert.ok(runCommand('SRV1 - Storage1; Storage1 - SRV1'));
  assert.deepEqual(D().links.map(l=>[l.ai,l.bi]),[['FC0','Fc0'],['Fc1','FC1']]);
  assert.ok(runCommand('SRV1 - SW1; SRV1 - SW1'));
  assert.equal(D().links.length,3);
  assert.equal(D().links[2].ai,'eth0');
  assert.ok(runCommand('SRV2 - Storage2; SRV2 - Storage2'));
  assert.deepEqual(D().links.slice(3).map(l=>l.ai),['FC0','FC1']);
});

test('new direct cables create FC0, including empty devices and old Storage models',()=>{
  const {addNode,addLink,linkMedia}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  const l=addLink(srv.id,disk.id);
  assert.deepEqual([l.ai,l.bi,linkMedia(l)],['FC0','Fc0','fc']);
  assert.deepEqual(srv.ifs.map(i=>i.n),['eth0','FC0']);
  const blank=addNode('server',0,0,{name:'SRV2',model:''});
  const old=addNode('storage',0,0,{name:'Storage2'});
  old.ifs=[{n:'eth0',ip:'192.0.2.3/24'}];
  const reverse=addLink(old.id,blank.id);
  assert.deepEqual([reverse.ai,reverse.bi],['Fc0','FC0']);
  assert.equal(old.ifs[0].ip,'192.0.2.3/24');
  assert.equal(blank.ifs[0].wwn,'');
});

test('SAN import prefers manually added Server WWN ports over empty IP interfaces',()=>{
  const {addNode,ensureIf,parseSanLog,sanBatch,load,D}=importer();
  const srv=addNode('server',0,0,{name:'Server01'});
  const fc=ensureIf(srv,'Fc0');
  const {switches}=sanBatch([parseSanLog(sample)]);
  load(switches,true);
  assert.equal(D().links.find(l=>l.b===srv.id).bi,'Fc0');
  assert.equal(fc.wwn,'21:00:00:00:00:00:00:01');
  assert.equal(srv.ifs[0].wwn,undefined);
});

test('SAN import keeps the Ethernet port on a pre-existing Server and binds WWN to Fc0',()=>{
  for(const ip of ['','192.0.2.5/24']){
    const {addNode,parseSanLog,sanBatch,load,D}=importer();
    const srv=addNode('server',0,0,{name:'Server01'});
    srv.ifs[0].ip=ip;
    const {switches}=sanBatch([parseSanLog(sample)]);
    load(switches,true);
    load(switches,true);
    assert.equal(D().nodes.length,4);
    assert.equal(D().links.find(l=>l.b===srv.id).bi,'Fc0');
    assert.deepEqual(srv.ifs.map(i=>i.n),['eth0','Fc0']);
    assert.equal(srv.ifs[0].ip,ip);
    assert.equal(srv.ifs[0].wwn,undefined);
    assert.equal(srv.ifs[1].wwn,'21:00:00:00:00:00:00:01');
  }
});

test('opening legacy SAN drawings migrates only the WWN endpoint and keeps both link directions intact',()=>{
  const {parseSanLog,sanBatch,load,D,normalize}=importer();
  const {switches}=sanBatch([parseSanLog(sample)]);
  load(switches,true);
  for(const reversed of [false,true]){
    const doc=structuredClone(D()),server=doc.nodes[2],link=doc.links[1];
    const port=server.ifs[0];
    port.n=link.bi='eth0';
    link.biX=42;link.biY=11;
    if(reversed){
      [link.a,link.b,link.ai,link.bi]=[link.b,link.a,link.bi,link.ai];
      server.ifs.push({n:'FC0',ip:'',wwn:''});
    }
    const expected=reversed?'Fc1':'Fc0';
    normalize(doc);normalize(doc);
    assert.equal(port.n,expected);
    assert.equal(reversed?link.ai:link.bi,expected);
    assert.equal(reversed?link.bi:link.ai,'fc0');
    assert.equal(port.wwn,'21:00:00:00:00:00:00:01');
    assert.equal(link.biX,42);
    assert.equal(doc.links.length,3);
    validate(capture(doc));
  }
  for(const iface of [{n:'eth0',ip:'192.0.2.6/24'},{n:'eth0',ip:''},{n:'HBA-A',ip:'',wwn:'21:00:00:00:00:00:00:01'}]){
    const doc=structuredClone(D());
    doc.nodes[2].ifs=[{...iface}];doc.links[1].bi=iface.n;
    normalize(doc);
    assert.deepEqual(doc.nodes[2].ifs,[iface]);
    assert.equal(doc.links[1].bi,iface.n);
  }
  D().nodes[2].ifs[0].n=D().links[1].bi='eth0';
  load(switches,true);
  assert.equal(D().nodes[2].ifs[0].n,'Fc0');
  assert.equal(D().links[1].bi,'Fc0');
  assert.equal(D().links.length,3);
});

test('SAN import reuses available Storage interfaces including legacy eth0',()=>{
  for(const port of ['Fc0','eth0']){
    const {addNode,parseSanLog,sanBatch,load,D}=importer();
    const disk=addNode('storage',0,0,{name:'Disk01'});
    if(port==='eth0')disk.ifs=[{n:port,ip:'',vlan:''}];
    const {switches}=sanBatch([parseSanLog(sample)]);
    load(switches,true);
    load(switches,true);
    assert.equal(D().nodes.length,4);
    assert.equal(D().links.find(l=>l.b===disk.id).bi,port);
    assert.equal(disk.ifs[0].wwn,'50:00:00:00:00:00:00:02');
  }
});

test('each online F-Port creates one FC peer with a WWN and survives refresh',()=>{
  const {parseSanLog,sanBatch,load,D,S}=importer();
  const {switches}=sanBatch([parseSanLog(sample)]);
  load(switches,true);
  const [a,b,server,disk]=D().nodes;
  assert.deepEqual(S.highlighted,D().nodes.map(n=>n.id));
  assert.deepEqual(D().nodes.map(n=>n.type),['sansw','sansw','server','storage']);
  assert.deepEqual([server.name,disk.name],['Server01','Disk01']);
  assert.deepEqual([a.tags,b.tags,server.tags,disk.tags],[['SAN-SW'],['SAN-SW'],['Ser'],['Storage']]);
  delete a.tags;
  server.tags=['Lab'];
  assert.equal(D().links.length,3);
  assert.deepEqual(D().links.slice(1).map(l=>[l.a,l.ai,l.b,l.bi,l.media,l.speed]),[
    [a.id,'fc0',server.id,'Fc0','fc','16G'],[b.id,'fc1',disk.id,'Fc0','fc','16G']
  ]);
  assert.deepEqual(server.ifs,[{n:'Fc0',ip:'',wwn:'21:00:00:00:00:00:00:01'}]);
  assert.deepEqual(disk.ifs,[{n:'Fc0',ip:'',wwn:'50:00:00:00:00:00:00:02'}]);
  assert.ok(server.x<a.x&&disk.x>b.x);
  disk.x=1700;disk.name='Custom';
  S.doc=JSON.parse(JSON.stringify(D()));
  load(switches,true);
  assert.deepEqual(S.highlighted,[]);
  assert.equal(D().nodes.length,4);
  assert.equal(D().links.length,3);
  assert.deepEqual(D().nodes[3],disk);
  assert.deepEqual(D().nodes[2].tags,['Lab']);
  assert.equal(D().nodes[0].tags,undefined);
  validate(capture(D()));
});

test('SAN WWN migration uses the port name and shared configuration of the drawing being opened',()=>{
  const {parseSanLog,sanBatch,load,normalizeSan,D}=importer();
  const text=sample.replace('FC  F-Port  21:00:00:00:00:00:00:01','FC  F-Port  1 N Port + 1 NPIV public  Server01');
  const {switches}=sanBatch([parseSanLog(text)]);
  load(switches);
  const [a,b]=JSON.parse(JSON.stringify(D().nodes));
  b.san.cfg=a.san.cfg;delete a.san.cfg;delete D().nodes[0].san.cfg;
  for(const i of a.ifs){delete i.wwn;delete i.wwnInferred}
  a.ifs.reverse();
  normalizeSan(a,[a,b]);
  const port=name=>a.ifs.find(i=>i.n===name);
  assert.equal(port('fc0').wwn,'21:00:00:00:00:00:00:01');
  assert.equal(port('fc0').wwnInferred,true);
  assert.equal(port('fc1').wwn,b.san.wwn);
  assert.equal(port('fc2').wwn,'');
  assert.ok(a.ifs.every(i=>!i.ip));
});

test('reimport updates remote WWNs, clears offline values and keeps manual edits',()=>{
  const {parseSanLog,sanBatch,load,D}=importer();
  const [a]=sanBatch([parseSanLog(sample)]).switches;
  load([a]);
  const n=D().nodes[0];
  n.ifs[1].wwn='20:00:00:00:00:00:00:01';
  const updated=structuredClone(a);
  updated.ports[0].wwn='21:00:00:00:00:00:00:ff';
  load([updated]);
  assert.equal(n.ifs[0].wwn,updated.ports[0].wwn);
  const offline=structuredClone(updated);
  offline.ports[0].state='Offline';
  load([offline]);
  assert.equal(n.ifs[0].wwn,'');
  assert.equal(n.ifs[1].wwn,'20:00:00:00:00:00:00:01');
});

test('classification, duplicate aliases, offline ports and occupied cables',()=>{
  const {parseSanLog,sanBatch,sanEndpointType,sanEndpoints,load,D}=importer();
  assert.equal(sanEndpointType('Lab_G900_1A'),'storage');
  assert.equal(sanEndpointType('Lab_ESXi_HBA1'),'server');
  const [a]=sanBatch([parseSanLog(sample)]).switches;
  const first=a.ports[0];
  a.ports.push({...first,port:'3'},{...first,port:'4',state:'Offline'});
  assert.equal(sanEndpoints(a).length,2);
  load([a],true);
  assert.equal(D().nodes.length,3);
  assert.deepEqual(D().links.map(l=>l.ai),['fc0','fc3']);
  const original=D().nodes[1].ifs[0].wwn;
  first.wwn='50:00:00:00:00:00:00:02';
  load([a],true);
  assert.equal(D().links.length,2);
  assert.equal(D().nodes[1].ifs[0].wwn,original);
});

test('NPIV uses a single unambiguous alias WWN and flags uncertainty',()=>{
  const {parseSanLog,sanBatch,sanEndpoints,load,D}=importer();
  const text=sample.replace('21:00:00:00:00:00:00:01','1 N Port + 2 NPIV public  Server01');
  const [a]=sanBatch([parseSanLog(text)]).switches;
  load([a],true);
  assert.equal(D().nodes.length,2);
  assert.equal(D().nodes[1].ifs[0].wwnInferred,true);
  a.cfg.aliases[0].members.push('21:00:00:00:00:00:00:03');
  assert.equal(sanEndpoints(a)[0].wwn,'');
  delete a.cfg;
  delete a.ports[0].label;
  assert.equal(sanEndpoints(a)[0].unknown,true);
});

test('SAN IP and WWN actions keep separate numbering, display scopes and types after reload',()=>{
  const {addNode,appendInterface,normalize,D,S,shownIfs}=importer();
  const sw=addNode('sansw',0,0,{name:'SAN-A'});
  const ip=appendInterface(sw,false),fc=appendInterface(sw,true),blank=appendInterface(sw,false);
  assert.deepEqual([ip.n,fc.n,blank.n],['eth0','fc1/25','eth1']);
  assert.equal(ip.wwn,undefined);
  assert.equal(fc.wwn,'');
  ip.n='mgmt';ip.ip='192.0.2.1/24';fc.wwn='21:00:00:00:00:00:00:02';
  sw.ifs.reverse();
  assert.equal(appendInterface(sw,true).n,'fc1/26');
  const reopened=normalize(JSON.parse(JSON.stringify(D()))).nodes[0];
  assert.deepEqual(reopened.ifs.find(i=>i.n==='eth1'),blank);
  assert.deepEqual(reopened.ifs.find(i=>i.n==='mgmt'),ip);
  S.ifScope='ip';
  assert.deepEqual(shownIfs(reopened,new Set()).map(i=>i.n),['mgmt']);
  S.ifScope='wwn';
  assert.deepEqual(shownIfs(reopened,new Set()).map(i=>i.wwn),[fc.wwn]);
});

test('SAN additions survive Brocade refresh alongside imported FCIP and FC rows',()=>{
  const {D,parseSanLog,sanBatch,load,appendInterface}=importer();
  const {switches}=sanBatch([parseSanLog(sample+'\nge0 cu 1G Online FCIP Copper\nSAN-B:admin> portshow ipif ge0\n ge0.dp0 192.0.2.10 / 24 AUTO 103 U R M I')]);
  load(switches);
  const sw=D().nodes[1],ip=appendInterface(sw,false),fc=appendInterface(sw,true);
  assert.equal(ip.n,'eth0');
  assert.match(fc.n,/^fc\d+$/);
  ip.ip='192.0.2.111/24';fc.wwn='21:00:00:00:00:00:00:03';
  load(switches);
  assert.equal(sw.ifs.find(i=>i.n==='ge0').ip,'192.0.2.10/24');
  assert.equal(sw.ifs.find(i=>i.n==='ge0').sanIp,undefined);
  assert.deepEqual(sw.ifs.find(i=>i.n==='eth0'),ip);
  assert.equal(ip.wwn,undefined);
  assert.equal(sw.ifs.find(i=>i.n===fc.n).wwn,fc.wwn);
});

test('SAN connections to servers skip manual IP ports even when listed first',()=>{
  const {addNode,appendInterface,addLink}=importer();
  const sw=addNode('sansw',0,0,{name:'SAN-A',model:''});
  const ip=appendInterface(sw,false),fc=appendInterface(sw,true);
  const server=addNode('server',0,0,{name:'Server'});
  const lan=addNode('sw',0,0,{name:'LAN'});
  assert.equal(addLink(sw.id,server.id).ai,fc.n);
  assert.equal(addLink(lan.id,sw.id).bi,ip.n);
});

test('manual SAN ports use Zone alone and type changes keep Ethernet values separate',()=>{
  const {emptyInterface,ensureIf,switchSanFields,normalizeSan}=importer();
  const n={type:'sansw',ifs:[emptyInterface('sansw','fc1/1')]};
  const extra=ensureIf(n,'fc1/2');
  assert.equal(extra.zone,'');
  assert.equal(extra.wwn,'');
  extra.wwn='21:00:00:00:00:00:00:02';
  assert.ok(n.ifs.every(i=>!('vlan' in i)));
  extra.zone='Manual_A';
  switchSanFields(n,'sw');n.type='sw';
  assert.equal(extra.vlan,'');
  assert.equal(extra.wwn,undefined);
  extra.vlan='VLAN 10';
  switchSanFields(n,'sansw');n.type='sansw';
  assert.equal(extra.zone,'Manual_A');
  assert.equal(extra.wwn,'21:00:00:00:00:00:00:02');
  assert.ok(!('vlan' in extra));
  const legacy={ifs:[{n:'fc0',vlan:'Storage_A'},{n:'ge0',vlan:'123'}],san:{ports:[{port:'ge0',vlan:'123'}]}};
  normalizeSan(legacy);
  assert.deepEqual(legacy.ifs.map(i=>i.zone),['Storage_A','']);
  assert.ok([...legacy.ifs,...legacy.san.ports].every(i=>!('vlan' in i)));
});

test('SAN interface column follows effective membership across shared configs and port order',()=>{
  const {parseSanLog,sanBatch,load,D,sanInterfaceZones}=importer();
  const {switches}=sanBatch([parseSanLog(sample)]);
  load(switches);
  const [a,b]=D().nodes;
  assert.equal(sanInterfaceZones(a).get('fc2').zones.length,0);
  b.ifs.reverse();
  const {zones,index}=sanInterfaceZones(b).get('fc1');
  assert.equal(index,1);
  assert.deepEqual(zones.map(z=>z.name),['Server01_Disk01']);
  b.ifs[0].zone='Manual_B';
  load(switches);
  assert.equal(b.ifs.find(i=>i.n==='fc2').zone,'Manual_B');
  assert.ok(D().nodes.every(n=>n.ifs.every(i=>'zone' in i&&!('vlan' in i))));
});

test('management IP uses the SWITCH block, follows the switch WWN and stays separate from FCIP',()=>{
  const {parseSanLog,sanBatch,load,D,shownIfs,S}=importer();
  const fabric=`SAN-B:admin> fabricshow
Switch ID   Worldwide Name          Enet IP Addr    FC IP Addr      Name
  2: fffc02 10:00:00:00:00:00:00:02 192.0.2.2 198.51.100.2 "SAN-B"
  1: fffc01 10:00:00:00:00:00:00:01 192.0.2.1 198.51.100.1 >"SAN-A"`;
  const local=`SAN-A:admin> supportshow
ipaddrshow        :
CP0
Ethernet IP Address: 192.0.2.90
Ethernet Subnet mask: 255.255.0.0
SWITCH
Ethernet IP Address: 192.0.2.10
Ethernet Subnet mask: 255.255.255.128
Gateway IP Address: 192.0.2.126
CP1
Ethernet IP Address: 192.0.2.91
Ethernet Subnet mask: 255.255.0.0`;
  const ports=sample+'\nge0 cu 1G Online FCIP Copper\nSAN-B:admin> portshow ipif ge0\nge0.dp0 203.0.113.9 / 24';
  const {switches,msgs}=sanBatch([fabric,local,ports].map(parseSanLog));
  assert.deepEqual(msgs,[]);
  assert.deepEqual(switches.map(sw=>sw.mgmtIp),['192.0.2.10/25','192.0.2.2']);
  load(switches);
  const [a,b]=D().nodes;
  assert.equal(a.san.ports.length,3);
  assert.equal(a.ifs[0].n,'mgmt');
  assert.equal(a.ifs[0].ip,'192.0.2.10/25');
  assert.deepEqual(a.tags,['SAN-SW','L2']);
  assert.deepEqual(b.tags,['SAN-SW','L2']);
  assert.equal(a.ifs[0].wwn,undefined);
  assert.equal(b.ifs.find(i=>i.n==='ge0').ip,'203.0.113.9/24');
  assert.equal(b.ifs[0].ip,'192.0.2.2');
  S.ifScope='ip';
  assert.deepEqual(shownIfs(a,new Set()).map(i=>i.n),['mgmt']);
  S.ifScope='wwn';
  assert.ok(shownIfs(a,new Set()).every(i=>i.n!=='mgmt'));
  validate(capture(D()));
});

test('management IP refresh keeps manual edits, interface names, missing masks and partial imports',()=>{
  const {parseSanLog,sanBatch,load,D,S,normalize}=importer();
  const refresh=(ip,mask='')=>load(sanBatch([parseSanLog(sample),parseSanLog(
    `SAN-A:admin> ipaddrshow\nEthernet IP Address: ${ip}\nEthernet Subnet mask: ${mask}`)]).switches);
  refresh('192.0.2.5','255.255.255.0');
  S.doc=normalize(JSON.parse(JSON.stringify(D())));
  const a=D().nodes[0];
  refresh('192.0.2.5');
  assert.equal(a.ifs[0].ip,'192.0.2.5/24');
  refresh('192.0.2.6','255.255.255.0');
  assert.equal(a.ifs[0].ip,'192.0.2.6/24');
  load(sanBatch([parseSanLog(sample)]).switches);
  assert.equal(a.san.mgmtIp,'192.0.2.6/24');
  const port=a.ifs.find(i=>i.sanMgmt);
  port.n='oob';port.ip='203.0.113.8/26';port.note='Manual';
  refresh('192.0.2.7');
  assert.deepEqual(a.ifs.filter(i=>i.sanIp),[port]);
  assert.equal(a.san.mgmtIp,'192.0.2.7');
  assert.equal(a.ifs[0].ip,'203.0.113.8/26');
  assert.equal(a.ifs[0].wwn,undefined);
  assert.equal(D().links.length,1);
});

test('invalid and ambiguous management addresses do not create interfaces',()=>{
  const {parseSanLog,sanBatch,load,D}=importer();
  const ip=address=>'SAN-B:admin> ipaddrshow\nSWITCH\nEthernet IP Address: '+address+'\nGateway IP Address: 192.0.2.99';
  const fabric=address=>`fabricshow\n1: fffc01 10:00:00:00:00:00:00:01 ${address} 0.0.0.0 "SAN-A"`;
  const {switches,msgs}=sanBatch([sample,ip('0.0.0.0'),ip('192.0.2.999'),fabric('192.0.2.1'),fabric('192.0.2.2')].map(parseSanLog));
  assert.equal(msgs.length,1);
  load(switches);
  assert.ok(D().nodes.every(n=>!n.san.mgmtIp&&!n.ifs.some(i=>i.sanIp)));
});

test('supportshow keeps chassis, transceiver and remote HBA serials separate across switches',()=>{
  const {parseSanLog,sanBatch,load,D,sanEndpoints}=importer();
  const report=id=>`SAN-${id}:admin> supportshow
Non-VF
cfgshow --verbose       :
Defined configuration:
 cfg: Lab
 zone: Zone${id}
                 Server${id}
 alias: Server${id} 21:00:00:00:00:00:00:0${id}
Effective configuration:
 cfg: Lab
 zone: Zone${id}
                 21:00:00:00:00:00:00:0${id}
zoneshow --validate ,2      :
Effective configuration:
 cfg: Lab
 zone: Zone${id}
                 21:00:00:00:00:00:00:0${id}*
fdmishow        :
  21:00:00:00:00:00:00:0${id}
        Port Name: 21:00:00:00:00:00:00:0${id}
  HBA attributes:
    Serial Number: HBA-${id}
switchshow        :
switchName: SAN-${id}
switchWwn: 10:00:00:00:00:00:00:0${id}
zoning: ON (Lab)
 0 0 010000 id N16 Online FC F-Port 21:00:00:00:00:00:00:0${id}
 1 1 010100 id N16 No_Light FC
sfpshow -all -verbose      :
Port  0:
 Serial No: SFP-${id}
Port  1:
 Serial No: N/A
chassisshow        :
FAN  Unit: 1
 Factory Serial Num: FAN-${id}
CHASSIS/WWN  Unit: 1
 Factory Serial Num: ${id===1?'SW-1':'Not Available'}
 Serial Num: ALT-${id}
POWER SUPPLY Unit: 1
 Factory Serial Num: PSU-${id}
`;
  for(const files of [[report(1)+report(2)],[report(1),report(2)]]){
    const {switches,msgs}=sanBatch(files.map(parseSanLog));
    assert.deepEqual(msgs,[]);
    assert.deepEqual(switches.map(s=>s.sn),['SW-1','ALT-2']);
    for(const [i,s] of switches.entries()){
      assert.deepEqual(s.cfg.effective.map(z=>z.name),['Zone'+(i+1)]);
      assert.equal(s.cfg.effective[0].members.length,1);
      assert.equal(s.ports[0].sfpSn,'SFP-'+(i+1));
      assert.equal(s.ports[0].hbaSn,'HBA-'+(i+1));
      assert.equal(s.ports[1].sfpSn,undefined);
      assert.equal(sanEndpoints(s)[0].type,'server');
    }
    load(switches,true);
  }
  assert.deepEqual(D().nodes.filter(n=>n.type==='sansw').map(n=>n.sn),['SW-1','ALT-2']);
  assert.ok(D().nodes.filter(n=>n.type==='server').every(n=>!n.sn));
  validate(capture(D()));
});

test('separate chassisshow matches by switch name, preserves manual serials and ignores missing values',()=>{
  const {parseSanLog,sanBatch,load,D,S}=importer();
  const chassis=(host,sn)=>`${host}:admin> chassisshow\nCHASSIS/WWN Unit: 1\nFactory Serial Number: ${sn}`;
  const update=sn=>load(sanBatch([parseSanLog(chassis('SAN-B',sn)),parseSanLog(sample)]).switches);
  update('SN-B');
  S.doc=JSON.parse(JSON.stringify(D()));
  const [a,b]=D().nodes;
  assert.ok(!a.sn);
  assert.equal(b.sn,'SN-B');
  update('Not Available');
  assert.equal(b.sn,'SN-B');
  update('SN-B2');
  assert.equal(b.sn,'SN-B2');
  b.sn='manual';
  update('SN-B3');
  assert.equal(b.sn,'manual');
  assert.equal(b.san.sn,'SN-B3');
  const batch=sanBatch([parseSanLog(sample),parseSanLog(chassis('SAN-C','SN-C'))]);
  assert.equal(batch.msgs.length,1);
  assert.ok(batch.switches.every(s=>!s.sn));
  const parts=[parseSanLog(sample),parseSanLog(chassis('SAN-A','SN-A'))];
  assert.equal(sanBatch(parts).switches[0].sn,'SN-A');
  parts.push(parseSanLog('switchName: SAN-A\nswitchWwn: 10:00:00:00:00:00:00:03\n0 0 030000 id N16 No_Light FC'));
  assert.ok(sanBatch(parts).switches.every(s=>!s.sn));
});

test('one fabric, separate logs, inactive zones and reciprocal ports',()=>{
  const {parseSanLog,sanBatch,sanWires,sanLookup}=importer();
  const parts=sample.split(/(?=^SAN-[AB]:admin>)/m).reverse().map(parseSanLog);
  const {switches,msgs}=sanBatch(parts);
  assert.deepEqual(msgs,[]);
  const [b,a]=switches;
  assert.equal(a.cfg,b.cfg);
  assert.equal(a.cfg.defined.length,2);
  assert.equal(a.cfg.effective.length,1);
  assert.deepEqual(a.cfg.configs[0].members,['Server01_Disk01']);
  const lookup=sanLookup(a,switches);
  assert.deepEqual(lookup.ports.get(a.ports[0]).names,['Server01']);
  assert.equal(lookup.ports.get(a.ports[0]).zones.length,1);
  assert.equal(lookup.ports.get(a.ports[2]).zones.length,0);
  assert.equal(lookup.positions.get('1,2')[0].device,a);
  assert.equal(lookup.positions.get('50:00:00:00:00:00:00:02')[0].device,b);
  assert.equal(lookup.missing.length,0);
  assert.equal(sanLookup(a,[a]).missing[0].name,'Server01_Disk01');
  const [wire]=sanWires(switches);
  assert.equal(wire.grouped,false);
  assert.equal(wire.left[0].port,'0');
  assert.equal(wire.right[0].port,'1');
});

test('inline WWNs, port-based zoning and switchshow without cfgshow',()=>{
  const {parseSanLog,sanBatch,sanLookup}=importer();
  const text=sample
    .replace('alias: Disk01  50:00:00:00:00:00:00:02','alias: Disk01  H{50:00:00:00:00:00:00:02}')
    .replace(/(Effective configuration:[\s\S]*?)21:00:00:00:00:00:00:01/,(_,before)=>before+'1,2');
  const {switches}=sanBatch([parseSanLog(text)]);
  const [a]=switches;
  const lookup=sanLookup(a,switches);
  assert.equal(lookup.ports.get(a.ports[2]).zones.length,1);
  assert.equal(lookup.aliases.byName.get('Disk01')[0],'50:00:00:00:00:00:00:02');
  const portOnly=sanBatch([parseSanLog(sample.split('SAN-A:admin> cfgshow')[0])]).switches[0];
  assert.equal(portOnly.cfg,undefined);
  assert.equal(sanLookup(portOnly,[portOnly]).ports.size,3);
});

test('shared configuration survives JSON, repeat import and deletion of its first switch',()=>{
  const {parseSanLog,sanBatch,load,D,S,sanConfig,removeNode}=importer();
  const {switches}=sanBatch([parseSanLog(sample)]);
  load(switches);
  S.doc=JSON.parse(JSON.stringify(D()));
  const [a,b]=D().nodes;
  a.ifs[0].note='manual';
  a.name='Renamed';
  load(switches);
  assert.equal(D().nodes.length,2);
  assert.equal(D().links.length,1);
  assert.equal(a.name,'Renamed');
  assert.equal(a.ifs[0].note,'manual');
  assert.equal(D().nodes.filter(n=>n.san.cfg).length,1);
  assert.equal(sanConfig(b.san).name,'Lab');
  assert.equal(D().links[0].speed,'16G');
  validate(capture(D()));
  removeNode(a.id);
  assert.equal(sanConfig(b.san).effective.length,1);
});

test('no invented endpoints for NPIV or parallel VE ports, preserves FCIP IP',()=>{
  const {parseSanLog,sanBatch,sanLookup,load,D}=importer();
  const text=sample.replace('21:00:00:00:00:00:00:01','1 N Port + 1 NPIV public  Server01')
    .replaceAll(/^.*E-Port.*$/gm,line=>[12,13].map(i=>line.replace(/^\s*\d+\s+\d+/,i+' '+i).replace('FC  E-Port','VE  VE-Port')).join('\n'))
    +`\nge0 cu 1G Online FCIP Copper
SAN-B:admin> portshow ipif ge0
 ge0.dp0 192.0.2.10 / 24 AUTO 103 U R M I`;
  const {switches}=sanBatch([parseSanLog(text)]);
  const [a]=switches;
  const info=sanLookup(a,switches).ports.get(a.ports[0]);
  assert.equal(info.inferred,true);
  assert.equal(info.zones.length,1);
  assert.equal(a.ports[0].wwn,undefined);
  load(switches);
  assert.equal(D().nodes[1].ifs.find(i=>i.n==='ge0').ip,'192.0.2.10/24');
  assert.equal(D().nodes[1].ifs.find(i=>i.n==='ge0').zone,'');
  assert.equal(D().nodes[1].ifs.find(i=>i.n==='ge0').wwn,undefined);
  assert.equal(D().nodes[0].ifs.find(i=>i.n==='ve12').wwn,D().nodes[1].san.wwn);
  assert.ok(!JSON.stringify(D().nodes[1]).includes('"vlan"'));
  const [link]=D().links;
  assert.equal(link.kind,'dash');
  assert.equal(link.ai,'');
  assert.equal(link.bi,'');
  assert.match(link.label,/FCIP ×2/);
});

test('do not join unrelated fabrics by configuration name or accept unrelated logs',()=>{
  const {parseSanLog,sanBatch}=importer();
  const extra=parseSanLog('switchName: Extra\nzoning: ON (Lab)\n0 0 000000 -- N16 No_Module FC');
  const parsed=parseSanLog(sample);
  const {switches,msgs}=sanBatch([parsed,extra,parsed]);
  assert.equal(switches.length,3);
  assert.equal(msgs.length,2);
  assert.equal(switches[2].cfg,undefined);
  assert.equal(parseSanLog('show running-config\nhostname fake').switches.length,0);
});

// Synthetic E-Series report and SANtricity-style 7z, without customer identifiers.
const naText=`PROFILE FOR STORAGE ARRAY: ARRAY-TEST (1/2/26, 1:10:00 AM UTC)
STORAGE ARRAY------------------------------
 Storage array world-wide identifier (ID):  60000000000000000000000000000001
 Chassis Serial Number:  TEST123
 Feature pack:  E2800
 Current SANtricity OS Software Version:  11.70
DISK POOLS------------------------------
 Data  Optimal  8 TB  4 TB (50%)  4 TB  1 TB
MIRROR GROUPS------------------------------
 Asynchronous Mirror Group "Sync"
 Status:  Optimal
 Role:  Primary
 Remote storage array:  60000000000000000000000000000002
 Synchronization interval:  15 minutes
 Associated Mirrored Pairs:
 DataA  DataB  Optimal  1 GB  1 GB  Optimal
HOST-TO-VOLUME ASSIGNMENTS-------------------
 Access Volume  7  A,B  Default Host Cluster  Optimal  NA  Access
 DataA  1  A  Host TestHost  Optimal  Yes  128 GB  Standard
 Host:  TestHost
 Host port identifier:  21:00:00:00:00:00:00:01
 Alias:  SRV01_port0
 Host port identifier:  21:00:00:00:00:00:00:02
 Alias:  SRV01_port1
CONTROLLERS------------------------------
 Controller in Shelf 1, Bay A
 Ethernet port:  1
 IP address:  192.0.2.6
 Subnet mask:  255.255.255.0
 Host interface:  Fibre
 Port:  0a
 Link status:  Up
 World-wide port identifier:  50:00:00:00:00:00:00:01
 Controller in Shelf 1, Bay B
 Host interface:  Fibre
 Port:  0b
 Link status:  Down
 World-wide port identifier:  50:00:00:00:00:00:00:02
DRIVES------------------------------
 1,  7  Failed  800 GB  Solid State Disk  SAS  12 Gbps  Test
SHELVES------------------------------
 Part number:  E2824`;
const naState=`sensitive unrelated content
2 Logins:
Address Ch SeqNum IdItn TdItn WWNN WWPN PortId HAdr Role Active
-------
0x1 04 1 2 3 2000000000000001 5000000000000001 0x010300 0x00 Ah Yes
0x2 04 1 2 3 2000000000000002 2100000000000001 0x010500 0x00 Host Yes
0x3 04 1 2 3 2000000000000003 2100000000000002 0x010600 0x00 Host No`;
function naZip(){
 const files=[['storage-array-profile.txt',naText],['state-capture-data.txt',naState],['logs.7z','ignore me']];
 const data=files.map(([,s])=>deflateRawSync(s)),names=Buffer.from(files.map(([n])=>n+'\0').join(''),'utf16le');
 const size=n=>n<128?[n]:[128+(n>>8),n&255];
 const dir=Buffer.from([1,4,6,0,3,9,...data.flatMap(b=>size(b.length)),10,1,
  ...data.flatMap(b=>{const v=Buffer.alloc(4);v.writeUInt32LE(crc32(b));return [...v]}),0,7,11,3,0,
  ...files.flatMap(()=>[1,3,4,1,8]),12,...files.flatMap(([,s])=>size(s.length)),0,8,0,0,5,3,17,...size(names.length+1),0,...names,0,0]);
 const head=Buffer.alloc(32);head.set([55,122,188,175,39,28,0,2]);
 head.writeUInt32LE(Buffer.concat(data).length,12);head.writeUInt32LE(dir.length,20);
 head.writeUInt32LE(crc32(dir),28);head.writeUInt32LE(crc32(head.subarray(12)),8);
 return Buffer.concat([head,...data,dir]);
}
test('NetApp 只擷取指定檔案，校驗 7z、文字匯入與 FC 登入來源',async()=>{
 const a=importer(),zip=naZip();
 const read=()=>a.readNetApp([new File([zip],'test.7z')]);
 const h=await read();
 assert.deepEqual(h,await a.readNetApp([new File([naText],'storage-array-profile.txt'),new File([naState],'state-capture-data.txt')]));
 assert.equal(h.mgmt[0].ip,'192.0.2.6/24');
 assert.equal(h.date,'2026-01-02');
 assert.equal(h.hosts[0].port,'A-0a');assert.equal(h.hosts[1].port,'');
 assert.equal(h.luns[0].id,'DataA');assert.equal(h.luns.length,1);
 assert.equal(h.pools[0].used,'4 TB (50%)');
 assert.equal(h.mirrors[0].pairs[0].secondary,'DataB');
 assert.doesNotMatch(JSON.stringify(h),/sensitive|ignore me/);
 assert.equal(a.parseNetApp(naText,naState.replace('5000000000000001','5000000000000003')).logins.length,0);
 zip[33]^=1;await assert.rejects(read,/校驗/);
 zip[zip.length-1]^=1;await assert.rejects(read,/校驗/);
 await assert.rejects(a.readNetApp([new File([naState],'state-capture-data.txt')]),/storage-array-profile/);
 assert.throws(()=>a.parseNetApp(naText.replace('50:00:00:00:00:00:00:02','50:00:00:00:00:00:00:01')),/重複/);
});
test('NetApp 推定分組、鏡像、異常與重匯保留手動欄位及實體線',()=>{
 for(const first of [true,false]){
  const a=importer(),h=a.parseNetApp(naText,naState),sw=hdsSwitch(a);
  if(first)a.load(sw);
  const apply=(report,opts={})=>a.hdsApply(report,a.naPlan(report),true,{byAlias:true,mirror:true,mark:true,...opts});
  const n=apply(h);
  if(!first)a.load(sw,true);
  assert.deepEqual(n.tags,['Storage','L2']);
  assert.equal(a.D().nodes.length,4);
  assert.equal(a.D().links.filter(l=>l.kind==='eth').length,1);
  assert.equal(a.D().links.filter(l=>l.hdsAccess&&!l.ai&&!l.bi).length,2);
  assert.equal(a.D().links.filter(l=>l.naMirror&&!l.ai&&!l.bi).length,1);
  assert.equal(n.issue,true);
  assert.equal(a.D().nodes.find(n=>n.type==='server').name,'SRV01（推定）');
  const links=a.D().links.map(l=>l.id);
  n.name='Custom';n.ifs[0].ip='192.0.2.9';n.issueText='manual';
  const updated=apply(a.parseNetApp(naText.replace('Failed','Optimal')),{hideDown:true});
  assert.equal(updated,n);assert.equal(n.name,'Custom');assert.equal(n.ifs[0].ip,'192.0.2.9');
  assert.equal(n.issueText,'manual');assert.equal(n.ifs.length,2);
  assert.deepEqual(a.D().links.map(l=>l.id),links);
  assert.doesNotThrow(()=>validate(capture(a.D())));
  const remote=a.D().nodes.find(n=>n.naRemote);
  const other={...h,sn:'TEST456',name:'remote',arrayId:h.mirrors[0].remote,mirrors:[],hosts:[],ports:[{id:'A-0c',wwn:'50:00:00:00:00:00:00:03',status:'Up'}]};
  assert.equal(apply(other),remote);assert.equal(remote.name,'remote');assert.equal(a.D().nodes.length,4);
 }
});
test('NetApp 可個別畫出 WWPN 或只匯入設備，不從登入推定實體線',()=>{
 const a=importer(),h=a.parseNetApp(naText,naState);
 const n=a.hdsApply(h,a.naPlan(h),true,{draw:false});
 assert.equal(a.D().nodes.length,1);assert.equal(n.issue,false);
 a.hdsApply(h,a.naPlan(h),true,{draw:true});
 assert.equal(a.D().nodes.length,3);assert.equal(a.D().links.length,2);
 assert.ok(a.D().links.every(l=>l.hdsAccess&&l.kind==='dash'));
});

// Constructed test data only. Four independent raw LZMA2 streams and a
// compressed LZMA1 directory, following the AutoSupport archive layout.
test('ONTAP 7z 讀取壓縮目錄並驗證 CRC，非報表項目不保留',async()=>{
 const a=importer();
 const bytes=Buffer.from('N3q8ryccAASCRpHHqgEAAAAAAAAjAAAAAAAAAKWJCzTgAL4Abl0AHhhKZ4G6wOfiFGx6nmGc7+WLh7cx62BpLcITCucx7uwtNuElfYgNR2zdVCAJRYkPdFdbnD9jajCqsWOXHRD/8eKqwXS6oj6eX1F5OVknpmbx/TDn9UJaiRxf4ow8sNeorYtwl2YBC/chpbs84gAA4ABlAExdAB4YSmeBusDn4hRsep5hnO/li4e3MetgcOXML4e/pgtd7kh4i/IZ5zR0Z6N6LqwzYcP4CdqsyVkO13woFNVNmevVnlQZyoPS+oAhGgAAAQAzTW9kZWwgTmFtZTogQUZGLUEtVGVzdApOZXRBcHAgUmVsZWFzZSA5LjE0LjE6IGJ1aWxkCgABAA9pZ25vcmUgdGhpcyBmaWxlAAAAgTMHrm3E9RmQY9hyKlus5xZvjJqYFWNkN1jjldUWuu8kfmPye/W3fTs+kyQDEIm5SRHdLedXpGBqgPXRQcFCFjIz6mlXZTgJF8CU0eXw5CULioj89QL+8QpRotf4ncwAOZyRsn9dGTLiCpyo5+u+F0MAZDWuM38VwPugILalFbLIpfdAJLtooEQho0DP//1lQAAXBoEWAQmAlAAHCwEAASMDAQEFXQAQAAAMgMAKAUG7Va4AAA==','base64');
 const read=()=>a.readNetApp([new File([bytes],'sample.7z')]);
 const h=await read();
 await assert.rejects(a.otReadBatch(['one','two'].map(k=>new File([bytes],k+'.7z'))),/重複的節點/);
 assert.equal(h.vendor,'ONTAP');assert.equal(h.model,'AFF-A-Test');assert.equal(h.ports[0].speed,'25000');
 assert.doesNotMatch(JSON.stringify(h),/ignore this/);
 bytes[41]^=1;await assert.rejects(read,/LZMA|校驗/);
 await assert.rejects(a.readNetApp([new File([bytes.slice(0,50)],'test.7z')]),/校驗/);
});

function otFiles(self='one'){
 const other=self==='one'?'two':'one';
 const folder=[];
 const add=(name,...rows)=>{
  const body=rows.map(r=>'<asup:ROW>'+Object.entries(r).map(([k,v])=>'<'+k+'>'+v+'</'+k+'>').join('')+'</asup:ROW>').join('');
  folder.push(new File(['<report node_uuid="'+self+'">'+body+'</report>'],name+'.xml'));
 };
 add('CLUSTER-INFO',...[self,other].map(node=>({node,'node-uuid':node,'is-self':node===self,'cluster-name':'lab','cluster-uuid':'labId',serialnumber:'serial-'+node})));
 add('storage_failover',{node:self,partner_name:other,possible:true,enabled:true,interconnect_up:true});
 add('network-ports',...['e0a','e0b','e0M','e1a'].map(port=>({node:self,port,link:port==='e1a'?'down':'up','speed-actual':25000,'remote-device-id':port==='e0M'?'other-name':other})));
 add('network-interface',{curr_node:self,curr_port:'e0M',vif:'mgmt',role:'node-mgmt',address:self==='one'?'192.0.2.1':'192.0.2.2',bits_in_netmask:24});
 add('device-discovery',...['e0a','e0b','e0M'].flatMap(port=>['lldp','cdp'].map(protocol=>({node:self,port,protocol,'discovered-device':other,interface:port}))));
 add('network-routes',{route_destination:'0.0.0.0/0',route_gateway:'192.0.2.254',route_vserver:'lab'});
 add('volume',{vs:'dst',vol:'data',aggr:'aggr1',size:'1073741824'});
 add('aggr-info',{node:self,name:'aggr1',diskcount:5});
 if(self==='one'){
  add('clusterPeer-itable',{cluster_UUID:'remoteId',cluster:'remote',peer_addrs:'<asup:list><asup:li>198.51.100.1</asup:li></asup:list>',password:'skip-me'});
  add('vserver-peer',{peer_state:'peered',local_vserver_name:'dst',peer_vserver_name:'src',peer_cluster_UUID:'remoteId'});
  add('snapmirror',{source_path:'src:data',destination_path:'dst:data',schedule:'hourly',healthy:true});
 }
 return folder;
}
async function otFCFixture(a,online=true){
 const sys=['System Serial Number: serial-one','Model Name: FAS-Test',
  'slot 0: Fibre Channel Target Host Adapter 0e',
  ' (Test HBA rev. 12, <'+(online?'ONLINE, 16 Gb':'LINK NOT CONNECTED')+'>)',
  ' FC Nodename: 50:00:00:00:00:00:10:00 (5000000000001000)',
  ' FC Portname: 50:00:00:00:00:00:00:01 (5000000000000001)',
  ' Connection: '+(online?'Fabric':'No link'),
  ' SFP Vendor Name: Test',' SFP Vendor P/N: TEST-SFP',' SFP Serial No.: TEST-SN',
  ' SFP Connector: LC',' SFP Capabilities: 4, 8, 16 Gbit/Sec',
  'slot 0: Fibre Channel Target Host Adapter 0f',
  ' (Test HBA rev. 12, <LINK NOT CONNECTED>)',
  ' FC Portname: 50:00:00:00:00:00:00:05 (5000000000000005)',
  ' Connection: No link','slot 1: Ethernet Controller','SFP Serial No.: IGNORE'
 ];
 const files=otFiles().filter(f=>f.name!=='network-interface.xml');
 const row='<asup:ROW><vserver>svm</vserver><vif>lif1</vif><curr_node>one</curr_node><curr_port>0e</curr_port><wwpn>50:00:00:00:00:00:00:02</wwpn></asup:ROW>';
 return a.readNetApp([...files,new File([row],'network-interface.xml'),new File([sys.join('\r\n')],'SYSCONFIG-A.txt')]);
}
test('ONTAP FC 實體與邏輯 WWPN 分開，未連線不以 SFP 能力推定速率或另建對端',async()=>{
 const a=importer(),h=await otFCFixture(a,false);
 const [p,q]=h.fcPorts;
 assert.equal(h.fcPorts.length,2);
 assert.deepEqual([p.id,p.status,p.wwnn,p.rates,p.speed,p.connector,p.serial,q.serial],['0e','down','50:00:00:00:00:00:10:00','4G / 8G / 16G','','LC','TEST-SN','']);
 const n=a.otApply(h,a.otPlan(h),{fc:true});
 assert.deepEqual(n.ifs.filter(i=>i.wwn).map(i=>i.n),['lif1','0e','0f']);
 const port=n.ifs.find(i=>i.n==='0e');port.note='custom';
 a.load(hdsSwitch(a),true);
 assert.equal(a.D().nodes.length,2);assert.equal(a.D().links.length,0);
 const partial=await a.readNetApp(otFiles().filter(f=>f.name!=='network-interface.xml'));
 a.otApply(partial,a.otPlan(partial),{});
 assert.equal(n.hds.fcPorts.length,2);assert.equal(port.note,'custom');
 assert.equal(n.ifs.filter(i=>i.wwn).length,3);
 validate(capture(a.D()));
});
test('ONTAP FC 在 SAN 匯入前後皆以唯一實體或 LIF WWPN 配對，保留接線 ID、註記和實體 WWPN',async()=>{
 for(const logical of [false,true])for(const order of ['ontap','san','placeholder']){
  const a=importer(),h=await otFCFixture(a),switches=hdsSwitch(a);
  assert.equal(h.fcPorts[0].speed,'16G');assert.equal(h.lifs.length,1);
  switches[0].ports=[switches[0].ports[logical?1:0]];
  if(order!=='ontap')a.load(switches,order==='placeholder');
  const original=a.D().links[0];
  if(original)original.label='keep';
  const plan=a.otStage([h],{fc:true});
  if(order!=='ontap'){
   assert.equal(plan.doc.links.length,1);assert.equal(plan.doc.nodes.length,2);
   assert.equal(a.otStage([h],{fc:false}).doc.links.length,original?1:0);
  }
  const n=a.otApply(h,a.otPlan(h),{fc:true});
  if(order==='ontap')a.load(switches,true);
  const l=a.D().links[0];
  assert.equal(a.D().nodes.length,2,order);assert.equal(a.D().links.length,1);
  assert.deepEqual([l.b,l.bi,l.media,l.speed],[n.id,'0e','fc','16G']);
  if(original){assert.equal(l.id,original.id);assert.equal(l.label,'keep')}
  a.load(switches,true);a.otApply(h,a.otPlan(h),{fc:true});
  assert.equal(n.ifs.find(i=>i.n==='0e').wwn,h.fcPorts[0].wwn);
  assert.equal(a.D().links.length,1);
  validate(capture(a.D()));
 }
});
test('ONTAP FC 不重複占用同一實體介面，不覆寫手動 WWPN 或搶接其他線路',async()=>{
 for(const mode of ['duplicate','custom','busy']){
  const a=importer(),h=await otFCFixture(a),sw=hdsSwitch(a);
  const n=a.otApply(h,a.otPlan(h),{fc:true});
  if(mode!=='duplicate')sw[0].ports=sw[0].ports.slice(0,1);
  if(mode==='custom')n.ifs.find(i=>i.n==='0e').wwn='50:00:00:00:00:00:00:88';
  if(mode==='busy')a.addLink(n.id,a.addNode('server',0,0,{}).id,'eth',{ai:'0e',bi:'Fc0'});
  a.load(sw,true);
  assert.equal(a.D().links.length,mode==='busy'?1:0);
  assert.equal(a.D().nodes.length,mode==='busy'?3:2);
 }
});
function otHardwareFile(name='one',sn='serial-one',partner=true){
 const header='System ID: 101 ('+name+')'+(partner?'; partner ID: 102 (two)':'');
 return new File([[
  'NetApp Release 9.8P1: test',header,'System Serial Number: '+sn+' ('+name+')',
  'System Storage Configuration: Multi-Path HA','slot 0: System Board','Model Name: FAS-Test',
  'Memory Size: 8000 MB','slot 0: 10G/25G Ethernet Controller',
  'e0a MAC Address: 02:00:00:00:00:10 (auto-25g_cr-fd-up)',
  'e0b MAC Address: 02:00:00:00:00:11 (auto-100g_cr4-fd-up)',
  'e0c MAC Address: 02:00:00:00:00:12 (auto-10g_twinax-fd-up)',
  'slot 1: 1/10 Gigabit Ethernet Controller IX4-T',
  'e0d MAC Address: 02:00:00:00:00:13 (auto-10g_t-fd-up)',
  'e1b MAC Address: 02:00:00:00:00:14 (auto-unknown-fd-down)',
  'slot 0: SAS Host Adapter 0a (SAS, <UP>)','Phy State: [0] Enabled, 12.0 Gb/s',
  '00.1 : NETAPP TEST REV 900GB 520B/sect (TEST1)','Shelf 0: DS224-12  Firmware rev. A: 0100',
  'slot 0: Fibre Channel Target Host Adapter 0e',' (Test HBA rev. 12, <LINK NOT CONNECTED>)',
  ' FC Portname: 50:00:00:00:00:00:00:01',' Connection: No link',
  'slot 6: Flash Cache NVMe','Model Name: cache-test','Capacity: 512 GB','State: ok'
 ].join('\r\n')],'SYSCONFIG-A.txt');
}
test('單獨匯入 SYSCONFIG-A 可選 HA 夥伴，不虛構接線、LIF 或 RAID，補匯 XML 保留介面與節點',async()=>{
 const a=importer(),[h]=await a.otReadBatch([otHardwareFile()],null,true);
 assert.deepEqual([h.sysOnly,h.name,h.partner.name,h.sn,h.memory],[true,'one','two','serial-one','8000 MB']);
 assert.equal(h.disks.length,1);assert.equal(h.disks[0].parts.length,0);
 assert.deepEqual([h.sas[0].id,h.sas[0].rate,h.cache[0].capacity],['0a','12.0 Gb/s','512 GB']);
 assert.equal(h.lifs.length+h.pools.length+h.neighbors.length,0);
 assert.deepEqual(h.ports.map(p=>[p.medium,p.speed]),[['dac','25000'],['dac','100000'],['dac','10000'],['rj45','10000'],['rj45','']]);
 assert.equal(a.otStage([h],{}).doc.nodes.length,1);
 assert.equal(a.D().nodes.length,0);
 a.S.doc=a.otStage([h],otOptions).doc;
 const [n,peer]=a.D().nodes;
 assert.equal(peer.otPeer.name,'two');assert.equal(a.D().links.length,0);
 assert.equal(n.ifs.find(i=>i.n==='0e').wwn,h.fcPorts[0].wwn);
 n.name='custom';n.ifs.find(i=>i.n==='e0a').note='manual';
 const added=a.otStage([await a.readNetApp(otFiles())],otOptions).doc;
 assert.equal(added.nodes[0].hds.sas[0].id,'0a');
 assert.equal(added.nodes[0].hds.cache[0].capacity,'512 GB');
 assert.equal(added.nodes[0].hds.disks.length,1);
 assert.equal(added.nodes[0].hds.fcPorts.length,1);
 assert.equal(added.links.find(l=>l.ai==='e0a').mediaName,'DAC');
 const full=await a.readNetApp([...otFiles(),...otStorageFiles()]);
 a.S.doc=a.otStage([full],otOptions).doc;
 assert.equal(a.D().nodes[0].name,'custom');assert.equal(a.D().nodes[1].id,peer.id);
 assert.equal(a.D().nodes[1].sn,'serial-two');
 const links=a.D().links.map(l=>l.id);
 a.S.doc=a.otStage([h],otOptions).doc;
 const current=a.D().nodes[0];
 assert.equal(current.id,n.id);assert.equal(current.hds.id,'one');
 assert.equal(current.ifs.find(i=>i.n==='e0a').note,'manual');
 assert.ok(current.ifs.some(i=>i.ip==='192.0.2.1/24'));
 assert.equal(current.hds.disks[0].parts.length,2);
 assert.equal(current.hds.volumes.length,1);assert.equal(current.hds.mirrors.length,1);
 assert.deepEqual(a.D().links.map(l=>l.id),links);validate(capture(a.D()));
});
test('SYSCONFIG-A 硬體線材優先於速率推定，略過手動修改的線材',async()=>{
 const a=importer(),old=await a.readNetApp(otSource());
 a.S.doc=a.otStage([old],otOptions).doc;
 const report=await a.readNetApp([...otSource(),otHardwareFile('prod','prod1',false)]);
 const next=a.otStage([report],otOptions);
 assert.deepEqual(next.doc.links.slice(0,2).map(l=>[l.speed,l.media,l.mediaName]),[['10G','other','DAC'],['10G','rj45',undefined]]);
 a.D().links[0].media='other';a.D().links[0].mediaName='manual';
 assert.equal(a.otStage([report],otOptions).doc.links[0].mediaName,'manual');
});
test('SYSCONFIG-A 拒絕無效檔與識別衝突，不混入其他節點 XML',async()=>{
 const a=importer();
 await assert.rejects(a.readNetApp([new File(['not a report'],'SYSCONFIG-A.txt')]),/無法辨識/);
 await assert.rejects(a.readNetApp([otHardwareFile(),otFiles()[1]]),/CLUSTER-INFO/);
 const h=await a.readNetApp([otHardwareFile()]);
 a.S.doc=a.otStage([h],otOptions).doc;
 const conflict=await a.readNetApp([otHardwareFile('one','other')]);
 assert.throws(()=>a.otPlan(conflict),/衝突/);
});
function otStorageFiles(extraRaid=[],serial='TEST1'){
 const inventory=[
  'System Serial Number: serial-one','Model Name: FAS-Test',
  '00.1 : NETAPP TEST REV 915.4GB 520B/sect (TEST1)',
  '10.2 : NETAPP TEST REV 915.4GB 520B/sect (TEST2)',
  '00.1 : NETAPP TEST REV 915.4GB 520B/sect (TEST1)',
  'Shelf 0: DS224-12  Firmware rev. A: 0100','Shelf 10: DS224-12 Firmware rev. A: 0100',
  'boot0 : NETAPP TEST REV 16GB 512B/sect (BOOT)'
 ];
 const raid=[
  'Aggregate aggr1 (online, raid_dp) (block checksums)',
  ' RAID group /aggr1/plex0/rg0 (normal, block checksums)',
  ' data 0a.00.1P1 0a 0 1 SA:A 0 SSD N/A 450/22 460/23',
  ' partner 0a.00.1P2 0a 0 1 SA:A 0 SSD N/A 0/0 460/23',
  ' spare 0d.10.2P3 0d 10 2 SA:B 0 SSD N/A 450/22 460/23',...extraRaid
 ];
 const owners=[
  '0d.00.1 one(1) Pool0 '+serial+' HOME PRkey=skip-me',
  '0d.00.1P1 one(1) Pool0 TEST1NP001','0d.00.1P2 two(2) Pool0 TEST1NP002',
  '0d.10.2P3 one(1) Pool0 TEST2NP003'
 ];
 return [new File([inventory.join('\r\n')],'SYSCONFIG-A.txt'),new File([raid.join('\n')],'SYSCONFIG-R.txt'),
  new File([owners.join('\n')],'disk-partition-ownership.txt')];
}
test('ONTAP 缺少磁碟區與 Aggregate XML 仍依櫃槽合併多路徑，區分實體碟、夥伴及備援分割區',async()=>{
 const a=importer(),xml=otFiles().filter(f=>!['volume.xml','aggr-info.xml'].includes(f.name));
 const h=await a.readNetApp([...xml,...otStorageFiles()]);
 assert.equal(h.volumes.length,0);
 assert.match(a.otStorageSummary(h),/2 櫃 · 2 顆實體硬碟/);
 assert.doesNotMatch(a.otStorageSummary(h),/0 個磁碟區/);
 assert.deepEqual(h.disks.map(d=>[d.shelf,d.bay,d.sn,d.size]),[['0','1','TEST1','915.4GB'],['10','2','TEST2','915.4GB']]);
 assert.deepEqual(h.disks.flatMap(d=>d.parts.map(p=>[p.id,p.role,p.owner])),[['P1','data','one'],['P2','partner','two'],['P3','spare','one']]);
 assert.equal(h.pools[0].raid,'RAID-DP');assert.equal(h.pools[0].count,'1');
 assert.doesNotMatch(JSON.stringify(h),/skip-me|PRkey/);
 const choices=a.otRaidChoices(h);
 assert.deepEqual(choices,[{pool:'aggr1',group:'plex0/rg0'}]);
 const html=a.otShelves(h,choices[0]);
 for(const re of [/櫃 0/,/櫃 10/,/class="member" title=/,/class="spare" title=/,/3 個分割區/,/備援分割區（1）/])assert.match(html,re);
 const n=a.otApply(h,a.otPlan(h),{});
 validate(capture(a.D()));assert.ok(a.hdsValid(JSON.parse(JSON.stringify(n.hds))));
 const partial=await a.readNetApp(xml);
 assert.equal(partial.disks.length,0);
 const updated=a.otApply(partial,a.otPlan(partial),{});
 assert.equal(updated,n);assert.deepEqual(updated.hds.disks,h.disks);assert.ok(updated.hds.diskDate);
});
test('ONTAP 同一硬碟可含群組與備援分割區，保留 XML 統計，拒絕同槽不同序號',async()=>{
 const a=importer(),h=await a.readNetApp([...otFiles(),...otStorageFiles([
  ' RAID group /aggr1/plex0/rg1 (normal, block checksums)',
  ' parity 0d.10.2P1 0d 10 2 SA:B 0 SSD N/A 450/22 460/23'
 ])]);
 assert.equal(h.pools.length,1);assert.equal(h.pools[0].count,'5');
 const choices=a.otRaidChoices(h);
 assert.deepEqual(choices.map(c=>c.group),['','plex0/rg0','plex0/rg1']);
 assert.match(a.otShelves(h,choices[0]),/2 \/ 2 顆/);
 assert.match(a.otShelves(h,choices[2]),/class="member mixed"/);
 await assert.rejects(a.readNetApp([...otFiles(),...otStorageFiles([],'OTHER')]),/不同硬碟序號/);
});
test('ONTAP 同一埠的 CDP/LLDP 合併，HA 補匯沿用節點，兩個圖層都保留複寫關係',async()=>{
 const a=importer(),h=await a.readNetApp(otFiles());
 assert.equal(h.neighbors.length,3);
 assert.doesNotMatch(JSON.stringify(h),/skip-me/);
 const apply=(report,hide=false)=>a.otApply(report,a.otPlan(report),{partner:true,connect:true,mirror:true,hide,routes:true});
 const n=apply(h),peer=a.D().nodes.find(n=>n.otPeer);
 assert.deepEqual(n.tags,['Storage','L2']);
 assert.deepEqual(peer.tags,['Storage']);
 assert.deepEqual(a.D().nodes.find(n=>n.otRemote).tags,['Storage','L2']);
 n.tags=['Storage','Lab'];
 assert.equal(n.routes.length,1);assert.equal(a.D().links.length,3);
 assert.equal(a.D().links.filter(l=>l.otCluster&&l.speed==='25G'&&l.media==='fiber'&&l.ipLink).length,2);
 assert.ok(a.D().links.some(l=>l.kind==='dash'&&l.otMirror&&!l.ai&&!l.bi));
 assert.equal(a.D().nodes.find(n=>n.otRemote).ifs[0].ip,'198.51.100.1');
 const ids=a.D().links.map(l=>l.id);
 n.ifs.find(i=>i.n==='e0M').ip='192.0.2.42/24';n.name='custom';
 assert.equal(apply(h,true),n);
 assert.deepEqual(n.tags,['Storage','Lab','L2']);
 assert.equal(n.name,'custom');assert.equal(n.ifs.find(i=>i.n==='e0M').ip,'192.0.2.42/24');
 assert.equal(n.ifs.length,3);assert.equal(n.routes.length,1);
 assert.equal(apply(await a.readNetApp(otFiles('two'))),peer);
 assert.equal(peer.otPeer,undefined);
 assert.deepEqual(a.D().links.map(l=>l.id),ids);
 assert.equal(a.D().nodes.length,3);
 for(const layer of ['network','storage'])assert.equal(a.visibleTopology(a.D(),layer).links.length,3);
 assert.doesNotThrow(()=>validate(capture(a.D())));
});
test('ONTAP 可只匯入本機，拒絕混合節點與重複報表',async()=>{
 const a=importer(),files=otFiles(),h=await a.readNetApp(files);
 a.otApply(h,a.otPlan(h),{});
 assert.equal(a.D().nodes.length,1);assert.equal(a.D().links.length,0);
 await assert.rejects(a.readNetApp([...files,files[0]]),/一個節點/);
 files[2]=otFiles('two')[2];
 await assert.rejects(a.readNetApp(files),/不同節點/);
 assert.throws(()=>a.otPlan({...h,sn:'changed'}),/衝突/);
});

// Synthetic reports only. Pair by cluster and relationship IDs, independently of filenames.
function otSource(){
 const files=[];
 function add(name,...rows){
  const body=rows.map(r=>'<asup:ROW>'+Object.entries(r).map(([k,v])=>'<'+k+'>'+v+'</'+k+'>').join('')+'</asup:ROW>').join('');
  files.push(new File(['<report node_uuid="prod">'+body+'</report>'],name+'.xml'));
 }
 add('CLUSTER-INFO',{node:'prod','node-uuid':'prod','is-self':true,'cluster-name':'remote','cluster-uuid':'remoteId',serialnumber:'prod1'});
 add('network-ports',...['e0c','e0d','e0M','a0a'].map(port=>({node:'prod',port,link:'up','speed-actual':port==='e0M'?1000:10000,type:port==='a0a'?'if-group':'physical'})));
 add('network-interface',{curr_node:'prod',curr_port:'a0a',vif:'data',address:'192.0.2.4',bits_in_netmask:24});
 const list='<asup:list><asup:li>e0c</asup:li><asup:li>e0d</asup:li></asup:list>';
 add('ifgrps',{node:'prod','ifgrp-name':'a0a',lacp:'multimode_lacp',ports:list,'up-ports':list});
 add('device-discovery',...['e0c','e0d','e0M'].map((port,j)=>({node:'prod',port,protocol:'lldp',
  'discovered-device':j===2?'mgmt':'core','chassis-id':j===2?'02:00:00:00:00:02':'02:00:00:00:00:01',
  version:j===2?'Aruba Instant On 1830':'HPE 5710 switch',interface:j===2?'20':'Ten-GigabitEthernet'+(j+1)+'/0/1'})));
 add('clusterPeer-itable',{cluster_UUID:'labId',cluster:'lab'});
 add('vserver-peer',{peer_state:'peered',local_vserver_name:'src',peer_vserver_name:'dst',peer_cluster_UUID:'labId'});
 add('volume',{vs:'src',vol:'data'});
 add('snapmirror-destination',{source_path:'src:data',destination_path:'dst:data',relationship_id:'rel1',status:'Transferring'});
 return files;
}
const otOptions={partner:true,connect:true,switches:true,mirror:true};
test('ONTAP 按實體埠速率選擇線材，LACP 每條 10G 光纖與 1G 管理銅線分開處理',async()=>{
 const a=importer(),src=await a.readNetApp(otSource());
 a.S.doc=a.otStage([src],otOptions).doc;
 const links=a.D().links.filter(l=>l.kind==='eth');
 assert.deepEqual(links.map(l=>[l.ai,l.media,l.speed]),[
  ['e0c','fiber','10G'],['e0d','fiber','10G'],['e0M','rj45','1G']
 ]);
 for(const l of links){
  assert.equal(l.mediaName,undefined);
  assert.equal(a.linkMedia(l),l.media);
  const panel=a.linkPanel(l);
  assert.match(panel,new RegExp('value="'+l.media+'" selected'));
  assert.match(panel,new RegExp('value="'+l.speed+'" selected'));
  assert.doesNotMatch(panel,/data-f="mediaName"/);
 }
 assert.equal(a.D().links.find(l=>l.otMirror).media,undefined);
 assert.doesNotThrow(()=>validate(capture(a.D())));
});

test('ONTAP 辨識速率單位與運作速率，未知速率保留自動線材判斷',async()=>{
 const a=importer(),files=otSource();
 const xml=(await files[1].text()).replace('10000','10G ETHERNET')
  .replace('<speed-actual>10000</speed-actual>','<speed-actual>auto</speed-actual><speed-oper>25 Gbps</speed-oper>')
  .replace('<speed-actual>1000</speed-actual>','<speed-actual>0</speed-actual><speed-oper>100 Mbps</speed-oper>');
 files[1]=new File([xml],'network-ports.xml');
 const src=await a.readNetApp(files);
 const values=()=>a.otStage([src],otOptions).doc.links.filter(l=>l.kind==='eth').map(l=>[l.media,l.speed]);
 assert.deepEqual(values(),[['fiber','10G'],['fiber','25G'],['rj45','100M']]);
 src.ports[0].speed='unknown';src.ports[1].speed='100000';src.ports[2].speed='2500';
 assert.deepEqual(values(),[['',''],['fiber','100G'],['rj45','2.5G']]);
});

test('ONTAP 重匯更新舊 Ethernet 線材及未修改的速率，保留手動設定、反向線路與 ID',async()=>{
 const a=importer(),src=await a.readNetApp(otSource());
 a.S.doc=a.otStage([src],otOptions).doc;
 const [one,two,mgmt]=a.D().links;
 for(const l of [one,two,mgmt])Object.assign(l,{media:'other',mediaName:'Ethernet'});
 [one.a,one.b,one.ai,one.bi]=[one.b,one.a,one.bi,one.ai];
 two.mediaName='DAC';mgmt.speed='100M';
 const before=JSON.stringify(a.D());
 const off=a.otStage([src],{...otOptions,connect:false});
 assert.equal(off.doc.links[0].media,'other');
 const staged=a.otStage([src],otOptions);
 assert.equal(JSON.stringify(a.D()),before);
 assert.equal(staged.items[0].plan.cables.filter(c=>c.update).length,1);
 assert.deepEqual(staged.doc.links.map(l=>l.id),a.D().links.map(l=>l.id));
 const [fixed,manual,slow]=staged.doc.links;
 assert.equal(fixed.media,'fiber');assert.equal(fixed.mediaName,undefined);assert.equal(fixed.ai,one.ai);
 assert.equal(manual.mediaName,'DAC');assert.equal(slow.speed,'100M');
 a.S.doc=staged.doc;
 const next=await a.readNetApp(otSource());
 next.ports[0].speed='1000';
 assert.deepEqual(a.otStage([next],otOptions).doc.links.map(l=>l.media),['rj45','other','other',undefined]);
});

test('ONTAP 批次預覽兩端配對、交換器與 LACP，取消不更動圖面，重匯保留手動編輯',async()=>{
 const a=importer(),src=await a.readNetApp(otSource()),dst=await a.readNetApp(otFiles());
 dst.mirrors[0].id='rel1';
 const before=JSON.stringify(a.D());
 const {doc,pairs}=a.otStage([src,dst],otOptions);
 assert.equal(JSON.stringify(a.D()),before);
 assert.equal(pairs.length,1);assert.equal(pairs[0].confirmed,true);assert.equal(pairs[0].schedule,'hourly');
 assert.deepEqual(doc.nodes.filter(n=>n.otSwitch).map(n=>n.model),['hpe5710','aruba1830']);
 const n=doc.nodes.find(n=>n.hds===src),bond=n.ifs.find(i=>i.n==='a0a');
 assert.equal(bond.bondMode,'lacp');assert.equal(bond.ip,'192.0.2.4/24');assert.deepEqual(bond.members,['e0c','e0d']);
 assert.deepEqual(doc.links.filter(l=>l.a===n.id&&l.kind==='eth').map(l=>l.bi),['Te1/0/1','Te2/0/1','20']);
 assert.doesNotThrow(()=>validate(capture(doc)));
 a.S.doc=doc;a.normalize(doc);
 assert.deepEqual(bond.members,['e0c','e0d']);bond.members=['e0d'];
 const second=a.otStage([dst,src],otOptions).doc;
 assert.deepEqual(second.nodes.map(n=>n.id),doc.nodes.map(n=>n.id));
 assert.deepEqual(second.links.map(l=>l.id),doc.links.map(l=>l.id));
 assert.deepEqual(second.nodes.find(o=>o.id===n.id).ifs.find(i=>i.n==='a0a').members,['e0d']);
});
test('ONTAP 分次補匯兩種順序都沿用虛線，只移除未修改的遠端叢集',async()=>{
 for(const reverse of [true,false]){
  const a=importer(),src=await a.readNetApp(otSource()),dst=await a.readNetApp(otFiles());
  const apply=h=>a.otApply(h,a.otPlan(h),otOptions);
  const first=apply(reverse?dst:src),remote=a.D().nodes.find(n=>n.otRemote);
  const id=a.D().links.find(l=>l.otMirror).id;
  if(reverse)remote.note='keep';
  const last=apply(reverse?src:dst),mirrors=a.D().links.filter(l=>l.otMirror);
  assert.equal(mirrors.length,1);assert.equal(mirrors[0].id,id);
  assert.equal(mirrors[0].a,(reverse?last:first).id);assert.equal(mirrors[0].b,(reverse?first:last).id);
  assert.equal(a.D().nodes.includes(remote),reverse);
 }
});
test('ONTAP 拒絕重複封存、混選與衝突，不把不同複寫關係或不明機箱自動接線',async()=>{
 const a=importer(),src=await a.readNetApp(otSource()),dst=await a.readNetApp(otFiles());
 dst.mirrors[0].id='rel2';src.neighbors.forEach(t=>t.mac='');
 const {doc,pairs}=a.otStage([src,dst],otOptions);
 assert.equal(pairs.some(p=>p.peer),false);
 assert.equal(doc.nodes.some(n=>n.otSwitch),false);
 assert.equal(doc.links.some(l=>l.otMirror&&doc.nodes.find(n=>n.id===l.b)?.hds),false);
 assert.throws(()=>a.otStage([src,{...src,sn:'changed'}],otOptions),/衝突/);
 assert.equal(a.D().nodes.length,0);
 const file=new File([],'node.7z');
 await assert.rejects(a.otReadBatch([file,...otFiles()]),/逐節點/);
 await assert.rejects(a.otReadBatch(Array(17).fill(file)),/最多 16/);
});

test('ONTAP 目的端更新關係 ID 時解除原配對，兩端一致時再合併',async()=>{
 const a=importer(),src=await a.readNetApp(otSource()),dst=await a.readNetApp(otFiles());
 const stage=reports=>{const next=a.otStage(reports,otOptions);a.S.doc=next.doc;return next};
 const first=stage([src,dst]);
 assert.equal(first.pairs.length,1);assert.equal(first.pairs[0].confirmed,false);
 const id=first.doc.links.find(l=>l.otMirror).id;
 const changed=h=>({...h,mirrors:h.mirrors.map(m=>({...m,id:'rel2'}))});
 const next=stage([changed(dst)]);
 assert.equal(next.pairs[0].peer,undefined);
 assert.ok(next.doc.nodes.some(n=>n.otRemote&&n.id===next.doc.links.find(l=>l.id===id).b));
 const done=stage([changed(src)]);
 assert.equal(done.pairs[0].confirmed,true);assert.equal(done.doc.nodes.some(n=>n.otRemote),false);
 assert.deepEqual(done.doc.links.filter(l=>l.otMirror).map(l=>l.id),[id]);
});
