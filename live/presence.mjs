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
  const presenter=()=>online().find(p=>p.presenting);
  const presenting=()=>presenter()?.id===session()?.uid;
  let presenterId=null;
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
    if(!maySend()||!presenting())return;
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
    if(ui.inRack()){stop();clear();signal(null);}
    positionEditors();
    for(const c of cursors.values())position(c);
    publish();
  }
  function roster(){
    const users=online();
    for(const id of cursors.keys())if(!users.some(u=>u.id===id&&u.role!=='view'))drop(id);
    for(const id of editing.keys())if(!users.some(u=>u.id===id&&u.role!=='view'))editSignal(id,null);
    const speaker=presenter();
    if(presenterId!==speaker?.id){
      const prior=presenterId;
      presenterId=speaker?.id;
      camera=null;sentView='';delete outgoing.camera;
      if(!speaker||presenting())stop();
      if(prior&&speaker)ui.toast(presenting()?'現在由你簡報，成員可跟隨你的畫布':'現在由 '+speaker.name+' 簡報');
    }
    if(!maySend()){outgoing={};localEditing=null;}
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
    if('cursor' in m)cursor(user,m.cursor);
  }
  function reset(full=false){
    clearTimeout(timer);timer=0;sentView='';outgoing={};camera=null;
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
    if(e.target.id==='shareCursor'){
      if(!e.target.checked){hide();signal(null);}
      sharing=e.target.checked;remember();
    }
    if(e.target.id==='showCursors'){show=e.target.checked;if(!show){clear();clearEditors();}remember();}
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
  return {roster,controls,receive,reset,changedView,stop,tint,editorLabels,
    settings:()=>({shareCursor:sharing,showCursors:show}),
    restore:opts=>{sharing=opts.shareCursor!==false;show=opts.showCursors!==false;}
  };
}
