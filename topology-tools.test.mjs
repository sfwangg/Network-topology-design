import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('function shortestPath('),html.indexOf('// Per-diagram view preferences'));
const {shortestPath,alignmentPlan,foldTopology,foldInfo,mapTransform,mapView}=Function(
  source+'\nreturn {shortestPath,alignmentPlan,foldTopology,foldInfo,mapTransform,mapView}'
)();
const nodes=['a','b','c','d','e'].map((id,i)=>({id,x:[0,40,200,400,520][i],y:[-100,150,300,360,10][i]}));
const links=['ab','bc','cd','db','ba','ac'].map(([a,b],i)=>({id:'l'+i,a,b,ai:'eth'+i,bi:'p'+i}));
const d={nodes,links,groups:[{id:'ha',members:['a','b']}],disc:{pins:[{target:'a'},{target:'l2'},{target:'e'}]}};
const group={id:'fold1',name:'機房',closed:true,members:['a','b']};

test('匯入提示依位置分區，遇到既有設備或大段空白時分開顯示台數',()=>{
  const regions=Function(html.slice(html.indexOf('function importRegions('),html.indexOf('let importPulse='))+'return importRegions')();
  const fresh=[{x:0,y:0},{x:380,y:0},{x:380,y:300}];
  assert.deepEqual(regions([],fresh),[]);
  assert.deepEqual(regions(fresh,[]),[{x0:0,x1:380,y0:0,y1:300,count:3}]);
  assert.deepEqual(regions(fresh,[{x:190,y:0}]).map(b=>b.count),[1,2]);
  assert.deepEqual(regions([...fresh,{x:1200,y:300}],[]).map(b=>b.count),[3,1]);
  assert.equal(regions([fresh[0],fresh[0]],fresh)[0].count,2);
});

test('直接連線開關只在設備篩選顯示，沿用目前的勾選狀態',()=>{
  const S={mode:'draw',traceLinks:true};
  const menu=Function('S',[
    'const live=null,previewDoc=null,pop={},D=()=>({}),tagOptions=()=>"",openPop=(_,html)=>pop.html=html;',
    html.slice(html.indexOf('let exportLayer='),html.indexOf('function inLayer(')),
    html.slice(html.indexOf('const viewDefaults='),html.indexOf('function storeViewFlag(')),
    html.slice(html.indexOf('function viewDisabled('),html.indexOf('function viewPop(')),
    html.slice(html.indexOf('function filterPop('),html.indexOf('function refreshDisplayPop(')),
    'return ()=>{filterPop();return pop.html}'
  ].join('\n'))(S);
  assert.match(menu(),/data-view-tool="path".*data-display="traceLinks" checked.*data-view-tool="fold"/s);
  assert.doesNotMatch(menu(),/data-v="connected"/);
  S.drawingLayer='storage';S.connectedOnly={storage:true};
  assert.match(menu(),/data-v="connected" checked/);
  S.drawingLayer='network';
  assert.doesNotMatch(menu(),/data-v="connected" checked/);
  S.traceLinks=false;
  assert.match(menu(),/data-display="traceLinks">/);
  S.mode='rack';
  assert.doesNotMatch(menu(),/traceLinks/);
  assert.doesNotMatch(html.slice(html.indexOf('function viewPop('),html.indexOf("pop.addEventListener('toggle'")),/traceLinks/);
});

