import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLinks} from './links.mjs';
import {capture} from './changes.mjs';
import {createOwner,decryptBoard,encryptBoard,minimalScope,shareData,unlockOwner,viewerKey,viewProof} from './protection.mjs';
const sample=()=>JSON.parse(readFileSync(new URL('../guide/hq-branch.json',import.meta.url)));
const random=()=>crypto.randomUUID().replaceAll('-','')+'a'.repeat(16);
const host='test-host-only',password='test-link-only';

function browser(t,storage,Socket){
  const stub={addEventListener(){}};
  for(const [key,value] of Object.entries({window:stub,document:stub,location:{origin:'https://test',pathname:'/'},localStorage:storage,WebSocket:Socket})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]});
  }
  t.mock.timers.enable({apis:['setTimeout']});
}

test('creation waits for secure server and host approval. Only a sealed snapshot leaves the browser',async t=>{
  const sockets=[],handlers={},storage=new Map(),d=sample();
  const editPassword='independent-edit';
  class Socket{
    constructor(){sockets.push(this);this.frames=[]}
    send(raw){this.frames.push(JSON.parse(raw))}
    close(){this.closed=true}
    receive(type,extra){return this.onmessage({data:JSON.stringify({type,...extra})})}
  }
  browser(t,{setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},Socket);
  const dialog={open:true,addEventListener(type,fn){handlers[type]=fn}};
  const fields={'#linkHost':host,'#linkPassword':host,'#linkEditPassword':editPassword,
    '#linkDays':'60','#linkInterval':'30','[name=shareScope]:checked':'full'};
  const ui={dialog,doc:()=>d,esc:String,modeTabs:()=>'',persist(){},toast:assert.fail,
    $:id=>({value:fields[id],focus(){}})};
  createLinks(ui,{random,endpoint:'ws://test/',frame(){},errors:{password:'failed'}});
  const publish=()=>handlers.click({target:{closest:()=>({dataset:{link:'create'}})}});
  await publish();assert.equal(sockets.length,0);
  fields['#linkPassword']=password;fields['#linkEditPassword']=password;
  await publish();assert.equal(sockets.length,0);
  fields['#linkEditPassword']=editPassword;
  await publish();const old=sockets.at(-1);
  await old.receive('created',{id:'old'});assert.ok(old.closed);assert.deepEqual(old.frames,[]);
  await publish();const rejected=sockets.at(-1);
  await rejected.receive('created',{id:'rejected',secure:true});
  await rejected.receive('closed',{reason:'password'});
  assert.deepEqual(rejected.frames,[{type:'authorizeShare',password:host}]);assert.equal(storage.size,0);
  await publish();const verified=sockets.at(-1);
  await verified.receive('created',{id:'accepted',secure:true});
  assert.deepEqual(verified.frames,[{type:'authorizeShare',password:host}]);
  await verified.receive('authorized');
  const m=verified.frames.at(-1);
  assert.equal(m.type,'publishSecure');assert.equal(typeof m.data,'string');
  assert.ok(m.editProof&&m.proof&&m.editProof!==m.proof);
  for(const text of [d.name,host,password,editPassword])assert.ok(!JSON.stringify(m).includes(text));
  assert.equal(storage.size,0);
  await verified.receive('closed',{reason:'password'});assert.equal(storage.size,0);
});

