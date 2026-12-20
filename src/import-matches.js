// Match host addresses, never networks. Duplicate owners must remain separate
// choices (for example, two sites using the same private address).
function cfgInterfaceIP(i){
 const ip=i.wwn==null?cfgHopIP(i.ip):'';
 return ip.startsWith('169.254.')?'':ip;
}
function cfgInferredGateway(n){
 return n.type==='router'&&n.ifs.length===1&&n.ifs[0].n==='IP'&&
  (n.note||'').startsWith('依防火牆靜態路由推定的下一跳 ');
}
// Only reassign a wired gateway placeholder. A real port that disappeared
// from the configuration still needs the normal keep-and-confirm review.
function cfgGatewayBinding(n,d,links,used){
 if(!used.has('IP')||cfgPort(d.ifs,'IP',d.vendor))return null;
 const temp=n.ifs.find(i=>i.n==='IP');
 if(!temp)return null;
 let ip=cfgInterfaceIP(temp);
 if(!cfgInferredGateway(n)){
  // Older imports left an empty IP row. Require the converted lines to
  // agree on a gateway that is still present on this device.
  if(temp.ip||temp.wwn||temp.note||temp.vlan||temp.zone||hasBond(temp))return null;
  const attached=links.filter(l=>(l.a===n.id&&l.ai==='IP')||(l.b===n.id&&l.bi==='IP'));
  ip=cfgHopIP(attached[0]?.convertedHop);
  if(!ip||attached.some(l=>cfgHopIP(l.convertedHop)!==ip)||!n.ifs.some(i=>cfgInterfaceIP(i)===ip))return null;
 }
 if(!ip)return null;
 const matches=d.ifs.filter(i=>i.n&&cfgInterfaceIP(i)===ip);
 if(!matches.length)return {ip,warning:'新設定找不到位址 '+ip+'。'};
 if(matches.length>1)return {ip,warning:'多個介面使用 '+ip+'（'+matches.map(i=>i.n).join('、')+'），無法確認接線。'};
 const port=matches[0].n;
 if([...used].some(name=>cfgPort(d.ifs,name,d.vendor)===port))return {ip,warning:'介面「'+port+'」已有接線。'};
 return {ip,port};
}
function cfgUpgradeGateway(n,d){
 n.type=d.ntype||d.vendor;
 const tags=new Set(n.tags||[]);
 tags.delete(defaultDeviceTag.router);
 if(defaultDeviceTag[n.type])tags.add(defaultDeviceTag[n.type]);
 n.tags=[...tags];
 n.note='';
}
function cfgMatchIndex(doc){
 // Keep canonical nodes even in layer views, where nodeBy returns a layout proxy.
 const nodes=new Map(),owners=new Map(),via=new Map(),links=new Map();
 const add=(map,key,value)=>{
  if(!key)return;
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(value);
 };
 for(const n of doc.nodes){
  nodes.set(n.id,n);
  for(const i of n.ifs)add(owners,cfgInterfaceIP(i),{n,i});
  for(const r of n.routes||[])if(!r.disabled)add(via,cfgHopIP(r.gw),{n,r});
 }
 for(const l of doc.links){
  add(links,l.a,l);add(links,l.b,l);
 }
 return {nodes,owners,via,links};
}
function cfgSameIPs(d,index){
 const matches=new Map();
 for(const i of d.ifs){
  const ip=cfgInterfaceIP(i);
  for(const {n,i:old} of index.owners.get(ip)||[]){
   if(!matches.has(n))matches.set(n,[]);
   matches.get(n).push({ip,local:i.n,existing:old.n});
  }
 }
 return matches;
}
function cfgIdentityCard(d,idx,same,choices,match){
 const first=n=>n.vsf?nodeBy(n.members[0]):n;
 const caption=n=>n.vsf?'更新堆疊':d.vsfMode==='stack'?'以此設備建立堆疊':same.has(n)?'更新':'更新同名設備';
 const rows=[];
 for(const [n,ips] of same)for(const {ip,local,existing} of ips){
  rows.push(`<div class="cfg-match-row"><span>${esc(d.name)}<small>${esc(local)}</small></span>
   <code>${ip}</code><span>${esc(n.name)}<small>${esc(existing)}</small></span></div>`);
 }
 return `<section class="cfg-match"><b>發現相同 IP</b>
  <div class="cfg-match-row hint"><span>匯入設備</span><span>介面 IP</span><span>圖面設備</span></div>
  <div class="cfg-match-list">${rows.join('')}</div>
  <label class="f">是否為同一台設備？
   <select class="in" data-cfg-action="${idx}">
    <option value="">請確認設備身分</option>
    ${choices.map(n=>`<option value="update:${esc(n.id)}"${match===n?' selected':''}>是，${caption(n)} · ${esc(importNodeHint(first(n)))}</option>`).join('')}
    <option value="new"${d.action==='new'?' selected':''}>否，另建${d.vsfMode==='stack'?'堆疊':'一台設備'}</option>
    <option value="skip"${d.action==='skip'?' selected':''}>略過這份設定</option>
   </select>
  </label>${d.action==='new'?'<div class="hint">保留原設備與接線，兩台設備會有相同 IP。</div>':''}
 </section>`;
}
// A gateway entry is evidence of a logical neighbour only. Prefer the
// corresponding dashed link and coalesce return routes to the same peer.
function cfgWirePeers({d,dest,same,ifs},index,taken){
 const peers=new Map(),cabled=new Set(),local=new Set(ifs.map(cfgInterfaceIP).filter(Boolean));
 const links=index.links.get(dest?.id)||[];
 const offer=(peer,ip,incoming,r,link)=>{
  if(!peer||taken.has(peer.id)||cabled.has(peer.id))return;
  if(!peers.has(peer))peers.set(peer,{peer,ip,incoming,link,routes:[],localPorts:new Set(),remotePorts:new Set()});
  const p=peers.get(peer);
  if(r){
   if(p.ip===ip&&p.incoming===incoming)p.routes.push(r);
   if(r.ifn)(incoming?p.remotePorts:p.localPorts).add(r.ifn);
  }
 };
 for(const l of links){
  const other=l.a===dest.id?l.b:l.a;
  if(l.kind==='eth'||l.convertedHop)cabled.add(other);
 }
 for(const l of links){
  if(l.b===dest.id&&local.has(l.nextHop))offer(index.nodes.get(l.a),l.nextHop,true,null,l);
 }
 function outgoing(){
  for(const r of d.routes){
   const ip=cfgHopIP(r.gw),owners=index.owners.get(ip);
   if(r.disabled||!owners||local.has(ip))continue;
   const peer=owners[0].n;
   if(owners.some(o=>o.n!==peer)||cfgInferredGateway(peer))continue;
   const link=links.find(l=>l.nextHop===ip&&l.b===peer.id);
   offer(peer,ip,false,r,link);
  }
 }
 // Follow the firewall's direction so that enabling gateway expansion reuses
 // the same line even when the peer also has a return route.
 const firewall=['cp','fg','pa'].includes(d.vendor);
 if(firewall)outgoing();
 for(const ip of local){
  // Declining a match must not transfer the original node's inbound routes.
  if(index.owners.has(ip)&&!same.get(dest)?.some(m=>m.ip===ip))continue;
  for(const {n,r} of index.via.get(ip)||[])offer(n,ip,true,r);
 }
 if(!firewall)outgoing();
 // A user may explicitly keep two devices with the same IP. Never infer a
 // cable between them or move the old device's existing connections.
 if(!dest&&!peers.size)for(const [n] of same)offer(n,'',false);
 return [...peers.values()];
}
function cfgCablePorts(ifs,id,vendor,remap){
 const used=id?usedIfs(id):new Set();
 const reserved=new Set(ifs.flatMap(bondPorts).map(normPort));
 for(const name of used)reserved.add(normPort(remap?.get(name)||cfgPort(ifs,name,vendor)||name));
 return ifs.filter(i=>i.n&&i.wwn==null&&i.vsfLink==null&&!i.disabled&&!/停用|^lag\d+ 成員/i.test(i.vlan||'')&&
  !reserved.has(normPort(i.n))&&!hasBond(i)&&!bondVlan(i.n)&&
  !/^(?:vlan|vlanif|loopback|lo|tunnel|tun|port-channel|po|lag|ae|bond|irb|null|bvi)\d|^IP$|\.\d+$/i.test(i.n));
}
function cfgSuggestPort(ports,names,ip){
 const available=ports.filter(i=>!/^(?:mgmt|mgt|management|ha|sync)\d*\b/i.test(i.n));
 const found=available.filter(i=>names.size?names.has(i.n):ip&&cfgInterfaceIP(i)===ip);
 return names.size<=1&&found.length===1?found[0].n:'';
}
function cfgDescriptionPort(ports,name,remotePort){
 const num=remotePort.match(/^(?:ethernet|eth)\d+\/(\d+)$/i)?.[1];
 if(!num||!name)return '';
 const expected=normPort(name+'('+num+')');
 const found=ports.filter(i=>normPort(i.note)===expected);
 return found.length===1?found[0].n:'';
}
function cfgChangeWire(el){
 const {cfgWire,key,field}=el.dataset,d=cfgState.devs[+cfgWire];
 d.wireChoices??=new Map();
 const choice=d.wireChoices.get(key)||{};
 if(field==='answer'&&el.value==='yes'){
  choice.local??=el.dataset.local;
  choice.remote??=el.dataset.remote;
 }
 choice[field]=el.value;
 d.wireChoices.set(key,choice);
}
function cfgWirePlan(reviews,index,taken){
 const wires=[],reserved=new Map();
 let blocked='',html='';
 function reserve(key,port){
  if(!port)return;
  if(!reserved.has(key))reserved.set(key,new Set());
  const used=reserved.get(key);
  if(used.has(port))blocked='同一個介面不能重複接線，請重新選擇。';
  used.add(port);
 }
 for(const review of reviews){
  const {idx,d,dest,same}=review;
  for(const p of cfgWirePeers(review,index,taken)){
   const {peer,ip,link,incoming}=p;
   const key=JSON.stringify([dest?.id,peer.id,ip,link?.id,incoming]);
   const attrs=`data-cfg-wire="${idx}" data-key="${esc(key)}"`;
   const choice=d.wireChoices?.get(key)||{};
   const required=same.has(dest)&&incoming;
   const answer=choice.answer??(required?'':'no');
   const local=cfgCablePorts(review.ifs,dest?.id,d.vendor,review.remap),remote=cfgCablePorts(peer.ifs,peer.id);
   const suggestedRemote=cfgSuggestPort(remote,p.remotePorts,incoming?'':ip);
   const suggestedLocal=cfgSuggestPort(local,p.localPorts,incoming?ip:'')||cfgDescriptionPort(local,peer.name,suggestedRemote);
   const a=choice.local??suggestedLocal,b=choice.remote??suggestedRemote;
   const select=(name,field,ports,value)=>`<label class="f">${esc(name)}
    <select class="in" ${attrs} data-field="${field}">
     <option value="">未指定介面</option>${ports.map(i=>`<option value="${esc(i.n)}"${value===i.n?' selected':''}>${esc([i.n,i.ip,i.note].filter(Boolean).join(' · '))}</option>`).join('')}
    </select></label>`;
   const button=(value,txt)=>`<label><input type="radio" name="wire-${idx}-${esc(peer.id)}" ${attrs} data-field="answer" data-local="${esc(a)}" data-remote="${esc(b)}" value="${value}"${value===answer?' checked':''}>${txt}</label>`;
   html+=`<section class="cfg-match">
    <b>是否要建立實體連線？</b>
    <div class="cfg-match-row"><span>${esc(d.name)}</span><span class="cfg-wire-line${answer==='yes'?' solid':''}" aria-hidden="true"></span><span>${esc(peer.name)}</span></div>
    <div class="hint">${ip?`下一跳 ${ip} · ${esc(cfgHopLabel(p.routes))}。路由僅能推定關係，請核對實際接線。`:'兩台設備使用相同 IP，請先確認實際接線。'}</div>
    <div class="cfg-answers">${button('yes',link?'是，將虛線改為實體連線':'是，建立連線')}${button('no',link?'否，保留虛線':'否，不新增實體線')}</div>
    ${answer==='yes'?`<div class="cfg-wire-ports">${select(d.name,'local',local,a)}${select(peer.name,'remote',remote,b)}</div>
    <div class="hint">介面依路由及埠描述建議，可自行更改。未指定的端點可在匯入後補上。</div>`:''}
   </section>`;
   if(!answer)blocked='請確認是否要建立實體連線。';
   if(answer!=='yes')continue;
   if((a&&!local.some(i=>i.n===a))||(b&&!remote.some(i=>i.n===b)))blocked='介面已占用或已變更，請重新選擇。';
   reserve(d,a);reserve(peer,b);
   wires.push({...p,d,local:a,remote:b});
  }
 }
 return {wires,blocked,html};
}
function cfgApplyWire(w,n){
 const {peer,ip,incoming,routes,local,remote}=w;
 const [a,b,ai,bi]=incoming?[peer,n,remote,local]:[n,peer,local,remote];
 // The optional firewall expansion may have created the dashed link just now.
 const existing=ip&&D().links.find(l=>l.a===a.id&&l.b===b.id&&l.nextHop===ip);
 const l=w.link||existing||addLink(a.id,b.id,'eth',{unassigned:true,noMirror:true});
 l.ai=ai;l.bi=bi;
 if(ip){l.nextHop=ip;setHopCable(l,routes)}
}