test('最短路徑可反向走訪、略過環路並保留第一條平行線的介面',()=>{
  const hops=shortestPath(d,'d','a');
  assert.deepEqual(hops.map(h=>[h.from,h.to,h.link.id]),[['d','c','l2'],['c','a','l5']]);
  assert.equal(shortestPath(d,'b','a')[0].link.ai,'eth0');
  assert.deepEqual(shortestPath(d,'a','c').map(h=>h.link.id),['l5']);
});
test('斷線、相同起終點、TAG 隱藏與已刪除設備不提供假路徑',()=>{
  assert.equal(shortestPath(d,'a','a'),null);
  assert.equal(shortestPath(d,'a','e'),null);
  assert.equal(shortestPath(d,'a','gone'),null);
  assert.equal(shortestPath({...d,nodes:[nodes[0],nodes[3]]},'a','d'),null);
});
test('六種對齊只更新指定方向，選取順序不影響結果',()=>{
  const selection=nodes.slice(0,3).reverse();
  const points=structuredClone(selection);
  for(const [mode,axis,value] of [['left','x',0],['right','x',200],['top','y',-100],['bottom','y',300],['centerX','x',80],['centerY','y',117]]){
    const plan=alignmentPlan(selection,mode);
    assert.equal(plan.length,selection.filter(n=>n[axis]!==value).length);
    assert.ok(plan.every(p=>p.axis===axis&&p.value===value));
  }
  assert.deepEqual(selection,points);
});
test('水平、垂直等距保留兩端，少於三台不移動',()=>{
  assert.deepEqual(alignmentPlan([nodes[2],nodes[0],nodes[1]],'spaceX'),[{node:nodes[1],axis:'x',value:100}]);
  assert.deepEqual(alignmentPlan(nodes.slice(0,3),'spaceY'),[{node:nodes[1],axis:'y',value:100}]);
  assert.deepEqual(alignmentPlan(nodes.slice(0,2),'spaceY'),[]);
});
test('群組合併對外接線、收起內部接線與討論點，不更動 HA 或原圖',()=>{
  const original=structuredClone(d);
  const canvas=foldTopology(d,[group]);
  assert.deepEqual(canvas.nodes.map(n=>n.id),['c','d','e']);
  assert.deepEqual(canvas.links,[links[2]]);
  assert.deepEqual(canvas.disc.pins,[{target:'l2'},{target:'e'}]);
  assert.deepEqual(canvas.groups,[]);
  assert.deepEqual(canvas[foldInfo].bundles.map(l=>l.count),[2,1]);
  assert.equal(canvas[foldInfo].folded[0].count,2);
  assert.deepEqual(d,original);
  assert.equal(foldTopology(d,[{...group,closed:false}]),d);
});
test('跨群組接線雙向合併，追蹤可暫時展開，篩選後僅剩一台時直接顯示設備',()=>{
  const canvas=foldTopology(d,[group,{...group,id:'fold2',members:['c','d']}]);
  assert.deepEqual(canvas[foldInfo].bundles.map(l=>l.count),[3]);
  assert.equal(foldTopology(d,[group],new Set(['a'])),d);
  assert.equal(group.closed,true);
  const filtered={...d,nodes:nodes.slice(1)};
  assert.equal(foldTopology(filtered,[group]),filtered);
});
test('小地圖在負座標及各種縮放比例下能將選取位置移至畫布中心',()=>{
  for(const points of [nodes,[nodes[0]],[]]){
    const m=mapTransform(points);
    assert.ok(Number.isFinite(m.k)&&m.k>0);
    for(const p of points){
      const x=m.x+p.x*m.k,y=m.y+p.y*m.k;
      assert.ok(x>0&&x<200&&y>0&&y<128);
      for(const k of [.15,1,3]){
        const v=mapView(m,x,y,960,540,k);
        assert.ok(Math.abs(v.x+p.x*k-480)<1e-8);
        assert.ok(Math.abs(v.y+p.y*k-270)<1e-8);
        assert.equal(v.k,k);
      }
    }
  }
});

function rackDropFixture(){
  const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
  return Function([
    section('const esc=', 'let _u='),
    section('const rackText=', 'function rackRows('),
    section('const visibleRackFaces=', 'function rackTags('),
    section('const rackUnitLabel=', 'function rackHistory('),
    section('function confirmRackDrop(', "rackView.addEventListener('pointerup'"),
    `const device={id:'a',name:'FW <A>',location:'台中',rackId:'B01',rackUnit:'U32–U33',rackSide:'前+後'};
     const doc={nodes:[device]},D=()=>doc,S={mode:'rack',rackKey:rackKey(device)},live=null;
     const buttons={},$=key=>buttons[key]??={},history=[];
     const modal={close(){this.open=false}},aux=modal;
     const showAux=(title,body)=>Object.assign(modal,{body,open:true});
     const toast=()=>{},changed=()=>{},cancelRackDrag=()=>{},refreshRackEdit=fn=>fn();
     const pushUndo=()=>history.push(device.rackUnit);
     return {device,doc,history,modal,
       drop(){confirmRackDrop({n:device,span:rackSpan(device.rackUnit),face:'front'},rackMoveOptions(device).find(o=>o.lo===35))},
       cancel(){buttons['#rackMoveCancel'].onclick()},
       confirm(){buttons['#rackMoveConfirm'].onclick()}
     }`
  ].join('\n'))();
}
test('機櫃拖放顯示原始與目標 U 範圍，確認才寫入一次復原紀錄',()=>{
  const f=rackDropFixture();
  f.drop();
  assert.match(f.modal.body,/FW &lt;A&gt;[\s\S]*台中 · B01 · 前\+後[\s\S]*U32–U33[\s\S]*U35–U36/);
  assert.equal(f.device.rackUnit,'U32–U33');
  f.cancel();
  assert.equal(f.modal.open,false);
  assert.deepEqual(f.history,[]);
  f.drop();f.confirm();
  assert.equal(f.device.rackUnit,'U35–U36');
  assert.deepEqual(f.history,['U32–U33']);
});
test('確認機櫃移動時重新檢查背面占用和原始層位',()=>{
  const f=rackDropFixture();
  f.drop();
  f.doc.nodes.push({...f.device,id:'b',rackUnit:'U36',rackSide:'後'});
  f.confirm();
  assert.equal(f.device.rackUnit,'U32–U33');
  f.doc.nodes.pop();
  f.drop();
  f.device.rackUnit='U27–U28';
  f.confirm();
  assert.equal(f.device.rackUnit,'U27–U28');
  assert.deepEqual(f.history,[]);
});

