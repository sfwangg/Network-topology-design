import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
    section('let _u=', 'const clamp='),
    section('const blank=', 'function pushUndo('),
    section('function emptyInterface(', '// Keep the device snapshot'),
    section('function usedIfs(', 'function ensureIf('),
    section('function ensureIf(', '// Bond is the logical'),
    section('const isPortChannel=', 'function addLacp('),
    section('function bondVlan(', 'function interfaceGroups('),
    section('const bondPorts=', 'const bondText='),
    section('function linkInterfaceLabel(', 'function linkPanel('),
    section('function directStorage(', 'function pairedLink('),
    section('const FIBER_RE=', 'function mediaStyle('),
    section('function removeLink(', 'function canDelete('),
    section('const sanWWN=', 'const sanDialog='),
    `const S={doc:blank('SAN')},live=null,insp={},sanDialog={close(){}};
     const pushUndo=()=>{},changed=()=>{},toast=()=>{},fit=()=>{},nodeBottom=()=>60,
       ifGeom=()=>null,rtGeom=()=>null,snap=v=>Math.round(v/12)*12;
     return {linkInterfaceLabel,insertNode,addNode,parseSanLog,sanBatch,sanLookup,sanWires,sanConfig,sanMatch,removeNode,D,S,
       addLink,nextNumberedPort,linkMedia,assignStoragePorts,storagePortMismatch,
       nextIfName,emptyInterface,ensureIf,normalizeSan,switchSanFields,sanInterfaceZones,
       sanEndpoints,sanEndpointType,
       load(switches,peers=false){
         const entries=new Map(peers?switches.map(s=>[s,sanEndpoints(s)]):[]);
         sanImport(switches,new Map(switches.map(s=>[s,sanMatch(s)])),true,entries);
       }}`
  ].join('\n'))();
}

