import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Use the offline app's parser and import paths with an in-memory diagram.
const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,start);
  return html.slice(a,b);
}
function importer(){
  return Function([
    section('const esc=', 'const clamp='),
    section('function ip2n(', 'function pushUndo('),
    section('const rng=', '/* ---------- IP helpers'),
    section('function opt(', '// This is local to the current selection'),
    section('function linkInterfaceLabel(', 'function linkSpeedField('),
    section('function nextName(', '// Keep the device snapshot'),
    section('function pairedLink(', 'function removeLink('),
    section('function nextHopRoutes(', 'function openLinkLacp('),
    section('function usedIfs(', 'function pairedLink('),
    section('const FIBER_RE=', 'function mediaStyle('),
    section('function clearPortPosition(', 'function flipLink('),
    section('function stackMoveEnds(', 'function openStackMove('),
    section('const HAV=', '/* ---------- routes'),
    section('function routeIssues(', '/* ---------- checks'),
    section('const cfgClean=', 'function renderCfg('),
    section('function cfgAdd(', "$('#cfgIn').addEventListener"),
    section('function addVSFStack(', '/* ---------- Brocade SAN'),
    `S.doc=blank('test');
    const highlightImportedDevices=nodes=>{S.highlighted=nodes.map(n=>n.id)};
    const $=s=>s==='#modal'?{}:s==='#cfgReviewNeighbors'?{checked:S.reviewNB}:null,freeSpot=()=>({x:0,y:0}),toast=()=>{},fit=()=>{},
      pushUndo=()=>S.undo.push(JSON.stringify(S.doc)),changed=()=>{},ifGeom=()=>null,rtGeom=()=>null;
    const confirm=()=>!!S.accept;
    function renderCfg(){S.preview='cfg'}
    function renderLldp(){S.preview='lldp'}
    return {isStackGroup,groupMode,insertCableDevice,insertPorts,applyLinkLacp,lacpPeers,lacpForm,stackMoveEnds,stackDragTargets,stackPortSuggestion,stackPortChoices,stackPortDefault,applyStackMove,makeStack,readOnly(v){live={readonly:v}},
      cfgAdd,cfgImport,cfgPlan,cfgState,cfgChangeWire,cfgHopPlan,convertNextHop,editableCable,devs:cfgState.devs,D,S,vsfChoice,roleOf,addLink,addStackMember,
      paPortLookup,routeIssues,repairPaHopLabels,endpointMergePlan,applyEndpointMerge,reviewNeighborFiles,
      get currentConfig(){return cfgState},
      reset(){cfgState.devs.length=0;S.sel.clear()},
      startNeighbors(){return lldpState={rows:[],sources:[],msgs:[],targets:new Map(),host:''}},
      lldpAdd,lldpPlan,lldpImport,
      neighbors(rows){lldpState={rows};lldpImport()}};`
  ].join('\n'))();
}

// Synthetic excerpts only. The two VLT peers deliberately appear in reverse order.
function os10Log(id){
 const other=3-id,mac=i=>'02:00:00:00:00:0'+i;
 return `Lab-${id}# show tech-support
 ----- show version -----
Dell SmartFabric OS10 Enterprise
OS Version: 10.5.6.4
System Type: S4128T-ON
 ----- show interface -----
Management 1/1/1 is up, line protocol is up
LineSpeed 1000M
 ----- show interface status -----
Eth 1/1/1    host    up 10G full T 1 20,30
Eth 1/1/2            down 0 full A 1 -
Eth 1/1/25           up 100G full -
Eth 1/1/26           up 100G full -
\x1b[J
 ----- show running-configuration -----
! Version 10.5.6.4
hostname Lab-${id}
username test password ignore-this
iscsi enable
interface breakout 1/1/25 map 100g-1x
interface vlan1
 ip address 192.0.2.${id}/24
!
interface mgmt1/1/1
 ip address 198.51.100.${id}/30
!
interface ethernet1/1/1
 description host port
 switchport mode trunk
 switchport access vlan 1
 switchport trunk allowed vlan 20,30
!
interface ethernet1/1/2
 switchport access vlan 20
!
interface ethernet1/1/25
 no switchport
!
interface ethernet1/1/26
 no switchport
!
interface ethernet1/1/30
 channel-group 30 mode active
!
interface port-channel30
 vlt-port-channel 30
!
ip route 0.0.0.0/0 192.0.2.254
vlt-domain 1
 discovery-interface ethernet1/1/25-1/1/26
!
 ----- show startup-configuration -----
hostname Old
interface vlan1
 ip address 203.0.113.9/24
interface ethernet1/1/7
ip route 0.0.0.0/0 203.0.113.254
 ----- show lldp neighbors -----
Loc PortID          Rem Host Name        Rem Port Id                    Rem Chassis Id
ethernet1/1/1       Ethernet Card        02:00:00:00:11:01              02:00:00:00:11:01
ethernet1/1/1       Server...            eth${id}                           02:00:00:00:11:01
ethernet1/1/25      Lab-${other}                ethernet1/1/25                 ${mac(other)}
ethernet1/1/26      Lab-${other}                ethernet1/1/26                 ${mac(other)}
mgmt1/1/1           Lab-${other}                mgmt1/1/1                      ${mac(other)}
 ----- show lldp neighbors detail -----
Remote Chassis ID: 02:00:00:00:11:01
Remote Port ID: eth${id}
Local Port ID: ethernet1/1/1
Remote System Name: Server-01
Remote System Desc: NutanixAHV
System Type: Wrong-Model
 ----- show vlt all -----
Domain ID : 1
Role : ${id===1?'primary':'secondary'}
Local System MAC address : ${mac(id)}
VLT Peer Unit ID    System MAC Address    Status    IP Address    Version
 ${other}   ${mac(other)}    up   ::1   3.1
`;
}
test('OS10 設定與 LLDP 入口均以 running 為準，VLT、主機和接線可重複匯入',()=>{
 for(const viaLldp of [false,true]){
  const a=importer(),doc=a.D();
  a.S.reviewNB=true;
  if(viaLldp)a.startNeighbors();
  for(const id of [2,1]){
   const input=os10Log(id).replaceAll('\n','\r\n');
   assert.ok((viaLldp?a.lldpAdd:a.cfgAdd)(input,id+'.log'));
  }
  if(viaLldp)a.reviewNeighborFiles();
  const d=a.currentConfig.devs[0];
  assert.equal(d.vendor,'os10');assert.equal(d.name,'Lab-2');assert.equal(d.pair,1);
  assert.equal(d.model,'custom:Dell S4128T-ON');assert.equal(d.ver,'OS10 10.5.6.4');
  assert.doesNotMatch(JSON.stringify(d),/ignore-this|Wrong-Model|203\.0\.113/);
  assert.deepEqual(d.routes,[{dst:'0.0.0.0/0',gw:'192.0.2.254',ifn:'Vlan1',note:''}]);
  const port=n=>d.ifs.find(i=>i.n===n);
  assert.equal(d.ifs.length,8);
  assert.equal(port('mgmt1/1/1').ip,'198.51.100.2/30');
  assert.equal(port('Eth1/1/1').vlan,'trunk 20,30 · native 1');
  assert.equal(port('Eth1/1/1').note,'host port · up · 10G');
  assert.equal(port('Eth1/1/2').note,'down');
  assert.equal(port('Eth1/1/2').vlan,'access 20');
  assert.equal(port('Port-channel30').bondMode,'lacp');
  assert.deepEqual(port('Port-channel30').members,['Eth1/1/30']);
  a.cfgImport();
  assert.equal(doc.groups[0].vendor,'vlt');
  assert.equal(doc.nodes[0].name,'Lab-1');assert.equal(a.roleOf(doc.nodes[0]).label,'Primary');
  assert.equal(doc.links.length,0);assert.equal(a.lldpPlan().nic,2);
  a.lldpImport();
  assert.equal(doc.nodes.length,3);assert.equal(doc.links.length,5);
  const server=doc.nodes.find(n=>n.type==='server');
  assert.equal(server.name,'Server-01');assert.deepEqual(server.ifs.map(i=>i.n).sort(),['eth1','eth2']);
  assert.equal(doc.links.filter(l=>l.label==='VLTi'&&l.speed==='100G').length,2);
  assert.equal(doc.links.filter(l=>l.label==='Keepalive'&&l.speed==='1G').length,1);
  assert.equal(doc.links.filter(l=>l.kind==='eth'&&l.speed==='10G').length,2);
  const before=structuredClone(doc);
  a.reset();
  for(const id of [1,2])a.cfgAdd(os10Log(id),id+'.log');
  for(const dev of a.currentConfig.devs)dev.action='update:'+doc.nodes.find(n=>n.name===dev.name).id;
  assert.equal(a.cfgPlan().blocked,'');
  a.cfgImport();a.lldpImport();assert.deepEqual(doc,before);
 }
});
function vltDiagram(){
 const a=importer();a.S.mode='draw';a.S.reviewNB=true;
 for(const id of [2,1])a.cfgAdd(os10Log(id),id+'.log');
 a.cfgImport();a.lldpImport();
 const doc=a.D(),[one,two,host]=doc.nodes,group=doc.groups[0];
 const [first,second]=[one,two].map(n=>doc.links.find(l=>l.kind==='eth'&&[l.a,l.b].includes(n.id)));
 return {...a,doc,one,two,host,group,first,second};
}
test('Dell VLT 按堆疊操作，保留角色、互連線與本機埠，禁止擴為第三台',()=>{
 const a=vltDiagram(),{group,one,two,doc,first,second,host}=a;
 assert.equal(a.groupMode(group,2),'2 台堆疊');
 assert.equal(a.addStackMember(group),null);
 assert.deepEqual([one,two].map(n=>a.roleOf(n).label),['Primary','Secondary']);
 const internal=doc.links.filter(l=>l.kind==='ha');
 assert.equal(internal.length,3);
 internal.forEach(l=>assert.deepEqual(a.stackMoveEnds(l),[]));
 assert.equal(host.ifs.some(i=>i.members),false);
 const other=a.addLink(one.id,host.id,'eth',{ai:'Eth1/1/2',bi:'eth3'});
 const side=first.a===one.id?'a':'b';
 doc.links.reverse();
 assert.deepEqual(a.lacpPeers(first),[second,other]);
 assert.match(a.lacpForm(first,side==='a'?[one,host]:[host,one],a.lacpPeers(first)),/Dell VLT · Domain 1/);
 const before=structuredClone(doc.links);
 assert.equal(a.applyLinkLacp(first,[first.ai,first.bi],[],second),'');
 assert.deepEqual(doc.links,before);
 assert.deepEqual(host.ifs.find(i=>i.n==='bond1').members.sort(),['eth1','eth2']);
 for(const n of [one,two]){
  assert.deepEqual(n.ifs.find(i=>i.n==='Port-channel1').members,['Eth1/1/1']);
  assert.deepEqual(n.ifs.find(i=>i.n==='Port-channel30').members,['Eth1/1/30']);
 }
});
test('VLT 改接使用另一台相同埠號，不改機箱編號，保留管理與 VLTi 埠',()=>{
 const a=vltDiagram(),{one,two,doc,group,first,second}=a;
 const end=a.stackMoveEnds(first)[0];
 assert.equal(end.from.id,one.id);assert.deepEqual(end.members,[two]);
 two.ifs.push({n:'Eth2/1/1'});
 assert.equal(a.stackPortSuggestion(end,two),'Eth1/1/1');
 const choice={side:end.side,from:one.id,group:group.id,port:end.port,id:two.id,name:'Eth1/1/1',ip:end.ip};
 assert.match(a.applyStackMove(first,choice),/占用/);
 doc.links=doc.links.filter(l=>l!==second&&l.kind!=='ha');
 const ports=a.stackPortChoices(group,two);
 for(const name of ['mgmt1/1/1','Eth1/1/25','Eth1/1/26'])assert.ok(!ports.some(p=>p.i.n===name));
 assert.equal(a.applyStackMove(first,choice),'');
 assert.equal(first[end.side],two.id);assert.equal(first[end.side+'i'],'Eth1/1/1');
});
test('VLT 堆疊行為只適用於同組雙機，不擴及一般 HA 或 VSX',()=>{
 for(const vendor of ['fg','cp','pa','vsx']){
  const a=vltDiagram();a.group.vendor=vendor;
  assert.equal(a.isStackGroup(a.group),false);
  assert.deepEqual(a.lacpPeers(a.first),[]);
  assert.deepEqual(a.stackMoveEnds(a.first),[]);
 }
});
test('OS10 無對端證據不組 VLT，只有開機設定的診斷檔不套用',()=>{
 const a=importer();
 assert.equal(a.cfgAdd(os10Log(1).replace('show running-configuration','show other')),false);
 assert.match(a.cfgState.msgs[0],/running-configuration/);
 a.cfgAdd(os10Log(1));
 a.cfgAdd(os10Log(2).replace('Local System MAC address : 02:00:00:00:00:02','Local System MAC address : 02:00:00:00:00:03'));
 assert.ok(a.devs.every(d=>d.pair==null));
 a.cfgImport();assert.equal(a.D().groups.length,0);
});
test('OS10 可單獨匯入設定或 LLDP 摘要與明細，保留對端原始介面名稱',()=>{
 const a=importer();
 a.cfgAdd('! Version 10.5.6.4\nhostname Leaf\ninterface ethernet1/1/1\n switchport access vlan 5');
 assert.equal(a.devs[0].vendor,'os10');assert.equal(a.devs[0].neighbors,undefined);
 const st=a.startNeighbors();
 a.lldpAdd('Leaf# show lldp neighbors\nLoc PortID   Rem Host Name   Rem Port Id   Rem Chassis Id\nethernet1/1/1   Host-A   eth0   02:00:00:00:00:01');
 a.lldpAdd('Leaf# show lldp neighbors detail\nRemote Chassis ID: 02:00:00:00:00:02\nRemote Port ID: eth1\nLocal Port ID: ethernet1/1/2\nRemote System Name: Host-B');
 assert.deepEqual(st.rows.map(r=>[r.host,r.name,r.lport,r.rport]),[['Leaf','Host-A','Eth1/1/1','eth0'],['Leaf','Host-B','Eth1/1/2','eth1']]);
});

