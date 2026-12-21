import {createLinks} from './links.mjs?v=1.4.22';
import {createPresence} from './presence.mjs?v=1.4.8';
import {createVersions} from './versions.mjs?v=1.2.4';
import {apply, capture, changes, install, inverse, validate} from './changes.mjs';

const endpoint = 'wss://network-sketch-live.sfwangg.workers.dev/v1/';
const sessionKey = 'nds:live:1';
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
const roles = {host:'主持人',edit:'可編輯',view:'僅檢視',pending:'等待核准'};
const errors = {
  forbidden:'權限不足，請從建立連結的裝置管理分享。',
  password:'主持人密碼不正確，請重新輸入。',
  full:'會議人數已滿，請聯絡主持人。',code:'會議碼或邀請連結不正確，請再試一次。',
  expired:'共享已結束或邀請已過期。',removed:'主持人已移除你的存取權。',replaced:'此分頁的連線已由另一分頁接手。',
  rate:'操作太頻繁，連線已關閉。',size:'圖面超過共享大小上限 512 KB。',
  invalid:'圖面資料不符合共享格式，請檢查欄位、介面及連線。',offline:'無法連上共享服務，請確認網路後重試。',
  conflict:'這筆變更與其他修改衝突，已保留伺服器版本。',locked:'其他人正在移動此設備，請稍後再試。'
};

