import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assemble} from './scripts/sync-inline.mjs';

const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,start);
  return html.slice(a,b);
}

test('單檔離線版與各模組一致，重複組裝不改變內容',()=>{
  assert.ok(assemble(html)===html);
  const windows=html.replace(/\r?\n/g,'\r\n');
  assert.ok(assemble(windows)===windows);
});

const {historyPush,historyPop}=Function(
  section('function historyDelta(', '// Export timestamps record')+
  'return {historyPush,historyPop}'
)();

test('復原紀錄能逐字還原中文、代理對、空字串、相同內容及大幅修改',()=>{
  const pad='網路'.repeat(35000),history=[];
  const inputs=['','a','a',pad,pad,pad+'😀',pad+'😃','😀'+pad,'😃'+pad,
    'ab'.repeat(8500)+pad,'CD'.repeat(8500)+pad,'fc'.repeat(90000),pad,''];
  for(const s of inputs)historyPush(history,s);
  assert.ok(history.some(e=>e.units?.length===1));
  assert.ok(history.some(e=>e.units?.length>8192));
  for(const s of inputs.reverse())assert.ok(historyPop(history)===s);
  assert.equal(history.length,0);
});

test('變更跨越區塊邊界時，插入、刪除和連續相同字元能精確還原',()=>{
  for(const n of [4095,4096,4097,8191,8192,8193]){
    const run='1'.repeat(n),history=[];
    const docs=[run+run,run+'2'+run,run+'3'+run,run,run+'123',run+'12',run+run];
    for(const s of docs)historyPush(history,s);
    for(const expected of docs.reverse())assert.ok(historyPop(history)===expected);
  }
});

test('連續小幅移動僅保留一份完整圖面，超過上限仍可逐步還原最近 120 步',()=>{
  const history=[],docs=[];
  for(let x=0;x<160;x++){
    const raw=JSON.stringify({name:'機房',x,notes:'備註'.repeat(12000)});
    docs.push(raw);historyPush(history,raw);
  }
  assert.equal(history.length,120);
  assert.equal(history.filter(e=>typeof e==='string').length,1);
  assert.ok(history.slice(0,-1).every(e=>e.units.length<=3));
  for(let x=159;x>=40;x--)assert.ok(historyPop(history)===docs[x]);
});

test('復原和重做保持匯出時間，新分支清除重做，協作模式沿用自己的紀錄',()=>{
  const S={doc:{name:'0',note:'測試'.repeat(1024),fileInfo:{}},undo:[],redo:[],sel:new Set()};
  const calls=[],live={active:false,history:flag=>calls.push(flag)};
  const api=Function('S','live',
    'const D=()=>S.doc,$=()=>({}),updUndo=()=>{},changed=()=>{},refreshDisplayPop=()=>{};'+
    section('function pushUndo(', 'function updUndo(')+'return {pushUndo,undo,redo}'
  )(S,live);
  for(let i=1;i<=130;i++){api.pushUndo();S.doc.name=String(i)}
  S.doc.fileInfo.exportedAt=12345;
  for(let i=129;i>=10;i--){api.undo();assert.equal(S.doc.name,String(i))}
  api.undo();assert.equal(S.doc.name,'10');
  for(let i=11;i<=130;i++){api.redo();assert.equal(S.doc.name,String(i))}
  assert.equal(S.doc.fileInfo.exportedAt,12345);
  api.undo();api.undo();api.pushUndo();S.doc.name='branch';api.redo();
  assert.equal(S.doc.name,'branch');
  api.undo();assert.equal(S.doc.name,'128');
  api.undo();assert.equal(S.doc.name,'127');
  live.active=true;api.pushUndo();api.undo();api.redo();
  assert.deepEqual(calls,[false,true]);
  assert.equal(S.doc.name,'127');
});