test('endpoint circles keep the port name and link target and adapt to the label width',()=>{
  const render=Function('S','tw','F_MONO',[
    section('const esc=', 'let _u='),
    section('function portLabelWidth(', 'function pillSVG('),
    'return portLabelSVG'
  ].join('\n'));
  const state={},label=render(state,t=>t.length*6,'monospace');
  const port=()=>label('link1','Gi1/0/3',[100,20]);
  const plain=port();
  assert.match(plain,/>Gi1\/0\/3<\/text>/);
  assert.doesNotMatch(plain,/port-circle/);
  state.portCircle=true;
  assert.match(port(),/<rect class="port-circle" data-k="link" data-id="link1"/);
  assert.match(port(),/>Gi1\/0\/3<\/text>/);
  const width=svg=>Number(svg.match(/width="([\d.]+)"/)[1]);
  assert.ok(width(port())>width(label('link1','Fc0',[100,20])));
  state.portCircle=false;
  assert.equal(port(),plain);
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

test('new device tags preserve custom tags without duplicates',()=>{
  const {addNode,insertNode}=importer();
  const defaults=[
    ['sw','L2'],['l3','L3'],['sansw','SAN-SW'],['storage','Storage'],['nas','Storage'],['server','Ser'],['router','Router'],['lb','LB'],['users','User'],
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
  for(const type of ['ap','mgmt'])assert.equal(addNode(type,0,0,{model:'',name:type}).tags,undefined);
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
  for(const type of ['server','nas']){
    assert.deepEqual(addNode(type,0,0,{name:type}).ifs.map(i=>i.n),['eth0','eth1']);
  }
});

test('Server and Storage use free WWN ports in both directions without consuming IP ports',()=>{
  const {addNode,addLink,ensureIf,nextNumberedPort,nextIfName,linkMedia}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  const lan=addNode('sw',0,0,{name:'SW1'});
  const fc=ensureIf(srv,nextNumberedPort(srv,'Fc'));
  assert.deepEqual(fc,{n:'Fc0',ip:'',vlan:'',wwn:''});
  fc.wwn='21:00:00:00:00:00:00:01';
  srv.ifs.reverse();
  const l=addLink(disk.id,srv.id);
  assert.deepEqual([l.ai,l.bi,linkMedia(l)],['Fc0','Fc0','fc']);
  assert.equal(nextIfName(srv),'eth2');
  const second=addLink(srv.id,disk.id);
  assert.deepEqual([second.ai,second.bi],['Fc1','Fc1']);
  const third=addLink(srv.id,disk.id);
  assert.deepEqual([third.ai,third.bi],['Fc2','Fc2']);
  assert.equal(srv.ifs.find(i=>i.n==='Fc2').wwn,'');
  ensureIf(srv,'Fc3');
  assert.equal(addLink(srv.id,lan.id).ai,'eth1');
  assert.equal(addLink(lan.id,srv.id).bi,'eth0');
  assert.equal(addLink(srv.id,lan.id).ai,'eth2');
  assert.equal(fc.wwn,'21:00:00:00:00:00:00:01');
});

test('direct links default to Fc0 even after reordering, keeping occupied and explicitly selected ports',()=>{
  const {addNode,addLink,ensureIf}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  ensureIf(srv,'Fc1');
  ensureIf(srv,'Fc0');
  disk.ifs.reverse();
  const first=addLink(srv.id,disk.id);
  assert.deepEqual([first.ai,first.bi],['Fc0','Fc0']);
  const second=addLink(disk.id,srv.id);
  assert.deepEqual([second.ai,second.bi],['Fc1','Fc1']);
  const srv2=addNode('server',0,0,{name:'SRV2'}),disk2=addNode('storage',0,0,{name:'Storage2'});
  const custom=addLink(srv2.id,disk2.id,'eth',{bi:'Fc1'});
  assert.deepEqual([custom.ai,custom.bi],['Fc0','Fc1']);
});

test('switching an old direct cable to WWN preserves its IP ports and existing WWNs',()=>{
  const {addNode,addLink,assignStoragePorts,storagePortMismatch,linkMedia}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  srv.ifs[0].ip='192.0.2.1/24';
  disk.ifs=[{n:'HBA-A',wwn:'50:00:00:00:00:00:00:01',ip:''}];
  const l=addLink(srv.id,disk.id,'eth',{unassigned:true});
  l.ai='eth0';l.bi='HBA-A';
  assert.ok(storagePortMismatch(l,srv,disk));
  assignStoragePorts(l,srv,disk);
  assert.deepEqual([l.ai,l.bi],['Fc0','HBA-A']);
  assert.equal(srv.ifs[0].ip,'192.0.2.1/24');
  assert.equal(storagePortMismatch(l,srv,disk),false);
  srv.ifs[2].n=l.ai='HBA-B';
  assert.equal(linkMedia(l),'fc');
  const next=addLink(srv.id,disk.id,'eth',{ai:'eth1'});
  assert.deepEqual([next.ai,next.bi],['Fc0','Fc0']);
});

test('new direct cables create Fc0, including empty devices and old Storage models',()=>{
  const {addNode,addLink,linkMedia}=importer();
  const srv=addNode('server',0,0,{name:'SRV1'}),disk=addNode('storage',0,0,{name:'Storage1'});
  const l=addLink(srv.id,disk.id);
  assert.deepEqual([l.ai,l.bi,linkMedia(l)],['Fc0','Fc0','fc']);
  assert.deepEqual(srv.ifs.map(i=>i.n),['eth0','eth1','Fc0']);
  const blank=addNode('server',0,0,{name:'SRV2',model:''});
  const old=addNode('storage',0,0,{name:'Storage2'});
  old.ifs=[{n:'eth0',ip:'192.0.2.3/24'}];
  const reverse=addLink(old.id,blank.id);
  assert.deepEqual([reverse.ai,reverse.bi],['Fc0','Fc0']);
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
  assert.deepEqual(D().nodes.map(n=>n.type),['sansw','sansw','server','storage']);
  assert.deepEqual([server.name,disk.name],['Server01','Disk01']);
  assert.deepEqual([a.tags,b.tags,server.tags,disk.tags],[['SAN-SW'],['SAN-SW'],['Ser'],['Storage']]);
  delete a.tags;
  server.tags=['Lab'];
  assert.equal(D().links.length,3);
  assert.deepEqual(D().links.slice(1).map(l=>[l.a,l.ai,l.b,l.bi,l.media,l.speed]),[
    [a.id,'fc0',server.id,'eth0','fc','16G'],[b.id,'fc1',disk.id,'Fc0','fc','16G']
  ]);
  assert.deepEqual(disk.ifs,[{n:'Fc0',ip:'',wwn:'50:00:00:00:00:00:00:02'}]);
  assert.ok(server.x<a.x&&disk.x>b.x);
  disk.x=1700;disk.name='Custom';
  S.doc=JSON.parse(JSON.stringify(D()));
  load(switches,true);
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
