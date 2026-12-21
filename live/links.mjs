import {capture,install,validate} from './changes.mjs';
import {createOwner,unlockOwner,viewerKey,viewProof,encryptBoard,decryptBoard,shareData,minimalScope} from './protection.mjs';

const prefix='nds:publish:';
const stamp=t=>new Date(t).toLocaleString('zh-TW',{hour12:false});
const linkURL=(l,owner)=>location.origin+location.pathname+'#view='+l.id+'.'+owner.ticket+'.'+owner.secret;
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

export function createLinks(ui,{endpoint,random,frame,errors,status,open}){
  const {$,doc,dialog,toast,esc}=ui;
  const endDialog=$('#endShareDialog'),writers=new Map(),owners=new Map();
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
    const w=writers.get(l.id),access=l.access;
    if(!l.secure)return '<div class="link-warning">舊連結未採端對端加密，僅可檢視，已停止同步。請結束後重新建立加密分享。</div>';
    if(!owners.has(l.id))return '<div>管理已鎖定 · 請用建立時的主持人密碼解鎖，才能繼續同步。</div>';
    const state=w?.sent?'同步中':l.edited?'已保留編輯版':l.paused?'已暫停':l.interval===-1?'手動':w?.failed?'等候重試':l.pending?'等待同步':'自動同步';
    const viewers=w?.ready&&w.online!=null?w.online+' 人在線':'在線人數待確認';
    return `<div class="link-meta"><b>${viewers}</b><span>${state}${l.pending&&!w?.sent?' · 有未同步變更':''}</span><span>${l.editable?'可用密碼編輯':'唯讀'}</span></div>
      ${l.edited?'<div class="link-warning">編輯者已儲存變更，原圖同步已停止。按「立即同步」可確認以原圖覆蓋分享版本。</div>':''}
      <div>最後同步　${l.updated?stamp(l.updated):'尚無紀錄'} · ${l.rev??0} 次 · ${sizes(l.bytes||0)}</div>
      ${access?`<div>檢視 ${access.views} 次${access.lastView?' · 最近 '+stamp(access.lastView):''}　驗證失敗 ${access.denied} 次${access.lastDenied?' · 最近 '+stamp(access.lastDenied):''}</div>`:''}`;
  }
  function refresh(id){
    const l=lookup(id);if(!l)return;
    for(const el of dialog.querySelectorAll('.link-item'))if(el.dataset.id===id){
      el.querySelector('.link-status').innerHTML=summary(l);
      if(!el.querySelector('.link-sync'))continue;
      el.querySelector('[data-link=pause]').disabled=!!l.edited;
      el.querySelector('[data-link=pause]').textContent=l.paused?'恢復同步':'暫停同步';
      el.querySelector('[data-link=now]').disabled=!!writers.get(id)?.sent;
      el.querySelector('[data-link=interval]').value=String(l.interval);
      el.querySelector('strong').textContent=l.name;
    }
  }
  function rows(items){
    return items.map(l=>{
      const owner=owners.get(l.id);
      const end=endButton(l.id,'結束連結');
      return `<section class="link-item" data-id="${esc(l.id)}">
      <strong>${esc(l.name)}</strong>
      <small>${l.secure?(l.minimal?'精簡':'完整')+'加密 · ':''}${l.docId===doc().id?'目前圖面 · ':''}${stamp(l.until)} 失效</small>
      <div class="link-status" role="status">${summary(l)}</div>
      ${!l.secure?end:!owner?`<div class="link-tools">
        <input class="in" type="password" aria-label="解鎖管理的主持人密碼" autocomplete="off" maxlength="128" placeholder="建立時的主持人密碼">
        <button class="btn" data-link="unlockOwner">解鎖管理</button></div><div role="alert" class="link-warning"></div>`:`
      <div class="link-tools link-sync">
        <select class="sel" data-link="interval" aria-label="同步頻率">${options(l.interval)}</select>
        <button class="btn" data-link="pause" ${l.edited?'disabled':''}>${l.paused?'恢復同步':'暫停同步'}</button>
        <button class="btn pri" data-link="now" ${writers.get(l.id)?.sent?'disabled':''}>立即同步</button>
      </div>
      <div class="link-tools"><input readonly class="in" aria-label="分享連結" value="${esc(linkURL(l,owner))}">
      <button class="btn" data-link="copy">複製連結</button>${end}</div>`}
    </section>`;
    }).join('');
  }
  function management(){
    const items=current();
    return items.length?'<details id="linkManagement"><summary>管理分享連結（'+items.length+'）</summary>'+rows(items)+'</details>':'';
  }
  function panel(message=''){
    const items=list(),d=doc();
    // Keep the chosen audience, expiry and sync policy across failed attempts.
    const minimal=shown()&&$('[name=shareScope]:checked')?.value==='minimal';
    const duration=shown()?$('#linkDays').value:'60';
    const interval=shown()?$('#linkInterval').value:30;
    frame('共享目前圖面',`${ui.modeTabs(true)}
      <div class="live-file"><strong>${esc(d.name)}</strong><span>${d.nodes.length} 台設備 · ${d.links.length} 條連線</span></div>
      <fieldset class="link-scope"><legend>端對端加密 · 分享內容</legend>
       <label><input type="radio" name="shareScope" value="full" ${minimal?'':'checked'}><span><b>完整圖面</b><small>包含隱藏設備、IP、路由與備註，可設定編輯權限。</small></span></label>
       <label><input type="radio" name="shareScope" value="minimal" ${minimal?'checked':''}><span><b>精簡拓撲</b><small>僅保留可見設備的代號、類型、位置和連線。唯讀，後續不加入新設備或新連線。</small></span></label>
      </fieldset>
      <div class="link-create"><label>有效期限<select id="linkDays" class="sel">
        ${[[30,'30 分鐘'],[60,'1 小時'],[240,'4 小時'],[1440,'1 天'],[4320,'3 天'],[10080,'7 天']].map(([minutes,label])=>
          `<option value="${minutes}"${String(minutes)===duration?' selected':''}>${label}</option>`).join('')}
      </select></label><label>同步頻率<select id="linkInterval" class="sel">${options(interval)}</select></label></div>
      <label class="meeting-pass">主持人密碼<input class="in" id="linkHost" type="password" autocomplete="off" required maxlength="128" placeholder="限建立者使用，請勿提供給檢視者"></label>
      <div class="link-create link-passwords"><label>分享密碼<input class="in" id="linkPassword" type="password" autocomplete="new-password" required maxlength="128" placeholder="至少 12 個字元"></label>
      <label>編輯密碼（選填）<input class="in" id="linkEditPassword" type="password" autocomplete="new-password" maxlength="128" ${minimal?'disabled placeholder="精簡拓撲僅供檢視"':'placeholder="留空僅供檢視"'}></label></div>
      <p>連結與分享密碼請分開傳送。只有建立者能終止分享。重新整理後須解鎖管理才能繼續同步，清除網站資料會失去管理權。</p>
      <div id="linkError" role="alert">${esc(message)}</div>
      <button class="btn pri link-submit" data-link="create" ${creating?'disabled':''}>${creating?'正在驗證並加密…':'建立加密分享連結'}</button>
      ${items.length?'<h3>這台裝置的連結（'+items.length+'）</h3>'+rows(items):''}
      <footer><button class="btn" data-live="close">完成</button></footer>`);
    if(!message)for(const l of items)monitor(l);
  }
  function monitor(l){
    if(l.secure&&!owners.has(l.id))return;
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
    if(m.access)l.access=m.access;
    if(m.rev!=null)Object.assign(l,{rev:m.rev,updated:m.updated,bytes:m.bytes,locked:!!m.locked,editable:!!m.editable,edited:!!m.edited});
  }
  function publish(){
    if(creating)return;
    function problem(msg,id){
      $('#linkError').textContent=msg;$(id).focus();
    }
    const host=$('#linkHost').value,password=$('#linkPassword').value;
    const minimal=$('[name=shareScope]:checked').value==='minimal';
    const editPassword=minimal?'':$('#linkEditPassword').value;
    if(!host.trim())return problem('請輸入主持人密碼。','#linkHost');
    if(password.trim().length<12||password===host)
      return problem('分享密碼至少 12 個字元，並且須與主持人密碼不同。','#linkPassword');
    if(editPassword&&(editPassword.trim().length<12||[host,password].includes(editPassword)))
      return problem('編輯密碼至少 12 個字元，三組密碼須各不相同。','#linkEditPassword');
    const l={docId:doc().id,name:doc().name,created:Date.now(),minimal,secure:true,
      interval:syncInterval($('#linkInterval').value),locked:true};
    const minutes=Number($('#linkDays').value);
    let data,scope;
    try{
      scope=minimal?minimalScope(ui.visible(doc()),ui.layer()):null;
      if(minimal&&!scope.nodes.length)return problem('畫面上沒有可分享的設備。','[name=shareScope]');
      data=shareData(doc(),scope,ui.visible);
    }catch(e){return problem(errors[e.message]||errors.invalid,'[name=shareScope]')}
    try{localStorage.setItem(prefix+'probe','1');localStorage.removeItem(prefix+'probe')}
    catch{return panel('無法儲存管理權限，請允許網站儲存資料。')}
    ui.persist();creating=true;panel();
    const ws=new WebSocket(endpoint+'new');
    const timeout=setTimeout(()=>ws.close(),30000);
    let done=false,owner;
    function finish(msg){
      if(done)return;
      done=true;creating=false;clearTimeout(timeout);ws.close();repaint(msg);
    }
    ws.onmessage=async e=>{
      const m=JSON.parse(e.data);
      if(done)return;
      if(m.type==='created'){
        if(!m.secure)return finish('伺服器尚未支援加密分享，未上傳圖面。');
        l.id=m.id;
        ws.send(JSON.stringify({type:'authorizeShare',password:host}));
      }else if(m.type==='authorized'){
        try{
          const credentials=await createOwner(host,password,l,random,scope);
          l.vault=credentials.vault;owner=credentials.owner;
          const {key,ticket,content}=owner;
          const [proof,editProof,packet]=await Promise.all([
            viewProof(password,ticket),editPassword?viewProof(editPassword,ticket,'edit'):null,
            encryptBoard(content,l.id,0,data)
          ]);
          if(!done)ws.send(JSON.stringify({type:'publishSecure',key,ticket,proof,editProof,data:packet,minutes}));
        }catch{finish('加密失敗，未上傳圖面。請使用支援 Web Crypto 的瀏覽器。')}
      }else if(m.type==='published'){
        if(!owner||!m.secure||!m.locked||!!m.editable!==!!editPassword){
          ws.send(JSON.stringify({type:'revoke'}));return finish('無法確認加密狀態，已取消建立。');
        }
        l.until=m.until;setStats(l,m);
        try{save(l)}catch{
          ws.send(JSON.stringify({type:'revoke'}));return finish('無法儲存管理權限，已取消建立。');
        }
        owners.set(l.id,owner);
        Object.assign(writer(l),{base:data,baseRev:m.rev});
        finish();toast('已建立加密分享連結，請另行傳送分享密碼');
        const latest=source(l);
        if(latest)sync(latest);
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
    for(const l of list()){
      if(l.docId!==d.id||!l.secure)continue;
      const owner=owners.get(l.id);
      if(!owner){if(!l.pending){l.pending=true;remember(l)}continue}
      try{
        const data=shareData(d,owner.scope,ui.visible);
        const w=writer(l);
        if(!w.next&&!w.sent&&w.baseRev===l.rev&&JSON.stringify(data)===JSON.stringify(w.base))continue;
        queue(l,data);
      }catch(e){toast('分享連結未更新。'+(errors[e.message]||errors.invalid))}
    }
  }
  function sendCurrent(l,once){
    const owner=owners.get(l.id);
    if(!owner)return toast('請先解鎖分享管理。');
    if(l.edited&&(!once||!confirm('這會以本機原圖覆蓋編輯者已儲存的分享版本。確定要繼續嗎？')))return;
    const d=source(l);
    if(!d||d.id!==l.docId)return toast('找不到原圖，無法同步。');
    try{queue(l,shareData(d,owner.scope,ui.visible),once)}
    catch(e){toast(errors[e.message]||errors.invalid)}
  }
  function ended(w){
    dispose(w);owners.delete(w.id);localStorage.removeItem(prefix+w.id);
    if(viewer?.id===w.id)leave();
    else repaint();
    toast(w.revoking?'分享已終止':'分享連結已到期或已結束');
  }
  async function pump(w){
    if(writers.get(w.id)!==w)return;
    const l=lookup(w.id);
    if(!l){dispose(w);return}
    const owner=owners.get(l.id);
    if(l.secure&&!owner)return;
    if(w.ready&&w.ws.readyState===1){
      if(w.revoking)return;
      if(w.ending){
        w.revoking=true;w.ws.send(JSON.stringify({type:'revoke'}));
      }else if(w.next&&!w.sent&&!w.timer){
        if(!w.once&&(l.paused||l.interval===-1)){cancelQueue(w);return}
        if(l.edited&&w.overwrite!==l.rev){cancelQueue(w);return}
        if(!owner)return;
        const ws=w.ws,rev=l.rev,data=w.next,overwrite=w.overwrite;
        w.overwrite=null;w.sentOnce=w.once;w.once=false;
        w.sent=data;w.next=null;w.dirty=false;
        try{
          const packet=await encryptBoard(owner.content,l.id,rev+1,data);
          if(w.ws!==ws||ws.readyState!==1||w.sent!==data||w.ending||!lookup(l.id))return;
          ws.send(JSON.stringify({type:'replace',base:rev,data:packet,overwrite}));
          refresh(l.id);
        }catch{
          w.sent=null;cancelQueue(w);w.failed=true;refresh(l.id);
          toast('加密失敗，未同步圖面。');return;
        }
      }else return;
      clearTimeout(w.timeout);
      w.timeout=setTimeout(()=>w.ws?.close(),15000);
      return;
    }
    if(w.ws||w.retry)return;
    const ws=w.ws=new WebSocket(endpoint+l.id);
    const timer=setTimeout(()=>ws.close(),15000);
    ws.onopen=()=>ws.send(JSON.stringify({type:'manage',key:owner?.key??l.key}));
    ws.onmessage=e=>{
      if(writers.get(l.id)!==w)return;
      const m=JSON.parse(e.data),latest=lookup(l.id);
      if(m.type==='closed'){
        if(m.reason==='expired')return ended(w);
        dispose(w);repaint(errors[m.reason]||errors.offline);return;
      }
      if(!latest)return dispose(w);
      if(!['managed','published','needSnapshot','linkStatus','protected'].includes(m.type))return;
      setStats(latest,m);w.online=m.online;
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
          if(!latest.minimal)latest.name=w.sent.info.name;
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
    for(const l of list())if(owners.has(l.id)&&l.pending&&!l.edited&&!l.paused&&l.interval!==-1&&!writers.has(l.id))sendCurrent(l,false);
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
    if(!e.newValue){owners.delete(id);if(w)dispose(w);if(dialog.open)repaint();return}
    const l=lookup(id);
    if(w&&l&&!w.once&&(l.paused||l.interval===-1))cancelQueue(w);
    refresh(id);
  });
  dialog.addEventListener('change',e=>{
    if(e.target.name==='shareScope'){
      const edit=$('#linkEditPassword');
      edit.disabled=e.target.value==='minimal';
      if(edit.disabled)edit.value='';
      edit.placeholder=edit.disabled?'精簡拓撲僅供檢視':'留空僅供檢視';
      return;
    }
    if(e.target.dataset.link!=='interval')return;
    const l=lookup(e.target.closest('.link-item').dataset.id);
    if(l){l.interval=syncInterval(e.target.value);configure(l)}
  });
  dialog.addEventListener('close',()=>{
    endDialog.close();
    if(viewer&&!viewer.until)leave();
    for(const field of dialog.querySelectorAll('input[type=password]'))field.value='';
  });
  function confirmEnd(id){
    if(endDialog.open||writers.get(id)?.ending)return;
    endDialog.returnValue='';
    endDialog.onclose=()=>{
      endDialog.onclose=null;
      if(endDialog.returnValue!=='end'||!dialog.open)return;
      const l=lookup(id);
      if(!l||!(l.key||owners.has(id)))return repaint('請先解鎖管理。');
      const w=writer(l);
      cancelQueue(w);w.ending=true;
      repaint();pump(w);
    };
    endDialog.showModal();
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
    if(action==='unlockOwner'){
      const l=lookup(row.dataset.id),input=row.querySelector('input');
      if(!l?.vault||b.disabled)return;
      b.disabled=true;
      try{
        const owner=await unlockOwner(input.value,l);
        if(!lookup(l.id)||!row.isConnected||!dialog.open)return;
        owners.set(l.id,owner);repaint();monitor(l);
        if(l.pending&&!l.paused&&!l.edited&&l.interval!==-1)sendCurrent(l,false);
      }catch{row.querySelector('[role=alert]').textContent='無法解鎖，請確認建立時的主持人密碼。'}
      finally{input.value='';b.disabled=false}
      return;
    }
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
        const [proof,content]=await Promise.all([viewProof(input.value,v.ticket),v.secret?viewerKey(input.value,v.secret):null]);
        v.content=content;
        if(viewer!==v)return;
        input.value='';
        v.timeout=setTimeout(()=>leave(errors.offline),15000);
        v.ws.send(JSON.stringify({type:'watch',ticket:v.ticket,proof,secure:!!v.secret}));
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
  async function saveEdit(){
    const v=viewer;if(!v?.editing||!v.dirty||v.sending)return;
    checkpoint(v);
    if(v.remote&&!confirm('分享版本已變更。確定以你的圖面覆蓋最新版本嗎？取消可保留修改，或另選「載入最新版本」。'))return;
    try{
      const data=validate(capture(doc())),base=v.remote||v;
      if(JSON.stringify(base.data)===JSON.stringify(data)){acceptData(v,data,base.rev);return}
      const rev=base.rev;
      v.sending=data;v.dirty=false;editStatus(v);
      const packet=await encryptBoard(v.content,v.id,rev+1,data);
      if(viewer===v)v.ws.send(JSON.stringify({type:'replace',base:rev,data:packet}));
    }catch(e){
      if(viewer!==v)return;
      v.sending=null;v.dirty=true;editStatus(v);toast(errors[e.message]||'加密或儲存失敗，請重試。');
    }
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
          <p>編輯權限只適用於分享副本，僅建立者能終止分享。</p>`:
        v.until?'<p>僅建立者能終止分享。離開後，請重新開啟原始連結。</p>':''}
      <div role="alert">${esc(message)}</div>
      <footer class="viewer-actions"><button class="btn" data-link="leave">離開分享</button>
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
  function watch(id,ticket,secret){
    const ws=new WebSocket(endpoint+id);
    const v=viewer={ws,id,ticket,secret};
    open();
    v.timeout=setTimeout(()=>leave(errors.offline),15000);
    ws.onopen=()=>ws.send(JSON.stringify({type:'watch',ticket,secure:!!secret}));
    // Process ciphertext in wire order, including editor conflicts and ACKs.
    let receiving=Promise.resolve();
    ws.onmessage=e=>{
      receiving=receiving.then(()=>receive(e)).catch(()=>{
        if(viewer===v)leave('無法驗證或解密圖面，請確認分享連結完整。');
      });
    };
    async function receive(e){
      if(viewer!==v)return;
      const m=JSON.parse(e.data);
      if(m.type==='closed')return leave(m.reason==='expired'?'分享連結已失效或已提前終止。':errors[m.reason]||errors.offline);
      if(m.type==='unlock'&&!v.until)return unlock(v,m.wrong);
      if(m.type==='snapshot'||m.type==='editConflict'){
        if(!!m.secure!==!!secret||!Number.isSafeInteger(m.rev)||m.rev<0)throw Error('invalid');
        m.data=secret?await decryptBoard(v.content,id,m.rev,m.data):validate(m.data);
        if(viewer!==v)return;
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
      if(m.type!=='snapshot')return;
      if(m.until<=Date.now())return leave('此分享連結已到期。');
      const first=!v.until;
      if(first){
        clearTimeout(v.timeout);
        ui.enter(false);v.until=m.until;
        v.expire=setTimeout(()=>leave('此分享連結已到期。'),Math.max(0,m.until-Date.now()));
        dialog.close();toast('分享模式 · 僅檢視');
      }
      v.editable=!!secret&&!!m.editable;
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