function layout(){
  const S={},doc={nodes:[{id:'a',group:'g'},{id:'b'}],groups:[{id:'g'}],
    links:[{id:'l',a:'a',ai:'fc1',b:'b',bi:'fc2'}]};
  const counts={text:0,ip:0,rt:0,layout:0};
  const api=Function('S','doc','counts',[
    'const D=()=>doc,placed=n=>n,activeLayer=()=>"all";',
    'const measureIfTable=(n,used,automatic)=>({automatic,i:++counts.ip});',
    'const measureRoutes=()=>{counts.rt++;return null};',
    'const linkLayout=()=>({i:++counts.layout});',
    'const mctx={measureText:t=>{counts.text++;return {width:t.length}}};',
    section('function withLayoutFrame(', 'const FN_NAME='),
    section('const byId=id=>', 'function pushUndo('),
    section('function ifGeom(', 'function measureIfTable('),
    section('function rtGeom(', 'function measureRoutes('),
    'return {withLayoutFrame,tw,ifGeom,rtGeom,layoutFor,nodeBy,byId,groupOf}'
  ].join('\n'))(S,doc,counts);
  return {...api,S,doc,counts};
}

test('量測依文字與字型區分，空字串可快取，圖層或圖面切換不沿用舊結果',()=>{
  const {withLayoutFrame,tw,S,counts}=layout();
  const measure=()=>{for(let i=0;i<3;i++){tw('','10px');tw('fc','10px');tw('fc','12px')}};
  withLayoutFrame(()=>{
    measure();const outer=S.frame;
    assert.throws(()=>withLayoutFrame(()=>{measure();throw Error('stop')}),/stop/);
    assert.equal(S.frame,outer);measure();
  });
  assert.equal(S.frame,undefined);
  assert.equal(counts.text,6);
  withLayoutFrame(measure);assert.equal(counts.text,9);
  tw('fc','12px');assert.equal(counts.text,10);
});

test('設備與連線索引保留兩端埠號，IP 表區分自動與手動大小，路由空值也能共用',()=>{
  const {withLayoutFrame,ifGeom,rtGeom,byId,groupOf,nodeBy,doc,S,counts}=layout();
  withLayoutFrame(()=>{
    const n=nodeBy('a'),used=S.frame.used.get('a');
    assert.equal(n,doc.nodes[0]);assert.equal(byId('l'),doc.links[0]);
    assert.equal(groupOf(n),doc.groups[0]);
    assert.deepEqual([...used],['fc1']);assert.deepEqual([...S.frame.used.get('b')],['fc2']);
    assert.equal(ifGeom(n,used),ifGeom(n,used));
    assert.equal(ifGeom(n,used,true),ifGeom(n,used,true));
    assert.notEqual(ifGeom(n,used),ifGeom(n,used,true));
    ifGeom(n,new Set());assert.equal(counts.ip,3);
    rtGeom(n);rtGeom(n);assert.equal(counts.rt,1);
  });
  doc.links[0].ai='fc3';
  withLayoutFrame(()=>assert.deepEqual([...S.frame.used.get('a')],['fc3']));
});

test('投影片只共用同一視圖的連線配置，退出匯出範圍即重新計算',()=>{
  const {withLayoutFrame,layoutFor,counts}=layout(),view={};
  withLayoutFrame(()=>{
    assert.equal(layoutFor(view),layoutFor(view));
    assert.notEqual(layoutFor({}),layoutFor(view));
    withLayoutFrame(()=>layoutFor(view));
    layoutFor(view);
  },view);
  assert.equal(counts.layout,3);
  layoutFor(view);assert.equal(counts.layout,4);
});

test('預覽每幀只重畫一次，讀取最後的位置並忽略已結束的操作',()=>{
  const pending=[],drawn=[];
  const {start,move}=Function('requestAnimationFrame','draw',
    'let act;'+section('function schedulePreview(', "cv.addEventListener('pointermove'")+
    'return {start:()=>act={},move:x=>{act.x=x;schedulePreview(act,draw)}}'
  )(fn=>pending.push(fn),a=>drawn.push(a.x));
  start();move(1);move(2);move(3);
  assert.equal(pending.length,1);
  pending.shift()();assert.deepEqual(drawn,[3]);
  move(4);start();pending.shift()();assert.deepEqual(drawn,[3]);
});
