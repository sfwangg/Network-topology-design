import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
function section(a,b){
 const start=html.indexOf(a),end=html.indexOf(b,start+1);
 assert.ok(start>=0&&end>start,a);
 return html.slice(start,end);
}
function fixture(vendor='vlt'){
 const peers=['p','s'].map(id=>({id,group:'pair',type:'sw'}));
 const hosts=['h1','h2'].map(id=>({id,type:'server'}));
 const groups=[{id:'pair',members:['p','s'],vendor}];
 const links=[{id:'isl',kind:'ha',a:'p',b:'s',ai:'Eth1/1/25',bi:'Eth1/1/25'}];
 for(const [index,host] of hosts.entries())for(const k of [0,1,2,3]){
  const peer=k<2?'p':'s',port='eth'+k,remote='Eth1/1/'+(2+index+k%2*4);
  const ends=index?{a:host.id,ai:port,b:peer,bi:remote}:{b:host.id,bi:port,a:peer,ai:remote};
  links.push({...ends,id:host.id+port,kind:'eth',speed:'10G',label:'data',note:'keep'});
 }
 const view={nodes:[...peers,...hosts],groups,links};
 const api=Function('view',[
  section('const esc=', 'let _u='),
  section('function normPort(', 'const isMac='),
  section('const FIBER_RE=', 'function canDragPort('),
  section('function legendKinds(', 'function renderLegend('),
  section('const HAV=', 'function roleOf('),
  section('const markPalette=', 'function openPortMarks('),
  'const S={mode:"draw"},live={},kindOf=o=>o.kind?"link":"node",visibleTopology=()=>view;',
  'const nodeBy=id=>view.nodes.find(n=>n.id===id),isWWNPort=()=>false,tw=t=>t.length*10,FN_NAME="";',
  'return {dualLinkCases,markTargets,markMatches,markDraft,planPortMarks,applyPortMarks,midText,portMarkOf,legendSVG,markButton,live};'
 ].join('\n'))(view);
 return {view,...api};
}

test('主機與實體線的配色按鈕旁顯示對端群組，群組成員不重複顯示名稱',()=>{
 const {view,markButton,live}=fixture();
 view.groups[0].name='Domain 1 <Lab>';
 for(const obj of [view.nodes[2],view.links[1]]){
  const card=markButton(obj,true);
  assert.match(card,/對端群組名稱.*Dell VLT · Domain 1 &lt;Lab&gt;.*介面群組配色/);
  assert.doesNotMatch(card,/data-g="name"/);
 }
 assert.doesNotMatch(markButton(view.nodes[0]),/port-mark-peer/);
 live.readonly=true;
 assert.equal(markButton(view.nodes[2],true),'');
});

test('新群組使用藍色與青綠色，既有橘色標示保留原值',()=>{
 const a=fixture(),c=a.dualLinkCases(a.view)[0];
 const draft=a.markDraft(c.rows);
 assert.deepEqual(draft.groups.map(g=>g.color),['#2688eb','#13aa88']);
 draft.suggest();
 draft.groups[1].color='#ed8a28';
 a.applyPortMarks(a.planPortMarks([c],draft));
 const reopened=a.markDraft(c.rows);
 assert.equal(reopened.groups[1].color,'#ed8a28');
 assert.deepEqual(a.planPortMarks([c],reopened),[]);
});

test('雙機配色依對端埠號建議，不受接線方向與主備切換影響',()=>{
 for(const vendor of ['vlt','vsx','cp','fg','pa']){
  const a=fixture(vendor),{view}=a;
  view.groups[0].swap=true;
  const cases=a.dualLinkCases(view);
  assert.equal(cases.length,2);
  assert.deepEqual(cases[0].peers.map(n=>n.id),['s','p']);
  assert.equal(a.markTargets(cases,view.nodes[0]).length,2);
  assert.equal(a.markTargets(cases,view.links[1]).length,1);
  const c=cases[0],draft=a.markDraft(c.rows);
  draft.suggest();
  assert.deepEqual(draft.assign,[0,1,0,1]);
  assert.deepEqual(c.rows.filter((_,i)=>!draft.assign[i]).map(r=>r.port),['eth2','eth0']);
  assert.ok(view.links.every(l=>!l.portMark));
 }
});