const paPorts=[
  {n:'MGT',ip:'192.168.0.30/24'},
  {n:'HA1',ip:'192.168.0.245/28'},
  {n:'ethernet1/1',ip:'192.168.0.253/24'}
];
test('PA 同網段的 MGT 與 HA 不參與出口推算，純 IP 和 /32 結果一致',()=>{
  const {paPortLookup,routeIssues}=importer(),lookup=paPortLookup(paPorts);
  assert.equal(lookup('192.168.0.254/32'),'ethernet1/1');
  assert.equal(lookup('192.168.0.252'),'ethernet1/1');
  assert.equal(lookup('192.168.0.254/24'),'');
  assert.equal(lookup('192.168.0.999/32'),'');
  assert.equal(lookup('192.168.0.253'),'');
  assert.equal(paPortLookup(paPorts.slice(0,2))('192.168.0.254/32'),'');
  const routes=['192.168.0.254/32','192.168.0.252','192.168.1.1/32','192.168.1.999/32'].map(gw=>({gw}));
  const issues=routeIssues({type:'pa',ifs:paPorts,routes});
  assert.deepEqual(issues.map(i=>i.msg),['下一跳不在任何介面網段內','下一跳格式錯誤']);
  assert.equal(routeIssues({type:'cp',ifs:paPorts,routes:[routes[0]]}).length,1);
});

test('PA 依虛擬路由器與最長前綴推算，遇到同等候選介面不猜測',()=>{
  const {paPortLookup}=importer(),gw='192.168.0.254/32';
  const subnet=[...paPorts,{n:'ethernet1/2.10',ip:'192.168.0.241/28'}];
  assert.equal(paPortLookup(subnet)(gw),'ethernet1/2.10');
  assert.equal(paPortLookup(subnet,{requireUnique:true})(gw),'');
  assert.equal(paPortLookup(subnet.slice().reverse(),{requireUnique:true})(gw),'');
  assert.equal(paPortLookup(subnet)(gw,new Set(['ethernet1/1'])),'ethernet1/1');
  assert.equal(paPortLookup(subnet)(gw,new Set(['ethernet1/3'])),'');
  assert.equal(paPortLookup([...subnet,{n:'ae1',ip:'192.168.0.242/28'}])(gw),'');
});

test('舊 PA 圖面補回 /32 與誤選管理埠的出口，保持虛線、路由及手動編輯',()=>{
  const a=importer(),doc=a.D();
  a.S.mode='draw';
  const fw={id:'pa',type:'pa',name:'PA-415',ifs:paPorts,routes:[]};
  doc.nodes.push(fw);
  const add=(ip,count,port='',label='')=>{
    for(let i=0;i<count;i++)fw.routes.push({dst:'10.0.'+i+'.0/24',gw:ip,ifn:port});
    const l={id:'l'+ip,kind:'dash',a:'pa',b:'gw',nextHop:ip.split('/')[0],
      label:label||[port,count+' 筆路由'].filter(Boolean).join(' · ')};
    doc.links.push(l);return l;
  };
  const main=add('192.168.0.254/32',4),other=add('192.168.0.252',6,'MGT');
  const edited=add('192.168.0.251/32',1,'','我的標籤');
  const explicit=add('192.168.0.250/32',1,'ethernet1/9');
  const scoped=add('192.168.0.249/32',1);scoped.paEgressChecked=true;
  a.repairPaHopLabels(doc);
  assert.equal(main.label,'ethernet1/1 · 4 筆路由');
  assert.equal(other.label,'ethernet1/1 · 6 筆路由');
  assert.ok(fw.routes.slice(0,10).every(r=>r.ifn==='ethernet1/1'));
  assert.equal(fw.routes[0].gw,'192.168.0.254/32');
  assert.ok(!main.ai&&!main.bi&&main.kind==='dash');
  assert.equal(edited.label,'我的標籤');
  assert.equal(explicit.label,'ethernet1/9 · 1 筆路由');
  assert.equal(scoped.label,'1 筆路由');
  const saved=JSON.stringify(doc);a.repairPaHopLabels(doc);assert.equal(JSON.stringify(doc),saved);
  doc.nodes.push({id:'gw',type:'router',ifs:[{n:'IP',ip:main.nextHop}]});
  assert.equal(a.convertNextHop(main),true);
  assert.equal(main.ai,'ethernet1/1');assert.match(main.note,/ethernet1\/1/);
});

