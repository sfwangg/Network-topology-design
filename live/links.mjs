import {capture,install,validate,apply,changes} from './changes.mjs';

const prefix='nds:publish:';
const stamp=t=>new Date(t).toLocaleString('zh-TW',{hour12:false});
const linkURL=l=>location.origin+location.pathname+'#view='+l.id+'.'+l.ticket;
const sizes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KiB':(n/1048576).toFixed(2)+' MiB';
// Legacy automatic settings (instant, 5 seconds or unset) use the same 30-second window.
const syncInterval=value=>Number(value)===-1?-1:30;
const options=value=>[[30,'每 30 秒'],[-1,'手動']].map(([k,label])=>
 `<option value="${k}"${k===syncInterval(value)?' selected':''}>${label}</option>`).join('');
const list=()=>{
  const items=[];
  try{
    for(const k of Object.keys(localStorage))if(k.startsWith(prefix)&&k!==prefix+'probe'){
      const l=JSON.parse(localStorage[k]);
      if(l.until<=Date.now())localStorage.removeItem(k);
      else {l.interval=syncInterval(l.interval);items.push(l)}
    }
  }catch{}
  return items.sort((a,b)=>b.created-a.created);
};

// Derive an independent credential for each ticket. No password is stored in the URL or browser storage.
export async function viewProof(password,ticket,role='view'){
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,
    salt:encoder.encode('nds-'+role+'-v1:'+ticket)},key,192);
  return Array.from(new Uint8Array(bits),x=>x.toString(16).padStart(2,'0')).join('');
}

export function linkUpdate(base,rev,data){
  const full={type:'replace',data};
  if(!base)return full;
  const ops=changes(base,data);
  const raw=JSON.stringify(data);
  if(!ops.length&&JSON.stringify(base)===raw)return null;
  if(!ops.length||ops.length>5000||JSON.stringify(ops).length>=raw.length)return full;
  // The meeting diff format appends new items. Reordering requires a full snapshot.
  try{if(JSON.stringify(apply(base,ops))===raw)return {type:'delta',base:rev,ops}}catch{}
  return full;
}

