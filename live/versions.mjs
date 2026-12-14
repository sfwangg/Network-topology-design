import {install} from './changes.mjs';

const labels={start:'起始',auto:'自動',manual:'手動',backup:'備份'};
const errors={
  title:'請輸入 1 到 60 個字的版本名稱。',
  stale:'圖面剛有變更，請重新預覽後再還原。',
  same:'這個版本與目前圖面相同。',
  busy:'有成員正在移動設備，請稍後再試。',
  missing:'這個版本已超過保留上限，請選擇其他版本。',
  storage:'無法完成版本操作，請重新載入清單。'
};
const stamp=ms=>new Date(ms).toLocaleString('zh-TW',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});

export function createVersions(ui,session,send,flush,frame,back){
  const {$,esc,dialog}=ui;
  let rows=[],selected=null,previewRev=null,request=null,timeout=0,zoom=1;
  function reset(){
    clearTimeout(timeout);rows=[];selected=null;previewRev=null;request=null;
    if(dialog.classList.contains('version-view'))dialog.replaceChildren();
    dialog.classList.remove('version-view');
  }
  function message(text='',error=false){
    const el=$('#versionStatus');
    if(!el)return;
    el.textContent=text;el.classList.toggle('failed',error);
  }
  function controls(){
    const s=session();
    if(!s||!$('#versionForm'))return;
    const busy=!!request;
    const stale=previewRev!=null&&previewRev!==s.rev;
    $('#versionForm button').disabled=busy||!$('#versionTitle').value.trim();
    $('#versionTitle').readOnly=busy;
    $('#versionRestore').disabled=busy||previewRev==null||stale||selected.rev===s.rev;
    $('#versionRefresh').hidden=!stale;
    $('#versionCurrent').textContent='目前圖面 · 修訂 '+s.rev+' · '+s.base.nodes.length+' 個節點';
    $('#versionList').inert=busy;
    $('[data-v=reload]').disabled=busy;
    if(stale&&!busy)message(errors.stale,true);
  }
  function ask(action,params={}){
    const s=session();
    if(request||s?.role!=='host'||!s.ready)return;
    request=crypto.randomUUID();
    send({type:'versions',action,request,...params});
    message(({restore:'正在備份並還原…',save:'正在儲存…',preview:'正在載入預覽…'})[action]||'正在載入歷史版本…');
    controls();
    timeout=setTimeout(()=>{
      request=null;controls();message('尚未收到回應，請重新載入清單確認結果。',true);
    },12000);
  }
  function open(){
    if(session()?.role!=='host')return;
    frame('歷史版本',`
      <div class="version-top"><b id="versionCurrent"></b><button class="btn" data-v="reload">重新載入</button></div>
      <form id="versionForm"><input id="versionTitle" class="in" maxlength="60" required aria-label="版本名稱" placeholder="版本名稱，例如調整前"><button class="btn pri" disabled>儲存版本</button></form>
      <div class="version-main">
        <div id="versionList" aria-label="版本清單"></div>
        <section class="version-preview">
          <div class="version-top"><strong id="versionName">唯讀預覽</strong>
            <div class="version-tools"><button class="btn" data-v="out" aria-label="縮小預覽">−</button><button class="btn" data-v="fit">全覽</button><button class="btn" data-v="in" aria-label="放大預覽">＋</button></div></div>
          <div id="versionCanvas" tabindex="0" aria-label="歷史圖面預覽"><svg role="img" aria-label="網路架構圖"></svg></div>
          <div id="versionMeta"></div>
        </section>
      </div>
      <details id="versionRack" hidden></details>
      <div id="versionStatus" role="status" aria-live="polite"></div>
      <small>僅主持人可操作。圖面變更滿 5 分鐘或累計 20 次修改時自動儲存。保留起始圖面、最近 12 個自動版本、20 個手動版本和 10 個還原前備份，共享結束後清除。</small>
      <footer><button class="btn" data-v="back">返回共享</button><button class="btn" id="versionRefresh" data-v="refresh" hidden>重新預覽</button><button class="btn pri" id="versionRestore" data-v="restore" disabled>還原此版本</button></footer>`);
    dialog.classList.add('version-view');dialog.scrollTop=0;
    $('#versionTitle').oninput=controls;
    $('#versionForm').onsubmit=e=>{
      e.preventDefault();
      const title=$('#versionTitle').value.trim();
      if(!title||!synced())return;
      ask('save',{title,rev:session().rev});
    };
    ask('list');
  }
  function synced(){
    flush();
    const s=session();
    if(!s?.ready||s.queue.length||s.dirty){
      message('圖面同步中，請稍後再試。',true);return false;
    }
    return true;
  }
  function list(){
    $('#versionList').innerHTML=rows.map(r=>`<button data-v="select" data-vid="${r.id}" aria-pressed="false">
      <span class="version-line"><b>V${r.id} · ${labels[r.kind]}</b><time>${stamp(r.at)}</time></span>
      <strong>${esc(r.title)}</strong><small>編輯者 ${esc(r.editor)} · ${r.nodes} 節點 · ${r.links} 連線</small></button>`).join('');
  }
  function select(row){
    if(!row||request)return;
    selected=row;previewRev=null;
    for(const b of $('#versionList').children)b.setAttribute('aria-pressed',String(Number(b.dataset.vid)===row.id));
    $('#versionName').textContent='V'+row.id+' · '+row.title;
    $('#versionMeta').textContent='';
    $('#versionRack').hidden=true;
    $('#versionCanvas svg').replaceChildren();
    ask('preview',{id:row.id});
  }
  function resize(scale){
    zoom=Math.min(6,Math.max(1,scale));
    const box=$('#versionCanvas'),svg=$('#versionCanvas svg');
    const x=(box.scrollLeft+box.clientWidth/2)/(box.scrollWidth||1);
    const y=(box.scrollTop+box.clientHeight/2)/(box.scrollHeight||1);
    svg.style.width=svg.style.height=(100*zoom)+'%';
    box.scrollTo(x*box.scrollWidth-box.clientWidth/2,y*box.scrollHeight-box.clientHeight/2);
  }
  function preview(m){
    const d={nodes:[]};
    install(d,m.data);
    const svg=$('#versionCanvas svg');
    ui.previewVersion(svg,d);resize(1);
    $('#versionMeta').textContent=d.name+' · '+d.nodes.length+' 個節點 · '+d.links.length+' 條連線 · '+d.disc.pins.length+' 個討論點';
    const rack=$('#versionRack');
    const placed=[...d.nodes,...d.rackExtras].filter(n=>n.rackId||n.rackUnit||n.location);
    rack.hidden=!placed.length;
    rack.innerHTML='<summary>機櫃配置（'+placed.length+'）</summary><ul>'+placed.map(n=>
      '<li><b>'+esc(n.name)+'</b><span>'+esc([n.location,n.rackId,n.rackUnit,n.rackSide].filter(Boolean).join(' · '))+'</span></li>').join('')+'</ul>';
    previewRev=m.rev;
    message(selected.rev===m.rev?'已儲存目前的圖面。':'');
  }
  function receive(m){
    if(!request||request!==m.request||!dialog.open)return;
    clearTimeout(timeout);request=null;
    if(m.rows){
      rows=m.rows;list();
      if(m.saved)$('#versionTitle').value='';
      select(rows[0]);
    }
    if(m.data&&m.id===selected?.id){
      try{preview(m);}catch{previewRev=null;message('無法顯示此版本，請選擇其他版本。',true);}
    }
    controls();
    if(m.error)message(m.error==='stale'&&previewRev===null?'圖面剛有變更，請確認後重新操作。':errors[m.error]||'版本操作未完成。',true);
    if(m.saved)message('已儲存版本「'+rows[0].title+'」。');
  }
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('[data-v]');
    if(!b||session()?.role!=='host')return;
    switch(b.dataset.v){
      case 'open':open();break;
      case 'back':back();break;
      case 'reload':ask('list');break;
      case 'select':select(rows.find(r=>r.id===Number(b.dataset.vid)));break;
      case 'refresh':select(selected);break;
      case 'fit':resize(1);break;
      case 'in':resize(zoom*1.5);break;
      case 'out':resize(zoom/1.5);break;
      case 'restore':
        if(!selected||!synced()||previewRev!==session().rev)return;
        if(confirm('還原至 V'+selected.id+'「'+selected.title+'」？\n\n所有成員都會切換到這個版本。系統會先備份目前已同步的圖面。尚未同步的修改將捨棄，個人復原紀錄會清空。'))
          ask('restore',{id:selected.id,rev:previewRev});
        break;
    }
  });
  dialog.addEventListener('close',reset);
  return {reset,receive,controls};
}