const gaiaRoutes=`set hostname FW-A
set interface eth0 ipv4-address 192.0.2.2 mask-length 24
set static-route default nexthop gateway address 192.0.2.1 on
set static-route 198.51.100.0/24 nexthop gateway address 192.0.2.1 on
set static-route 203.0.113.0/24 nexthop blackhole
set static-route 203.0.113.1/32 nexthop gateway address 192.0.2.8 off
set static-route 203.0.113.2/32 nexthop gateway address 192.0.2.2 on`;
const laterSwitch=`hostname Core-B
interface GigabitEthernet1/0/10
 description EDGE(MGT)
 switchport mode access
!
interface GigabitEthernet1/0/11
 description EDGE(1)
 switchport mode access
!
interface GigabitEthernet1/0/12
 description EDGE(8)
 shutdown
!
interface Vlan1
 ip address 192.0.2.1 255.255.255.0
!
interface Vlan20
 ip address 198.51.100.1 255.255.255.0
!
ip route 0.0.0.0 0.0.0.0 192.0.2.2
end`;
function gatewayImport(){
 const a=importer(),doc=a.D();
 a.S.mode='draw';
 a.cfgAdd(gaiaRoutes,'edge.txt');a.cfgState.nextHops=true;a.cfgImport();
 const [fw,gw]=doc.nodes,[l]=doc.links;
 fw.name='EDGE';fw.type='pa';fw.ifs=[{n:'MGT',ip:'192.0.2.30/24'},{n:'ethernet1/1',ip:'192.0.2.2/24'}];
 for(const r of fw.routes)if(r.gw==='192.0.2.1'){r.gw+='/32';r.ifn='ethernet1/1'}
 gw.tags.push('site');l.route='curve';l.note='原有備註';
 a.reset();a.cfgState.nextHops=false;a.cfgAdd(laterSwitch,'core.log');
 return {a,doc,fw,gw,l,d:a.devs[0]};
}
function chooseWire(a,answer,idx=0,field='answer',row=0){
 const pattern=new RegExp('data-cfg-wire="'+idx+'" data-key="([^"]+)" data-field="'+field+'"','g');
 const keys=[...new Set([...a.cfgPlan().html.matchAll(pattern)].map(m=>m[1]))];
 assert.ok(keys[row]);
 a.cfgChangeWire({dataset:{cfgWire:String(idx),key:keys[row].replaceAll('&quot;','"'),field},value:answer});
}
test('後匯入設備須先確認同 IP 身分，再確認是否將推定下一跳改為實體線',()=>{
 const {a,doc,fw,gw,l,d}=gatewayImport(),before=JSON.stringify(doc),history=a.S.undo.length;
 const first=a.cfgPlan();
 assert.match(first.html,/Vlan1/);assert.match(first.html,/192\.0\.2\.1/);assert.match(first.blocked,/同一台/);
 a.cfgImport();assert.equal(JSON.stringify(doc),before);
 d.action='update:'+gw.id;
 assert.match(a.cfgPlan().blocked,/實體連線/);
 a.cfgImport();assert.equal(JSON.stringify(doc),before);
 chooseWire(a,'yes');
 const plan=a.cfgPlan();
 assert.equal(plan.blocked,'');assert.equal(plan.wires.length,1);
 assert.deepEqual([plan.wires[0].local,plan.wires[0].remote],['Gi1/0/11','ethernet1/1']);
 assert.doesNotMatch(plan.html,/option value="(?:Vlan1|Gi1\/0\/12)"/);
 assert.equal(JSON.stringify(doc),before);
 a.cfgImport();
 assert.equal(a.S.undo.length,history+1);assert.equal(a.S.undo.at(-1),before);
 assert.deepEqual([doc.nodes.length,doc.links.length,gw.name,gw.type],[2,1,'Core-B','l3']);
 assert.deepEqual(new Set(gw.tags),new Set(['site','L3','L2']));
 assert.deepEqual([l.a,l.ai,l.b,l.bi,l.route,l.kind,l.convertedHop],[fw.id,'ethernet1/1',gw.id,'Gi1/0/11','curve','eth','192.0.2.1']);
 assert.match(l.note,/原有備註\n下一跳 192\.0\.2\.1 · 2 筆路由/);assert.match(l.note,/198\.51\.100\.0\/24/);
 assert.equal(l.nextHop,undefined);
 assert.equal(a.cfgPlan().wires.length,0);a.cfgImport();
 assert.deepEqual([doc.nodes.length,doc.links.length],[2,1]);
});
test('拒絕接線保留虛線，另建或略過不會改動原設備',()=>{
 for(const action of ['update','new','skip']){
  const {a,doc,gw,l,d}=gatewayImport(),prev=JSON.stringify(gw),link=JSON.stringify(l);
  d.action=action==='update'?'update:'+gw.id:action;
  if(action==='update')chooseWire(a,'no');
  assert.equal(a.cfgPlan().blocked,'');
  a.cfgImport();
  assert.equal(JSON.stringify(l),link);assert.equal(doc.links.length,1);
  if(action!=='update')assert.equal(JSON.stringify(gw),prev);
  else assert.equal(gw.name,'Core-B');
  assert.equal(doc.nodes.length,action==='new'?3:2);
 }
});
test('多台同 IP 逐一列出，只有同網段、無效位址或 link-local 不視為同一設備',()=>{
 const {a,doc,gw,d}=gatewayImport();
 const other={...gw,id:'duplicate',name:'<other>',ifs:[{n:'eth1',ip:'192.0.2.1/32'}]};
 doc.nodes.push(other);
 const plan=a.cfgPlan();
 assert.match(plan.html,/&lt;other&gt;/);assert.match(plan.html,/update:duplicate/);assert.ok(plan.blocked);
 d.action='update:duplicate';assert.equal(a.cfgPlan().updates[0].n,other);
 d.action='';d.ifs=[{n:'test',ip:'192.0.2.5/24'},{n:'a',ip:'169.254.1.1/16'},{n:'b',ip:'0.0.0.0'}];
 other.ifs.push(...d.ifs.slice(1));
 assert.doesNotMatch(a.cfgPlan().html,/相同 IP/);
});
test('實體埠可改選，同批重用或被其他線路占用時不得套用',()=>{
 const {a,doc,fw,gw,d}=gatewayImport();
 d.action='update:'+gw.id;chooseWire(a,'yes');chooseWire(a,'Gi1/0/10',0,'local');
 assert.equal(a.cfgPlan().wires[0].local,'Gi1/0/10');
 a.cfgAdd(laterSwitch.replace('Core-B','Core-C').replace('192.0.2.1 ','192.0.2.9 ').replace('198.51.100.1 ','198.51.100.9 '),'c.txt');
 chooseWire(a,'yes',1);
 assert.match(a.cfgPlan().blocked,/重複接線/);
 a.devs[1].on=false;
 const other={...gw,id:'busy',name:'busy',ifs:[]};doc.nodes.push(other);
 a.addLink(fw.id,other.id,'eth',{ai:'ethernet1/1',unassigned:true});
 chooseWire(a,'ethernet1/1',0,'remote');
 assert.match(a.cfgPlan().blocked,/占用/);
 const before=JSON.stringify(doc);a.cfgImport();assert.equal(JSON.stringify(doc),before);
});
test('未產生下一跳節點也會提示，雙向路由只新增一條經同意的線',()=>{
 const {a,doc,gw}=gatewayImport();doc.nodes.splice(doc.nodes.indexOf(gw),1);doc.links.length=0;
 assert.equal(a.cfgPlan().wires.length,0);
 chooseWire(a,'yes');a.cfgImport();
 assert.deepEqual(doc.links.map(l=>[l.kind,l.ai,l.bi]),[['eth','ethernet1/1','Gi1/0/11']]);
});
test('更新推定下一跳時，已轉實體的原線依唯一 IP 改接 Vlan1，免除缺少介面的確認',()=>{
 const {a,doc,gw,l,d}=gatewayImport();
 assert.ok(a.convertNextHop(l));assert.equal(l.bi,'IP');
 const before=JSON.stringify(doc),expected={...l,bi:'Vlan1'};
 d.action='update:'+gw.id;
 const plan=a.cfgPlan();
 assert.doesNotMatch(plan.html,/是否要建立實體連線|請核對|缺少已接線/);
 assert.match(plan.html,/IP → Vlan1/);
 assert.equal(plan.updates[0].keep.length,0);
 assert.equal(JSON.stringify(doc),before);
 a.cfgImport();
 assert.equal(a.S.undo.at(-1),before);
 assert.deepEqual(doc.links,[expected]);
 assert.deepEqual(gw.ifs.filter(i=>i.ip?.split('/')[0]==='192.0.2.1').map(i=>i.n),['Vlan1']);
 assert.ok(!gw.ifs.some(i=>i.n==='IP'));
 a.cfgImport();assert.deepEqual(doc.links,[expected]);
});
test('舊版留下的空白 IP 介面依原線下一跳修復，支援對調兩端',()=>{
 const {a,doc,gw,l,d}=gatewayImport();
 assert.ok(a.convertNextHop(l));
 [l.a,l.b,l.ai,l.bi]=[l.b,l.a,l.bi,l.ai];
 Object.assign(gw,{name:d.name,type:d.ntype,note:'',ifs:[...d.ifs,{n:'IP',ip:'',vlan:''}]});
 d.action='update:'+gw.id;
 const expected={...l,ai:'Vlan1'};
 assert.match(a.cfgPlan().html,/IP → Vlan1/);
 a.cfgImport();assert.deepEqual(doc.links,[expected]);
 assert.ok(!gw.ifs.some(i=>i.n==='IP'));
});
test('同 IP 有多個候選、舊線無依據、目標已接線或 IP 不符時，保留原介面並要求確認',()=>{
 for(const reason of ['duplicate','unknown','busy','missing']){
  const {a,doc,gw,l,d}=gatewayImport();
  assert.ok(a.convertNextHop(l));
  if(reason==='duplicate')d.ifs.push({n:'Vlan99',ip:'192.0.2.1/32'});
  else{
   Object.assign(gw,{name:d.name,type:d.ntype,note:'',ifs:[...d.ifs,{n:'IP',ip:''}]});
   if(reason==='unknown')delete l.convertedHop;
   if(reason==='busy')doc.links.push({...l,id:'busy',bi:'Vlan1'});
   if(reason==='missing')d.ifs=d.ifs.filter(i=>i.n!=='Vlan1');
  }
  d.action='update:'+gw.id;
  const before=JSON.stringify(doc),plan=a.cfgPlan();
  assert.match(plan.html,/將保留介面「IP」/);
  assert.doesNotMatch(plan.html,/IP → Vlan1/);
  assert.deepEqual(plan.updates[0].keep.map(i=>i.n),['IP']);
  a.cfgImport();assert.equal(JSON.stringify(doc),before);
  a.S.accept=true;a.cfgImport();assert.equal(l.bi,'IP');
  assert.ok(gw.ifs.some(i=>i.n==='IP'));
 }
});
test('原線改接實體介面時，同批新增的接線不可重複使用該埠',()=>{
 const {a,doc,gw,l,d,fw}=gatewayImport();
 assert.ok(a.convertNextHop(l));
 doc.nodes.push({...fw,id:'other',name:'Other',ifs:[{n:'ethernet1/1',ip:'192.0.2.3/24'}]});
 d.ifs.find(i=>i.n==='Vlan1').n='Gi1/0/9';
 d.action='update:'+gw.id;
 chooseWire(a,'yes');
 assert.doesNotMatch(a.cfgPlan().html,/option value="Gi1\/0\/9"/);
 chooseWire(a,'Gi1/0/9',0,'local');
 assert.match(a.cfgPlan().blocked,/占用/);
});
test('VSF 堆疊可沿用推定節點為首台，網路層只問一次接線',()=>{
 const {a,doc,gw,l}=gatewayImport();a.reset();a.S.drawingLayer='network';
 const text=config('VSF-Core').replace('198.51.100.1/24','192.0.2.1/24');
 a.cfgAdd(text,'stack.txt');
 const d=a.devs[0];d.vsfMode='stack';d.action='update:'+gw.id;
 assert.equal((a.cfgPlan().html.match(/是否要建立實體連線/g)||[]).length,1);
 chooseWire(a,'yes');chooseWire(a,'1/1/28',0,'local');a.cfgImport();
 const g=doc.groups[0];
 assert.equal(g.members[0],gw.id);assert.equal(doc.nodes.length,4);
 assert.deepEqual([l.kind,l.b,l.bi],['eth',gw.id,'1/1/28']);
 d.action='update:'+g.id;
 assert.equal(a.cfgPlan().updates.length,3);
 a.cfgImport();assert.equal(doc.nodes.length,4);assert.equal(doc.links.length,3);
});
test('後匯入的防火牆勾選產生下一跳並同意接線，只會產生一條實體線',()=>{
 const a=importer(),doc=a.D();
 a.cfgAdd(laterSwitch,'core.txt');a.cfgImport();a.reset();
 a.cfgAdd(gaiaRoutes,'fw.txt');a.cfgState.nextHops=true;
 chooseWire(a,'yes');a.cfgImport();
 assert.equal(doc.nodes.length,2);
 assert.deepEqual(doc.links.map(l=>[l.kind,l.convertedHop]),[['eth','192.0.2.1']]);
});