export function createLinks(ui,{endpoint,random,frame,errors,status,open}){
  const {$,doc,dialog,toast,esc}=ui;
  const endDialog=$('#endShareDialog'),writers=new Map();
  let viewer=null,creating=false;
  const save=l=>localStorage.setItem(prefix+l.id,JSON.stringify(l));
  const lookup=id=>list().find(l=>l.id===id);
  const current=()=>list().filter(l=>l.docId===doc().id);
  const shown=()=>dialog.open&&!!$('#linkDays');
  function writer(l){
    let w=writers.get(l.id);
    if(!w){w={id:l.id};writers.set(l.id,w)}
    return w;
  }
  function endButton(id,label){
    const busy=writers.get(id)?.ending;
    return `<button class="btn danger" data-link="end" data-id="${esc(id)}" ${busy?'disabled':''}>${busy?'終止中…':label}</button>`;
  }
  function summary(l){
    const w=writers.get(l.id);
    const state=w?.sent?'同步中':l.edited?'已保留編輯版':l.paused?'已暫停':l.interval===-1?'手動':w?.failed?'等候重試':l.pending?'等待同步':'自動同步';
    const viewers=w?.ready&&w.online!=null?w.online+' 人在線':'在線人數待確認';
    return `<div class="link-meta"><b>${viewers}</b><span>${state}${l.pending&&!w?.sent?' · 有未同步變更':''}</span><span>${l.locked?'密碼保護':'持連結可看'}${l.editable?' · 可用密碼編輯':''}</span></div>
      ${l.edited?'<div class="link-warning">編輯者已儲存變更，原圖同步已停止。按「立即同步」可確認以原圖覆蓋分享版本。</div>':''}
      <div>最後成功同步　${l.updated?stamp(l.updated):'尚無紀錄'}</div>
      <div>同步 ${l.rev??0} 次 · 累計上傳 ${sizes(l.bytes||0)}</div>`;
  }
  function refresh(id){
    const l=lookup(id);if(!l)return;
    for(const el of dialog.querySelectorAll('.link-item'))if(el.dataset.id===id){
      el.querySelector('.link-status').innerHTML=summary(l);
      el.querySelector('[data-link=pause]').disabled=!!l.edited;
      el.querySelector('[data-link=pause]').textContent=l.paused?'恢復同步':'暫停同步';
      el.querySelector('[data-link=now]').disabled=!!writers.get(id)?.sent;
      el.querySelector('[data-link=interval]').value=String(l.interval);
      el.querySelector('strong').textContent=l.name;
    }
  }
  function rows(items){
    return items.map(l=>`<section class="link-item" data-id="${esc(l.id)}">
      <strong>${esc(l.name)}</strong>
      <small>${l.docId===doc().id?'目前圖面 · ':''}${stamp(l.until)} 失效</small>
      <div class="link-status" role="status">${summary(l)}</div>
      <div class="link-tools link-sync">
        <select class="sel" data-link="interval" aria-label="同步頻率">${options(l.interval)}</select>
        <button class="btn" data-link="pause" ${l.edited?'disabled':''}>${l.paused?'恢復同步':'暫停同步'}</button>
        <button class="btn pri" data-link="now" ${writers.get(l.id)?.sent?'disabled':''}>立即同步</button>
      </div>
      <div class="link-tools"><input readonly class="in" aria-label="分享連結" value="${esc(linkURL(l))}">
      <button class="btn" data-link="copy">複製連結</button>
      ${endButton(l.id,'結束連結')}</div>
    </section>`).join('');
  }
  function management(){
    const items=current();
    return items.length?'<details id="linkManagement"><summary>管理分享連結（'+items.length+'）</summary>'+rows(items)+'</details>':'';
  }
  function panel(message=''){
    const items=list(),d=doc();
    frame('共享目前圖面',`${ui.modeTabs(true)}
      <div class="live-file"><strong>${esc(d.name)}</strong><span>${d.nodes.length} 台設備 · ${d.links.length} 條連線</span></div>
      <div class="link-create"><label>連結有效期限<select id="linkDays" class="sel">
        <option value="1">1 天</option><option value="3">3 天</option><option value="7" selected>7 天</option>
      </select></label><label>同步頻率<select id="linkInterval" class="sel">${options()}</select></label></div>
      <div class="link-create link-passwords"><label>分享密碼（選填）<input class="in" id="linkPassword" type="password" autocomplete="new-password" maxlength="128" placeholder="留空免密碼"></label>
      <label>編輯密碼（選填）<input class="in" id="linkEditPassword" type="password" autocomplete="new-password" maxlength="128" placeholder="留空僅供檢視"></label></div>
      <p><strong>未設編輯密碼時，所有進入圖面的檢視者都能終止分享。</strong>設定後，其他人需輸入編輯密碼才能修改分享副本或終止分享。</p>
      <button class="btn pri link-submit" data-link="create" ${creating?'disabled':''}>${creating?'建立中…':'建立分享連結'}</button>
      <p>持有連結並通過密碼驗證（如有設定）的人可以檢視完整圖面，含隱藏設備、IP、備註與討論。資料暫存於 Cloudflare。</p>
      <div id="linkError" role="alert">${esc(message)}</div>
      ${items.length?'<h3>這台裝置的連結（'+items.length+'）</h3>'+rows(items):''}
      <p>暫停或手動模式下，按「立即同步」只會送出當前版本一次。更新不延長期限。關閉網頁後仍可檢視最後同步版本。</p>
      <p>在線人數按檢視連線計算。同步次數不含建立，累計上傳包含建立時的圖面，僅計成功上傳的資料。請保留此瀏覽器的網站資料。</p>
      <footer><button class="btn" data-live="close">完成</button></footer>`);
    if(!message)for(const l of items)monitor(l);
  }
  function monitor(l){
    const w=writer(l);if(!w.ready)pump(w);
  }
  dialog.addEventListener('toggle',e=>{
    if(e.target.id==='linkManagement'&&e.target.open)for(const l of current())monitor(l);
  },true);
  function repaint(msg=''){
    if(viewer?.until&&dialog.open)return viewerPanel(msg);
    if(shown())return panel(msg);
    const section=$('#linkManagement');
    if(section){section.outerHTML=management();if($('#linkManagement'))$('#linkManagement').open=true}
    if(msg)toast(msg);
  }
  function setStats(l,m){
    if(m.rev!=null)Object.assign(l,{rev:m.rev,updated:m.updated,bytes:m.bytes,locked:!!m.locked,editable:!!m.editable,edited:!!m.edited});
  }
  async function publish(){
    if(creating)return;
    let data;
    try{data=validate(capture(doc()))}catch(e){return panel(errors[e.message]||errors.invalid)}
    const password=$('#linkPassword').value,editPassword=$('#linkEditPassword').value;
    if(editPassword&&(!editPassword.trim()||password===editPassword)){
      $('#linkError').textContent='編輯密碼不能只含空白，也不能和分享密碼相同。';
      $('#linkEditPassword').focus();return;
    }
    const l={docId:doc().id,name:doc().name,key:random(),ticket:random(),created:Date.now(),
      interval:syncInterval($('#linkInterval').value),locked:!!password};
    const days=Number($('#linkDays').value);
    try{localStorage.setItem(prefix+'probe','1');localStorage.removeItem(prefix+'probe')}
    catch{return panel('無法儲存管理權限，請允許網站儲存資料。')}
    ui.persist();creating=true;panel();
    let proof,editProof;
    try{
      if(password)proof=await viewProof(password,l.ticket);
      if(editPassword)editProof=await viewProof(editPassword,l.ticket,'edit');
    }
    catch{creating=false;return repaint('無法建立密碼保護，未發布圖面。')}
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
        ws.send(JSON.stringify({type:editProof?'publishEditable':proof?'publishLocked':'publish',ticket:l.ticket,key:l.key,proof,editProof,data,days}));
      }else if(m.type==='published'){
        if((proof&&!m.locked)||(editProof&&!m.editable)){ws.send(JSON.stringify({type:'revoke'}));return finish('服務端未啟用密碼保護，已取消建立。')}
        l.until=m.until;setStats(l,m);
        try{save(l)}catch{
          ws.send(JSON.stringify({type:'revoke'}));return finish('無法儲存管理權限，已取消建立。');
        }
        Object.assign(writer(l),{base:data,baseRev:m.rev});
        finish();toast(m.editable?'已建立可用密碼編輯的分享連結':'已建立唯讀連結');
        const latest=source(l);
        if(latest&&JSON.stringify(capture(latest))!==JSON.stringify(data))sync(latest);
      }else if(m.type==='closed')finish(errors[m.reason]||errors.offline);
    };
    ws.onclose=()=>finish(errors.offline);
  }
  function source(l){
    if(!viewer&&l.docId===doc().id)return doc();
    try{return JSON.parse(localStorage.getItem('nds:doc:'+l.docId))}catch{return null}
  }
  function remember(l){
    try{save(l)}catch{toast('無法儲存連結設定，請檢查瀏覽器空間。');return false}
    refresh(l.id);return true;
  }
  function cancelQueue(w){
    clearTimeout(w.timer);clearTimeout(w.retry);w.timer=w.retry=w.next=null;w.once=false;w.overwrite=null;
  }
  function dispose(w){
    cancelQueue(w);clearTimeout(w.timeout);writers.delete(w.id);w.ws?.close();
  }
  // One timer per link. A busy socket coalesces changes into the latest drawing.
  function queue(l,data,once=false){
    const w=writer(l);
    if(w.ending)return;
    if(l.edited&&!once){l.pending=true;remember(l);return}
    if(!once&&(l.paused||l.interval===-1)){
      // A delayed autosave can follow an explicit push of the same version.
      const current=w.sent||w.next||(w.baseRev===l.rev?w.base:null);
      if(current&&JSON.stringify(current)===JSON.stringify(data)){
        if(w.sent)w.dirty=false;
        else if(!w.next&&l.pending){l.pending=false;remember(l)}
        return;
      }
    }
    if(w.sent)w.dirty=true;
    l.pending=true;
    if(!remember(l))return;
    if(!once&&(l.paused||l.interval===-1))return;
    if(once){cancelQueue(w);w.once=true;if(l.edited)w.overwrite=l.rev}
    w.next=data;
    if(!w.once){
      if(!w.timer)w.timer=setTimeout(()=>{w.timer=null;pump(w)},l.interval*1000);
    }else pump(w);
  }
  function sync(d){
    if(viewer)return;
    const links=list().filter(l=>l.docId===d.id);
    if(!links.length)return;
    let data;
    try{data=validate(capture(d))}
    catch(e){toast('分享連結未更新。'+(errors[e.message]||errors.invalid));return}
    for(const l of links)queue(l,data);
  }
  function sendCurrent(l,once){
    if(l.edited&&(!once||!confirm('這會以本機原圖覆蓋編輯者已儲存的分享版本。確定要繼續嗎？')))return;
    const d=source(l);
    if(!d||d.id!==l.docId)return toast('找不到原圖，無法同步。');
    try{queue(l,validate(capture(d)),once)}
    catch(e){toast(errors[e.message]||errors.invalid)}
  }
  function ended(w){
    dispose(w);localStorage.removeItem(prefix+w.id);
    if(viewer?.id===w.id)leave();
    else repaint();
    toast(w.revoking?'分享已終止':'分享連結已到期或已結束');
  }
  function pump(w){
    if(writers.get(w.id)!==w)return;
    const l=lookup(w.id);
    if(!l){dispose(w);return}
    if(w.ready&&w.ws.readyState===1){
      if(w.revoking)return;
      if(w.ending){
        w.revoking=true;w.ws.send(JSON.stringify({type:'revoke'}));
      }else if(w.next&&!w.sent&&!w.timer){
        if(!w.once&&(l.paused||l.interval===-1)){cancelQueue(w);return}
        if(l.edited&&w.overwrite!==l.rev){cancelQueue(w);return}
        const message=linkUpdate(!l.edited&&w.delta&&w.baseRev===l.rev?w.base:null,l.rev,w.next);
        if(l.edited)message.overwrite=w.overwrite;
        w.overwrite=null;
        w.sentOnce=w.once;w.once=false;
        if(!message){w.next=null;l.pending=false;remember(l);return}
        w.sent=w.next;w.next=null;w.dirty=false;
        w.ws.send(JSON.stringify(message));refresh(l.id);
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
      const m=JSON.parse(e.data),latest=lookup(l.id);
      if(m.type==='closed'){
        if(m.reason==='expired')return ended(w);
        dispose(w);repaint(errors[m.reason]||errors.offline);return;
      }
      if(!latest)return dispose(w);
      if(!['managed','published','needSnapshot','linkStatus','protected'].includes(m.type))return;
      setStats(latest,m);w.online=m.online;w.delta=m.delta;
      if(m.type==='managed'){clearTimeout(timer);w.ready=true;w.failed=false}
      if(m.type==='protected'){
        clearTimeout(w.timeout);w.sent=null;cancelQueue(w);
        toast('分享版本已變更，已停止覆蓋。請先確認最新內容。');
      }
      if(m.edited&&w.overwrite!==m.rev)cancelQueue(w);
      if(m.type==='needSnapshot'){
        clearTimeout(w.timeout);w.base=null;
        if(!w.next){w.next=w.sent;w.once=w.sentOnce}
        w.sent=null;
      }
      if(m.type==='published'){
        if(!w.revoking)clearTimeout(w.timeout);
        if(w.sent){
          latest.name=w.sent.info.name;
          latest.pending=!!w.next||!!w.dirty;
          w.base=w.sent;w.baseRev=m.rev;
        }
        w.sent=null;w.failed=false;
      }
      remember(latest);pump(w);
    };
    ws.onclose=()=>{
      clearTimeout(timer);clearTimeout(w.timeout);w.revoking=false;
      if(writers.get(l.id)!==w)return;
      w.ready=false;w.ws=null;w.next??=w.sent;w.sent=null;
      if(w.ending){w.ending=false;repaint('無法確認連結已結束，請重新連線後再試。')}
      const latest=lookup(w.id);
      if(!latest)return dispose(w);
      if(latest.paused||latest.interval===-1){
        if(w.next)toast('同步未完成，請再按一次立即同步。');
        cancelQueue(w);
      }
      if(w.next&&!w.failed)toast('分享連結尚未更新，將自動重試。');
      w.failed=true;refresh(w.id);
      if(w.next||shown())w.retry=setTimeout(()=>{w.retry=null;if(w.next||shown())pump(w)},10000);
    };
  }
  function resume(){
    for(const l of list())if(l.pending&&!l.edited&&!l.paused&&l.interval!==-1&&!writers.has(l.id))sendCurrent(l,false);
  }
  function configure(l){
    const w=writer(l);
    if(!remember(l))return;
    cancelQueue(w);
    if(l.pending&&!l.paused&&l.interval!==-1)sendCurrent(l,false);
  }
  window.addEventListener('storage',e=>{
    if(!e.key?.startsWith(prefix))return;
    const id=e.key.slice(prefix.length),w=writers.get(id);
    if(!e.newValue){if(w)dispose(w);if(dialog.open)repaint();return}
    const l=lookup(id);
    if(w&&l&&!w.once&&(l.paused||l.interval===-1))cancelQueue(w);
    refresh(id);
  });
  dialog.addEventListener('change',e=>{
    if(e.target.dataset.link!=='interval')return;
    const l=lookup(e.target.closest('.link-item').dataset.id);
    if(l){l.interval=syncInterval(e.target.value);configure(l)}
  });
  dialog.addEventListener('close',()=>{
    endDialog.close();
    if(viewer&&!viewer.until)leave();
  });
  function ownsLink(v){
    const local=lookup(v.id);
    return !!(local?.key&&local.ticket===v.ticket);
  }
  function confirmEnd(id,wrong=false){
    const v=viewer?.id===id?viewer:null;
    if(endDialog.open||writers.get(id)?.ending||v?.revoking||v?.authorizing)return;
    const fromView=v?.until&&!v.editing&&!ownsLink(v);
    const needsPassword=!!(fromView&&v.editable);
    const input=$('#endSharePassword');
    $('#endShareAuth').hidden=!needsPassword;
    $('#endShareError').textContent=wrong?'編輯密碼不正確，請再試一次。':'';
    input.disabled=!needsPassword;
    input.value='';
    endDialog.returnValue='';
    endDialog.onclose=async()=>{
      endDialog.onclose=null;
      const password=input.value;
      input.value='';input.disabled=true;
      if(endDialog.returnValue!=='end'||!dialog.open||(v&&v!==viewer))return;
      if(v?.editing||fromView){
        v.revoking=true;
        try{
          const proof=needsPassword?await viewProof(password,v.ticket,'edit'):undefined;
          if(viewer!==v)return;
          v.ws.send(JSON.stringify(v.editing?{type:'revoke'}:{type:'revokeView',confirm:true,proof}));
        }catch{
          v.revoking=false;
          if(viewer===v)repaint('無法終止分享，請確認連線後重試。');
        }
        return;
      }
      const l=list().find(item=>item.id===id&&item.key);
      if(!l)return repaint('找不到此連結的管理權限，請使用建立連結的瀏覽器。');
      const w=writer(l);
      cancelQueue(w);w.ending=true;
      repaint();
      pump(w);
    };
    endDialog.showModal();
    if(needsPassword)input.focus();
  }
  dialog.addEventListener('click',async e=>{
    const b=e.target.closest('[data-link]');if(!b)return;
    const action=b.dataset.link;
    if(action==='leave'){
      if(viewer?.sending)return toast('正在儲存，請稍後再離開。');
      if(viewer?.dirty&&!confirm('尚有未儲存的變更。確定放棄變更並離開分享嗎？'))return;
      return leave();
    }
    if(action==='saveEdit')return saveEdit();
    if(action==='reloadEdit'&&viewer?.remote){
      if(confirm('放棄未儲存的修改並載入最新分享版本？')){
        acceptData(viewer,viewer.remote.data,viewer.remote.rev);
        dialog.close();
      }
      return;
    }
    if(action==='create')return publish();
    const row=b.closest('.link-item');
    if(action==='pause'||action==='now'){
      const l=lookup(row.dataset.id);
      if(!l)return repaint('此連結已失效。');
      if(action==='pause'){l.paused=!l.paused;configure(l)}
      else sendCurrent(l,true);
      return;
    }
    if(action==='copy'){
      const input=row.querySelector('input');
      try{await navigator.clipboard.writeText(input.value);b.textContent='已複製';}
      catch{input.select();b.textContent='請手動複製';}
    }
    if(action==='end')confirmEnd(b.dataset.id);
  });

  function unlock(v,wrong){
    clearTimeout(v.timeout);
    frame('輸入分享密碼',`<form id="linkUnlock">
      <label>分享密碼<input type="password" class="in" autocomplete="off" id="viewPassword" maxlength="128" required></label>
      <div role="alert">${wrong?'密碼不正確，請再試一次。':''}</div>
      <footer><button type="button" class="btn" data-link="leave">取消</button><button class="btn pri">檢視圖面</button></footer></form>`);
    const input=$('#viewPassword');input.focus();
    $('#linkUnlock').onsubmit=async e=>{
      e.preventDefault();e.stopPropagation();
      if(input.disabled)return;
      input.disabled=true;
      try{
        const proof=await viewProof(input.value,v.ticket);
        if(viewer!==v)return;
        input.value='';
        v.timeout=setTimeout(()=>leave(errors.offline),15000);
        v.ws.send(JSON.stringify({type:'watch',ticket:v.ticket,proof,delta:true}));
      }catch{if(viewer===v)leave('無法驗證分享密碼，請使用支援的瀏覽器。')}
    };
  }
  function editState(v){
    return v.sending?'儲存中…':v.remote?'分享版本已更新':v.dirty?'有未儲存變更':'已同步';
  }
  function editStatus(v){
    status();
    if(dialog.open&&$('#saveShareEdit')){
      $('#saveShareEdit').disabled=!!v.sending||!v.dirty;
      $('#editState').textContent=editState(v);
      $('#reloadShareEdit').hidden=!v.remote;
    }
  }
  function checkpoint(v){
    clearTimeout(v.timer);
    if(!v.changed)return;
    v.changed=false;
    const current=capture(doc());
    if(JSON.stringify(current)===JSON.stringify(v.drawn))return;
    v.undo.push(v.drawn);if(v.undo.length>30)v.undo.shift();
    v.redo=[];v.drawn=current;
  }
  function dirty(){
    const v=viewer;if(!v?.editing)return;
    v.dirty=v.changed=true;
    clearTimeout(v.timer);
    v.timer=setTimeout(()=>{checkpoint(v);editStatus(v)},200);
    editStatus(v);
  }
  function history(redo){
    const v=viewer;if(!v?.editing)return;
    checkpoint(v);
    const target=(redo?v.redo:v.undo).pop();if(!target)return;
    (redo?v.undo:v.redo).push(v.drawn);
    v.drawn=target;v.dirty=true;
    install(doc(),target);ui.refresh(false,true);editStatus(v);
  }
  function acceptData(v,data,rev,first=false){
    clearTimeout(v.timer);
    Object.assign(v,{data,rev,drawn:data,undo:[],redo:[],remote:null,changed:false,dirty:false});
    install(doc(),data);ui.refresh(first,!first);editStatus(v);
  }
  function incoming(v,data,rev,first=false){
    if(v.editing&&(v.dirty||v.sending)){
      v.remote={data,rev};editStatus(v);
      toast('分享圖面已有新版本，已保留你的修改。請開啟「編輯中」確認。');
    }else acceptData(v,data,rev,first);
  }
  function saveEdit(){
    const v=viewer;if(!v?.editing||!v.dirty||v.sending)return;
    checkpoint(v);
    if(v.remote&&!confirm('分享版本已變更。確定以你的圖面覆蓋最新版本嗎？取消可保留修改，或另選「載入最新版本」。'))return;
    try{
      const data=validate(capture(doc())),base=v.remote||v;
      const message=linkUpdate(base.data,base.rev,data);
      if(!message){acceptData(v,data,base.rev);return}
      v.ws.send(JSON.stringify({...message,base:base.rev}));
      v.sending=data;v.dirty=false;editStatus(v);
    }catch(e){toast(errors[e.message]||errors.invalid)}
  }
  window.addEventListener('beforeunload',e=>{
    if(viewer?.editing&&(viewer.dirty||viewer.sending)){e.preventDefault();e.returnValue=true}
  });
  function viewerPanel(message=''){
    const v=viewer;
    frame(v.editing?'分享模式 · 編輯中':'分享模式 · 僅檢視',`<p>${v.until?'連結將於 '+stamp(v.until)+' 失效。':'正在載入分享圖面…'}</p>
      ${v.editing?`<p>按「儲存變更」或 Ctrl+S 更新這條連結的分享副本，其他人會看到更新。建立者的本機原圖不會變更。</p>
        <div class="link-tools"><strong id="editState" role="status">${editState(v)}</strong>
          <button id="reloadShareEdit" class="btn" data-link="reloadEdit" ${v.remote?'':'hidden'}>載入最新版本</button>
          <button id="saveShareEdit" class="btn pri" data-link="saveEdit" ${v.sending||!v.dirty?'disabled':''}>儲存變更</button></div>`:
        v.editable?`<form id="editUnlock" class="link-create">
          <label>編輯密碼<input type="password" class="in" autocomplete="off" id="editPassword" maxlength="128" required></label>
          <button class="btn pri">切換為編輯模式</button></form>
          <p>若只想終止分享，請按「提前終止分享」${ownsLink(v)?'確認終止。':'並在確認視窗輸入編輯密碼。'}</p>`:
        v.until?'<p>「離開分享」只會讓你離開。選擇「提前終止分享」並確認後，所有人都會離線。</p>':''}
      <div role="alert">${esc(message)}</div>
      <footer class="viewer-actions"><button class="btn" data-link="leave">離開分享</button>
      ${v.until?endButton(v.id,'提前終止分享'):''}
      ${v.until?'<button class="btn pri" data-live="close">回到圖面</button>':''}</footer>`);
    if(v.editable&&!v.editing){
      const input=$('#editPassword');
      $('#editUnlock').onsubmit=async e=>{
        e.preventDefault();e.stopPropagation();
        if(input.disabled||v.authorizing)return;
        input.disabled=v.authorizing=true;
        try{
          const proof=await viewProof(input.value,v.ticket,'edit');
          input.value='';
          if(viewer===v)v.ws.send(JSON.stringify({type:'unlockEdit',proof}));
        }catch{
          v.authorizing=false;
          if(viewer===v)viewerPanel('無法驗證編輯密碼，請重試。');
        }
      };
    }
  }
  function leave(reason){
    const v=viewer;if(!v)return;
    viewer=null;clearTimeout(v.expire);clearTimeout(v.timeout);clearTimeout(v.timer);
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
    ws.onopen=()=>ws.send(JSON.stringify({type:'watch',ticket,delta:true}));
    ws.onmessage=e=>{
      if(viewer!==v)return;
      const m=JSON.parse(e.data);
      if(m.type==='closed'){
        const writer=writers.get(id);
        if(m.reason==='expired'&&writer?.revoking)return ended(writer);
        if(m.reason==='expired'&&v.revoking){
          if(lookup(v.id))localStorage.removeItem(prefix+v.id);
          leave();toast('分享已終止');return;
        }
        return leave(m.reason==='expired'?'分享連結已失效或已提前終止。':errors[m.reason]||errors.offline);
      }
      if(m.type==='unlock'&&!v.until)return unlock(v,m.wrong);
      if(m.type==='revokeDenied'&&v.revoking){
        v.revoking=false;
        if(dialog.open)confirmEnd(v.id,true);
        else toast('編輯密碼不正確，分享仍有效。');
        return;
      }
      if(m.type==='editDenied'){
        v.authorizing=false;
        if(dialog.open)viewerPanel('編輯密碼不正確，請再試一次。');
        else toast('編輯密碼不正確');
        return;
      }
      if(m.type==='editGranted'&&v.until){
        v.authorizing=false;v.editing=true;
        dialog.close();status();ui.refresh(false,true);
        toast('已切換為編輯模式。請按「編輯中」→「儲存變更」。');return;
      }
      if(m.type==='editConflict'&&v.sending){
        v.sending=null;v.dirty=true;incoming(v,m.data,m.rev);
        if(dialog.open)viewerPanel('其他人已儲存新版本。可載入最新版，或確認後覆蓋。');
        return;
      }
      if(m.type==='published'&&v.sending){
        v.data=v.sending;v.rev=m.rev;v.sending=null;v.remote=null;
        editStatus(v);toast('已儲存分享圖面');return;
      }
      if(m.type==='delta'&&v.until){
        if(Date.now()>=v.until)return leave('此分享連結已到期。');
        if(v.resync)return;
        try{
          const base=v.remote||v;
          if(m.rev!==base.rev+1)throw Error();
          incoming(v,apply(base.data,m.ops),m.rev);
        }catch{
          v.resync=true;ws.send(JSON.stringify({type:'resync'}));return;
        }
        return;
      }
      if(m.type!=='snapshot')return;
      if(m.until<=Date.now())return leave('此分享連結已到期。');
      const first=!v.until;
      if(first){
        clearTimeout(v.timeout);
        ui.enter(false);v.until=m.until;
        v.expire=setTimeout(()=>leave('此分享連結已到期。'),Math.max(0,m.until-Date.now()));
        dialog.close();toast('分享模式 · 僅檢視');
      }
      v.editable=!!m.editable;v.resync=false;
      incoming(v,m.data,m.rev,first);
    };
    ws.onclose=()=>{if(viewer===v)leave('連線中斷。請重新開啟分享連結。');};
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&viewer?.until&&Date.now()>=viewer.until)leave('此分享連結已到期。');
  });
  return {panel,management,current,sync,resume,watch,viewerPanel,dirty,history,saveEdit,
    get viewing(){return !!viewer},get editing(){return !!viewer?.editing},
    get notice(){return viewer?.editing?'編輯中 · '+editState(viewer):viewer?.editable?'僅檢視 · 輸入編輯密碼':'僅檢視 · 分享資訊'},
    canUndo:redo=>!!viewer?.editing&&(redo?!!viewer.redo.length:!!(viewer.changed||viewer.undo.length))};
}
