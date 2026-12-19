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

test('右鍵整理只包含選取的設備、內部連線及堆疊成員，保留區域框與其他設備',()=>{
  const {selectionLayout,selectionOffset}=Function('snap',
    html.slice(html.indexOf('function selectionLayout('),html.indexOf('function arrangeCanvas('))+
    'return {selectionLayout,selectionOffset}')(v=>Math.round(v/12)*12);
  const view={nodes,links,groups:[{members:['a','b','c']},{members:['b','d']}],zones:[{id:'zone'}]};
  const part=selectionLayout(view,new Set(['a','b']));
  assert.deepEqual(part.nodes,nodes.slice(0,2));
  assert.deepEqual(part.links.map(l=>l.id),['l0','l4']);
  assert.deepEqual(part.groups,[{members:['a','b']}]);
  assert.deepEqual(view.groups[0].members,['a','b','c']);
  assert.deepEqual(part.zones,[]);
  const single=[{x:0,y:0}],origin={x:50,y:16};
  assert.deepEqual(selectionOffset(single,origin,[]),{dx:48,dy:12});
  assert.notDeepEqual(selectionOffset(single,origin,[origin]),{dx:48,dy:12});
});

function ipPadFixture(){
  const address=html.slice(html.indexOf('function ip2n('),html.indexOf('const maskOf='));
  const editor=html.slice(html.indexOf('function ipPadDraft('),html.indexOf('function openIpPad('));
  return Function(address+editor+'return {draft:ipPadDraft,key:ipPadKey,result:ipPadResult}')();
}

test('平板 IP 分段輸入與退格，未完成或超過 255 不能套用',()=>{
  const {draft,key,result}=ipPadFixture(),d=draft('');
  assert.equal(result(d),null);
  for(const k of ['1','9','2','1','6','8','1','next','2','5','6'])key(d,k);
  assert.equal(d.index,3);
  assert.equal(result(d),null);
  key(d,'back');key(d,'4');
  assert.equal(result(d),'192.168.1.254/24');
  key(d,'clear');
  assert.equal(result(d),'');
  key(d,'1');
  assert.equal(result(d),null);
});

test('平板 IP 編輯保留既有遮罩，支援完整遮罩、/0、/32 與不指定',()=>{
  const {draft,key,result}=ipPadFixture();
  const d=draft('10.10.10.1 255.255.255.252');
  assert.equal(result(d),'10.10.10.1/30');
  d.index=3;key(d,'2');
  assert.equal(result(d),'10.10.10.2/30');
  assert.equal(result(draft('0.0.0.0/0')),'0.0.0.0/0');
  assert.equal(result(draft('10.0.0.1/32')),'10.0.0.1/32');
  assert.equal(result(draft('10.0.0.1')),'10.0.0.1');
  assert.equal(draft('',null).prefix,null);
});

function tapFixture(){
  const S={mode:'draw',tool:'select'},doc={};
  const start=html.indexOf('const doubleTapMs=');
  const api=Function('D','S',html.slice(start,html.indexOf("document.addEventListener('pointerdown'",start))+
    'return {doubleTap,canvasMenuTap,resetTaps}')(()=>doc,S);
  const tap=(t,id=null,fields={})=>api.doubleTap({button:0,pointerType:'touch',timeStamp:t,clientX:100,clientY:90,...fields},id);
  return {...api,S,tap};
}

test('同一目標快速連點才開啟選單，空白處也可連點，第三次點擊重新計算',()=>{
  for(const id of [null,'node','link','note',{}]){
    const {tap}=tapFixture();
    assert.equal(tap(0,id),false);
    assert.equal(tap(250,id,{clientX:111}),true);
    assert.equal(tap(300,id),false);
    assert.equal(tap(800,id),false);
    assert.equal(tap(850,id,{clientX:170}),false);
    assert.equal(tap(890,'another',{clientX:170}),false);
  }
});

test('滑鼠與手指分開計算，拖曳、框選、捲軸和手寫不觸發選單',()=>{
  const {tap,resetTaps,canvasMenuTap,S}=tapFixture();
  const mouse={pointerType:'mouse'};
  tap(10);
  assert.equal(tap(60,null,mouse),false);
  assert.equal(tap(140,null,mouse),true);
  tap(200);resetTaps();
  assert.equal(tap(250),false);
  assert.ok(canvasMenuTap({type:'boxResize'},'note-height'));
  assert.ok(!canvasMenuTap({type:'boxResize',moved:true},'note-height'));
  assert.ok(!canvasMenuTap({type:'move',shift:true}));
  assert.ok(!canvasMenuTap({type:'tableScroll'},'ip-scroll'));
  S.tool='pen';
  assert.ok(!canvasMenuTap({type:'tpan'}));
});

