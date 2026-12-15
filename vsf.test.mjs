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
    section('function emptyInterface(', '// Keep the device snapshot'),
    section('function usedIfs(', 'function pairedLink('),
    section('const HAV=', '/* ---------- routes'),
    section('const cfgClean=', 'function renderCfg('),
    section('function cfgAdd(', "$('#cfgIn').addEventListener"),
    section('function addVSFStack(', '/* ---------- Brocade SAN'),
    `S.doc=blank('test');
    const $=s=>s==='#modal'?{}:null,freeSpot=()=>({x:0,y:0}),toast=()=>{},fit=()=>{},
      pushUndo=()=>S.undo.push(JSON.stringify(S.doc)),changed=()=>{},ifGeom=()=>null,rtGeom=()=>null;
    const confirm=()=>!!S.accept;
    return {cfgAdd,cfgImport,cfgPlan,devs:cfgState.devs,D,S,vsfChoice,roleOf,addLink,addStackMember,
      reset(){cfgState.devs.length=0;S.sel.clear()},
      startNeighbors(){return lldpState={rows:[],sources:[],msgs:[],targets:new Map(),host:''}},
      lldpAdd,lldpPlan,lldpImport,
      neighbors(rows){lldpState={rows};lldpImport()}};`
  ].join('\n'))();
}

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
  a.reset();a.cfgAdd(config('Stack').replace('192.0.2.5','192.0.2.6'),'new.txt');
  a.devs[0].vsfMode='stack';
  assert.ok(a.cfgPlan().blocked);
  a.devs[0].action='update:'+group.id;
  assert.equal(a.cfgPlan().updates.length,3);
  a.cfgImport();
  assert.deepEqual(a.D().nodes.map(n=>n.id),ids);
  assert.ok(a.D().nodes[0].ifs.some(i=>i.ip==='192.0.2.6/24'));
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