test('混合 LOG 從任一入口都先比對 IP，確認後才預覽鄰居，保留現有位置',()=>{
 for(const from of ['config','neighbors']){
  const {a,doc,gw}=gatewayImport();a.reset();a.S.reviewNB=true;
  const input=laterSwitch+'\nCore-B#show cdp neighbors\n'+readFileSync(new URL('guide/cisco-cdp.txt',import.meta.url),'utf8');
  if(from==='config')a.cfgAdd(input,'mixed.log');
  else{a.startNeighbors();a.lldpAdd(input,'mixed.log');a.reviewNeighborFiles();assert.equal(a.S.preview,'cfg')}
  const original=JSON.stringify(doc);
  const d=a.currentConfig.devs[0];
  assert.equal(d.neighbors.rows.length,2);assert.match(a.cfgPlan().blocked,/同一台/);
  a.cfgImport();assert.equal(JSON.stringify(doc),original);
  d.action='update:'+gw.id;chooseWire(a,'no');a.cfgImport();
  assert.equal(gw.name,'Core-B');assert.equal(a.S.preview,'lldp');
  assert.equal(doc.nodes.length,2);assert.equal(doc.links.length,1);
  const plan=a.lldpPlan();assert.equal(plan.names.get('core-b').node.id,gw.id);
  assert.equal(plan.links.length,2);
  a.lldpImport();assert.equal(doc.nodes.length,3);assert.equal(doc.links.length,3);
 }
});
test('合併推定端點到交換器，保留位置、路由、線路和討論點，允許改選接入埠',()=>{
 const {a,doc,gw,l,d}=gatewayImport();
 assert.ok(a.convertNextHop(l));
 const sw={id:'core',name:d.name,type:d.ntype,ifs:d.ifs,routes:d.routes,tags:['L3'],x:12,y:34};
 doc.nodes.push(sw);doc.disc.pins=[{target:gw.id,num:1}];
 const ids=[sw.id,gw.id],before=JSON.stringify(doc),undo=a.S.undo.length;
 const plan=a.endpointMergePlan(doc,ids,sw.id);
 assert.equal(plan.changes[0].choice,'Gi1/0/11');
 assert.equal(JSON.stringify(doc),before);
 assert.equal(a.applyEndpointMerge(doc,ids,sw.id,new Map([[l.id,'Vlan1']])),false);
 assert.equal(a.applyEndpointMerge(doc,ids,sw.id,new Map([[l.id,'Gi1/0/10']])),true);
 const kept=doc.nodes.find(n=>n.id===sw.id);
 assert.deepEqual([kept.name,kept.x,kept.y,kept.routes.length],['Core-B',12,34,1]);
 assert.equal(kept.ifs.filter(i=>i.ip?.startsWith('192.0.2.1/')).length,1);
 assert.ok(!kept.ifs.some(i=>i.n==='IP'));assert.ok(kept.tags.includes('site'));
 assert.deepEqual(doc.links,[{...l,b:sw.id,bi:'Gi1/0/10'}]);assert.equal(doc.disc.pins[0].target,sw.id);
 assert.equal(a.S.undo.length,undo+1);assert.equal(a.S.undo.at(-1),before);
});
test('三端點合併保留不同接線與同名介面的衝突資料，去除重複及內部連線',()=>{
 const a=importer(),doc=a.D();a.S.mode='draw';
 const ids=['a','b','c'];
 doc.nodes=[...ids,'d','e'].map((id,j)=>({id,type:'sw',name:id,ifs:[{n:'Gi1',ip:j===2?'192.0.2.2/24':'192.0.2.1/24'}],routes:[{dst:'default',gw:'192.0.2.254',ifn:'Gi1'}],tags:[id],note:'note-'+id}));
 const line=(id,x,y)=>({id,a:x,b:y,ai:'Gi1',bi:'Gi1',kind:'eth',note:id});
 doc.links=[line('first','a','d'),line('dup','d','b'),line('same','b','c'),line('other','c','e')];
 doc.disc.pins=[{target:'dup'},{target:'same'},{target:'other'}];
 const p=a.endpointMergePlan(doc,ids,'a');
 assert.equal(p.inside.length,1);assert.equal(p.duplicates.size,1);assert.equal(p.warnings.length,1);
 assert.equal(a.applyEndpointMerge(doc,ids,'a'),true);
 const n=doc.nodes[0];
 assert.deepEqual(n.tags,ids);assert.match(n.note,/note-c/);
 assert.deepEqual(n.ifs.map(i=>i.ip),['192.0.2.1/24','192.0.2.2/24']);
 assert.deepEqual(n.routes.map(r=>r.ifn),['Gi1','Gi1-2']);
 assert.deepEqual(doc.links.map(l=>[l.a,l.ai,l.b]),[['a','Gi1','d'],['a','Gi1-2','e']]);
 assert.match(doc.links[0].note,/dup/);
 assert.deepEqual(doc.disc.pins.map(p=>p.target),['first','a','other']);
});
test('過期、唯讀、討論模式與移除受保護設備不會套用合併',()=>{
 const {a,doc,gw,fw}=gatewayImport(),ids=[gw.id,fw.id];
 const before=JSON.stringify(doc);
 a.readOnly(true);assert.equal(a.applyEndpointMerge(doc,ids,fw.id),false);a.readOnly(false);
 a.S.mode='disc';assert.equal(a.applyEndpointMerge(doc,ids,fw.id),false);a.S.mode='draw';
 assert.equal(a.applyEndpointMerge(doc,[fw.id,'missing'],fw.id),false);
 assert.equal(a.applyEndpointMerge({...doc},ids,fw.id),false);
 assert.equal(JSON.stringify(doc),before);
 gw.group='g';assert.equal(a.applyEndpointMerge(doc,ids,fw.id),false);
});

