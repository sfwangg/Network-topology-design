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
    section('let _u=', 'const clamp='),
    section('const blank=', 'function pushUndo('),
    section('function emptyInterface(', '// Keep the device snapshot'),
    section('function usedIfs(', 'function nextIfName('),
    section('function ensureIf(', '// Bond is the logical'),
    section('function syncBondVlan(', 'function interfaceGroups('),
    section('function linkExists(', 'function mirrorLink('),
    section('function removeLink(', 'function canDelete('),
    section('const sanWWN=', 'const sanDialog='),
    `const S={doc:blank('SAN')},live=null,insp={},sanDialog={close(){}};
     const pushUndo=()=>{},changed=()=>{},toast=()=>{},fit=()=>{},nodeBottom=()=>60,
       ifGeom=()=>null,rtGeom=()=>null,snap=v=>Math.round(v/12)*12;
     return {parseSanLog,sanBatch,sanLookup,sanWires,sanConfig,sanMatch,removeNode,D,S,
       emptyInterface,ensureIf,normalizeSan,switchSanFields,sanInterfaceZones,
       load(switches){sanImport(switches,new Map(switches.map(s=>[s,sanMatch(s)])),true)}}`
  ].join('\n'))();
}

test('manual SAN ports use Zone alone and type changes keep Ethernet values separate',()=>{
  const {emptyInterface,ensureIf,switchSanFields,normalizeSan}=importer();
  const n={type:'sansw',ifs:[emptyInterface('sansw','fc1/1')]};
  const extra=ensureIf(n,'fc1/2');
  assert.equal(extra.zone,'');
  assert.ok(n.ifs.every(i=>!('vlan' in i)));
  extra.zone='Manual_A';
  switchSanFields(n,'sw');n.type='sw';
  assert.equal(extra.vlan,'');
  extra.vlan='VLAN 10';
  switchSanFields(n,'sansw');n.type='sansw';
  assert.equal(extra.zone,'Manual_A');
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
