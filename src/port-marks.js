// Diagrams keep the annotation on the physical link. Never change a bond,
// interface, HA twin, VLAN or an existing cable label when applying colors.
const markPalette=['#2688eb','#13aa88','#a070e8','#e85f91','#199cb3'];
function dualLinkCases(view){
 const nodes=new Map(view.nodes.map(n=>[n.id,n])),pairs=new Map(),hosts=new Map();
 for(const g of view.groups){
  if(g.vendor==='stack'||g.members.length!==2||!g.members.every(id=>nodes.has(id)))continue;
  for(const id of g.members)pairs.set(id,g);
 }
 for(const l of view.links){
  if(l.kind!=='eth'||l.nextHop||l.hdsAccess||l.naMirror||l.otMirror||l.otCluster||!l.ai||!l.bi||linkMedia(l,nodes)==='fc')continue;
  for(const [side,end] of [['a','b'],['b','a']]){
   const host=nodes.get(l[side]),peer=nodes.get(l[end]);
   if(!host||!peer||host===peer||pairs.get(peer.id)?.members.includes(host.id))continue;
   if(!pairs.has(peer.id)&&!(host.type==='server'&&['sw','l3'].includes(peer.type)&&!peer.group))continue;
   if(!hosts.has(host.id))hosts.set(host.id,new Map());
   const byPair=hosts.get(host.id),g=pairs.get(peer.id);
   if(!byPair.has(g))byPair.set(g,{host,g,rows:[]});
   byPair.get(g).rows.push({link:l,peer,port:l[side+'i'],remote:l[end+'i']});
  }
 }
 const cases=[];
 for(const byPair of hosts.values())for(const item of byPair.values()){
  const {rows,g}=item,ids=[...new Set(rows.map(r=>r.peer.id))];
  if(ids.length!==2)continue;
  const peers=(g?g.members:ids.sort()).map(id=>nodes.get(id));
  if(g?.swap)peers.reverse();
  rows.sort((a,b)=>peers.indexOf(a.peer)-peers.indexOf(b.peer)||a.port.localeCompare(b.port,'en',{numeric:true}));
  cases.push({...item,peers});
 }
 return cases;
}
function markTargets(cases,obj){
 if(!obj)return [];
 return cases.filter(c=>c.host.id===obj.id||c.peers.some(p=>p.id===obj.id)||c.rows.some(r=>r.link.id===obj.id));
}
function markMatches(current,cases){
 // Match the local port and the actual peer, never just the order of cables.
 const signature=c=>c.rows.map(r=>JSON.stringify([r.peer.id,normPort(r.port)]));
 const expected=signature(current);
 if(new Set(expected).size!==expected.length)return [];
 return cases.filter(c=>c.host.type===current.host.type&&c.host.id!==current.host.id&&c.rows.length===expected.length)
  .map(c=>{
   const index=new Map(signature(c).map((k,i)=>[k,c.rows[i]]));
   return {...c,original:c,rows:expected.map(k=>index.get(k))};
  }).filter(c=>c.rows.every(Boolean));
}
function markDraft(rows){
 const groups=[],assign=[];
 function add(){
  let i=0,name;
  do{name='群組 '+(i<26?String.fromCharCode(65+i):i+1);i++}while(groups.some(g=>g.name===name));
  const color=markPalette.find(c=>!groups.some(g=>g.color===c))||markPalette[groups.length%markPalette.length];
  groups.push({name,color});
 }
 for(const r of rows){
  const mark=portMarkOf(r.link);
  if(!mark){assign.push(-1);continue}
  let i=groups.findIndex(g=>g.name===mark.name&&g.color===mark.color);
  if(i<0)i=groups.push({name:mark.name,color:mark.color})-1;
  assign.push(i);
 }
 while(groups.length<2)add();
 const ports=new Map();
 rows.forEach((r,i)=>{
  const key=normPort(r.remote);
  if(!ports.has(key))ports.set(key,[]);
  ports.get(key).push(i);
 });
 const matches=[...ports.values()].filter(a=>a.length===2&&rows[a[0]].peer.id!==rows[a[1]].peer.id);
 function suggest(){
  matches.forEach((pair,i)=>{
   if(!groups[i])add();
   for(const k of pair)assign[k]=i;
  });
 }
 return {groups,assign,add,suggest,matched:matches.length};
}
function planPortMarks(items,draft){
 const marks=draft.assign.map(i=>i===-1?null:{name:draft.groups[i].name.trim(),color:draft.groups[i].color});
 const changes=[];
 for(const {rows} of items)rows.forEach(({link},i)=>{
  const m=marks[i];
  if(m?link.portMark?.name!==m.name||link.portMark?.color!==m.color:!!link.portMark)changes.push({link,mark:m});
 });
 return changes;
}
function applyPortMarks(changes){
 for(const {link,mark} of changes){
  if(mark)link.portMark={...mark};
  else delete link.portMark;
 }
}
function colorTargets(o){
 return S.mode==='draw'&&!live?.readonly&&['node','link'].includes(kindOf(o))?markTargets(dualLinkCases(visibleTopology()),o):[];
}
function canColorPorts(o){return colorTargets(o).length>0}
function markButton(o,showPeers=false){
 const targets=colorTargets(o);
 if(targets.length){
  const button='<div class="acts port-mark-action"><button class="btn sm" data-a="portMarks"><i></i>介面群組配色</button></div>';
  if(!showPeers)return button;
  const title=targets.every(c=>c.g)?'對端群組名稱':'對端設備';
  const names=new Set(targets.map(({g,peers})=>g?groupTerm(g)+' · '+g.name:peers.map(p=>p.name).join(' / ')));
  return `<div class="card group-name-row port-mark-peer"><div class="f"><span>${title}</span><b>${[...names].map(esc).join('<br>')}</b></div>${button}</div>`;
 }
 if(o?.portMark&&S.mode==='draw'&&!live?.readonly)return '<div class="acts"><button class="btn sm" data-a="clearMark">清除此線配色</button></div>';
 return '';
}
function openPortMarks(obj){
 if(S.mode!=='draw'||live?.readonly)return;
 const doc=D(),cases=dualLinkCases(visibleTopology()),choices=markTargets(cases,obj);
 if(!choices.length)return;
 const title=c=>c.host.name+' → '+c.peers.map(n=>n.name).join(' / ');
 showAux('介面群組配色',`<div id="portMarks">
  ${choices.length>1?`<label class="f"><span>設備與雙機</span><select class="sel" id="markTarget">${choices.map((c,i)=>opt(String(i),title(c),'0')).join('')}</select></label>`:''}
  <div id="markBody"></div>
  <div class="acts mark-footer"><button class="btn sm" id="markClear">清除配色</button><button class="btn" id="markDismiss">取消</button><button class="btn pri" id="markSave">套用</button></div>
 </div>`);
 const body=$('#markBody'),save=$('#markSave');
 let current,draft,others;
 const signature=c=>JSON.stringify(c.rows.map(({peer,port,remote,link})=>[peer.id,port,remote,link.id,link.portMark]));
 const snapshots=new Map(cases.map(c=>[c,signature(c)]));
 function choose(i){
  current=choices[i];others=markMatches(current,cases);
  draft=markDraft(current.rows);
  if(!draft.assign.some(i=>i>=0)&&draft.matched)draft.suggest();
  const {host,peers,rows,g}=current;
  body.innerHTML=`
   <div class="mark-host"><svg viewBox="-32 -32 64 64" aria-hidden="true">${glyph(host.type)}</svg><b>${esc(host.name)}</b></div>
   <div class="mark-groups"></div>
   <div class="acts"><button class="btn sm" id="markAdd">＋ 新增群組</button>
   ${draft.matched?'<button class="btn sm" id="markSuggest">依對端同埠號配對</button>':''}</div>
   <div class="mark-peers">${peers.map(peer=>`<section><header><b>${esc(peer.name)}</b>${g?`<span class="pill">${esc(roleOf(peer)?.label||'')}</span>`:''}</header>
   ${rows.map((r,k)=>r.peer!==peer?'':`<label class="port-mark-row"><span><b>${esc(r.port)}</b><span> → ${esc(r.remote)}</span></span><select class="sel" data-mark-port="${k}" aria-label="${esc(host.name+' '+r.port+' → '+peer.name+' '+r.remote)}"></select></label>`).join('')}</section>`).join('')}</div>
   <div class="hint mark-hint">${draft.matched?'同埠號配對僅供參考，請核對主機介面。':''}配色只標示實體線，不會建立 LACP。</div>
   ${others.length?`<label class="chk"><input type="checkbox" id="markBatch">同步套用到另外 ${others.length} 台接法相同的設備</label>
   <div class="hint mark-names">${esc(others.map(c=>c.host.name).join('、'))}。勾選後會覆蓋這些接線的配色。</div>`:''}
   <div id="markStatus" role="status"></div>`;
  renderGroups();
  draft.edited=false;
  $('#markAdd').onclick=()=>{draft.add();renderGroups();$('.mark-groups div:last-child input[type=text]',body)?.select()};
  if($('#markSuggest'))$('#markSuggest').onclick=()=>{draft.suggest();renderGroups()};
 }
 function renderGroups(){
  $('.mark-groups',body).innerHTML=draft.groups.map((g,i)=>`<div>
   <input type="color" aria-label="群組 ${i+1} 顏色" data-paint="${i}" value="${g.color}">
   <input class="in" type="text" maxlength="18" aria-label="群組 ${i+1} 名稱" data-paint-name="${i}" value="${esc(g.name)}">
   <span class="mark-members"></span></div>`).join('');
  refresh();
 }
 function refresh(){
  draft.edited=true;
  const {groups,assign}=draft;
  const names=groups.map(g=>g.name.trim());
  const valid=names.every(Boolean)&&new Set(names).size===groups.length;
  $$('.mark-members',body).forEach((el,i)=>{
   el.textContent=current.rows.filter((r,k)=>assign[k]===i).map(r=>r.port).join(' ＋ ')||'尚未分配介面';
   el.parentElement.style.setProperty('--paint',groups[i].color);
  });
  for(const select of $$('[data-mark-port]',body)){
   const i=assign[+select.dataset.markPort];
   select.innerHTML=opt('-1','未標示',String(i))+names.map((name,k)=>opt(String(k),name,String(i))).join('');
   select.closest('label').style.setProperty('--paint',groups[i]?.color||'var(--line)');
  }
  const changes=planPortMarks(targets(),draft);
  $('#markStatus').textContent=valid?(changes.length?'將更新 '+changes.length+' 條線路':'尚未變更配色'):'請填寫不重複的群組名稱';
  save.disabled=!valid||!changes.length;
 }
 function targets(){return $('#markBatch')?.checked?[current,...others]:[current]}
 body.oninput=e=>{
  const el=e.target,{paint,paintName}=el.dataset;
  if(paint!=null)draft.groups[+paint].color=el.value;
  else if(paintName!=null)draft.groups[+paintName].name=el.value;
  else return;
  refresh();
 };
 body.onchange=e=>{
  const k=e.target.dataset.markPort;
  if(k!=null)draft.assign[+k]=+e.target.value;
  refresh();
 };
 $('#markClear').onclick=()=>{draft.assign.fill(-1);refresh()};
 $('#markDismiss').onclick=()=>aux.close();
 if($('#markTarget'))$('#markTarget').onchange=e=>{
  if(draft.edited&&!confirm('切換設備會捨棄尚未套用的配色，確定切換？')){
   e.target.value=String(choices.indexOf(current));return;
  }
  choose(+e.target.value);
 };
 save.onclick=()=>{
  if(save.disabled||live?.readonly||S.mode!=='draw')return;
  const now=dualLinkCases(visibleTopology());
  const stale=targets().some(c=>!now.some(n=>n.host.id===c.host.id&&signature(n)===snapshots.get(c.original||c)&&n.rows.every(r=>c.rows.some(old=>old.link===r.link))));
  if(doc!==D()||stale){aux.close();toast('接線已變更，請重新開啟配色');return}
  const changes=planPortMarks(targets(),draft);
  if(!changes.length)return;
  pushUndo();applyPortMarks(changes);aux.close();changed();toast('已更新 '+changes.length+' 條線路的配色');
 };
 choose(0);
}
