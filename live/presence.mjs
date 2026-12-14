// Coordinates on the wire are in the diagram's coordinate system. Laser trails
// render in a separate screen-space layer so labels stay readable at any zoom.
const tint=id=>{
  let h=0;
  for(const c of id)h=(h*31+c.charCodeAt(0))%360;
  return 'hsl('+h+' 72% 34%)';
};

export function createPresence(ui,session,send,open,remember) {
  const {$,canvas,view}=ui;
  const overlay=$('#liveOverlay'),bar=$('#liveBar'),people=$('#liveCount'),follow=$('#liveFollow');
  const lasers=new Map();
  let outgoing={},timer=0,last=0,camera=null,followOn=false,sharing=true,show=true;
  let sentView='',drawing=false,frame=0;
  const active=()=>{const s=session();return s?.ready&&s.role!=='pending'&&s.base;};
  const online=()=>session()?.users.filter(p=>!p.offline&&p.role!=='pending')||[];
  const presenter=()=>online().find(p=>p.presenting);
  const presenting=()=>presenter()?.id===session()?.uid;
  let presenterId=null;
  const maySend=()=>active()&&session().role!=='view'&&online().length>1;
  const onCanvas=()=>!ui.inRack()&&canvas.clientWidth&&canvas.clientHeight;
  function queue(patch){
    if(!maySend())return;
    Object.assign(outgoing,patch);
    if(timer)return;
    // Camera and editing updates are independent of the laser batch.
    timer=setTimeout(()=>{
      timer=0;
      if(maySend()&&Object.keys(outgoing).length){
        send({type:'presence',...outgoing});
        last=performance.now();
      }
      outgoing={};
    },Math.max(0,100+last-performance.now()));
  }
  function publish(force=false){
    if(!maySend()||!presenting())return;
    const {x,y,k}=view(),w=canvas.clientWidth,h=canvas.clientHeight;
    const rect=onCanvas()?[(w/2-x)/k,(h/2-y)/k,w/k,h/k]:null;
    const signature=JSON.stringify(rect);
    if(force||signature!==sentView){
      sentView=signature;queue({camera:rect});
    }
  }
  // Only the drawing tool supplies points. Keep the tip and a few samples
  // of the stroke so a curve survives the 250 ms interval between packets.
  let laserTimer=0,tip=null,trail=[],sampledAt=0;
  function cancelLaser(){
    clearTimeout(laserTimer);laserTimer=0;tip=null;trail=[];
  }
  function laserPoint(e){
    if(!sharing||!ui.laser()||!maySend()||!onCanvas())return;
    const p=ui.toWorld(e.clientX,e.clientY),now=performance.now();
    if(tip&&now-sampledAt>=50&&trail.length<5){
      trail.push(tip.slice(0,2));sampledAt=now;
    }
    // Keep the laser flag for compatibility with existing meetings.
    tip=[Math.round(p.x*10)/10,Math.round(p.y*10)/10,1];
    if(laserTimer)return;
    sampledAt=now;
    laserTimer=setTimeout(()=>{
      if(sharing&&maySend()&&onCanvas()&&ui.laser())
        send({type:'presence',cursor:tip,...(trail.length?{trail}:{})});
      cancelLaser();
    },250);
  }
  function drop(id){
    const c=lasers.get(id);
    if(!c)return;
    clearTimeout(c.timer);c.el.remove();c.path.remove();lasers.delete(id);
  }
  function clear(){for(const id of lasers.keys())drop(id);}
  function position(c){
    const {x,y,k}=view();
    const left=x+c.x*k,top=y+c.y*k;
    c.el.style.transform='translate('+left+'px,'+top+'px)';
    c.el.classList.toggle('reverse',left>overlay.clientWidth-150);
    c.el.classList.toggle('above',top>overlay.clientHeight-48);
    c.el.hidden=left<0||top<0||left>overlay.clientWidth||top>overlay.clientHeight;
    c.path.setAttribute('points',c.trail.map(p=>(x+p.x*k)+','+(y+p.y*k)).join(' '));
  }
  function laser(user,pt,samples=[]){
    if(!show||!onCanvas()||pt?.[2]!==1)return;
    const id=user.id,[x,y]=pt;
    let c=lasers.get(id);
    if(!c){
      const el=document.createElement('div');
      el.className='peer-laser';
      el.style.setProperty('--peer',tint(id));
      el.append(document.createElement('span'));
      el.firstChild.textContent=user.name;
      overlay.append(el);
      const path=document.createElementNS('http://www.w3.org/2000/svg','polyline');
      $('#liveTrails').append(path);
      c={el,path,trail:[]};lasers.set(id,c);
    }
    c.x=x;c.y=y;
    const now=performance.now();
    c.trail=c.trail.filter(p=>now-p.t<480);
    for(const [x,y] of samples)c.trail.push({x,y,t:now});
    c.trail.push({x,y,t:now});
    position(c);
    clearTimeout(c.timer);c.timer=setTimeout(()=>drop(id),900);
  }
  // Only device IDs go over the wire. Names and positions come from the local view.
  const editing=new Map(),marks=new Map();
  let localEditing=null;
  function signal(id){
    if(!id&&!localEditing)return;
    localEditing=id;
    if(sharing&&maySend())queue({editing:id});
  }
  function showEditors(){
    const groups=new Map();
    for(const [uid,entry] of editing){
      const user=online().find(p=>p.id===uid);
      if(!user)continue;
      if(!groups.has(entry.id))groups.set(entry.id,[]);
      groups.get(entry.id).push(user);
    }
    for(const [id,el] of marks)if(!groups.has(id)){el.remove();marks.delete(id);}
    for(const [id,users] of groups){
      let el=marks.get(id);
      if(!el){
        el=document.createElement('div');
        el.className='peer-edit';
        el.append(document.createElement('span'));
        overlay.prepend(el);marks.set(id,el);
      }
      el.style.setProperty('--peer',tint(users[0].id));
      el.firstChild.textContent=users.map(p=>p.name).join('、')+' 編輯中';
    }
    positionEditors();editorLabels();
  }
  function positionEditors(){
    if(!marks.size)return;
    const {x,y,k}=view(),nodes=ui.visibleDevices();
    for(const [id,el] of marks){
      const n=nodes.find(n=>n.id===id);
      el.hidden=!n||!onCanvas();
      if(el.hidden)continue;
      const w=Math.max(21,62*k);
      el.style.width=el.style.height=w+'px';
      el.style.transform='translate('+(x+n.x*k-w/2)+'px,'+(y+n.y*k-w/2)+'px)';
    }
  }
  function editorLabels(){
    for(const el of document.querySelectorAll('#livePeople [data-editor]')){
      const id=editing.get(el.dataset.editor)?.id;
      const n=id&&ui.doc().nodes.find(p=>p.id===id);
      el.hidden=!n;
      if(n){
        el.dataset.device=id;
        el.textContent='編輯中 · '+(n.name||'未命名設備');
      }else{delete el.dataset.device;el.textContent='';}
    }
  }
  function editSignal(uid,id){
    clearTimeout(editing.get(uid)?.timer);
    editing.delete(uid);
    if(id&&show)editing.set(uid,{id,timer:setTimeout(()=>editSignal(uid,null),6500)});
    showEditors();
  }
  function clearEditors(){
    for(const entry of editing.values())clearTimeout(entry.timer);
    editing.clear();showEditors();
  }
  const inspector=$('#insp');
  function editingField(e){
    if(!sharing||!maySend()||!e.target.matches('input,textarea,select'))return;
    signal(ui.selectedDevice());
  }
  for(const name of ['focusin','input','change'])inspector.addEventListener(name,editingField);
  inspector.addEventListener('focusout',()=>signal(null));
  addEventListener('blur',()=>signal(null));
  function align(){
    if(!followOn||!camera||drawing||!onCanvas())return;
    const [x,y,w,h]=camera;
    drawing=true;
    try{ui.focusView(x,y,Math.min(canvas.clientWidth/w,canvas.clientHeight/h));}
    finally{drawing=false;}
  }
  function controls(){
    const s=session(),live=!!active();
    bar.hidden=!live;
    if(!live)return;
    const n=online().length,waiting=s.dirty||s.queue.length>0;
    people.textContent=n+' 人 · '+(waiting?'同步中':s.role==='view'?'僅檢視':'已同步');
    people.classList.toggle('busy',!!waiting);
    const speaker=presenter();
    const label=speaker?.role==='host'?'主持人':speaker?.name||'簡報者';
    if(presenting()&&!s.host&&!waiting)people.textContent=n+' 人 · 簡報中';
    follow.hidden=presenting()||!speaker;
    follow.disabled=!camera;
    follow.textContent=followOn?'停止跟隨':'跟隨'+label;
    follow.setAttribute('aria-pressed',String(followOn));
    follow.title=followOn?'停止跟隨'+label:camera?'跟隨'+label+'平移及縮放':'等待'+label+'回到畫布';
    const input=$('#shareLaser');
    if(input){input.checked=sharing;input.closest('label').hidden=s.role==='view';}
    if($('#showLasers'))$('#showLasers').checked=show;
  }
  function stop(){
    if(!followOn)return;
    followOn=false;controls();
  }
  function changedView(){
    if(!active())return;
    if(ui.inRack()){stop();cancelLaser();clear();signal(null);}
    positionEditors();
    for(const c of lasers.values())position(c);
    publish();
  }
  function roster(){
    const users=online();
    for(const id of lasers.keys())if(!users.some(u=>u.id===id&&u.role!=='view'))drop(id);
    for(const id of editing.keys())if(!users.some(u=>u.id===id&&u.role!=='view'))editSignal(id,null);
    const speaker=presenter();
    if(presenterId!==speaker?.id){
      const prior=presenterId;
      presenterId=speaker?.id;
      camera=null;sentView='';delete outgoing.camera;
      if(!speaker||presenting())stop();
      if(prior&&speaker)ui.toast(presenting()?'現在由你簡報，成員可跟隨你的畫布':'現在由 '+speaker.name+' 簡報');
    }
    if(!maySend()){cancelLaser();outgoing={};localEditing=null;}
    publish(true);controls();
  }
  function receive(m){
    if(!active())return;
    const user=online().find(p=>p.id===m.by);
    if(!user||user.role==='view')return;
    if('editing' in m)editSignal(user.id,m.editing);
    if(user.presenting&&'camera' in m){
      const wasAvailable=!!camera;
      camera=m.camera;
      if(!camera)stop();
      align();
      if(wasAvailable!==!!camera)controls();
    }
    if(m.cursor?.[2]===1)laser(user,m.cursor,m.trail);
  }
  function reset(full=false){
    cancelLaser();clearTimeout(timer);timer=0;sentView='';outgoing={};camera=null;
    if(full){sharing=true;show=true;}
    presenterId=null;localEditing=null;clearEditors();
    followOn=false;clear();controls();
  }
  people.onclick=open;
  follow.onclick=()=>{
    followOn=!followOn&&!!camera;
    align();controls();
    if(followOn)ui.toast('已跟隨 '+presenter().name+'，手動平移或縮放即可退出');
  };
  ui.dialog.addEventListener('change',e=>{
    if(e.target.id==='shareLaser'){
      if(!e.target.checked){cancelLaser();signal(null);}
      sharing=e.target.checked;remember();
    }
    if(e.target.id==='showLasers'){show=e.target.checked;if(!show){clear();clearEditors();}remember();}
  });
  canvas.addEventListener('pointerdown',stop,true);
  canvas.addEventListener('wheel',stop,{capture:true,passive:true});
  for(const id of ['#zoomCtl','#fitB','#layoutB'])$(id).addEventListener('click',stop,true);
  addEventListener('blur',cancelLaser);
  new ResizeObserver(()=>{
    if(!active())return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{align();changedView();});
  }).observe(canvas);
  return {roster,controls,receive,reset,changedView,stop,tint,editorLabels,laserPoint,
    settings:()=>({shareLaser:sharing,showLasers:show}),
    restore:opts=>{sharing=(opts.shareLaser??opts.shareCursor)!==false;show=(opts.showLasers??opts.showCursors)!==false;}
  };
}