test('版型套用按主機埠及對端身分對應，保留原資料，可清除也能重開',()=>{
 const a=fixture(),{view}=a,before=structuredClone(view);
 const cases=a.dualLinkCases(view),c=cases[0],draft=a.markDraft(c.rows);
 cases[1].rows.reverse();
 const targets=[c,...a.markMatches(c,cases)];
 assert.equal(targets.length,2);
 draft.suggest();draft.groups[0]={name:'A & B',color:'#45afde'};
 const changes=a.planPortMarks(targets,draft);
 assert.equal(changes.length,8);
 assert.deepEqual(view,before);
 a.applyPortMarks(changes);
 assert.equal(view.links[0].portMark,undefined);
 for(const l of view.links.slice(1)){
  assert.equal(l.portMark.name,/[02]$/.test(l.id)?'A & B':'群組 B');
  assert.equal(a.midText(l),l.portMark.name+' · 10G · data');
 }
 const svg=a.legendSVG(0,0,view).s;
 assert.equal(svg.match(/A &amp; B/g).length,1);
 assert.match(svg,/stroke="#45afde"/);
 const reopened=JSON.parse(JSON.stringify(view));
 const [copy]=a.dualLinkCases(reopened);
 assert.deepEqual(a.markDraft(copy.rows).assign,draft.assign);
 assert.equal(a.planPortMarks(targets,draft).length,0);
 draft.assign.fill(-1);a.applyPortMarks(a.planPortMarks(targets,draft));
 assert.deepEqual(view,before);
});

test('不套用到缺埠、接錯主備端、介面重複及不同類型的設備',()=>{
 for(const option of ['missing','side','duplicate','type']){
  const a=fixture(),{view}=a;
  if(option==='missing')view.links.pop();
  if(option==='side')view.links[5].b='s';
  if(option==='duplicate')view.links[5].ai='eth1';
  if(option==='type')view.nodes[3].type='router';
  const cases=a.dualLinkCases(view);
  assert.equal(a.markMatches(cases[0],cases).length,0,option);
 }
});

test('同側重複埠號不推定，排除 FC、虛線、堆疊及不安全的標示',()=>{
 const a=fixture(),{view}=a;
 view.links[2].ai=view.links[1].ai;
 view.links[5].media='fc';view.links[6].kind='dash';
 const cases=a.dualLinkCases(view);
 assert.equal(cases.length,1);assert.equal(a.markDraft(cases[0].rows).matched,0);
 view.groups[0].vendor='stack';
 assert.equal(a.dualLinkCases(view).length,0);
 for(const color of ['url(x)','red','#abcdef;opacity:0',123])
  assert.equal(a.portMarkOf({...view.links[1],portMark:{name:'A',color}}),null);
 for(const l of [view.links[0],view.links[5],view.links[6]])
  assert.equal(a.portMarkOf({...l,portMark:{name:'A',color:'#005599'}}),null);
});

test('手動畫兩台獨立交換器也可標示，超過兩台時不自動選對端',()=>{
 const a=fixture(),{view}=a;
 view.groups=[];for(const n of view.nodes)delete n.group;
 view.nodes[0].name='Leaf-1';view.nodes[1].name='Leaf-2';
 assert.match(a.markButton(view.nodes[2],true),/對端設備.*Leaf-1 \/ Leaf-2.*介面群組配色/);
 assert.equal(a.dualLinkCases(view).length,2);
 view.nodes.push({id:'third',type:'l3'});
 view.links.push({...view.links[1],a:'third',id:'extra'});
 assert.equal(a.markButton(view.nodes[2],true),'');
 assert.deepEqual(a.dualLinkCases(view).map(c=>c.host.id),['h2']);
});
