// Plan the entire edit against the real diagram (including hidden layers).
// Rebuilding the plan never mutates interfaces, links or selection.
function endpointMergePlan(doc,ids,keepId,picks=new Map()){
 const byID=new Map(doc.nodes.map(n=>[n.id,n])),selected=new Set(ids);
 const keep=byID.get(keepId),others=[...selected].filter(id=>id!==keepId).map(id=>byID.get(id));
 const fail=blocked=>({blocked});
 if(!keep||!selected.has(keepId)||!others.length||others.some(n=>!n))return fail('選取的設備已變更，請重新選取。');
 const protectedNode=others.find(n=>n.group||n.hds||n.san);
 if(protectedNode)return fail('「'+protectedNode.name+'」有群組或儲存報表，請保留這台設備。若有多台，請先分開處理，以免遺失群組或報表。');
 const nodes=[keep,...others],moved=[],inside=[],duplicates=new Map(),outside=[];
 const actualIPs=new Set(nodes.flatMap(n=>n.ifs.filter(i=>i.n!=='IP').map(cfgInterfaceIP)).filter(Boolean));
 const placeholder=i=>i.n==='IP'&&actualIPs.has(cfgInterfaceIP(i));
 const join=(a,b,sep='\n')=>[...new Set([a,b].filter(Boolean))].join(sep);
 const next={...keep,ifs:keep.ifs.filter(i=>!placeholder(i)).map(i=>({...i})),routes:[]};
 const tags=new Set(keep.tags||[]),warnings=[],maps=new Map(),changes=[];
 const notes=[keep.note],seenRoutes=new Set();
 for(const n of others){
  const inferred=cfgInferredGateway(n);
  for(const tag of n.tags||[])if(!inferred||tag!==defaultDeviceTag.router)tags.add(tag);
  if(n.note&&!inferred)notes.push(n.name+' · '+n.note);
  for(const key of ['sn','ver','model','location','rackId','rackUnit','rackSide']){
   if(!n[key])continue;
   if(!next[key]&&(key!=='model'||keep.type===n.type)&&(!key.startsWith('rack')||!keep.rackId))next[key]=n[key];
   else if(next[key]!==n[key])notes.push(n.name+' · '+({sn:'序號',ver:'版本',model:'型號',location:'位置',rackId:'機櫃',rackUnit:'層位',rackSide:'面向'})[key]+' '+n[key]);
  }
 }
 next.tags=[...tags];
 const ports=new Map(next.ifs.map(i=>[normPort(i.n),i]));
 const used=new Map();
 for(const l of doc.links){
  const a=selected.has(l.a),b=selected.has(l.b);
  if(!a&&!b)continue;
  if(a&&b){inside.push(l);continue}
  const side=a?'a':'b',other=a?'b':'a',id=l[side],name=l[side+'i'];
  const row={l,side,id,name,peer:byID.get(l[other]),port:l[other+'i']||''};
  outside.push(row);
  if(!name)continue;
  if(!used.has(id))used.set(id,new Map());
  const use=used.get(id),key=normPort(name);
  if(!use.has(key))use.set(key,[]);
  use.get(key).push(row);
 }
 const occupied=new Map(used.get(keepId));
 const sameCable=(a,b)=>a.peer&&a.peer===b.peer&&a.port&&normPort(a.port)===normPort(b.port)&&
  a.l.kind===b.l.kind&&a.l.media===b.l.media&&!a.l.twin&&!b.l.twin&&!a.l.nextHop&&!b.l.nextHop;
 if(keep.ifs.some(placeholder))maps.set(keepId,new Map([['IP','']]));
 for(const n of others){
  const map=new Map();maps.set(n.id,map);
  for(const original of n.ifs){
   const i={...original},key=normPort(i.n),old=ports.get(key),lines=used.get(n.id)?.get(key)||[];
   const busy=occupied.get(key)||[],ip=cfgInterfaceIP(i);
   // A gateway's "IP" row records an address, not a physical switchport.
   if(placeholder(i)){
    map.set(i.n,'');
    if(i.note)notes.push(n.name+' · '+i.note);
    continue;
   }
   const clash=old&&(!!(old.wwn!=null)!==!!(i.wwn!=null)||
    (old.ip&&i.ip&&old.ip!==i.ip&&(!ip||cfgInterfaceIP(old)!==ip))||
    ['wwn','zone','vlan','bondMode'].some(k=>old[k]&&i[k]&&old[k]!==i[k])||
    (old.members?.length&&i.members?.length&&old.members.join()!==i.members.join()));
   const duplicate=lines.length===1&&busy.length===1&&sameCable(busy[0],lines[0]);
   if(old&&(clash||(busy.length&&lines.length&&!duplicate))){
    let suffix=2;
    while(ports.has(normPort(i.n+'-'+suffix))||n.ifs.some(p=>normPort(p.n)===normPort(i.n+'-'+suffix)))suffix++;
    i.n+='-'+suffix;
    warnings.push(n.name+' · '+original.n+' → '+i.n+'（同名介面設定不同或已接線）');
   }
   let target=ports.get(normPort(i.n));
   if(!target){target=i;next.ifs.push(i);ports.set(normPort(i.n),i)}
   else{
    for(const [k,v] of Object.entries(i))if((!target[k]||k==='members'&&!target.members.length)&&v)target[k]=v;
    target.note=join(target.note,i.note,' · ');
    if(ip&&i.ip.includes('/')&&!target.ip.includes('/'))target.ip=i.ip;
    if(duplicate)duplicates.set(lines[0].l.id,busy[0].l.id);
   }
   map.set(original.n,target.n);
   if(lines.length&&!duplicate)occupied.set(normPort(target.n),lines);
  }
  for(const i of n.ifs)if(i.members?.length){
   const target=ports.get(normPort(map.get(i.n)));
   if(target){
    const members=i.members.map(name=>map.get(name)||name);
    target.members=[...new Set([...(target.members===i.members?[]:target.members||[]),...members])];
   }
  }
 }
 for(const n of nodes)for(const r of n.routes||[]){
  const route={...r},map=maps.get(n.id);
  if(map?.has(r.ifn))route.ifn=map.get(r.ifn);
  const key=JSON.stringify(Object.entries(route).sort(([a],[b])=>a.localeCompare(b)));
  if(!seenRoutes.has(key)){next.routes.push(route);seenRoutes.add(key)}
 }
 for(const row of outside){
  const {id,l,side,name}=row;
  const port=maps.get(id)?.get(name)??name;
  if((id===keepId&&port===name)||duplicates.has(l.id))continue;
  if(name==='IP'&&!port){
   const existing=outside.find(other=>other!==row&&other.name&&other.name!=='IP'&&sameCable(row,other));
   if(existing){duplicates.set(l.id,duplicates.get(existing.l.id)||existing.l.id);continue}
   const available=cfgCablePorts(next.ifs).filter(i=>!occupied.has(normPort(i.n)));
   const suggested=cfgDescriptionPort(available,row.peer?.name,row.port);
   const choice=picks.get(l.id)??suggested;
   if(choice&&!available.some(i=>i.n===choice))return fail('指定的介面已占用，請重新選擇。');
   changes.push({...row,available,choice});
   moved.push({...l,[side]:keepId,[side+'i']:choice});
   if(choice)occupied.set(normPort(choice),[row]);
  }else moved.push({...l,[side]:keepId,[side+'i']:port});
 }
 const removed=new Set([...inside.map(l=>l.id),...duplicates.keys()]);
 const replacements=new Map(moved.map(l=>[l.id,l]));
 const links=doc.links.filter(l=>!removed.has(l.id)).map(l=>{
  let result=replacements.get(l.id)||l;
  if(removed.has(l.twin))result={...result,twin:null};
  return result;
 });
 for(const l of doc.links)if(duplicates.has(l.id)){
  const i=links.findIndex(t=>t.id===duplicates.get(l.id));
  links[i]={...links[i],note:join(links[i].note,l.note),label:join(links[i].label,l.label,' · ')};
 }
 for(const l of inside)if(l.label||l.note)notes.push('原內部連線 · '+[l.label,l.note].filter(Boolean).join(' · '));
 next.note=[...new Set(notes.filter(Boolean))].join('\n');
 const pins=(doc.disc?.pins||[]).map(p=>selected.has(p.target)||removed.has(p.target)?
  {...p,target:duplicates.get(p.target)||keepId}:p);
 return {next,links,pins,others,moved,inside,duplicates,warnings,changes};
}
function applyEndpointMerge(doc,ids,keepId,picks){
 if(S.mode!=='draw'||live?.readonly||doc!==D())return false;
 const plan=endpointMergePlan(doc,ids,keepId,picks);
 if(plan.blocked)return false;
 pushUndo();
 const remove=new Set(plan.others.map(n=>n.id));
 doc.nodes=doc.nodes.filter(n=>!remove.has(n.id)).map(n=>n.id===keepId?plan.next:n);
 doc.links=plan.links;
 if(doc.disc)doc.disc.pins=plan.pins;
 S.sel=new Set([keepId]);
 changed();
 return true;
}
function openEndpointMerge(ids){
 const doc=D(),nodes=doc.nodes.filter(n=>ids.includes(n.id));
 if(live?.readonly||S.mode!=='draw'||nodes.length<2||nodes.length!==ids.length)return;
 const stamp=()=>JSON.stringify([doc.nodes.filter(n=>ids.includes(n.id)),doc.links.filter(l=>ids.includes(l.a)||ids.includes(l.b))]);
 const before=stamp(),picks=new Map();
 const best=nodes.find(n=>n.group||n.hds||n.san)||nodes.find(n=>!cfgInferredGateway(n))||nodes[0];
 showAux('多端點合併',`<div id="mergeEndpoints">
  <p class="hint">保留主設備的名稱、類型和位置，將其他端點的介面、路由、標籤、備註和對外連線移到主設備。</p>
  <div class="merge-choices">${nodes.map((n,i)=>`<label>
   <input type="radio" name="mergeKeep" value="${i}"${n===best?' checked':''}>
   <svg viewBox="-31 -31 62 62" aria-hidden="true">${glyph(n.type)}</svg>
   <span><b>${esc(n.name)}</b><small>${esc(n.ifs.find(p=>p.ip||p.wwn)?.ip||n.ifs.find(p=>p.wwn)?.wwn||TYPES[n.type]?.label||n.type)} · ${n.ifs.length} 個介面 · 位置 (${Math.round(n.x)}, ${Math.round(n.y)})</small></span>
   <strong>保留</strong></label>`).join('')}</div>
  <div id="mergeReview" aria-live="polite"></div>
  <div class="acts"><button class="btn" id="mergeCancel">取消</button><button class="btn pri" id="mergeApply">確認合併</button></div>
 </div>`);
 const chosen=()=>nodes[+$('#mergeEndpoints input:checked').value];
 const preview=$('#mergeReview'),apply=$('#mergeApply');
 function render(){
  const plan=endpointMergePlan(doc,ids,chosen().id,picks);
  apply.disabled=!!plan.blocked;
  if(plan.blocked){preview.innerHTML=`<p style="color:var(--bad)">${esc(plan.blocked)}</p>`;return}
  const {next,moved,inside,duplicates,warnings,changes}=plan;
  preview.innerHTML=`<div class="merge-result"><b>${ids.length} 台 → 1 台　${esc(next.name)}</b>
   <div>${next.ifs.length} 個介面 · ${next.routes.length} 筆路由 · 轉接 ${moved.length} 條線</div></div>
   ${inside.length||duplicates.size?`<p style="color:var(--bad)">合併將移除 ${inside.length} 條端點間的內部連線，並整合 ${duplicates.size} 條重複連線。</p>`:''}
   ${changes.map(({l,peer,port,available,choice})=>`<label class="f">原推定端點的接線埠 · 對端 ${esc(peer?.name)} ${esc(port)}
    <select class="in" data-merge-port="${esc(l.id)}">${opt('','未指定，稍後再選',choice)}${available.map(i=>opt(i.n,[i.n,i.note].filter(Boolean).join(' · '),choice)).join('')}</select></label>`).join('')}
   ${warnings.length?`<details class="card" open><summary>另存為新介面（${warnings.length}）</summary><div class="hint">${warnings.map(esc).join('<br>')}</div></details>`:''}
   ${moved.length?`<details class="card"><summary>轉接明細（${moved.length}）</summary><div class="hint">${moved.map(l=>esc(linkDescription(l))).join('<br>')}</div></details>`:''}
   <p class="hint">合併會套用到所有圖層，可按一次「復原」還原。</p>`;
 }
 $('#mergeEndpoints').onchange=e=>{
  if(e.target.name==='mergeKeep')picks.clear();
  else if(e.target.dataset.mergePort)picks.set(e.target.dataset.mergePort,e.target.value);
  render();
 };
 $('#mergeCancel').onclick=()=>aux.close();
 apply.onclick=()=>{
  const primary=chosen();
  if(stamp()!==before||!applyEndpointMerge(doc,ids,primary.id,picks)){
   aux.close();toast('設備或接線已變更，請重新選取後確認。');return;
  }
  aux.close();toast('已合併為 '+primary.name+'，可按「復原」還原');
 };
 render();
}
