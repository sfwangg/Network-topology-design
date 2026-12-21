import {capture,validate} from './changes.mjs';

// Only the browser handles the fragment secret and the content key. The
// independent admission proof is the only view credential sent to the Worker.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const bytes=s=>encoder.encode(s);
function base64(buf){
  let s='';
  for(let i=0;i<buf.length;i+=16384)s+=String.fromCharCode(...buf.subarray(i,i+16384));
  return btoa(s);
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(password,salt,bits=256){
  const key=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',
    iterations:600000,salt:bytes(salt)},key,bits));
}
export async function viewProof(password,ticket,role='view'){
  const buf=await derive(password,'nds-'+role+'-v1:'+ticket,192);
  return Array.from(buf,n=>n.toString(16).padStart(2,'0')).join('');
}
const aes=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
async function seal(key,context,value){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(context)},key,bytes(JSON.stringify(value)));
  const packet=new Uint8Array(iv.length+cipher.byteLength);
  packet.set(iv);packet.set(new Uint8Array(cipher),iv.length);
  return base64(packet);
}
async function unseal(key,context,packet){
  const buf=decode(packet);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.subarray(0,12),additionalData:bytes(context)},key,buf.subarray(12));
  return JSON.parse(decoder.decode(plain));
}
const contentBytes=(password,secret)=>derive(password,'nds-content-v2:'+secret);
export async function viewerKey(password,secret){
  return aes(await contentBytes(password,secret));
}
// Persist only a locally encrypted envelope. The server never receives the
// envelope, even during owner reauthentication. Bind the scope to the vault.
const vaultContext=l=>'nds-owner-v2:'+l.id+':'+l.docId;
const vaultKey=async(host,l)=>aes(await derive(host,'nds-vault-v2:'+l.id));
export async function createOwner(host,password,l,random,scope){
  const secret=random(),raw=await contentBytes(password,secret);
  const owner={key:random(),ticket:random(),secret,scope};
  const vault=await seal(await vaultKey(host,l),vaultContext(l),{...owner,raw:base64(raw)});
  return {vault,owner:{...owner,content:await aes(raw)}};
}
export async function unlockOwner(host,l){
  const {raw,...owner}=await unseal(await vaultKey(host,l),vaultContext(l),l.vault);
  return {...owner,content:await aes(decode(raw))};
}
const revision=(id,rev)=>'nds-board-v2:'+id+':'+rev;
export const encryptBoard=(content,id,rev,data)=>seal(content,revision(id,rev),validate(data));
export async function decryptBoard(content,id,rev,packet){
  return validate(await unseal(content,revision(id,rev),packet));
}

// Pin the initial visible set. Revealing a previously hidden device, changing
// layers or adding an item later must never widen an existing minimal share.
export function minimalScope(view,layer){
  return {layer,nodes:view.nodes.map(n=>n.id),links:view.links.map(l=>l.id)};
}
export function shareData(d,scope,visible){
  if(scope===null)return validate(capture(d));
  const view=visible(d,scope.layer),nodeIDs=new Map(scope.nodes.map((id,i)=>[id,'n'+(i+1)]));
  const linkIDs=new Map(scope.links.map((id,i)=>[id,'l'+(i+1)]));
  const nodes=view.nodes.filter(n=>nodeIDs.has(n.id)).map(n=>{
    const id=nodeIDs.get(n.id);
    return {id,name:'設備 '+id.slice(1),type:n.type,x:n.x,y:n.y,ifs:[],routes:[],tags:[]};
  });
  const present=new Set(nodes.map(n=>n.id));
  const links=view.links.filter(l=>linkIDs.has(l.id)&&present.has(nodeIDs.get(l.a))&&present.has(nodeIDs.get(l.b)))
    .map(l=>({id:linkIDs.get(l.id),a:nodeIDs.get(l.a),b:nodeIDs.get(l.b),
      kind:['eth','dash','vpn','ha','stack','wireless'].includes(l.kind)?l.kind:'eth',
      ai:'',bi:'',label:'',route:['curve','curve2','straight'].includes(l.route)?l.route:''}));
  return validate(capture({name:'精簡拓撲',nodes,links,groups:[],zones:[],ink:[],notes:[]}));
}