const fortiRoutes=`config system global
 set hostname FW-B
end
config system interface
 edit "port1"
 set ip 192.0.2.3 255.255.255.0
 next
end
config router static
 edit 1
 set gateway 192.0.2.1
 set device "port1"
 next
 edit 2
 set gateway 192.0.2.4
 set status disable
 next
end`;
test('firewall gateway expansion is optional and deduplicates routes on repeated updates',()=>{
  const a=importer(),doc=a.D();
  a.cfgAdd(gaiaRoutes,'fw.txt');
  a.cfgImport();
  assert.equal(doc.nodes.length,1);
  assert.equal(doc.links.length,0);
  assert.equal(doc.nodes[0].routes.length,5);
  a.devs[0].action='update:'+doc.nodes[0].id;
  a.cfgState.nextHops=true;
  a.cfgImport();
  a.cfgImport();
  assert.equal(doc.nodes.length,2);
  assert.match(doc.nodes[1].name,/推定/);
  assert.equal(doc.nodes[1].ifs[0].ip,'192.0.2.1');
  assert.equal(doc.links.length,1);
  const [l]=doc.links;
  assert.equal(l.nextHop,'192.0.2.1');
  assert.equal(l.kind,'dash');
  assert.ok(!l.ai&&!l.bi);
  assert.equal(l.label,'eth0 · 2 筆路由');
});
test('下一跳改成一般連結後保留走線與路由明細，再匯入不重建虛線',()=>{
  const a=importer(),doc=a.D();
  a.S.mode='draw';
  a.cfgAdd(gaiaRoutes,'fw.txt');
  a.cfgState.nextHops=true;
  a.cfgImport();
  const [fw]=doc.nodes,[l]=doc.links;
  fw.routes[0].note='ISP <A>';
  const original=JSON.stringify(fw.routes);
  l.note='既有備註';l.route='curve';
  const undo=a.S.undo.length,id=l.id;
  assert.equal(a.convertNextHop(l),true);
  assert.equal(a.S.undo.length,undo+1);
  assert.equal(JSON.parse(a.S.undo.at(-1)).links[0].nextHop,'192.0.2.1');
  assert.equal(a.editableCable(l),true);
  assert.equal(l.nextHop,undefined);
  assert.deepEqual([l.id,l.kind,l.ai,l.bi,l.label,l.route],[id,'eth','eth0','IP','','curve']);
  assert.equal(l.note,'既有備註\n下一跳 192.0.2.1 · 2 筆路由\n0.0.0.0/0 · eth0 · ISP <A>\n198.51.100.0/24 · eth0');
  assert.equal(JSON.stringify(fw.routes),original);
  assert.equal(a.convertNextHop(l),false);
  l.note+='\n已核對';
  a.devs[0].action='update:'+fw.id;
  a.cfgImport();
  assert.equal(doc.links.length,1);
  assert.match(doc.links[0].note,/已核對$/);
});
test('唯讀不能轉換下一跳，多個出口或已占用的介面留給使用者指定',()=>{
  const a=importer(),doc=a.D();
  a.S.mode='draw';
  a.cfgAdd(gaiaRoutes,'fw.txt');
  a.cfgState.nextHops=true;
  a.cfgImport();
  const [fw,gw]=doc.nodes,[l]=doc.links;
  a.readOnly(true);
  assert.equal(a.convertNextHop(l),false);
  assert.equal(l.kind,'dash');
  a.readOnly(false);
  fw.ifs.push({n:'eth1',ip:''});
  fw.routes[0].ifn='eth1';
  a.addLink(fw.id,gw.id,'eth',{bi:'IP',unassigned:true});
  assert.equal(a.convertNextHop(l),true);
  assert.equal(l.ai,'');
  assert.equal(l.bi,'');
  assert.match(l.note,/eth1/);
  assert.match(l.note,/eth0/);
});
test('selected firewalls share a gateway, reuse a unique existing address and skip ambiguous addresses',()=>{
  for(const existing of [0,1,2]){
    const a=importer(),doc=a.D();
    for(let i=0;i<existing;i++)doc.nodes.push({id:'r'+i,name:'Router'+i,type:'router',x:-1500,y:i*200,ifs:[{n:'eth1',ip:'192.0.2.1/24'}],routes:[]});
    a.cfgAdd(gaiaRoutes,'fw.txt');
    a.cfgAdd(fortiRoutes,'fw.conf');
    assert.equal(a.devs.length,2);
    a.devs[1].on=false;
    assert.equal(a.cfgHopPlan(a.cfgPlan().devs)[0].count,2);
    a.devs[1].on=true;
    assert.deepEqual(a.cfgHopPlan(a.cfgPlan().devs).map(h=>[h.ip,h.count]),[['192.0.2.1',3]]);
    a.cfgState.nextHops=true;
    a.cfgImport();
    assert.equal(doc.nodes.length,2+Math.max(1,existing));
    assert.equal(doc.links.length,existing===2?0:2);
    if(existing===1)assert.ok(doc.links.every(l=>l.b==='r0'));
    if(!existing)assert.equal(doc.links[0].b,doc.links[1].b);
  }
});

function config(host,ids=[1,2,3]){
  return `!Version ArubaOS-CX FL.10.13.1161
hostname ${host}
vsf secondary-member ${ids.at(-1)}
${ids.map(id=>`vsf member ${id}
    type jl658a
    link 1 ${id}/1/25
    link 2 ${id}/1/26`).join('\n')}
interface mgmt
    ip static 192.0.2.5/24
interface lag 1
    vlan trunk allowed 10,20
${ids.map(id=>`interface ${id}/1/1
    lag 1
interface ${id}/1/25
    no shutdown
interface ${id}/1/28
    vlan access 1`).join('\n')}
interface vlan 10
    ip address 198.51.100.1/24
ip route 0.0.0.0/0 198.51.100.254
`;
}

test('reimport updates the selected stack in place only when the member IDs match',()=>{
  const a=importer();
  a.cfgAdd(config('Stack'),'stack.txt');
  a.devs[0].vsfMode='stack';a.cfgImport();
  const group=a.D().groups[0],ids=group.members.slice();
  assert.deepEqual(a.S.highlighted,ids);
  a.reset();a.cfgAdd(config('Stack').replace('192.0.2.5','192.0.2.6'),'new.txt');
  a.devs[0].vsfMode='stack';
  assert.ok(a.cfgPlan().blocked);
  a.devs[0].action='update:'+group.id;
  assert.equal(a.cfgPlan().updates.length,3);
  a.cfgImport();
  assert.deepEqual(a.D().nodes.map(n=>n.id),ids);
  assert.deepEqual(a.S.highlighted,[]);
  assert.ok(a.D().nodes[0].ifs.some(i=>i.ip==='192.0.2.6/24'));
  assert.equal(a.D().nodes[0].tags.filter(t=>t==='L2').length,1);
  a.reset();a.cfgAdd(config('Stack',[1,2]),'two.txt');
  Object.assign(a.devs[0],{vsfMode:'stack',action:'update:'+group.id});
  assert.ok(a.cfgPlan().blocked);
});

const fixture=file=>readFileSync(new URL('guide/'+file,import.meta.url),'utf8');
test('duplicate name requires a decision, and a connected removed port survives an approved update',()=>{
  const a=importer(),config=fixture('core-a.txt');
  a.cfgAdd(config,'a.txt');a.cfgAdd(config.replace('Core-A','Core-B'),'b.txt');a.cfgImport();
  const [n,peer]=a.D().nodes;
  const link=a.addLink(n.id,peer.id,'eth',{ai:'1/1/2',bi:'1/1/1'});
  a.reset();a.cfgAdd(config.replace('1/1/2','1/1/3').replace('192.0.2.1/','192.0.2.11/'),'again.txt');
  assert.ok(a.cfgPlan().blocked);
  a.devs[0].action='skip';assert.equal(a.cfgPlan().devs.length,0);
  a.devs[0].action='update:'+n.id;
  const plan=a.cfgPlan();
  assert.deepEqual(plan.updates[0].keep.map(i=>i.n),['1/1/2']);
  assert.match(plan.html,/192\.0\.2\.11/);
  const before=JSON.stringify(a.D());
  a.cfgImport();assert.equal(JSON.stringify(a.D()),before);
  a.S.accept=true;a.cfgImport();
  assert.equal(a.D().nodes.length,2);
  assert.ok(n.ifs.some(i=>i.n===link.ai));
  assert.ok(n.ifs.some(i=>i.n==='1/1/3'));
  assert.equal(a.D().links[0].id,link.id);
  assert.equal(a.S.undo.at(-1),before);
});

test('two promptless CDP files each require a host and resolve their ports separately',()=>{
  const a=importer(),st=a.startNeighbors(),cdp=fixture('cisco-cdp.txt');
  a.lldpAdd(cdp,'east.txt');a.lldpAdd(cdp.replaceAll('East','West'),'west.txt');
  st.sources[0].host='Core-East';
  assert.ok(a.lldpPlan().blocked);
  st.sources[1].host='Core-West';
  const plan=a.lldpPlan();
  assert.equal(plan.blocked,false);
  assert.equal(plan.links.length,4);
  for(const l of plan.links)assert.ok(l.B.includes(l.A.split('-')[1]));
});

test('same-name LLDP endpoints require a specific device instead of the first match',()=>{
  const a=importer(),config=fixture('core-a.txt');
  a.cfgAdd(config,'a.txt');a.cfgImport();a.reset();
  a.cfgAdd(config,'copy.txt');a.devs[0].action='new';a.cfgImport();
  const st=a.startNeighbors();
  a.lldpAdd(fixture('neighbors.txt'),'lldp.txt');
  assert.ok(a.lldpPlan().blocked);
  const chosen=a.D().nodes[1];
  st.targets.set('core-a',chosen.id);
  assert.equal(a.lldpPlan().blocked,false);
  a.lldpImport();
  assert.equal(a.D().links.length,2);
  assert.ok(a.D().links.every(l=>l.a===chosen.id));
});

