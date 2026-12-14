import {capture,install,validate} from './changes.mjs';

// Management keys stay in this browser. The public URL contains only the
// viewing ticket and is never included in HTTP requests to the static site.
const prefix='nds:publish:';
const stamp=t=>new Date(t).toLocaleString('zh-TW',{hour12:false});
const linkURL=l=>location.origin+location.pathname+'#view='+l.id+'.'+l.ticket;
const list=()=>{
  let items=[];
  try{
    for(const k of Object.keys(localStorage))if(k.startsWith(prefix)&&k!==prefix+'probe'){
      const l=JSON.parse(localStorage[k]);
      if(l.until<=Date.now())localStorage.removeItem(k);
      else items.push(l);
    }
  }catch{}
  return items.sort((a,b)=>b.created-a.created);
};

export function createLinks(ui,{endpoint,random,frame,errors,status,open}) {
  const {$,doc,dialog,toast,esc}=ui;
  const endDialog=$('#endShareDialog');
  const writers=new Map();
  let viewer=null,creating=false;
  function save(l){localStorage.setItem(prefix+l.id,JSON.stringify(l));}
  function endButton(id,label){
    const busy=writers.get(id)?.ending;
    return `<button class="btn danger" data-link="end" data-id="${esc(id)}" ${busy?'disabled':''}>${busy?'終止中…':label}</button>`;
  }
  function rows(items){
    const d=doc();
    return items.map(l=>`<section class="link-item" data-id="${esc(l.id)}">
      <strong>${esc(l.name)}</strong>
      <small>${l.docId===d.id?'目前圖面 · ':''}${stamp(l.until)} 失效</small>
      <div class="link-tools"><input readonly class="in" aria-label="唯讀連結" value="${esc(linkURL(l))}">
      <button class="btn" data-link="copy">複製連結</button>
      ${endButton(l.id,'結束連結')}</div>
    </section>`).join('');
  }
  function current(){return list().filter(l=>l.docId===doc().id);}
  function management(){
    const items=current();
    return items.length?'<details id="linkManagement"><summary>同步中的唯讀連結（'+items.length+'）</summary>'+rows(items)+'</details>':'';
  }
  function panel(message=''){
    const items=list(),d=doc();
    frame('共享目前圖面',`${ui.modeTabs(true)}
      <div class="live-file"><strong>${esc(d.name)}</strong><span>${d.nodes.length} 台設備 · ${d.links.length} 條連線</span></div>
      <div class="link-create"><label>連結有效期限<select id="linkDays" class="sel">
        <option value="1">1 天</option><option value="3">3 天</option><option value="7" selected>7 天</option>
      </select></label><button class="btn pri" data-link="create" ${creating?'disabled':''}>${creating?'建立中…':'建立唯讀連結'}</button></div>
      <p>持有連結的人可直接檢視完整圖面，包含隱藏設備、IP、備註和討論紀錄。資料暫存於 Cloudflare。</p>
      <p>在此瀏覽器修改原圖時會同步更新。關閉網頁後仍可查看最後同步的版本。每個連結最長 7 天，更新不會延長期限。</p>
      <div role="alert">${esc(message)}</div>
      ${items.length?'<h3>這台裝置的連結（'+items.length+'）</h3>'+rows(items):''}
      <p>請保留此瀏覽器的網站資料，才能同步或提前結束連結。</p>
      <footer><button class="btn" data-live="close">完成</button></footer>`);
  }
  const shown=()=>dialog.open&&!!$('#linkDays');
  function repaint(msg=''){
    if(viewer?.until&&dialog.open)return viewerPanel(msg);
    if(shown())return panel(msg);
    const section=$('#linkManagement');
    if(section){section.outerHTML=management();if($('#linkManagement'))$('#linkManagement').open=true;}
    if(msg)toast(msg);
  }
  // A creator can end a link in a separate tab while its management list is open.
  window.addEventListener('storage',e=>{
    if(!dialog.open||!e.key?.startsWith(prefix)||e.newValue!==null)return;
    if([...dialog.querySelectorAll('.link-item')].some(row=>prefix+row.dataset.id===e.key))repaint();
  });
  function publish(){
    if(creating)return;
    let data;
    try{data=validate(capture(doc()));}catch(e){return panel(errors[e.message]||errors.invalid);}
    const l={docId:doc().id,name:doc().name,key:random(),ticket:random(),created:Date.now()};
    const days=Number($('#linkDays').value);
    try{localStorage.setItem(prefix+'probe','1');localStorage.removeItem(prefix+'probe');}
    catch{return panel('無法儲存管理權限，請允許網站儲存資料。');}
    ui.persist();
    creating=true;panel();
    const ws=new WebSocket(endpoint+'new');
    const timeout=setTimeout(()=>ws.close(),15000);
    let done=false;
    function finish(msg){
      if(done)return;
      done=true;creating=false;clearTimeout(timeout);ws.close();repaint(msg);
    }
    ws.onmessage=e=>{
      const m=JSON.parse(e.data);
      if(m.type==='created'){
        l.id=m.id;
        ws.send(JSON.stringify({type:'publish',ticket:l.ticket,key:l.key,data,days}));
      }else if(m.type==='published'){
        l.until=m.until;
        try{save(l);}catch{
          ws.send(JSON.stringify({type:'revoke'}));
          return finish('無法儲存管理權限，已取消建立。');
        }
        finish();toast('已建立唯讀連結');
        if(doc().id===l.docId&&JSON.stringify(capture(doc()))!==JSON.stringify(data))sync(doc());
      }else if(m.type==='closed')finish(errors[m.reason]||errors.offline);
    };
    ws.onclose=()=>finish(errors.offline);
  }
  // Keep one authenticated publisher socket per actively edited link.
  // Coalesce rapid edits and only queue the latest complete drawing.
  function sync(d){
    if(viewer)return;
    const links=list().filter(l=>l.docId===d.id);
    if(!links.length)return;
    let data;
    try{data=validate(capture(d));}
    catch(e){toast('唯讀連結未更新。'+(errors[e.message]||errors.invalid));return;}
    for(const l of links){
      let w=writers.get(l.id);
      if(!w){w={l};writers.set(l.id,w);}
      w.next=data;
      if(!l.pending){l.pending=true;try{save(l);}catch{}}
      pump(w);
    }
  }
  // Both the watch socket and the publisher socket receive the closure.
  // Whichever arrives first completes the owner's request exactly once.
  function ended(w){
    const id=w.l.id;
    writers.delete(id);
    localStorage.removeItem(prefix+id);
    w.ws?.close();
    if(viewer?.id===id)leave();
    else repaint();
    toast(w.revoking?'分享已終止':'唯讀連結已到期或已結束');
  }
  function pump(w){
    const {l}=w;
    if(!localStorage.getItem(prefix+l.id)||l.until<=Date.now()){
      clearTimeout(w.retry);w.ws?.close();writers.delete(l.id);return;
    }
    if(w.ready&&w.ws.readyState===1){
      if(w.revoking)return;
      if(w.ending){
        w.revoking=true;
        w.ws.send(JSON.stringify({type:'revoke'}));
      }else if(w.next&&!w.sent){
        w.sent=w.next;w.next=null;
        w.ws.send(JSON.stringify({type:'replace',data:w.sent}));
      }else return;
      clearTimeout(w.timeout);
      w.timeout=setTimeout(()=>w.ws?.close(),15000);
      return;
    }
    if(w.ws||w.retry)return;
    const ws=w.ws=new WebSocket(endpoint+l.id);
    const timer=setTimeout(()=>ws.close(),15000);
    ws.onopen=()=>ws.send(JSON.stringify({type:'manage',key:l.key}));
    ws.onmessage=e=>{
      if(writers.get(l.id)!==w)return;
      const m=JSON.parse(e.data);
      if(m.type==='managed'){clearTimeout(timer);w.ready=true;pump(w);}
      if(m.type==='published'){
        if(!w.revoking)clearTimeout(w.timeout);
        if(!w.next&&w.sent&&localStorage.getItem(prefix+l.id)){
          l.name=w.sent.info.name;l.pending=false;try{save(l);}catch{}
        }
        w.sent=null;w.failed=false;pump(w);
      }
      if(m.type==='closed'){
        if(m.reason==='expired')return ended(w);
        writers.delete(l.id);ws.close();repaint(errors[m.reason]||errors.offline);
      }
    };
    ws.onclose=()=>{
      clearTimeout(timer);clearTimeout(w.timeout);w.revoking=false;
      if(writers.get(l.id)!==w)return;
      w.ready=false;w.ws=null;w.next??=w.sent;w.sent=null;
      if(w.ending){w.ending=false;repaint('無法確認連結已結束，請重新連線後再試。');}
      if(!w.next){writers.delete(l.id);return;}
      if(!w.failed)toast('唯讀連結尚未更新，將自動重試。');
      w.failed=true;
      w.retry=setTimeout(()=>{w.retry=null;pump(w);},10000);
    };
  }
  function resume(){
    for(const l of list())if(l.pending&&!writers.has(l.id)){
      try{
        const d=JSON.parse(localStorage.getItem('nds:doc:'+l.docId));
        if(d?.id===l.docId)sync(d);
      }catch{}
    }
  }
  dialog.addEventListener('close',()=>endDialog.close());
  function confirmEnd(id){
    if(endDialog.open||writers.get(id)?.ending)return;
    endDialog.returnValue='';
    endDialog.onclose=()=>{
      endDialog.onclose=null;
      if(endDialog.returnValue!=='end'||!dialog.open)return;
      const l=list().find(item=>item.id===id&&item.key);
      if(!l)return repaint('找不到此連結的管理權限，請使用建立連結的瀏覽器。');
      const w=writers.get(id)||{l};
      writers.set(id,w);
      clearTimeout(w.retry);w.retry=null;w.ending=true;
      repaint();
      pump(w);
    };
    endDialog.showModal();
  }
  dialog.addEventListener('click',async e=>{
    const b=e.target.closest('[data-link]');if(!b)return;
    const action=b.dataset.link;
    if(action==='leave')return leave();
    if(action==='create')return publish();
    const row=b.closest('.link-item');
    if(action==='copy'){
      const input=row.querySelector('input');
      try{await navigator.clipboard.writeText(input.value);b.textContent='已複製';}
      catch{input.select();b.textContent='請手動複製';}
    }
    if(action==='end')confirmEnd(b.dataset.id);
  });

  function viewerPanel(message=''){
    const owner=viewer.until&&list().some(l=>l.id===viewer.id&&l.ticket===viewer.ticket&&l.key);
    frame('分享模式 · 僅檢視',`<p>${viewer.until?'此圖面會同步更新，連結將於 '+stamp(viewer.until)+' 失效。':'正在載入唯讀圖面…'}</p>
      <div role="alert">${esc(message)}</div>
      <footer class="viewer-actions"><button class="btn ${owner?'':'danger'}" data-link="leave">離開分享</button>
      ${owner?endButton(viewer.id,'提前終止分享'):''}
      ${viewer.until?'<button class="btn pri" data-live="close">回到圖面</button>':''}</footer>`);
  }
  function leave(reason){
    const v=viewer;if(!v)return;
    viewer=null;clearTimeout(v.expire);clearTimeout(v.timeout);
    v.ws.close();window.history.replaceState(null,'',location.pathname+location.search);
    if(v.until)ui.exit(false);
    status();dialog.close();
    if(reason){
      frame('無法檢視分享圖面','<p>'+esc(reason)+'</p><footer><button class="btn" data-live="close">關閉</button></footer>');
      dialog.showModal();
    }
  }
  function watch(id,ticket){
    const ws=new WebSocket(endpoint+id);
    const v=viewer={ws,id,ticket};
    open();
    v.timeout=setTimeout(()=>leave(errors.offline),15000);
    ws.onopen=()=>ws.send(JSON.stringify({type:'watch',ticket}));
    ws.onmessage=e=>{
      if(viewer!==v)return;
      const m=JSON.parse(e.data);
      if(m.type==='closed'){
        const writer=writers.get(id);
        if(m.reason==='expired'&&writer?.revoking)return ended(writer);
        return leave(m.reason==='expired'?'此唯讀連結已失效或已由建立者結束。':errors[m.reason]||errors.offline);
      }
      if(m.type!=='snapshot')return;
      if(m.until<=Date.now())return leave('此唯讀連結已到期。');
      const first=!v.until;
      if(first){
        clearTimeout(v.timeout);
        ui.enter(false);v.until=m.until;
        v.expire=setTimeout(()=>leave('此唯讀連結已到期。'),Math.max(0,m.until-Date.now()));
        dialog.close();toast('分享模式 · 僅檢視');
      }
      install(doc(),m.data);ui.refresh(first,!first);status();
    };
    ws.onclose=()=>{if(viewer===v)leave('連線中斷。請重新開啟分享連結。');};
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&viewer?.until&&Date.now()>=viewer.until)leave('此唯讀連結已到期。');
  });
  return {panel,management,current,sync,resume,watch,viewerPanel,get viewing(){return !!viewer;}};
}