function holdFixture(){
  const listeners={},live={readonly:false},doc={},calls=[];
  const events={addEventListener:(type,fn)=>{listeners[type]=fn}};
  let timer=null;
  const init=Function('document','window','live','D','$','S','setTimeout','clearTimeout',
    html.slice(html.indexOf('let menuHold='),html.indexOf('function hitInfo('))+
    'return {startMenuHold,touchContextMenu}');
  const api=init(events,events,live,()=>doc,sel=>sel==='#modal'?{hidden:true}:null,{mode:'draw'},
    (fn,delay)=>{assert.equal(delay,600);return timer=fn},()=>{timer=null});
  const down=(options={})=>{
    const e={pointerType:'touch',isPrimary:true,button:0,pointerId:1,clientX:50,clientY:80,...options};
    listeners.pointerdown(e);
    api.startMenuHold(e,(x,y)=>{calls.push([x,y]);return true});
  };
  return {down,live,calls,listeners,api,fire:()=>timer?.()};
}

test('單指長按容許輕微晃動，選單保留原座標，放手不觸發點擊',()=>{
  const {down,listeners,fire,calls,api}=holdFixture();
  down();
  listeners.pointermove({pointerId:1,clientX:53,clientY:84});
  assert.deepEqual(calls,[]);
  fire();
  assert.deepEqual(calls,[[50,80]]);
  listeners.pointerup({pointerId:1});
  assert.equal(api.touchContextMenu({}),true);
  let blocked=0;
  const click={detail:1,preventDefault(){},stopImmediatePropagation(){blocked++}};
  listeners.click(click);
  listeners.pointerdown({});
  listeners.click(click);
  assert.equal(blocked,1);
  assert.equal(api.touchContextMenu({pointerType:'mouse'}),false);
});

test('短按、拖曳、多指、失焦、取消、改為唯讀都不開啟長按選單',()=>{
  for(const type of ['pointerup','pointercancel','lostpointercapture','pointermove','blur','visibilitychange','keydown']){
    const {down,listeners,fire,calls}=holdFixture();
    down();
    listeners[type]({pointerId:1,clientX:57,clientY:80});
    fire();
    assert.deepEqual(calls,[],type);
  }
  const {down,fire,live,calls}=holdFixture();
  down();down({pointerId:2,isPrimary:false});fire();
  down({pointerType:'mouse'});fire();
  down({pointerType:'pen'});fire();
  down();live.readonly=true;fire();
  assert.deepEqual(calls,[]);
});

function eraserFixture(){
  const doc={ink:[],disc:{ink:[]}},S={mode:'draw',view:{k:1}},live={readonly:false},history=[];
  const code=html.slice(html.indexOf('function pointNearSegment('),html.indexOf('function endPointer('));
  const api=Function('doc','S','live','history',`
    const D=()=>doc,activeLayer=()=>S.layer||'all',discVisible=()=>S.mode==='disc'||S.discShow!==false;
    const markVisible=(m,layer)=>layer==='all'||m.drawingLayer===layer;
    const pushUndo=()=>history.push(JSON.stringify(doc)),renderWorld=()=>{},scheduleSave=()=>{},updUndo=()=>{};
    ${code}
    return {eraseAt,eraserHits};
  `)(doc,S,live,history);
  return {...api,doc,S,live,history};
}

test('eraser hits sparse pen segments, crossing sweeps, dots and highlighter edges',()=>{
  const {eraserHits}=eraserFixture();
  const stroke={pts:[0,0,1,100,0,1,200,0,1],w:4},mid={x:50,y:0};
  assert.ok(eraserHits(stroke,mid,mid,12));
  assert.ok(eraserHits(stroke,{x:50,y:-60},{x:50,y:60},12));
  assert.ok(!eraserHits(stroke,{x:-20,y:15},{x:220,y:15},12));
  assert.ok(eraserHits({pts:[50,0,1]},mid,mid,12));
  assert.ok(eraserHits({pts:[0,20,1,100,20,1],hl:1,w:18},mid,mid,12));
});

test('one eraser gesture at low zoom removes visible ink in one undo step',()=>{
  const {eraseAt,doc,S,history}=eraserFixture();
  S.view.k=0.25;S.layer='network';
  doc.ink=[{drawingLayer:'network',pts:[0,40,1]},{drawingLayer:'storage',pts:[0,40,1]}];
  doc.disc.ink=[{drawingLayer:'network',pts:[190,0,1]}];
  const before=JSON.stringify(doc),gesture={w0:{x:0,y:0}};
  eraseAt(gesture.w0,gesture);
  eraseAt({x:300,y:0},gesture);
  assert.deepEqual(history,[before]);
  assert.deepEqual(doc.ink.map(s=>s.drawingLayer),['storage']);
  assert.equal(doc.disc.ink.length,0);
});

test('eraser respects discussion lock, hidden annotations and read-only mode',()=>{
  const {eraseAt,doc,S,live,history}=eraserFixture();
  const w0={x:0,y:0},dot={pts:[0,0,1]};
  doc.ink=[dot];doc.disc.ink=[dot];
  live.readonly=true;eraseAt(w0,{w0});
  assert.equal(history.length,0);
  live.readonly=false;S.discShow=false;eraseAt(w0,{w0});
  assert.equal(doc.ink.length,0);assert.equal(doc.disc.ink.length,1);
  doc.ink=[dot];S.mode='disc';eraseAt(w0,{w0,layer:'disc'});
  assert.equal(doc.ink.length,1);assert.equal(doc.disc.ink.length,0);
});