test('two independent VSF choices are required before changing the drawing',()=>{
  const {cfgAdd,cfgImport,devs,D,S,vsfChoice,roleOf}=importer();
  cfgAdd(config('Lab-A'),'a.txt');
  cfgAdd(config('Lab-B').replaceAll('\n','\r\n'),'b.txt');
  assert.match(vsfChoice(devs[0],0),/建立 3 台堆疊/);
  devs[0].vsfMode='stack';
  cfgImport();
  assert.equal(D().nodes.length,0);
  assert.equal(S.undo.length,0);
  devs[1].vsfMode='stack';
  cfgImport();
  assert.equal(S.undo.length,1);
  assert.equal(D().nodes.length,6);
  assert.equal(D().links.length,4);
  assert.ok(D().links.every(l=>l.kind==='stack'&&!l.ai&&!l.bi));
  assert.deepEqual(D().groups.map(g=>g.name),['Lab-A','Lab-B']);
  assert.ok(D().nodes[3].x>D().nodes[0].x);
  S.doc=JSON.parse(JSON.stringify(D()));
  for(const g of D().groups){
    const nodes=g.members.map(id=>D().nodes.find(n=>n.id===id));
    assert.match(roleOf(nodes[2]).label,/備援/);
    assert.doesNotMatch(roleOf(nodes[1]).label,/備援/);
    assert.deepEqual(nodes.map(n=>n.routes.length),[1,0,0]);
    assert.equal(nodes[0].routes[0].ifn,'vlan10');
    assert.equal(nodes.flatMap(n=>n.ifs).filter(i=>i.ip).length,2);
    assert.match(nodes[0].ifs.find(i=>i.n==='lag1').vlan,/1\/1\/1\+2\/1\/1\+3\/1\/1/);
    for(const [i,n] of nodes.entries()){
      assert.equal(n.name,g.name+'-'+(i+1));
      assert.equal(n.group,g.id);
      const ports=n.ifs.filter(p=>p.n.includes('/'));
      assert.equal(ports.length,4);
      assert.ok(ports.every(p=>p.n.startsWith((i+1)+'/')));
      assert.deepEqual(ports.filter(p=>p.vsfLink).map(p=>p.vsfLink),[1,2]);
      assert.equal(n.ver,'ArubaOS-CX FL.10.13.1161');
    }
  }
});

test('mixed modes, duplicate files and sparse IDs preserve the requested topology',()=>{
  const {cfgAdd,cfgImport,devs,D,addStackMember}=importer();
  cfgAdd(config('Lab-A',[3,1]));
  cfgAdd(config('Lab-B'));
  cfgAdd(config('Lab-B'));
  devs[0].vsfMode='stack';
  devs[1].vsfMode='single';
  assert.equal(devs[2].on,false);
  cfgImport();
  assert.deepEqual(D().nodes.map(n=>n.name),['Lab-A-1','Lab-A-3','Lab-B']);
  const single=D().nodes[2];
  assert.equal(single.group,null);
  assert.match(single.note,/VSF 3 台/);
  assert.deepEqual(single.ifs,devs[1].ifs);
  const extra=addStackMember(D().groups[0]);
  assert.equal(extra.name,'Lab-A-4');
  assert.ok(extra.ifs.every(i=>i.n.startsWith('4/1/')));
});

test('single member and ordinary Aruba configs use the original import; VSX still pairs',()=>{
  const {cfgAdd,cfgImport,devs,D,vsfChoice}=importer();
  cfgAdd(config('Solo',[1]));
  cfgAdd(readFileSync(new URL('guide/core-a.txt',import.meta.url),'utf8'));
  for(const role of ['primary','secondary']){
    cfgAdd(`!Version ArubaOS-CX FL.10
hostname Pair-${role}
vsx
    role ${role}
    system-mac 02:00:00:00:00:01
    inter-switch-link lag 1`);
  }
  assert.equal(devs.length,4);
  assert.ok(devs.every(d=>!vsfChoice(d,0)));
  cfgImport();
  assert.equal(D().nodes.length,4);
  assert.equal(D().groups.length,1);
  assert.equal(D().groups[0].vendor,'vsx');
  assert.equal(D().links[0].label,'ISL');
});

test('LLDP resolves the stack hostname to the correct member by local and remote port',()=>{
  const {cfgAdd,cfgImport,devs,D,neighbors}=importer();
  cfgAdd(config('Lab-A'));
  cfgAdd(config('Lab-B'));
  for(const d of devs)d.vsfMode='stack';
  cfgImport();
  neighbors([{host:'Lab-A',lport:'2/1/1',name:'Lab-B',rport:'3/1/1'},
    {host:'Lab-B',lport:'3/1/1',name:'Lab-A',rport:'2/1/1'}]);
  const links=D().links.filter(l=>l.kind==='eth');
  assert.equal(D().nodes.length,6);
  assert.equal(links.length,1);
  assert.deepEqual([links[0].a,links[0].b],[D().nodes[1].id,D().nodes[5].id]);
});

function stackedLink(){
  const a=importer();
  a.S.mode='draw';
  a.cfgAdd(config('IT-6300M',[1,3,5]),'stack.txt');a.devs[0].vsfMode='stack';a.cfgImport();
  const {nodes,groups}=a.D(),[from,target,third]=nodes;
  const sw={id:'sw',name:'SW1',type:'sw',x:0,y:0,ifs:[{n:'Gi1/0/1',ip:'192.0.2.1/30'}],routes:[]};
  nodes.push(sw);
  const src=from.ifs.find(i=>i.n==='1/1/28'),dest=target.ifs.find(i=>i.n==='3/1/28');
  Object.assign(src,{ip:'192.0.2.2/30',note:'keep me'});
  Object.assign(dest,{vlan:'access 10',note:'target note'});
  const link=a.addLink(sw.id,from.id,'eth',{ai:'Gi1/0/1',bi:src.n,label:'test'});
  Object.assign(link,{speed:'10G',route:'arc1',aiX:5,aiY:9,biX:70,biY:20});
  const choice={side:'b',from:from.id,group:groups[0].id,port:src.n,ip:src.ip,id:target.id,name:dest.n,moveIP:false};
  return {...a,from,target,third,sw,link,src,dest,choice};
}

test('右鍵插入設備保留原來兩端、IP、線材與標籤位置，只需復原一次',()=>{
 const a=stackedLink(),{link,src,sw,from}=a;
 const before=JSON.stringify(a.D());
 const inserted=a.insertCableDevice(link,'sw',{x:100,y:100});
 const tail=a.D().links.find(t=>t.a===inserted.id);
 assert.deepEqual([link.a,link.ai,tail.b,tail.bi],[sw.id,'Gi1/0/1',from.id,src.n]);
 assert.equal(link.b,inserted.id);
 assert.ok(link.bi&&tail.ai&&link.bi!==tail.ai);
 assert.deepEqual([link.label,link.speed,tail.speed,link.media,tail.media],['test','10G','10G','rj45','rj45']);
 assert.deepEqual([link.aiX,link.biX,tail.biX,tail.biY,src.ip],[5,undefined,70,20,'192.0.2.2/30']);
 assert.equal(a.S.undo.at(-1),before);
});

test('插入既有交換器沿用兩個空閒埠，保留既有接線、備註和設備資料，且能一次復原',()=>{
 const a=stackedLink(),{link}=a,doc=a.D();
 const mid={id:'mid',type:'sw',name:'SW2',x:10,y:20,ifs:['Gi1','Gi2','Gi3','Gi4','mgmt'].map(n=>({n,ip:'',note:'keep'}))};
 mid.ifs.push({n:'Port-channel1',members:['Gi4']});
 doc.nodes.push(mid);
 const old=a.addLink(mid.id,a.sw.id,'eth',{ai:'Gi1',unassigned:true});
 link.note='下一跳 192.0.2.2';
 const before=JSON.stringify(doc),ports=JSON.stringify(mid.ifs),oldWire=JSON.stringify(old),count=doc.nodes.length;
 assert.deepEqual(a.insertPorts(link,mid).map(i=>i.n),['Gi2','Gi3']);
 const pos={x:108,y:120},choice={id:mid.id,left:'Gi3',right:'Gi2'};
 for(const invalid of [{id:a.sw.id},{left:'Gi1'},{left:'Gi2'},{left:'Gi4'},{right:'unknown'}]){
  assert.equal(a.insertCableDevice(link,'sw',pos,{...choice,...invalid}),undefined);
  assert.equal(JSON.stringify(doc),before);
 }
 a.readOnly(true);
 assert.equal(a.insertCableDevice(link,'sw',pos,choice),undefined);
 a.readOnly(false);
 assert.equal(a.insertCableDevice(link,'sw',pos,choice).id,mid.id);
 const tail=doc.links.at(-1);
 assert.equal(doc.nodes.length,count);
 assert.deepEqual([link.a,link.bi,link.b,tail.a,tail.ai,tail.bi,tail.b],[a.sw.id,'Gi3',mid.id,mid.id,'Gi2',a.src.n,a.from.id]);
 assert.deepEqual([mid.x,mid.y,link.note,tail.speed,tail.biX],[108,120,'下一跳 192.0.2.2','10G',70]);
 assert.equal(JSON.stringify(mid.ifs),ports);
 assert.equal(JSON.stringify(old),oldWire);
 assert.equal(a.S.undo.at(-1),before);
});

test('既有設備插入 FC 線只能選用 WWN 埠，鎖定位置時不移動設備',()=>{
 const a=importer(),doc=a.D();
 a.S.mode='draw';a.S.lockNodes=true;
 for(const id of ['a','b','mid'])doc.nodes.push({id,type:'sansw',name:id,x:24,y:72,
  ifs:[{n:'fc0',wwn:'10:00:00:00:00:00:00:01'},{n:'eth1',ip:'192.0.2.5'}]});
 const l=a.addLink('a','b','eth',{ai:'fc0',bi:'fc0',noMirror:true});
 Object.assign(l,{media:'fc',fcNote:'Fabric A',speed:'16G'});
 const n=doc.nodes[2];
 assert.deepEqual(a.insertPorts(l,n).map(i=>i.n),['fc0']);
 assert.equal(a.insertCableDevice(l,'sansw',null,{id:n.id,left:'eth1',right:''}),undefined);
 a.insertCableDevice(l,'sansw',{x:120,y:240},{id:n.id,left:'fc0',right:''});
 assert.deepEqual([n.x,n.y,n.ifs.length,n.ifs[0].wwn,n.ifs[2].wwn],[24,72,3,'10:00:00:00:00:00:00:01','']);
 assert.deepEqual([l.bi,doc.links[1].ai,doc.links[1].media,doc.links[1].fcNote],['fc0',n.ifs[2].n,'fc','Fabric A']);
});