test('share keys, admission, and local recovery remain separate. Changed packet, context or password fails closed',async()=>{
  const l={id:'share-one',docId:'doc-one'};
  const {owner,vault}=await createOwner(host,password,l,random,null);
  l.vault=vault;
  for(const s of [owner.ticket,owner.key,owner.secret,host,password])assert.ok(!JSON.stringify(l).includes(s));
  const recovered=await unlockOwner(host,l),board=capture(sample());
  const packet=await encryptBoard(owner.content,l.id,0,board);
  assert.notEqual(packet,await encryptBoard(owner.content,l.id,0,board));
  assert.deepEqual(await decryptBoard(recovered.content,l.id,0,packet),board);
  const view=await viewerKey(password,owner.secret);
  assert.deepEqual(await decryptBoard(view,l.id,0,packet),board);
  await assert.rejects(unlockOwner('incorrect',l));
  await assert.rejects(unlockOwner(host,{...l,docId:'doc-two'}));
  await assert.rejects(decryptBoard(view,l.id,1,packet));
  await assert.rejects(decryptBoard(view,'share-two',0,packet));
  await assert.rejects(decryptBoard(view,l.id,0,(packet[0]==='A'?'B':'A')+packet.slice(1)));
  await assert.rejects(decryptBoard(await viewerKey('incorrect',owner.secret),l.id,0,packet));
  await assert.rejects(decryptBoard(await viewerKey(password,random()),l.id,0,packet));
  const proof=await viewProof(password,owner.ticket);
  assert.notEqual(proof,await viewProof(password,owner.ticket,'edit'));
  assert.notEqual(proof,await viewProof(password,random()));
});
test('minimal projection is an allowlist and cannot expand when new or hidden objects appear',()=>{
  const d=sample(),nodes=d.nodes.slice(0,2);
  const secret='private-record';
  Object.assign(nodes[0],{name:secret,note:secret,san:{name:secret},tags:[secret],sn:secret,ifs:[{ip:secret}],routes:[{gw:secret}]});
  const line={id:secret,a:nodes[0].id,b:nodes[1].id,kind:'eth',label:secret,note:secret,ai:secret,bi:secret};
  d.links=[line];d.fileInfo={notes:secret};d.disc={people:secret};d.name=secret;
  const prev=JSON.stringify(d),scope=minimalScope({nodes,links:[line]},'network');
  const view=(doc,layer)=>{assert.equal(layer,'network');return doc};
  const projected=shareData(d,scope,view);
  assert.ok(!JSON.stringify(projected).includes(secret));
  assert.deepEqual(projected.nodes.map(n=>n.name),['設備 1','設備 2']);
  assert.equal(projected.links.length,1);assert.equal(JSON.stringify(d),prev);
  assert.deepEqual(shareData(d,null),capture(d));
  d.links.push({...line,id:'new'});
  assert.deepEqual(shareData(d,scope,view),projected);
  d.nodes.shift();
  assert.equal(shareData(d,scope,view).links.length,0);
  assert.equal(shareData(d,scope,view).nodes.length,1);
});
test('only unlocked encrypted links sync. Manual, paused, timed, pending, and revision retry stay separate',async t=>{
  const sockets=new Map(),handlers={},d=sample();d.id='drawing';
  const storage=Object.create({
    setItem(k,v){this[k]=v},getItem(k){return this[k]??null},removeItem(k){delete this[k]}
  });
  const read=id=>JSON.parse(storage['nds:publish:'+id]);
  const owners={};
  for(const [id,interval] of [['auto',30],['manual',-1],['minimal',30]]){
    const l={id,interval,docId:d.id,until:Date.now()+86400000,secure:true,minimal:id==='minimal',rev:0,name:d.name};
    const {vault,owner}=await createOwner(host,password,l,random,l.minimal?minimalScope(d,'all'):null);
    owners[id]=owner;storage.setItem('nds:publish:'+id,JSON.stringify({...l,vault}));
  }
  storage.setItem('nds:publish:legacy',JSON.stringify({id:'legacy',key:'old',docId:d.id,until:Date.now()+60000}));
  class Socket{
    constructor(url){this.readyState=1;this.frames=[];sockets.set(url.split('/').pop(),this)}
    send(raw){this.frames.push(JSON.parse(raw))}
    receive(type,rev){this.onmessage({data:JSON.stringify({type,rev,secure:true,online:0,locked:true})})}
    close(){assert.fail('unexpected socket timeout')}
    async next(count){
      for(let i=0;i<100&&this.frames.length<count;i++)await new Promise(resolve=>setImmediate(resolve));
      assert.equal(this.frames.length,count);return this.frames.at(-1);
    }
  }
  browser(t,storage,Socket);
  const dialog={open:true,querySelectorAll:()=>[],addEventListener(type,fn){handlers[type]=fn}};
  let panel;
  const form={};
  const links=createLinks({dialog,doc:()=>d,visible:d=>d,$:selector=>form[selector],toast:assert.fail,esc:String,modeTabs:()=>''},
    {endpoint:'ws://test/',frame:(_,html)=>{panel=html}});
  links.panel('test');
  assert.match(panel,/完整圖面/);assert.match(panel,/解鎖管理/);
  assert.doesNotMatch(panel,/#view=/);
  assert.match(panel,/value="full" checked/);assert.match(panel,/value="60" selected/);
  Object.assign(form,{'#linkDays':{value:'30'},'#linkInterval':{value:'-1'},'[name=shareScope]:checked':{value:'minimal'}});
  links.panel('主持人密碼不正確');
  assert.match(panel,/value="minimal" checked/);assert.match(panel,/id="linkEditPassword"[^>]+disabled/);
  assert.match(panel,/value="30" selected>30 分鐘/);assert.match(panel,/value="-1" selected/);
  for(const key of Object.keys(form))delete form[key];
  const edit=name=>{d.name=name;links.sync(d)};
  const click=(id,link)=>{
    const row={isConnected:true,dataset:{id},querySelector:()=>({value:host})};
    return handlers.click({target:{closest:()=>({dataset:{link},closest:()=>row})}});
  };
  edit('private A');
  assert.equal(sockets.size,0);assert.equal(read('manual').pending,true);
  for(const id of Object.keys(owners)){
    await click(id,'unlockOwner');
    const ws=sockets.get(id);ws.onopen();assert.equal(ws.frames[0].key,owners[id].key);
    ws.receive('managed',0);
  }
  assert.equal(sockets.has('legacy'),false);
  const auto=sockets.get('auto'),manual=sockets.get('manual'),minimal=sockets.get('minimal');
  edit('private B');t.mock.timers.tick(29999);
  assert.equal(auto.frames.length,1);t.mock.timers.tick(1);
  const sent=await auto.next(2);
  assert.equal(sent.type,'replace');assert.ok(!JSON.stringify(sent).includes('private B'));
  assert.equal((await decryptBoard(owners.auto.content,'auto',1,sent.data)).info.name,'private B');
  const safe=await minimal.next(2);
  assert.equal((await decryptBoard(owners.minimal.content,'minimal',1,safe.data)).info.name,'精簡拓撲');
  minimal.receive('published',1);auto.receive('published',1);
  assert.equal(manual.frames.length,1);
  await click('manual','now');await manual.next(2);manual.receive('published',1);
  assert.equal(read('manual').pending,false);
  edit('private C');await click('auto','pause');
  t.mock.timers.tick(30000);
  assert.equal(auto.frames.length,2);assert.equal(manual.frames.length,2);assert.equal(minimal.frames.length,2);
  await click('auto','now');await auto.next(3);auto.receive('needSnapshot',2);
  const retry=await auto.next(4);
  assert.equal((await decryptBoard(owners.auto.content,'auto',3,retry.data)).info.name,'private C');
  auto.receive('published',3);assert.equal(read('auto').pending,false);assert.equal(read('auto').paused,true);
  for(const owner of Object.values(owners)){
    for(const s of [owner.key,owner.secret,host,password])assert.ok(!JSON.stringify(storage).includes(s));
  }
});