export function createLive(ui) {
  const { $, esc, toast, doc, dialog, update } = ui;
  const button=$('#shareB'), notice=$('#liveNotice');
  let s=null, invite=null, error='', timer=0;
  function ss(value){
    try{
      if(value)sessionStorage.setItem(sessionKey,JSON.stringify(value));
      else sessionStorage.removeItem(sessionKey);
      return true;
    }catch{return false;}
  }
  const send = m=>{if(s?.ws?.readyState===1) s.ws.send(JSON.stringify(m));};
  const presence=createPresence(ui,()=>s,send,open,remember);
  const versions=createVersions(ui,()=>s,send,flush,frame,paint);
  function modeTabs(share){
    return '<div class="live-modes" role="group" aria-label="共享模式">'+
      '<button type="button" data-live="meeting" aria-pressed="'+!share+'">會議模式<small>共同編輯 · 最長 2 小時</small></button>'+
      '<button type="button" data-live="sharing" aria-pressed="'+share+'">分享模式<small>端對端加密 · 預設唯讀</small></button></div>';
  }
  const links=createLinks({...ui,modeTabs},{endpoint,random,frame,errors,status,open});
  const canWrite = ()=>s?.ready && ['host','edit'].includes(s.role);
  const pending = ()=>s?.users.filter(p=>p.role==='pending')||[];
  const url = ()=>location.origin+location.pathname+'#live='+s.id+'.'+s.ticket;
  const fmt = t=>new Date(t).toLocaleTimeString('zh-TW',{hour12:false,hour:'2-digit',minute:'2-digit'});
  function status() {
    const n=pending().length;
    const label=links.editing?'編輯中':links.viewing?'僅檢視':!s?'共享':!s.ready?'連線中':s.role==='pending'?'等待中':s.role==='view'?'僅檢視':'共享中';
    button.querySelector('.lbl').textContent=label;
    button.setAttribute('aria-label',label);
    button.title=s?.ready?roles[s.role]+' · '+fmt(s.until)+' 結束':label;
    button.classList.toggle('online',links.viewing||!!s?.ready);
    button.classList.toggle('connecting',!!s&&!s.ready);
    notice.hidden=!s || dialog.open || !(n || !s.ready || s.role==='pending');
    notice.textContent=n?n+' 位成員等候核准':s?.ready?'等候主持人核准':'正在重新連線…';
    $('#moreB').classList.toggle('online',!!s?.ready);
    if(links.viewing){notice.hidden=dialog.open;notice.textContent=links.notice;}
    presence.controls();update();
  }
  function frame(title,html) {
    versions.reset();
    dialog.innerHTML='<header><h2 id="liveTitle">'+title+'</h2><button type="button" class="tb" aria-label="關閉" data-live="close">×</button></header>'+html;
  }
  function form() {
    const joining=!!invite;
    frame(joining?'加入共享圖面':'共享目前圖面',`
      ${joining?'':modeTabs(false)}
      <form id="liveForm">
        ${joining?'<p>輸入主持人另外提供的六位數會議碼。核准後才會載入共享圖面。可編輯成員預設分享雷射筆及正在編輯的設備，主持人可指定編輯者簡報。未送達的修改會暫存在此分頁，原圖保留在本機。</p>':
        '<div class="live-file"><strong>'+esc(doc().name)+'</strong><span>'+doc().nodes.length+' 台設備 · '+doc().links.length+' 條連線</span></div>'}
        <div class="live-grid">
          <label>顯示名稱<input name="name" class="in" required maxlength="30" autocomplete="off" placeholder="讓其他人辨認你" autofocus></label>
          ${joining?'<label>會議碼<input class="in mono" name="code" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric" placeholder="6 位數" autocomplete="one-time-code"></label>':
          '<label>共享時間<select name="minutes" class="sel"><option value="30">30 分鐘</option><option value="60" selected>1 小時</option><option value="120">2 小時</option></select></label>'}
        </div>
        ${joining?'':'<label class="meeting-pass">主持人密碼（請向作者索取）<input class="in" name="password" type="password" required maxlength="128" autocomplete="off" placeholder="僅建立會議時需要"></label><p>開始後，這張圖的設備、IP、機櫃、備註和討論紀錄（含隱藏項目）會暫存於 Cloudflare。請確認可以分享這些資料。你可以逐一核准成員及設定編輯權限。</p><p>結束或到期時會清除線上會議資料及歷史版本，最新圖面保留在主持人裝置。成員可自行保留匯出檔，並可跟隨你的畫布視角。</p>'}
        ${!joining&&links.current().length?'<p><strong>此圖面有生效中的分享連結，會議修改會依各連結的設定同步。</strong></p>':''}
        <div role="alert">${esc(error)}</div>
        <footer><button type="button" class="btn" data-live="close">取消</button><button class="btn pri" type="submit">${joining?'要求加入':'開始會議'}</button></footer>
      </form>`);
    dialog.querySelector('[name=name]').value=invite?.name||(!joining&&doc().fileInfo?.editor)||'';
  }
  function members() {
    const panel=$('#livePeople');
    if(!panel)return;
    const host=s.role==='host';
    const online=s.users.filter(u=>u.role!=='pending'&&!u.offline).length;
    panel.innerHTML='<h3>成員（'+online+' 人在線）</h3>'+s.users.slice().sort((a,b)=>(b.role==='pending')-(a.role==='pending')).map(p=>{
      const wait=p.role==='pending',me=p.id===s.uid;
      const action=(role,label,cls='')=>'<button class="btn '+cls+'" data-live="'+role+'" data-for="'+esc(p.id)+'">'+label+'</button>';
      const buttons=[];
      if(host&&!me){
        if(p.role==='edit'&&!p.offline&&p.canPresent&&!p.presenting)buttons.push(action('present','指定簡報','present'));
        if(p.presenting)buttons.push(action('reclaim','收回簡報','present'));
        if(p.role!=='view')buttons.push(action('view',wait?'僅檢視':'改為檢視'));
        if(p.role!=='edit')buttons.push(action('edit',wait?'可編輯':'允許編輯','pri'));
        buttons.push(action('remove',wait?'拒絕':'移除','danger'));
      } else if(!host&&me&&p.presenting)buttons.push(action('reclaim','交還簡報','present'));
      return `<div class="live-person${wait?' waiting':''}">
        <div class="live-name" style="--peer:${presence.tint(p.id)}"><div>
          <strong>${esc(p.name)}${me?'（你）':''}</strong>${p.presenting&&!p.offline?'<span class="present-tag">簡報中</span>':''}
          <small>${roles[p.role]}${p.offline?' · 離線':''}</small>
          ${me?'':'<button type="button" data-live="device" data-editor="'+esc(p.id)+'" hidden></button>'}
        </div></div>
        ${buttons.length?'<div class="live-buttons">'+buttons.join('')+'</div>':''}</div>`;
    }).join('');
    presence.editorLabels();
  }
  // A short, in-memory activity list. No field values, secrets or laser traffic.
  function activity(m) {
    const names={nodes:'設備',links:'連線',groups:'群組',zones:'區域',notes:'文字',ink:'筆跡',
      rackExtras:'機櫃配置',pins:'討論點',marks:'討論筆跡',info:'圖面資訊'};
    const verbs={ifs:'介面',routes:'路由表',rackId:'機櫃編號',rackUnit:'機櫃層位',rackSide:'擺放位置',
      location:'位置',tags:'TAG',name:'名稱',issue:'問題標記',issueText:'問題描述'};
    const who=s.users.find(p=>p.id===m.by)?.name || '成員';
    const [kind,,key,,to]=m.ops[0], label=names[kind]||'物件';
    const count=new Set(m.ops.map(([k,id])=>k+':'+id)).size;
    const added=m.ops.every(([, ,field,,value])=>!field&&value.length);
    const removed=m.ops.every(([, ,field,,value])=>!field&&!value.length);
    const verb=added?'新增':removed?'刪除':'變更';
    const action=m.mode==='undo'?'復原上一步':m.mode==='redo'?'重做上一步':
      count>1?verb+' '+count+' 個項目':!key?(to.length?'新增':'刪除')+label:
      kind==='info'?'修改'+(key==='name'?'圖面名稱':['topic','people','date','summary'].includes(key)?'討論紀錄':'圖面資訊'):
      ['x','y'].includes(key)?'移動'+label:'修改'+label+(verbs[key]||'');
    // Retain references, not a second copy of the device data.
    const targets=new Map();
    for(const [kind,id,field] of m.ops){
      if(!id||kind==='info')continue;
      const rack=kind==='rackExtras'||(kind==='nodes'&&['rackUnit','rackSide','rackId','location'].includes(field));
      if(!targets.has(id)||rack)targets.set(id,{kind,id,rack});
    }
    s.log.unshift({who,action,rev:m.rev,targets:[...targets.values()],time:new Date(m.at||Date.now()).toLocaleTimeString('zh-TW',{hour12:false})});
    if(s.log.length>20)s.log.pop();
  }
  function renderActivity(){
    const el=$('#liveLog ol');
    if(!el)return;
    el.innerHTML=s.log.map(r=>{
      const target=r.targets.find(t=>ui.targetName(t));
      const name=target&&ui.targetName(target);
      const label=name?'<button type="button" data-live="locate" data-rev="'+r.rev+'" title="定位至 '+esc(name)+'"><span>'+esc(name)+'</span>定位</button>':'';
      return '<li><time>'+esc(r.time)+'</time><div><b>'+esc(r.who)+'</b> · '+esc(r.action)+label+'</div></li>';
    }).join('')||'<li>加入後還沒有圖面變更。</li>';
  }
  function paint() {
    if(links.viewing)return links.viewerPanel();
    if(!s) {form();return;}
    if(!s.ready || s.role==='pending') {
      frame(s.ready?'等待主持人核准':s.base?'正在重新連線':'正在連線',`<p>${s.ready?'已送出加入申請。待主持人核准後，圖面會自動開啟。':'連線期間暫停編輯，避免覆蓋其他成員的變更。'}</p><footer><button class="btn" data-live="leave">${s.base?'離開連線':'取消'}</button></footer>`);
      return;
    }
    const host=s.role==='host';
    frame('即時共享',`
      <div class="live-state"><b>● 已連線 · ${roles[s.role]}</b><span>${fmt(s.until)} 結束</span></div>
      ${host?`<section class="live-invite"><div id="liveQR" aria-label="邀請連結 QR Code"></div>
        <div><label>邀請連結<input class="in" id="liveUrl" readonly value="${esc(url())}"></label>
        <button class="btn" data-live="copy">複製連結</button></div></section>
        <div class="live-code">會議碼 <b id="livePin">${s.pin}</b><span>請分開傳送</span></div>`:
        '<p>你的原圖仍保留在本機。會議結束後會回到原圖，可先匯出備份。</p>'}
      ${host?'<button type="button" class="btn version-entry" data-v="open"><b>歷史版本</b><span>儲存、預覽與還原　›</span></button>':''}
      ${host?links.management():''}
      <div class="live-prefs">
        <label><input type="checkbox" id="shareLaser">分享我的雷射筆與編輯狀態</label>
        <label><input type="checkbox" id="showLasers">顯示成員的雷射筆與編輯狀態</label>
      </div>
      <section id="livePeople"></section>
      <details id="liveLog"><summary>最近變更</summary><ol></ol></details>
      <footer><button class="btn danger" data-live="leave">${host?'結束共享':'離開共享'}</button><button class="btn pri" data-live="close">回到圖面</button></footer>`);
    members();presence.controls();renderActivity();
    if(host){
      const box=$('#liveQR'), link=url();
      import('./qrcode.mjs').then(({default:qr})=>{
        const q=qr(0,'M');q.addData(link);q.make();box.innerHTML=q.createSvgTag(3,10);
      }).catch(()=>{box.hidden=true;});
    }
  }
  function open() {
    paint();
    if(!dialog.open)dialog.showModal();
    status();
  }
  dialog.addEventListener('close',()=>{if(!s){invite=null;error='';}status();});
  dialog.addEventListener('submit',ev=>{
    ev.preventDefault();
    if(s||links.viewing)return;
    const fd=new FormData(ev.target),name=fd.get('name').trim();
    if(!name){ev.target.elements.name.focus();return;}
    if(!invite) {
      try {validate(capture(doc()));} catch(e) {error=errors[e.message]||errors.invalid;form();return;}
    }
    const pin=fd.get('code')||String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
    begin({password:fd.get('password'),key:random(),ticket:invite?.ticket||random(),name,id:invite?.id||'',pin,minutes:Number(fd.get('minutes')),host:!invite,localId:doc().id});
  });
  dialog.addEventListener('click',async e=>{
    const b=e.target.closest('button[data-live]');
    if(!b)return;
    const type=b.dataset.live;
    if(type==='close'){dialog.close();return;}
    if(!s&&type==='sharing'){error='';links.panel();return;}
    if(!s&&type==='meeting'){error='';form();return;}
    if(!s)return;
    if(type==='present'||type==='reclaim'){
      send({type:'presenter',id:type==='present'?b.dataset.for:null});return;
    }
    if(type==='locate'||type==='device'){
      const targets=type==='device'?[{kind:'nodes',id:b.dataset.device}]:
        s.log.find(r=>r.rev===Number(b.dataset.rev))?.targets;
      if(!targets)return;
      const target=targets.find(t=>ui.targetName(t));
      dialog.close();presence.stop();
      if(target)ui.locate(target);else toast('找不到這個項目，可能已刪除');
      return;
    }
    if(type==='copy'){
      const input=$('#liveUrl');
      try {await navigator.clipboard.writeText(input.value);b.textContent='已複製';}
      catch {input.select();b.textContent='請手動複製';}
    } else if(type==='leave'){
      if(s.host && s.base && !confirm(s.ready?'結束共享會讓所有成員離線。確定結束？':'目前無法通知伺服器，離開後會議會持續到期。確定離開？'))return;
      flush();
      if(s.queue.length && s.ready){s.leave=true;return;}
      leave();
    } else if(b.dataset.for) send({type:'access',id:b.dataset.for,role:type});
  });
  function leave() {
    if(s.ready && s.host) {
      s.leave=true;
      send({type:'end'});
      const footer=$('#shareDialog footer');if(footer)footer.textContent='正在結束共享…';
    } else {send({type:'leave'});finish('left');}
  }
  function finish(reason) {
    if(!s)return;
    const prev=s;s=null;clearTimeout(prev.defer);
    clearInterval(prev.ping);clearTimeout(prev.retry);clearTimeout(prev.timeout);clearTimeout(timer);
    presence.reset(true);prev.ws?.close();ss(null);invite=null;
    if(prev.base)ui.exit(prev.host);
    status();
    if(reason==='password'||reason==='code'||reason==='offline'&&!prev.base){
      if(!prev.host)invite={id:prev.id,ticket:prev.ticket,name:prev.name};
      error=errors[reason];open();
      if(reason==='password'){
        const fields=$('#liveForm').elements;
        fields.name.value=prev.name;fields.minutes.value=String(prev.minutes);
        fields.password.focus();
      }
      return;
    }
    dialog.close();dialog.replaceChildren();
    toast(reason==='left'?'已離開共享':prev.leave&&reason==='expired'?'已結束共享':errors[reason]||'已離開共享');
  }
  notice.onclick=open;
  function begin(options) {
    error='';invite=null;
    const queue=Array.isArray(options.queue)?options.queue:[];
    s={...options,users:[],role:'pending',ready:false,base:null,drawn:null,queue,undo:[],redo:[],log:[],failures:0};
    presence.restore(options);open();connect();
  }
  function connect() {
    const room=s,ws=s.ws=new WebSocket(endpoint+(room.id||'new'));
    const current=()=>room===s && s.ws===ws;
    let last=Date.now();
    function hello(){
      const {key,ticket,pin,name,minutes,host,base}=s;
      send({type:'hello',canPresent:true,key,ticket,pin,name,minutes,...(host&&!base&&!s.resume?{data:capture(doc()),password:s.password}:{})});
      delete s.password;
    }
    s.timeout=setTimeout(()=>{if(current()&&!s.ready)ws.close();},15000);
    ws.onopen=()=>{if(current() && room.id)hello();};
    ws.onmessage=ev=>{
      if(!current())return;
      last=Date.now();
      const m=JSON.parse(ev.data);
      if(m.type==='created'){s.id=m.id;hello();return;}
      if(m.type==='closed'){finish(m.reason);return;}
      if(m.type==='pong')return;
      if(m.type==='versions'){versions.receive(m);return;}
      if(m.type==='presence'){presence.receive(m);return;}
      if(m.type==='preview'){ui.motion(m.by,m.name,m.points);return;}
      if(m.type==='edit')ui.motion(m.by);
      if(m.type==='members'){
        s.users=m.users;status();presence.roster();members();return;
      }
      if(m.type==='waiting'||m.type==='sync'){
        s.failures=0;s.until=m.until;
        clearTimeout(s.timeout);clearInterval(s.ping);
        s.ping=setInterval(()=>{if(!current())return;if(Date.now()-last>65000)ws.close();else if(ws.readyState===1)ws.send('ping');},25000);
        if(m.type==='waiting'){s.ready=true;status();paint();return;}
      }
      if(m.type==='sync'||m.type==='edit') {
        s.inbox.push(m);drain();
      }
    };
    ws.onclose=()=>{
      if(!current())return;
      clearInterval(s.ping);clearTimeout(s.timeout);
      if(!s.base&&!s.resume&&!s.ready)return finish('offline');
      if(s.until && Date.now()>=s.until)return finish('expired');
      if(s.ready)flush(false);
      s.ready=false;s.inbox=[];presence.reset();status();
      if(dialog.open)paint();
      s.retry=setTimeout(connect,Math.min(12000,800*2**s.failures++));
    };
    s.inbox=[];
  }
  function remember() {
    const {id,host,key,ticket,name,pin,until,localId}=s;
    // Only this tab may retry edits, identified by the original transaction IDs.
    const meta={id,host,key,ticket,name,pin,until,localId,resume:true,uid:s.uid,generation:s.generation||0,...presence.settings()};
    const queue=s.queue.map(({tx,ops,mode})=>({tx,ops,mode}));
    if(!ss({...meta,queue})){
      ss(null);ss(meta);
      if(queue.length&&!s.warned){s.warned=true;toast('無法暫存待同步修改，請保持分頁開啟直到已同步。');}
    }
  }
  function pump(){
    const head=s.queue[0];
    if(!canWrite()||!head||head.sent)return;
    send({type:'edit',generation:s.generation||0,tx:head.tx,ops:head.ops,mode:head.mode});
    head.sent=true;
  }
  function commit(){
    const head=s.queue.shift();
    if(head.mode==='undo')s.redo.push(inverse(head.ops));
    else {
      if(head.mode!=='redo')s.redo=[];
      s.undo.push(head.ops);if(s.undo.length>60)s.undo.shift();
    }
  }
  function drain(){
    if(!s||!s.inbox.length)return;
    if(ui.busy() && s.inbox[0].type==='edit'){
      if(!s.defer)s.defer=setTimeout(()=>{if(s){s.defer=0;drain();}},65);
      return;
    }
    while(s.inbox.length) {
      const m=s.inbox.shift(),first=!s.base;
      // A restore is a boundary: queued operations and undo history belong to
      // the old board, even when this client reconnects after missing the sync.
      const restored=m.type==='sync'&&(m.reason==='restored'||
        (!!s.base||s.resume)&&(m.generation||0)!==(s.generation||0));
      if(restored){
        clearTimeout(timer);s.dirty=false;s.queue=[];s.undo=[];s.redo=[];
        s.log=[];s.leave=false;ui.beforeRestore();
      }else if(s.dirty)flush(false);
      if(m.type==='sync'){
        if(s.host!==(m.role==='host'))return finish('invalid');
        if(first)ui.enter(s.host);
        if(s.uid&&s.uid!==m.id)s.queue=[];
        s.ready=true;s.role=m.role;s.uid=m.id;s.base=m.data;s.generation=m.generation||0;
        if(s.queue.length){
          if(m.last===s.queue[0].tx)commit();
          else if(m.reason && m.reason!=='role')s.queue.shift();
        }
        if(!canWrite()){s.queue=[];s.undo=[];s.redo=[];}
        if(s.queue.length)s.queue[0].sent=false;
        if(restored){
          dialog.close();dialog.replaceChildren();
          toast('已還原至「'+m.restoredTitle+'」'+(s.host?'，還原前圖面已備份。':'。'));
        }else if(m.reason && m.reason!=='role')toast(errors[m.reason]||errors.conflict);
        else if(first){
          if(s.host && !s.resume)open();
          else {dialog.close();toast('已加入共享 · '+roles[s.role]);}
        } else if(m.reason==='role') toast('權限已變更為「'+roles[s.role]+'」');
        if(dialog.open)paint();
      } else {
        if(!s.base || m.rev!==s.rev+1){s.ws.close();return;}
        s.base=apply(s.base,m.ops);activity(m);
        if(m.by===s.uid && s.queue[0]?.tx===m.tx)commit();
      }
      s.rev=m.rev;
      let next=s.base,rejected=false;
      s.queue=s.queue.filter(item=>{
        try {next=apply(next,item.ops);return true;}
        catch {rejected=true;toast(errors.conflict);return false;}
      });
      const reset=restored||rejected||(m.type==='sync'&&!!m.reason);
      const diff=first?[]:changes(s.drawn,next);
      if(first||reset||diff.length){
        install(doc(),next);ui.refresh(first,reset,diff);
      }
      s.drawn=next;remember();status();pump();
      if(dialog.open){renderActivity();presence.editorLabels();versions.controls();}
      if(s.leave&&!s.queue.length)leave();
    }
  }
  function enqueue(ops,mode='edit'){
    s.drawn=apply(s.drawn,ops);
    s.queue.push({tx:crypto.randomUUID(),ops,mode});remember();presence.controls();update();
  }
  function flush(transmit=true) {
    clearTimeout(timer);
    if(!canWrite()||!s.dirty)return;
    s.dirty=false;
    try {
      const ops=changes(s.drawn,capture(doc()));
      if(ops.length)enqueue(ops);
      if(transmit)pump();
    } catch(e){
      install(doc(),s.drawn);ui.refresh(false,true);toast(errors[e.message]||errors.invalid);
    }finally{presence.controls();}
  }
  function dirty(){
    if(links.viewing)return links.dirty();
    if(!canWrite())return;
    s.dirty=true;presence.controls();
    clearTimeout(timer);timer=setTimeout(flush,150);
  }
  function history(redo) {
    if(links.viewing)return links.history(redo);
    flush();
    if(!canWrite()||s.queue.length)return;
    const ops=(redo?s.redo:s.undo).pop();
    if(!ops)return;
    try{
      enqueue(redo?ops:inverse(ops),redo?'redo':'undo');
      install(doc(),s.drawn);ui.refresh(false,true);pump();
    }catch{toast('其他人已修改這項內容，無法復原。');}
    update();
  }
  function preview(items){
    if(!canWrite() || Date.now()-(s.previewAt||0)<110)return;
    s.previewAt=Date.now();
    const points=items.filter(i=>!i.kx&&i.o.ifs).slice(0,20).map(i=>[i.o.id,i.o.x,i.o.y]);
    if(points.length)send({type:'preview',points});
  }
  function lock(ids){if(canWrite()&&ids.length)send({type:'lock',ids});}
  function boot(){
    const view=/^#view=([a-f0-9-]{36})\.([a-f0-9]{48})(?:\.([a-f0-9]{48}))?$/.exec(location.hash);
    if(view){historyReplace();return links.watch(view[1],view[2],view[3])}
    links.resume();
    const match=/^#live=([a-f0-9-]{36})\.([a-f0-9]{48})$/.exec(location.hash);
    if(match){
      historyReplace();invite={id:match[1],ticket:match[2]};open();return;
    }
    let old;
    try{old=JSON.parse(sessionStorage.getItem(sessionKey));}catch{}
    if(old?.until>Date.now() && (!old.host || old.localId===doc().id))begin(old);
    else ss(null);
  }
  function historyReplace(){window.history.replaceState(null,'',location.pathname+location.search);}
  return {open,boot,dirty,history,lock,preview,flush,publish:links.sync,
    get viewing(){return links.viewing;},get editing(){return links.editing;},saveEdit:links.saveEdit,
    laserPoint:presence.laserPoint,changedView:presence.changedView,stopFollowing:presence.stop,get host(){return !!s?.host;},
    get active(){return links.viewing||!!s;},get guest(){return links.viewing||!!s&&!s.host;},
    get readonly(){return links.viewing?!links.editing:!!s&&!canWrite();},
    canUndo:redo=>links.viewing?links.canUndo(redo):canWrite()&&!s.queue.length && !!(redo?s.redo:s.undo).length};
}