test('LACP 圖依左右位置排列設備，反向接線的介面欄位與平行線選項仍對應正確',()=>{
 const a=stackedLink(),{link,sw,from}=a;
 sw.x=from.x+200;
 sw.name='SW<2>';
 const form=()=>a.lacpForm(link,[sw,from],a.lacpPeers(link));
 const single=form();
 assert.match(single,/class="lacp-choice" hidden/);
 assert.ok(single.indexOf('<b>'+from.name+'</b>')<single.indexOf('<b>SW&lt;2&gt;</b>'));
 assert.match(single,/id="lacp01"[^>]*value="1\/1\/28".*原線路.*id="lacp00"[^>]*value="Gi1\/0\/1"/s);
 assert.match(single,/id="lacp11".*新增線路.*id="lacp10"/s);
 a.addLink(from.id,sw.id,'eth',{ai:'1/1/12',bi:'Gi1/0/2'});
 assert.match(form(),/沿用　1\/1\/12 ↔ Gi1\/0\/2/);
 sw.x=from.x-200;
 assert.match(form(),/沿用　Gi1\/0\/2 ↔ 1\/1\/12/);
});

test('LACP 可新增第二條實體線，保留原設定並避開既有群組、占用及 VSF 互連埠',()=>{
 const a=stackedLink(),{link,sw,from,src}=a;
 sw.ifs.push({n:'Po1',members:['Gi1/0/8']},{n:'Gi1/0/8'},{n:'Gi1/0/9'});
 a.addLink(sw.id,a.target.id,'eth',{ai:'Gi1/0/9',bi:'3/1/1'});
 const first=[link.ai,link.bi],before=JSON.stringify(a.D());
 for(const invalid of [['Gi1/0/8','1/1/12'],['Gi1/0/9','1/1/12'],['Gi1/0/2','1/1/1'],['Gi1/0/2','1/1/28'],['Gi1/0/2','1/1/25'],['Gi1/0/2','3/1/1']]){
  assert.ok(a.applyLinkLacp(link,first,invalid));
  assert.equal(JSON.stringify(a.D()),before);
 }
 assert.equal(a.applyLinkLacp(link,first,['Gi1/0/2','1/1/12']),'');
 assert.deepEqual(sw.ifs.find(i=>i.n==='Port-channel2').members,['Gi1/0/1','Gi1/0/2']);
 assert.deepEqual(from.ifs.find(i=>i.n==='Port-channel1').members,['1/1/28','1/1/12']);
 assert.deepEqual([a.D().links.at(-1).speed,link.label,src.ip],['10G','test','192.0.2.2/30']);
 assert.equal(a.S.undo.at(-1),before);
});

test('LACP 沿用反向平行線並允許改接 lag 邏輯介面，保留舊的 lag 資料',()=>{
 const a=stackedLink(),{link,sw,from}=a;
 const lag=from.ifs.find(i=>i.n==='lag1'),original={...lag};
 link.bi='lag1';
 const other=a.addLink(from.id,sw.id,'eth',{ai:'1/1/12',bi:'Gi1/0/2'});
 const count=a.D().links.length;
 other.speed='1G';
 assert.deepEqual(a.lacpPeers(link),[]);
 other.speed='10G';
 assert.deepEqual(a.lacpPeers(link),[other]);
 assert.equal(a.applyLinkLacp(link,[link.ai,'1/1/28'],[],other),'');
 assert.equal(a.D().links.length,count);
 assert.equal(link.bi,'1/1/28');
 assert.deepEqual(lag,original);
 assert.deepEqual(sw.ifs.find(i=>i.n==='Port-channel1').members,['Gi1/0/1','Gi1/0/2']);
 assert.deepEqual(from.ifs.find(i=>i.n==='Port-channel1').members,['1/1/28','1/1/12']);
});

function stackLacpDemo(){
 const a=importer();
 a.S.mode='draw';
 Object.assign(a.D(),JSON.parse(readFileSync(new URL('guide/stack-lacp-demo.json',import.meta.url),'utf8')));
 const [server,one,two,three]=a.D().nodes,[first,second]=a.D().links;
 return {...a,server,one,two,three,first,second};
}

test('跨堆疊 LACP 沿用反向線，從任一條開始都只聚合各成員本機的埠',()=>{
 for(const reverse of [false,true]){
  const a=stackLacpDemo(),{server,one,two,three}=a;
  const [l,other]=reverse?[a.second,a.first]:[a.first,a.second];
  three.ifs.push({n:'Po1.120'});
  const before=JSON.stringify(a.D()),oldLinks=structuredClone(a.D().links);
  const peers=a.lacpPeers(l);
  assert.deepEqual(peers,[other]);
  const form=a.lacpForm(l,reverse?[two,server]:[server,one],peers);
  assert.match(form,/SW1 堆疊/);
  assert.match(form,/Port-channel2/);
  assert.match(form,reverse?/沿用　eth0 ↔ SW1-1 · Gi1\/0\/1/:/沿用　eth1 ↔ SW1-2 · Gi2\/0\/1/);
  assert.equal(a.applyLinkLacp(l,[l.ai,l.bi],[],other),'');
  assert.deepEqual(a.D().links,oldLinks);
  assert.deepEqual(server.ifs.at(-1).members.sort(),['eth0','eth1']);
  assert.equal(server.ifs.at(-1).n,'bond1');
  for(const [i,m] of [one,two].entries()){
   const ch=m.ifs.at(-1);
   assert.equal(ch.n,'Port-channel2');assert.equal(ch.bondMode,'lacp');
   assert.deepEqual(ch.members,['Gi'+(i+1)+'/0/1']);
   assert.equal(m.ifs.length,5);
  }
  assert.equal(three.ifs.length,5);
  assert.deepEqual(a.S.undo,[before]);
  assert.ok(a.applyLinkLacp(l,[l.ai,l.bi],[],other));
 }
});

test('跨堆疊 LACP 可接第三台或同名埠，保留線材、走線與原本第二條線',()=>{
 const a=stackLacpDemo(),{server,one,three,first,second}=a;
 Object.assign(first,{speed:'10G',media:'fiber',route:'arc1'});
 three.ifs.push({n:'Gi1/0/1',ip:'192.0.2.1/24'});
 const old=structuredClone(second);
 assert.equal(a.applyLinkLacp(first,[first.ai,first.bi],['eth2','Gi1/0/1'],null,[server.id,three.id]),'');
 const extra=a.D().links.at(-1);
 assert.deepEqual([extra.a,extra.b,extra.ai,extra.bi,extra.speed,extra.media,extra.route],
  [server.id,three.id,'eth2','Gi1/0/1','10G','fiber','arc1']);
 assert.deepEqual(one.ifs.at(-1).members,['Gi1/0/1']);
 assert.deepEqual(three.ifs.at(-1).members,['Gi1/0/1']);
 assert.equal(three.ifs.at(-2).ip,'192.0.2.1/24');
 assert.deepEqual(second,old);
 assert.equal(a.addStackMember(a.D().groups[0]).ifs.some(i=>i.n==='Port-channel1'),false);
});

test('兩端各自為堆疊及 VSF，可在兩側分別指定成員或沿用反向線',()=>{
 for(const reuse of [false,true]){
  const a=stackedLink(),{sw,from,target,link,dest}=a;
  const next=a.makeStack(sw,2),left=a.D().nodes.find(n=>n.id===next.members[1]);
  const other=reuse?a.addLink(target.id,left.id,'eth',{ai:dest.n,bi:'Gi2/0/1'}):null;
  if(reuse)assert.deepEqual(a.lacpPeers(link),[other]);
  const form=a.lacpForm(link,[sw,from],a.lacpPeers(link));
  assert.match(form,/id="lacpMember0"/);assert.match(form,/id="lacpMember1"/);
  assert.equal(a.applyLinkLacp(link,[link.ai,link.bi],['Gi2/0/1',dest.n],other,[left.id,target.id]),'');
  for(const [n,port] of [[sw,link.ai],[from,link.bi],[left,'Gi2/0/1'],[target,dest.n]]){
   assert.deepEqual(n.ifs.find(i=>i.n==='Port-channel1').members,[port]);
  }
  assert.equal(dest.note,'target note');
 }
});

test('跨堆疊 LACP 排除不同組、組內互連、速率不符、占用及失效的第二條線',()=>{
 const a=stackLacpDemo(),{server,one,two,three,first,second}=a;
 const external={id:'external',type:'sw',name:'other',ifs:[],routes:[]};
 a.D().nodes.push(external);a.makeStack(external,2);
 const outside=a.addLink(server.id,external.id,'eth',{ai:'eth3',bi:'Gi1/0/1'});
 const internal=a.addLink(one.id,two.id,'eth',{ai:'Gi1/0/2',bi:'Gi2/0/2'});
 first.speed='10G';second.speed='1G';
 assert.deepEqual(a.lacpPeers(first),[]);
 const fail=(l,ports,peer,ids)=>{
  const before=JSON.stringify(a.D());
  assert.ok(a.applyLinkLacp(l,[l.ai,l.bi],ports,peer,ids));
  assert.equal(JSON.stringify(a.D()),before);
 };
 fail(first,[],second);fail(first,[],outside);fail(internal,['Gi1/0/3','Gi2/0/3']);
 fail(first,['eth2','Gi1/0/2'],null,[server.id,external.id]);
 fail(first,['eth2','Gi2/0/1'],null,[server.id,two.id]);
 three.ifs.push({n:'Po9',members:['Gi3/0/1']});
 fail(first,['eth2','Gi3/0/1'],null,[server.id,three.id]);
 second.speed='10G';assert.deepEqual(a.lacpPeers(first),[second]);
 two.group=null;fail(first,[],second);
});

