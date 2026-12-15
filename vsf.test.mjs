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
    return {cfgAdd,cfgImport,devs:cfgState.devs,D,S,vsfChoice,roleOf,addLink,addStackMember,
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
