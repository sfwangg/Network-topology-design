function startCableDrag(l,onDrop,onBack,{stackEnds,insert=false}={}){
 const sides=stackEnds?stackEnds.map(e=>e.side):['a','b'];
 const targets=stackEnds&&stackDragTargets(stackEnds);
 const one=stackEnds?.length===1;
 const help=insert?'拖曳綠框設備到線上，或將「插」拖到設備。也可直接點選綠框。':!stackEnds?'拖曳 A 或 B 端到目標設備，拖曳空白處可平移。':
  one?'拖曳「移」到同組設備，或直接點選綠框。':'將要改接的「移」拖到同一堆疊的綠框設備。';
 const path=$$('.link',world).find(g=>g.dataset.id===l.id)?.querySelector('.lk');
 if(!(insert?editableCable(l):stackEnds?stackMoveEnds(l).length:canMoveFC(l))||byId(l.id)!==l){aux.close();toast('找不到原連線，請重新選取。');return}
 if(!path){onBack();return}
 const ends={a:path.getPointAtLength(0),b:path.getPointAtLength(path.getTotalLength())};
 const mid=insert&&path.getPointAtLength(path.getTotalLength()/2);
 aux.innerHTML=`<svg id="cableDragCanvas" class="${stackEnds||insert?'stack-drag':''}" aria-label="${help}"></svg>
  <div id="cableDragBar"><b id="auxTitle">${insert?'插入既有設備':stackEnds?'更換接入堆疊':'FC 圖形拖拉'}</b><span id="cableDragStatus" role="status"></span>
  <button class="btn sm cable-zoom" aria-label="縮小" data-zoom=".8">−</button>
  <button class="btn sm cable-zoom" aria-label="放大" data-zoom="1.25">＋</button>
  <button class="btn sm" id="cableDragBack"${insert?' hidden':''}>改用表單</button><button class="btn sm" id="cableDragCancel">取消</button></div>`;
 if(!aux.open)aux.showModal();
 const svg=$('#cableDragCanvas'),status=$('#cableDragStatus');
 const other=s=>s==='a'?'b':'a';
 const valid=(side,n)=>n&&n.id!==l[other(side)]&&(!targets||targets[side].has(n.id));
 let drag=null;
 // Keep the cable, targets and handles mounted during a drag. Panning translates
 // the target group. Only zoom or a change of eligible devices rebuilds its boxes.
 const handles=insert?['mid']:sides;
 svg.innerHTML=(insert?`<g data-cable fill="none">
   <path data-drop-path stroke-opacity="0"/><path stroke-opacity=".8"/></g>`:'')+
  `<g data-boxes></g>
   <line data-guide stroke-width="3" stroke-dasharray="${insert?'6 4':'7 4'}" pointer-events="none"/>
   <rect data-hit rx="10" stroke-width="3" fill-opacity=".15" pointer-events="none"/>
   <g data-ghost pointer-events="none"></g>`+
  handles.map(side=>`<g data-drag-end="${side}">
   ${insert||stackEnds?'<circle class="move-ring" r="23" pathLength="140"/>':''}
   <g><circle class="drag-handle" r="17"/><text>${insert?'插':stackEnds?'移':side.toUpperCase()}</text></g></g>`).join('');
 const boxes=$('[data-boxes]',svg),guide=$('[data-guide]',svg),hitBox=$('[data-hit]',svg);
 const ghost=$('[data-ghost]',svg),cable=$('[data-cable]',svg);
 const grips=new Map($$('[data-drag-end]',svg).map(el=>[el.dataset.dragEnd,el]));
 const dropPath=$('[data-drop-path]',svg);
 if(cable)for(const el of cable.children)el.setAttribute('d',path.getAttribute('d'));
 const show=(el,on)=>{el.style.display=on?'':'none'};
 const move=(el,p,scale='')=>el.setAttribute('transform',`translate(${p.x} ${p.y})`+scale);
 function handle(side,p){
  const el=grips.get(side);
  move(el,p);
  if(stackEnds||insert)show(el.firstElementChild,insert?!drag?.cursor:!drag?.side);
  if(stackEnds)el.lastElementChild.classList.toggle('move-badge',!drag?.side);
 }
 function line(from,to,color){
  guide.setAttribute('x1',from.x);guide.setAttribute('y1',from.y);
  guide.setAttribute('x2',to.x);guide.setAttribute('y2',to.y);
  guide.setAttribute('stroke',color);
 }
 let lastZoom,lastSet,lastView,hot,ghostType;
 const rects=new Map();
 function highlight(id,on){
  const el=rects.get(id);if(!el)return;
  if(!insert){show(el,!on);return}
  el.setAttribute('stroke-width',on?4:2);
  el.setAttribute('stroke-dasharray',on?'none':'6 4');
  el.setAttribute('fill-opacity',on?0.23:0.06);
 }
 function drawTargets(){
  if(!targets&&!insert)return;
  const {k}=S.view,allowed=targets?.[drag?.side||'all'];
  move(boxes,S.view);
  if(lastZoom!==k||lastSet!==allowed||lastView!==canvasView){
   const r=Math.max(insert?19:18,32*k),ids=[];
   let markup='';
   for(const n of canvasView.nodes){
    if(insert?!insertCandidate(l,n):!allowed.has(n.id))continue;
    ids.push(n.id);
    const attr=insert?'data-insert-node':one?'data-stack-target':'';
    markup+=`<rect ${attr?attr+'="'+esc(n.id)+'"':''} x="${n.x*k-r}" y="${n.y*k-r}" width="${2*r}" height="${2*r}" rx="10" stroke="var(--ok)" stroke-width="${insert?2:2.5}" stroke-dasharray="6 4" fill="var(--ok)" fill-opacity=".06"/>`;
   }
   boxes.innerHTML=markup;rects.clear();
   ids.forEach((id,i)=>rects.set(id,boxes.children[i]));
   lastZoom=k;lastSet=allowed;lastView=canvasView;hot=null;
  }
  const next=drag?.target?.id||(insert&&drag?.tap);
  if(next!==hot){highlight(hot,false);highlight(next,true);hot=next}
 }
 function drawInsert(point,message){
  const {k}=S.view,center=point(mid),pos=drag?.cursor||center,hit=drag?.target;
  const color=hit?'var(--ok)':'var(--sel)';
  move(cable,S.view,` scale(${k})`);
  cable.setAttribute('stroke',color);
  dropPath.setAttribute('stroke-width',44/k);
  cable.lastElementChild.setAttribute('stroke-width',5/k);
  const moving=drag?.side==='device',dragged=moving&&drag.cursor&&nodeBy(drag.tap);
  if(drag?.cursor){
   line(center,pos,color);
   message=hit?hit.name+' · 放開後選擇兩個介面':moving?'將 '+(dragged?.name||'設備')+' 拖到標示的線路上。':'請拖到綠框設備。';
  }
  show(ghost,dragged);show(grips.get('mid'),!dragged);
  if(dragged){
   if(ghostType!==dragged.type||!ghost.firstChild){
    ghost.innerHTML=`<rect x="-33" y="-33" width="66" height="66" rx="13" stroke-width="3" fill="var(--card)"/>${glyph(dragged.type)}`;
    ghostType=dragged.type;
   }
   ghost.firstElementChild.setAttribute('stroke',color);
   move(ghost,pos,' scale(.84)');
  }else handle('mid',pos);
  if(status.textContent!==message)status.textContent=message;
 }
 function draw(message=help){
  const {x,y,k}=S.view;
  const point=n=>({x:x+n.x*k,y:y+n.y*k});
  drawTargets();
  show(guide,drag?.cursor);
  show(hitBox,!insert&&drag?.target);
  if(insert)return drawInsert(point,message);
  const p={a:point(ends.a),b:point(ends.b)};
  // Separate handles on short cables at low zoom.
  const dx=p.b.x-p.a.x,dy=p.b.y-p.a.y,len=Math.hypot(dx,dy);
  const spacing=stackEnds?52:42;
  if(sides.length===2&&len<spacing){
   const offset=(spacing-len)/2,ux=len?dx/len:1,uy=len?dy/len:0;
   p.a.x-=offset*ux;p.a.y-=offset*uy;p.b.x+=offset*ux;p.b.y+=offset*uy;
  }
  if(drag?.side&&drag.cursor){
   const {side,cursor,target}=drag;
   const source=stackEnds?(nodeBy(l[side])?.name||'原設備'):side.toUpperCase()+' 端';
   p[side]=cursor;
   line(p[other(side)],cursor,'var(--handle,var(--fc))');
   if(target){
    const invalid=!valid(side,target),center=point(target),r=stackEnds?Math.max(18,32*k):Math.max(21,35*k);
    const color=invalid?'var(--bad)':stackEnds?'var(--ok)':'var(--accent)';
    hitBox.setAttribute('x',center.x-r);hitBox.setAttribute('y',center.y-r);
    hitBox.setAttribute('width',2*r);hitBox.setAttribute('height',2*r);
    hitBox.setAttribute('stroke',color);hitBox.setAttribute('fill',color);
    message=invalid?(stackEnds?'只能改接到同一堆疊的其他成員。':'不能接到另一端的設備，請換一台。'):source+' → '+target.name+'　放開後選擇介面';
   }else message=stackEnds?'請將 '+source+' 的線路拖到綠框設備。':'正在移動 '+source+'，請拖到設備圖示上。';
  }
  for(const side of sides)handle(side,p[side]);
  if(status.textContent!==message)status.textContent=message;
 }
 function align(){
  const r=cv.getBoundingClientRect();
  Object.assign(svg.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  draw();
 }
 const resize=new ResizeObserver(align);
 resize.observe(cv);
 function stop(){
  resize.disconnect();aux.removeEventListener('close',stop);
 }
 aux.addEventListener('close',stop);
 $('#cableDragBack').onclick=()=>{stop();onBack()};
 $('#cableDragCancel').onclick=()=>aux.close();
 for(const btn of $$('.cable-zoom',aux))btn.onclick=()=>{if(!drag){zoomCenter(+btn.dataset.zoom);draw()}};
 svg.onwheel=e=>{
  e.preventDefault();
  if(!drag){zoomAt(e.clientX,e.clientY,S.view.k*Math.exp(-e.deltaY*.0015));draw()}
 };
 svg.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  e.preventDefault();live?.stopFollowing();
  svg.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,side:e.target.closest('[data-drag-end]')?.dataset.dragEnd,
   tap:insert?e.target.dataset.insertNode:e.target.closest('[data-stack-target]')?.dataset.stackTarget,
   sx:e.clientX,sy:e.clientY,vx:S.view.x,vy:S.view.y};
  if(insert&&drag.tap)drag.side='device';
 };
 svg.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  drag.moved=true;
  if(!drag.side){
   S.view.x=drag.vx+dx;S.view.y=drag.vy+dy;applyView();
  }else{
   const r=svg.getBoundingClientRect();
   drag.cursor={x:e.clientX-r.left,y:e.clientY-r.top};
   const inside=drag.cursor.x>=0&&drag.cursor.x<=r.width&&drag.cursor.y>=0&&drag.cursor.y<=r.height;
   const pt=toWorld(e.clientX,e.clientY);
   if(insert&&drag.side==='device'){
    drag.target=inside&&dropPath.isPointInStroke(pt)?nodeBy(drag.tap):null;
   }else{
    drag.target=inside?cableDragTarget(canvasView.nodes,pt,S.view.k):null;
    if(insert&&!insertCandidate(l,drag.target))drag.target=null;
   }
  }
  draw();
 };
 svg.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  svg.onpointermove(e);
  let {side,target,moved,tap}=drag;
  drag=null;
  if(insert){
   if(!moved&&tap)target=nodeBy(tap);
   if(!side||!insertCandidate(l,target)){draw(side?'尚未插入，請將綠框設備拖到線上。':help);return}
   stop();onDrop(target,mid,moved&&side==='device');return;
  }
  if(one&&!moved&&tap){side=sides[0];target=nodeBy(tap)}
  else if(!side||!moved){draw();return}
  if(!valid(side,target)){
   draw(stackEnds?'未改接。請拖到同一堆疊的綠框設備。':'未改接。請拖到設備圖示上，兩端須連接不同設備。');return
  }
  stop();onDrop(side,target);
 };
 svg.onpointercancel=svg.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId){drag=null;draw()}
 };
 align();
}