test('唯讀、討論、堆疊互連和報表授權不允許拆線或建立 LACP',()=>{
 const a=stackedLink(),{link}=a;
 const blocked=l=>{
  const before=JSON.stringify(a.D());
  assert.equal(a.insertCableDevice(l,'sw',{x:100,y:100}),undefined);
  assert.ok(a.applyLinkLacp(l,[l.ai,l.bi],['Gi1/0/2','1/1/1']));
  assert.equal(JSON.stringify(a.D()),before);
 };
 a.readOnly(true);blocked(link);a.readOnly(false);
 a.S.mode='disc';blocked(link);a.S.mode='draw';
 blocked(a.D().links.find(l=>l.kind==='stack'));
 link.kind='dash';link.hdsAccess='wwpn';blocked(link);
});

test('圖形改接只標出可移動端的同組成員，兩端分屬不同堆疊時分開判斷',()=>{
 const a=stackedLink(),{sw,link,target,third}=a;
 const targets=()=>a.stackDragTargets(a.stackMoveEnds(link));
 const vsf=new Set([target.id,third.id]);
 assert.deepEqual(targets(),{all:vsf,b:vsf});
 const peer={id:'other',name:'SW2',type:'sw',x:0,y:300,ifs:[],routes:[]};
 a.D().nodes.push(peer);
 a.makeStack(sw,0,[peer]);
 assert.deepEqual(targets(),{all:new Set([...vsf,peer.id]),a:new Set([peer.id]),b:vsf});
 a.readOnly(true);
 assert.deepEqual(targets(),{all:new Set()});
});

test('VSF 跨成員改接保留線路、另一端與設定，IP 可選擇留在原處或移動',()=>{
  for(const moveIP of [false,true]){
    const a=stackedLink(),{link,src,dest,choice,target}=a;
    const ends=a.stackMoveEnds(link);
    assert.deepEqual(ends.map(e=>e.side),['b']);
    assert.equal(a.stackPortSuggestion(ends[0],target),'3/1/28');
    assert.deepEqual(a.stackPortChoices(ends[0].group,target).map(p=>p.i.n),['3/1/1','3/1/28']);
    const before=JSON.stringify(a.D()),undos=a.S.undo.length,old={...link};
    assert.equal(a.applyStackMove(link,{...choice,moveIP}),'');
    delete old.biX;delete old.biY;
    assert.deepEqual(link,{...old,b:target.id,bi:dest.n});
    assert.equal(src.ip,moveIP?'':choice.ip);assert.equal(dest.ip,moveIP?choice.ip:'');
    assert.equal(src.note,'keep me');assert.equal(dest.note,'target note');assert.equal(dest.vlan,'access 10');
    assert.equal(a.S.undo.length,undos+1);assert.equal(a.S.undo.at(-1),before);
  }
});

function defaultPort(a,side='b',target=a.target){
  const end=a.stackMoveEnds(a.link).find(e=>e.side===side);
  return a.stackPortDefault(end,target,a.stackPortChoices(end.group,target));
}

test('堆疊只預選對應埠，若已接線則指出對端，不能自動跳到第一個空閒埠',()=>{
  const a=stackedLink(),{target,third,dest}=a;
  assert.deepEqual(defaultPort(a),{name:'3/1/28'});
  a.addLink(third.id,target.id,'eth',{ai:'5/1/28',bi:dest.n});
  const before=JSON.stringify(a.D()),busy=defaultPort(a);
  assert.equal(busy.name,undefined);
  assert.ok(busy.warning.includes(dest.n)&&busy.warning.includes(third.name)&&busy.warning.includes('5/1/28'));
  assert.match(busy.warning,/重新選擇/);
  assert.equal(JSON.stringify(a.D()),before);
  a.link.bi='1/1/19';
  assert.match(defaultPort(a).warning,/找不到對應介面 3\/1\/19/);
});

test('Aruba VSF 的 lag1 只對應目標成員的唯一實體埠，不能用聚合編號猜測',()=>{
  const a=stackedLink(),{link,target,from,third}=a;
  link.bi='lag1';
  const lag=from.ifs.find(i=>i.n==='lag1');
  const port=target.ifs.find(i=>i.n==='3/1/1');
  port.n='3/1/23';
  lag.vlan=lag.vlan.replace('3/1/1','3/1/23');
  assert.deepEqual(defaultPort(a),{name:'3/1/23'});
  port.vlan='';
  assert.deepEqual(defaultPort(a),{name:'3/1/23'});
  a.addLink(target.id,third.id,'eth',{ai:port.n,bi:'5/1/28'});
  assert.match(defaultPort(a).warning,/3\/1\/23 已連接/);
  lag.vlan='';
  assert.match(defaultPort(a).warning,/手動選擇/);
  port.vlan='lag1 成員';
  target.ifs.push({n:'3/1/24',vlan:'lag1 成員'});
  assert.match(defaultPort(a).warning,/手動選擇/);
});

test('一般堆疊用正規化埠名比對，優先使用成員編號且不繞過占用警告',()=>{
  const a=stackedLink(),{sw,third}=a;
  const target={id:'sw2',name:'SW2',type:'sw',ifs:[{n:'Gi1/0/1'},{n:'GigabitEthernet2/0/1'}],routes:[]};
  a.D().nodes.push(target);a.makeStack(sw,0,[target]);
  assert.deepEqual(defaultPort(a,'a',target),{name:'GigabitEthernet2/0/1'});
  a.addLink(target.id,third.id,'eth',{ai:'GigabitEthernet2/0/1',bi:'5/1/28'});
  assert.match(defaultPort(a,'a',target).warning,/GigabitEthernet2\/0\/1 已連接/);
});

test('堆疊改接拒絕保留埠、已占用埠、非同組成員、過期設定與唯讀操作',()=>{
  const a=stackedLink(),{link,choice,sw,target,third,src}=a;
  assert.deepEqual(a.stackMoveEnds(a.D().links.find(l=>l.kind==='stack')),[]);
  const busy=a.addLink(target.id,third.id,'eth',{ai:'3/1/1',bi:'5/1/1'});
  const fail=(fields,reason)=>{
    const before=JSON.stringify(a.D()),undos=a.S.undo.length;
    assert.match(a.applyStackMove(link,{...choice,...fields}),reason);
    assert.equal(JSON.stringify(a.D()),before);assert.equal(a.S.undo.length,undos);
  };
  for(const name of ['3/1/25','3/1/26',busy.ai])fail({name},/占用|變更/);
  fail({name:'3/1/25',create:true},/已存在/);
  fail({name:'5/1/19',create:true},/成員 3/);
  fail({id:sw.id},/同一堆疊/);
  fail({id:choice.from},/同一堆疊/);
  src.ip='192.0.2.42/24';fail({moveIP:true},/IP 已變更/);
  src.ip=choice.ip;
  a.readOnly(true);assert.deepEqual(a.stackMoveEnds(link),[]);fail({},/已變更/);
  a.readOnly(false);a.S.mode='disc';assert.deepEqual(a.stackMoveEnds(link),[]);
});

test('改接時若目標已有 IP 先確認覆蓋，原埠共用時僅允許移動線路',()=>{
  const a=stackedLink(),{link,choice,src,dest}=a;
  dest.ip='198.51.100.2/24';choice.moveIP=true;
  const before=JSON.stringify(a.D());
  assert.match(a.applyStackMove(link,choice,msg=>{assert.ok(msg.includes(dest.ip)&&msg.includes(src.ip));return false}),/取消/);
  assert.equal(JSON.stringify(a.D()),before);
  const other=a.addLink(a.from.id,a.third.id,'eth',{ai:src.n,bi:'5/1/28'});
  assert.match(a.applyStackMove(link,choice),/其他接線/);
  other.ai='1/1/1';
  assert.equal(a.applyStackMove(link,choice,()=>true),'');
  assert.equal(src.ip,'');assert.equal(dest.ip,choice.ip);
});

test('一般堆疊與 VSF 分別在兩端，能從 A 端改接並建立新介面',()=>{
  const a=stackedLink(),{sw,link}=a;
  const target={id:'sw2',name:'SW2',type:'sw',x:0,y:0,ifs:[],routes:[]};
  a.D().nodes.push(target);
  const group=a.makeStack(sw,0,[target]);
  const ends=a.stackMoveEnds(link);
  assert.deepEqual(ends.map(e=>e.side),['a','b']);
  assert.equal(a.stackPortSuggestion(ends[0],target),'Gi2/0/1');
  const choice={side:'a',from:sw.id,group:group.id,port:link.ai,id:target.id,name:'Gi2/0/1',create:true,moveIP:true,ip:sw.ifs[0].ip};
  assert.match(a.applyStackMove(link,{...choice,id:a.third.id}),/同一堆疊/);
  assert.equal(a.applyStackMove(link,choice),'');
  assert.equal(link.a,target.id);assert.equal(link.ai,'Gi2/0/1');assert.equal(link.b,a.from.id);
  assert.equal(link.aiX,undefined);assert.equal(link.biX,70);
  assert.equal(target.ifs[0].ip,choice.ip);assert.equal(sw.ifs[0].ip,'');
});
