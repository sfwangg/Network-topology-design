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
