// Coordinates on the wire are in the diagram's coordinate system. Cursors
// render in a separate screen-space layer so labels stay readable at any zoom.
const tint=id=>{
  let h=0;
  for(const c of id)h=(h*31+c.charCodeAt(0))%360;
  return 'hsl('+h+' 72% 34%)';
};

export function createPresence(ui,session,send,open,remember) {
  const {$,canvas,view}=ui;
  const overlay=$('#liveOverlay'),bar=$('#liveBar'),people=$('#liveCount'),follow=$('#liveFollow');
  const cursors=new Map();
  let outgoing={},timer=0,last=0,camera=null,followOn=false,sharing=true,show=true;
  let sentView='',drawing=false,frame=0;
  const active=()=>{const s=session();return s?.ready&&s.role!=='pending'&&s.base;};
  const online=()=>session()?.users.filter(p=>!p.offline&&p.role!=='pending')||[];
  const maySend=()=>active()&&session().role!=='view'&&online().length>1;
  const onCanvas=()=>!ui.inRack()&&canvas.clientWidth&&canvas.clientHeight;
  function queue(patch){
    if(!maySend())return;
    Object.assign(outgoing,patch);
    if(timer)return;
    // Coalesce pointer and view changes, preserving the trailing sample.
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
    if(!maySend()||!session().host)return;
    const {x,y,k}=view(),w=canvas.clientWidth,h=canvas.clientHeight;
    const rect=onCanvas()?[(w/2-x)/k,(h/2-y)/k,w/k,h/k]:null;
    const signature=JSON.stringify(rect);
    if(force||signature!==sentView){
      sentView=signature;queue({camera:rect});
    }
  }
  function point(e){
    if(!sharing||!maySend()||!onCanvas()||!e.isPrimary)return;
    const p=ui.toWorld(e.clientX,e.clientY);
    queue({cursor:[Math.round(p.x*10)/10,Math.round(p.y*10)/10,ui.laser()?1:0]});
  }
  function hide(){if(sharing&&maySend())queue({cursor:null});}
  function drop(id){
    const c=cursors.get(id);
    if(!c)return;
    clearTimeout(c.timer);c.el.remove();c.path?.remove();cursors.delete(id);
  }
  function clear(){for(const id of cursors.keys())drop(id);}
  function position(c){
    const {x,y,k}=view();
    const left=x+c.x*k,top=y+c.y*k;
    c.el.style.transform='translate('+left+'px,'+top+'px)';
    c.el.classList.toggle('reverse',left>overlay.clientWidth-150);
    c.el.classList.toggle('above',top>overlay.clientHeight-48);
    c.el.hidden=left<0||top<0||left>overlay.clientWidth||top>overlay.clientHeight;
    if(c.path)c.path.setAttribute('points',c.trail.map(p=>(x+p.x*k)+','+(y+p.y*k)).join(' '));
  }
  function cursor(user,pt){
    const id=user.id;
    if(!pt||!show||!onCanvas())return drop(id);
    const [x,y,laser]=pt;
    let c=cursors.get(id);
    if(!c||c.laser!==laser){
      drop(id);
      const el=document.createElement('div');
      el.className='peer-pointer'+(laser?' pointing':'');
      el.style.setProperty('--peer',tint(id));
      el.innerHTML='<svg width="20" height="23" viewBox="0 0 20 23"><path d="M2 2L17 13L10 14L6 21Z" stroke="white" stroke-width="1.6" stroke-linejoin="round"/></svg><span></span>';
      el.querySelector('span').textContent=user.name;
      overlay.append(el);
      c={el,laser,trail:[]};cursors.set(id,c);
      if(laser){
        c.path=document.createElementNS('http://www.w3.org/2000/svg','polyline');
        $('#liveTrails').append(c.path);
      }
    }
    c.x=x;c.y=y;
    if(laser){
      const now=performance.now();
      c.trail=c.trail.filter(p=>now-p.t<480);
      c.trail.push({x,y,t:now});
    }
    position(c);
    clearTimeout(c.timer);c.timer=setTimeout(()=>drop(id),laser?900:5000);
  }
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
    follow.hidden=s.host;
    follow.disabled=!camera;
    follow.textContent=followOn?'停止跟隨':'跟隨主持人';
    follow.setAttribute('aria-pressed',String(followOn));
    follow.title=followOn?'停止跟隨，保留目前視角':camera?'跟隨主持人平移及縮放':'等待主持人回到畫布';
    const input=$('#shareCursor');
    if(input){input.checked=sharing;input.closest('label').hidden=s.role==='view';}
    if($('#showCursors'))$('#showCursors').checked=show;
  }
  function stop(){
    if(!followOn)return;
    followOn=false;controls();
  }
  function changedView(){
    if(!active())return;
    if(ui.inRack()){stop();clear();}
    for(const c of cursors.values())position(c);
    publish();
  }
  function roster(){
    const users=online();
    for(const id of cursors.keys())if(!users.some(u=>u.id===id&&u.role!=='view'))drop(id);
    if(!users.some(u=>u.role==='host')){camera=null;stop();}
    publish(true);controls();
  }
  function receive(m){
    if(!active())return;
    const user=online().find(p=>p.id===m.by);
    if(!user||user.role==='view')return;
    if(user.role==='host'&&'camera' in m){
      const wasAvailable=!!camera;
      camera=m.camera;
      if(!camera)stop();
      align();
      if(wasAvailable!==!!camera)controls();
    }
    if('cursor' in m)cursor(user,m.cursor);
  }
  function reset(full=false){
    clearTimeout(timer);timer=0;sentView='';outgoing={};camera=null;
    if(full){sharing=true;show=true;}
    followOn=false;clear();controls();
  }
  people.onclick=open;
  follow.onclick=()=>{
    followOn=!followOn&&!!camera;
    align();controls();
    if(followOn)ui.toast('已跟隨主持人，手動平移或縮放即可退出');
  };
  ui.dialog.addEventListener('change',e=>{
    if(e.target.id==='shareCursor'){
      if(!e.target.checked)hide();
      sharing=e.target.checked;remember();
    }
    if(e.target.id==='showCursors'){show=e.target.checked;if(!show)clear();remember();}
  });
  canvas.addEventListener('pointermove',point);
  canvas.addEventListener('pointerdown',e=>{stop();point(e);},true);
  canvas.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')hide();});
  for(const type of ['pointerleave','pointercancel'])canvas.addEventListener(type,hide);
  canvas.addEventListener('wheel',stop,{capture:true,passive:true});
  for(const id of ['#zoomCtl','#fitB','#layoutB'])$(id).addEventListener('click',stop,true);
  addEventListener('blur',hide);
  new ResizeObserver(()=>{
    if(!active())return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{align();changedView();});
  }).observe(canvas);
  return {roster,controls,receive,reset,changedView,stop,tint,
    settings:()=>({shareCursor:sharing,showCursors:show}),
    restore:opts=>{sharing=opts.shareCursor!==false;show=opts.showCursors!==false;}
  };
}