function clipboardFixture(){
  const doc={nodes:nodes.slice(0,3).map(n=>({...n,group:'g',sn:'original',ifs:[{n:'p1',ip:'192.0.2.1',vlan:'20'}]})),
    notes:[{id:'t0',x:120,y:90,text:'核心交換器',noteW:180,noteH:60,noteFont:18}],
    links:[{id:'one',a:'a',b:'b',ai:'p1',bi:'p2',label:'Trunk',media:'fiber',speed:'10G',route:'arc1',twin:'two'},
      {id:'two',a:'b',b:'a',ai:'p3',bi:'p4',twin:'one'},
      {id:'external',a:'a',b:'c'},{id:'hidden',a:'a',b:'b'}]};
  const code=html.slice(html.indexOf('let copiedNodes=null;'),html.indexOf('function usedIfs('));
  const api=Function('doc',`
    const D=()=>doc,canvasView={nodes:doc.nodes,notes:doc.notes,links:doc.links.slice(0,3)};
    const S={sel:new Set(['a','b']),tool:'select',view:{x:200,y:200,k:1}},activeLayer=()=>'all',layerMark=()=>({}),TYPES={};
    const cv={getBoundingClientRect:()=>({width:1000,height:800})},snap=v=>Math.round(v/12)*12;
    let seed=0,undos=0;
    const uid=p=>p+(++seed),nextName=()=>'copy',pushUndo=()=>undos++,insertNode=n=>doc.nodes.push(n);
    const toast=()=>{},arm=()=>{},changed=()=>{},document={addEventListener(){}};
    ${code}
    return {S,copy:target=>copySelection(selectionForCopy(target)),paste:()=>pasteNodes(copiedNodes.snapshot),
      undoCount:()=>undos,label:()=>copiedNodes.label};
  `)(doc);
  return {doc,...api};
}
test('選取設備與文字便條後，右鍵複製保留便條樣式、內部連線與相對位置',()=>{
  const {doc,S,copy,paste,label}=clipboardFixture();
  S.sel.add('t0');
  copy(doc.notes[0]);assert.equal(label(),'2 台設備 · 1 張便條 · 2 條線');
  doc.notes[0].text='已修改';
  paste();
  const note=doc.notes[1],node=doc.nodes[3];
  assert.equal(doc.links.length,6);
  assert.deepEqual([note.text,note.noteW,note.noteH,note.noteFont],['核心交換器',180,60,18]);
  assert.deepEqual([note.x-node.x,note.y-node.y],[120-doc.nodes[0].x,90-doc.nodes[0].y]);
  assert.notEqual(note.id,'t0');
  assert.deepEqual([...S.sel],[node.id,doc.nodes[4].id,note.id]);
});
test('單獨複製文字便條後可重複貼上，不會額外複製設備或連線',()=>{
  const {doc,S,copy,paste,label}=clipboardFixture();
  S.sel=new Set(['t0']);copy();assert.equal(label(),'1 張便條');
  paste();paste();
  assert.deepEqual([doc.nodes.length,doc.links.length,doc.notes.length],[3,4,3]);
  assert.equal(new Set(doc.notes.map(n=>n.id)).size,3);
  assert.equal(new Set(doc.notes.map(n=>[n.x,n.y].join(','))).size,3);
});
test('整批貼上保留可見的雙向平行線與埠，每批副本只指向同批節點及連線',()=>{
  const {doc,copy,paste,undoCount,label}=clipboardFixture();
  copy();assert.equal(label(),'2 台設備 · 2 條線');
  doc.links[0].label='changed';
  paste();paste();assert.equal(undoCount(),2);
  assert.equal(doc.nodes.length,7);assert.equal(doc.links.length,8);
  assert.equal(new Set(doc.links.map(l=>l.id)).size,8);
  for(const i of [0,2]){
    const [a,b]=doc.nodes.slice(3+i),[l,r]=doc.links.slice(4+i);
    assert.deepEqual([l.a,l.b,r.a,r.b],[a.id,b.id,b.id,a.id]);
    assert.deepEqual([l.twin,r.twin],[r.id,l.id]);
    assert.deepEqual([l.ai,l.bi,l.label,l.media,l.speed,l.route],['p1','p2','Trunk','fiber','10G','arc1']);
    assert.deepEqual([a.sn,a.ifs[0].ip,a.ifs[0].vlan,a.group],['','','20',null]);
  }
});
test('右鍵複製未選取的單台設備不帶線，未一起複製的 HA 配對不能指向原圖',()=>{
  const {doc,copy,paste}=clipboardFixture();
  doc.links[0].twin='external';
  copy();paste();assert.equal(doc.links[4].twin,null);
  doc.nodes[2].name='Edge';copy(doc.nodes[2]);paste();
  assert.equal(doc.nodes.length,6);assert.equal(doc.links.length,6);
});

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