function noteTools(){
  const S={mode:'draw',tool:'select',sel:new Set(['t'])},live={readonly:false};
  const section=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)+1));
  const tools=Function('S','live',[
    section('const esc=', 'let _u='),
    'const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));',
    section('function resizeGrips(', 'function nodeSVG('),
    section('function wrapText(', 'const INKS='),
    section('const layerViews=', 'const byId='),
    "const F_UI='sans-serif',tw=(s,font)=>[...s].length*parseInt(font);",
    'return {noteGeometry,noteSVG,placed};'
  ].join('\n'))(S,live);
  return {S,live,...tools};
}

test('便條依寬度換行，使用者提供的高度不足時顯示全文',()=>{
  const {noteGeometry,noteSVG}=noteTools();
  const n={id:'t',x:0,y:0,text:''};
  assert.equal(noteGeometry(n).H,36);
  assert.match(noteSVG(n,false),/空白便條/);
  n.text='第一行\n\n第三行';
  assert.deepEqual(noteGeometry(n).lines,['第一行','','第三行']);
  Object.assign(n,{noteFont:20,noteW:104,noteH:120,text:'甲乙丙丁戊'});
  assert.deepEqual(noteGeometry(n).lines,['甲乙丙丁','戊']);
  assert.equal(noteGeometry(n).H,120);
  n.text='長'.repeat(80);
  const box=noteGeometry(n);
  assert.equal(box.lines.length,20);
  assert.equal(box.H,20*box.step+18);
  assert.equal(noteSVG(n,false).match(/class="nt"/g).length,20);
  assert.equal(noteGeometry({...n,noteW:224}).lines.length,8);
});

test('便條控制點僅在單選且可以編輯時顯示，匯出保留字級和尺寸',()=>{
  const {S,live,noteSVG}=noteTools();
  const n={id:'t',text:'<備註>',x:10,y:5,noteW:280,noteH:120,noteFont:24};
  const selected=()=>noteSVG(n,true);
  for(const suffix of ['width','height','size'])assert.ok(selected().includes('data-h="note-'+suffix+'"'));
  for(const fragment of ['width="280" height="120"','font-size:24px','&lt;備註&gt;'])assert.ok(noteSVG(n,false).includes(fragment));
  assert.doesNotMatch(noteSVG(n,false),/data-h=/);
  S.sel.add('t2');assert.doesNotMatch(selected(),/data-h=/);
  S.sel.delete('t2');S.mode='disc';assert.doesNotMatch(selected(),/data-h=/);
  S.mode='draw';live.readonly=true;assert.doesNotMatch(selected(),/data-h=/);
});

test('便條各圖層獨立儲存尺寸，恢復自動寬高會保留字級',()=>{
  const {placed,noteGeometry}=noteTools();
  const n={id:'t',text:'備註',x:20,y:30,noteW:240,noteH:90};
  const net=placed(n,'network');
  net.noteW=360;net.noteH=150;net.noteFont=22;
  const saved=placed(JSON.parse(JSON.stringify(n)),'network');
  assert.equal(noteGeometry(saved).W,360);assert.equal(noteGeometry(saved).H,150);
  assert.equal(noteGeometry(n).W,240);assert.equal(noteGeometry(n).font,13);
  delete saved.noteW;delete saved.noteH;
  assert.equal(noteGeometry(saved).W,80);assert.equal(noteGeometry(saved).font,22);
});
