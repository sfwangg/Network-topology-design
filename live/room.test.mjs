import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apply,capture,changes,clone,inverse,validate} from './changes.mjs';
import worker,{DiagramRoom} from './worker.mjs';
import {viewerKey,encryptBoard,decryptBoard} from './protection.mjs';

const sample=()=>JSON.parse(readFileSync(new URL('../guide/hq-branch.json',import.meta.url)));
const rename=(data,name)=>changes(data,{...data,info:{...data.info,name}});

test('projection excludes browser settings, local identifiers and raw imports',()=>{
  const d=sample();
  const a=capture(d);
  assert.deepEqual(capture({...d,id:'other',hiddenTags:['HR'],ifMode:'none',raw:'private'}),a);
  assert.deepEqual(validate(a),a);
});

test('disjoint edits merge, local undo preserves remote edits, stale operations fail atomically',()=>{
  const a=capture(sample()), b=clone(a), c=clone(a);
  b.nodes[0].name='WAN';b.nodes[0].x=80;
  c.nodes[0].note='hello';
  const mine=changes(a,b),theirs=changes(a,c);
  const both=apply(apply(a,mine),theirs);
  assert.deepEqual(apply(both,inverse(mine)),c);
  assert.throws(()=>apply(both,[...rename(both,'stale'),...mine]));
  assert.equal(both.info.name,a.info.name);
  assert.throws(()=>apply(a,[['nodes',a.nodes[0].id,'__proto__',[],[{}]]]));
  assert.throws(()=>apply(a,[['nodes',a.nodes[0].id,'',[a.nodes[0]],[]]]));
  assert.throws(()=>apply(a,[['nodes',a.nodes[0].id,'name',[a.nodes[0].name],['<img>']]]));
});

test('unknown origins cannot open a socket',async()=>{
  const res=await worker.fetch(new Request('https://example.test/v1/new',{headers:{Origin:'https://example.test',Upgrade:'websocket'}}),{});
  assert.equal(res.status,403);
});

// The room uses synchronous SQLite statements and WebSocket attachments.
// Simulate eviction by recreating only the class instance.
function harness(password='test-only'){
  const env={MEETING_PASSWORD:password};
  let alarm,fail=false;
  const db=new DatabaseSync(':memory:');
  const clients=[];
  const ctx={getWebSockets:()=>clients.filter(c=>c.readyState===1),waitUntil(){},
    storage:{
      sql:{exec(sql,...args){
        if(fail&&sql.startsWith('INSERT OR REPLACE INTO session')){fail=false;throw Error('test failure');}
        const rows=db.prepare(sql).all(...args);
        return {toArray:()=>rows};
      }},
      transactionSync(cb){
        db.exec('BEGIN');
        try{const result=cb();db.exec('COMMIT');return result;}
        catch(e){db.exec('ROLLBACK');throw e;}
      },
      async setAlarm(t){alarm=t;},async deleteAlarm(){alarm=null;},
      async deleteAll(){db.exec('DROP TABLE session; DROP TABLE versions');}
    }};
  let room=new DiagramRoom(ctx,env);
  function connect(create=false){
    let state={create,time:Date.now()};
    const socket={readyState:1,events:[],serializeAttachment(v){state=v;},deserializeAttachment(){return state;},
      send(raw){this.events.push(JSON.parse(raw));},close(){this.readyState=3;},
      post(m){return room.webSocketMessage(this,JSON.stringify(m));},
      last(t){return this.events.filter(m=>m.type===t).at(-1);}};
    clients.push(socket);
    return socket;
  }
  function client(create,key,pin='123456',canPresent=true,minutes,password='test-only'){
    const socket=connect(create);
    socket.post({type:'hello',canPresent,minutes,...(create?{password}:{}),key:key.repeat(48),ticket:'f'.repeat(48),pin,name:key,...(create?{data:capture(sample())}:{})});
    return socket;
  }
  return {client,connect,disconnect(socket){socket.close();room.webSocketClose(socket,1000,'bye');},reload(){room=new DiagramRoom(ctx,env);},expire(){room.room.until=1;return room.alarm();},alarmAt:()=>alarm,
    saved:()=>db.prepare('SELECT body FROM session WHERE id=1').get()?.body,
    seed(data){room.room=data;room.save()},
    fire(due=false){if(due)room.room.due=Date.now()-1;return room.alarm();},
    failWrite(){fail=true;},empty:()=>!alarm&&!db.prepare("SELECT name FROM sqlite_master WHERE name IN ('session','versions')").get()};
}


test('only the meeting creator needs the configured password, missing configuration fails closed',()=>{
  for(const password of ['',null,'wrong']){
    const h=harness();
    assert.equal(h.client(true,'a',undefined,true,60,password).last('closed').reason,'password');
    assert.equal(h.client(false,'b').last('closed').reason,'code');
  }
  assert.equal(harness('').client(true,'a').last('closed').reason,'password');
  const h=harness(),host=h.client(true,'a');
  assert.equal(host.last('sync').role,'host');
  assert.ok(!JSON.stringify(host.events).includes('test-only'));
  assert.ok(h.client(false,'c').last('waiting'));
  h.disconnect(host);h.reload();
  assert.equal(h.client(false,'a').last('sync').role,'host');
});

const key='a'.repeat(48),ticket='b'.repeat(48),proof='d'.repeat(48),editProof='e'.repeat(48);
const content=await viewerKey('example-passphrase','c'.repeat(48));
const data=capture(sample()),packet=await encryptBoard(content,'demo',0,data);
const publishMessage={type:'publishSecure',minutes:60,key,ticket,proof,editProof,data:packet};
const watch={type:'watch',ticket,proof,secure:true};
const authorize={type:'authorizeShare',password:'test-only'};
async function publish(h,options={}){
  const owner=h.connect(true);
  await owner.post(authorize);
  assert.ok(owner.last('authorized'));
  await owner.post({...publishMessage,...options});
  return owner;
}
async function join(h,edit=false){
  const peer=h.connect();
  await peer.post(watch);
  assert.ok(peer.last('snapshot'));
  if(edit){
    await peer.post({type:'unlockEdit',proof:editProof});
    assert.ok(peer.last('editGranted'));
  }
  return peer;
}
test('only a verified host can create a sealed share and plaintext always fails closed',async()=>{
  for(const password of ['',null,'wrong']){
    const h=harness(),socket=h.connect(true);
    await socket.post({...authorize,password});
    assert.equal(socket.last('closed').reason,'password');
    assert.equal(h.saved(),undefined);
  }
  const missing=harness('').connect(true);await missing.post(authorize);
  assert.equal(missing.last('closed').reason,'password');
  for(const type of ['publish','publishLocked','publishEditable','publishSecure']){
    const h=harness(),s=h.connect(true);
    await s.post({...publishMessage,type});
    assert.equal(s.last('closed').reason,'invalid');
    assert.equal(h.saved(),undefined);
  }
  for(const invalid of [{data},{data:'not encrypted'},{data:'x'.repeat(700000)},{minutes:0},{minutes:10081},{proof:null},{ticket:key},{editProof:proof}]){
    const h=harness(),s=await publish(h,invalid);
    assert.equal(s.last('closed').reason,'invalid');assert.equal(h.saved(),undefined);
  }
});
test('Worker persists ciphertext and separate credential verifiers, never the board or bearer credentials',async()=>{
  const h=harness(),owner=await publish(h);
  assert.ok(owner.last('published').secure);
  const stored=h.saved();
  for(const s of [key,ticket,proof,editProof,'test-only',data.info.name])assert.ok(!stored.includes(s));
  h.reload();
  const s=h.connect();
  await s.post({...watch,proof:undefined});assert.equal(s.last('unlock').wrong,false);
  await s.post({...watch,proof:editProof});assert.equal(s.last('unlock').wrong,true);
  assert.ok(!s.last('snapshot'));
  await s.post(watch);
  assert.deepEqual(await decryptBoard(content,'demo',0,s.last('snapshot').data),data);
  assert.ok(!JSON.stringify(s.events).includes(key));
  assert.ok(!s.last('snapshot').access);
  const stats=owner.last('linkStatus');
  assert.equal(stats.online,1);assert.equal(stats.access.views,1);assert.equal(stats.access.denied,1);
  assert.ok(stats.access.lastDenied&&stats.access.lastView);
  h.disconnect(s);assert.equal(owner.last('linkStatus').online,0);
  const wrong=h.connect();await wrong.post({type:'manage',key:ticket});
  assert.ok(!wrong.last('managed'));
  const manager=h.connect();await manager.post({type:'manage',key});
  assert.equal(manager.last('managed').access.views,1);
  const bad=h.connect();await bad.post({...watch,secure:false});
  assert.ok(!bad.last('snapshot'));
});
test('failed admission and edit attempts are bounded across connections and evictions',async()=>{
  const h=harness(),owner=await publish(h);
  const viewer=await join(h);
  for(let i=0;i<3;i++)await viewer.post({type:'unlockEdit',proof});
  assert.equal(viewer.last('closed').reason,'rate');
  for(let n=0;n<4;n++){
    const s=h.connect();
    for(let i=0;i<3;i++)await s.post({...watch,proof:key});
    assert.equal(s.last('closed').reason,'rate');assert.ok(!s.last('snapshot'));
  }
  h.reload();
  const denied=h.connect();await denied.post(watch);assert.equal(denied.last('closed').reason,'rate');
  await owner.post({type:'revoke'});assert.ok(h.empty());
});
test('viewers and editors cannot terminate. Owners can revoke immediately even after reconnect',async()=>{
  for(const editable of [false,true]){
    const h=harness(),owner=await publish(h,{editProof:editable?editProof:null});
    for(const m of [{type:'revoke'},{type:'revokeView',confirm:true,proof:editProof},{type:'manage',key:ticket},
      {type:'hello',key,ticket},publishMessage,{type:'delta',base:0,ops:[]}]){
      const peer=await join(h,editable);
      await peer.post(m);assert.ok(peer.last('closed'));assert.ok(!peer.last('sync'));
      assert.equal(h.empty(),false);
    }
    const viewer=await join(h);await viewer.post({type:'replace',data:packet.slice(0,100),base:0});
    assert.equal(viewer.last('closed').reason,'forbidden');
    if(!editable){
      const readonly=await join(h);await readonly.post({type:'unlockEdit',proof:editProof});
      assert.ok(!readonly.last('editGranted'));
    }
    const peer=await join(h);
    h.disconnect(owner);h.reload();const manager=h.connect();await manager.post({type:'manage',key});
    await manager.post({type:'revoke'});
    assert.equal(peer.last('closed').reason,'expired');assert.ok(h.empty());
  }
});
test('encrypted updates enforce revision, edit conflicts, overwrite consent and reject plaintext',async()=>{
  const h=harness(),owner=await publish(h),reader=await join(h),first=await join(h,true),second=await join(h,true);
  const next=clone(data);next.info.name='核心交換器';
  const edit={type:'replace',base:0,data:await encryptBoard(content,'demo',1,next)};
  await first.post(edit);
  assert.equal(first.last('published').rev,1);
  assert.equal(reader.last('snapshot').rev,1);
  assert.deepEqual(await decryptBoard(content,'demo',1,reader.last('snapshot').data),next);
  assert.equal(owner.last('linkStatus').edited,true);
  assert.equal(owner.last('linkStatus').online,3);
  assert.equal(owner.last('linkStatus').bytes,Buffer.byteLength(JSON.stringify(packet))+Buffer.byteLength(JSON.stringify(edit.data)));
  await second.post(edit);assert.equal(second.last('editConflict').data,edit.data);
  h.reload();await owner.post(edit);assert.equal(owner.last('protected').rev,1);
  const fresh={...edit,base:1,data:await encryptBoard(content,'demo',2,data)};
  await owner.post({...fresh,overwrite:0});assert.equal(owner.last('protected').rev,1);
  await owner.post({...fresh,overwrite:1});assert.equal(owner.last('published').rev,2);
  assert.equal(owner.last('published').edited,false);
  await owner.post(fresh);assert.equal(owner.last('needSnapshot').rev,2);
  await reader.post({type:'resync'});assert.equal(reader.last('snapshot').data,fresh.data);
  await first.post({type:'replace',base:2,data});assert.equal(first.last('closed').reason,'invalid');
  assert.equal(JSON.parse(h.saved()).rev,2);
});
test('share deadlines are absolute, including short sessions and storage reload',async()=>{
  for(const minutes of [30,60,240,1440,4320,10080]){
    const h=harness(),start=Date.now(),owner=await publish(h,{minutes}),until=owner.last('published').until;
    assert.ok(until>=start+minutes*60000&&until<=Date.now()+minutes*60000);
    h.reload();const viewer=await join(h);
    assert.equal(viewer.last('snapshot').until,until);
    await owner.post({type:'replace',base:0,data:await encryptBoard(content,'demo',1,data),until:until+9999});
    assert.equal(h.alarmAt(),until);
    await h.expire();assert.ok(h.empty());assert.ok(viewer.last('closed'));
  }
});
test('legacy shares retain their old read lock and owner revocation, without accepting plaintext changes',async()=>{
  for(const locked of [true,false]){
    const h=harness();
    h.seed({shared:true,until:Date.now()+60000,data,rev:1,key,ticket,proof:locked?proof:null,editProof});
    const reader=h.connect();await reader.post({type:'watch',ticket});
    if(locked){assert.ok(!reader.last('snapshot'));await reader.post(watch)}
    assert.deepEqual(reader.last('snapshot').data,data);assert.equal(reader.last('snapshot').editable,false);
    await reader.post({type:'revokeView',confirm:true});assert.equal(reader.last('closed').reason,'forbidden');
    const manager=h.connect();await manager.post({type:'manage',key});await manager.post({type:'replace',data});
    assert.equal(manager.last('closed').reason,'forbidden');
    const other=h.connect();await other.post({type:'manage',key});await other.post({type:'revoke'});
    assert.ok(h.empty());
  }
});

test('room expiry is capped at two hours, including legacy requests',()=>{
  for(const [minutes,expected] of [[30,30],[60,60],[120,120],[240,120],[121,120],[undefined,60],[-1,60]]){
    const h=harness(),start=Date.now();
    const owner=h.client(true,'a',undefined,true,minutes);
    const {until}=owner.last('sync');
    assert.ok(until>=start+expected*60000 && until<=Date.now()+expected*60000);
    assert.equal(h.alarmAt(),until);
  }
});

test('admission, ACL, reconnect, conflicting writes, revocation and end',async()=>{
  const h=harness(), owner=h.client(true,'a');
  assert.equal(h.client(false,'c','999999').last('closed').reason,'code');
  const guest=h.client(false,'b');
  assert(!guest.last('sync'));
  const uid=owner.last('members').users.find(u=>u.role==='pending').id;
  const assign=role=>owner.post({type:'access',role,id:uid});
  assign('view');
  const edit={type:'edit',tx:'test',ops:rename(guest.last('sync').data,'new')};
  guest.post(edit);guest.post({type:'end'});guest.post({type:'access',role:'edit',id:uid});
  assert(!owner.last('edit'));assert(!owner.last('closed'));
  assign('edit');guest.post(edit);
  assert.equal(owner.last('edit').rev,1);
  owner.post({...edit,tx:'other'});assert.equal(owner.last('sync').reason,'conflict');
  guest.close();h.reload();
  const reconnect=h.client(false,'b');
  assert.equal(reconnect.last('sync').role,'edit');
  assert.equal(reconnect.last('sync').data.info.name,'new');
  assign('remove');assert.equal(reconnect.last('closed').reason,'removed');
  assert(!h.client(false,'b').last('sync'));
  await owner.post({type:'end'});assert(h.empty());
});
test('laser strokes are ephemeral, the presenter is the host, and viewers only receive',()=>{
  const h=harness(), owner=h.client(true,'a'), editor=h.client(false,'b'), viewer=h.client(false,'c'), waiting=h.client(false,'d');
  const allow=(name,role)=>owner.post({type:'access',role,id:owner.last('members').users.find(p=>p.name===name).id});
  allow('b','edit');allow('c','view');
  const camera=[0,-50,800,600],cursor=[33,10,1],trail=[[30,3],[32,9]],frame={type:'presence',camera,cursor,trail,by:'fake'};
  viewer.post(frame);
  assert(!owner.last('presence'));
  editor.post(frame);
  assert.deepEqual(owner.last('presence'),{type:'presence',by:editor.last('sync').id,cursor,trail});
  assert(!waiting.last('presence'));
  owner.post(frame);
  assert.deepEqual(viewer.last('presence'),{...frame,by:owner.last('sync').id});
  assert(!waiting.last('presence'));
  assert(!editor.last('edit'));
  viewer.close();h.reload();
  const resumed=h.client(false,'c');
  assert.equal(resumed.last('sync').rev,0);
  assert(!resumed.last('presence'));
  assert(!('camera' in resumed.last('sync').data));
});
test('ordinary pointer traffic is ignored even from older editors',()=>{
  const {owner,viewer}=meeting();
  for(const cursor of [[33,10,0],null,[],[1,2,2]])owner.post({type:'presence',cursor,trail:[[3,4]]});
  assert(!viewer.last('presence'));
  const camera=[1,2,400,300];
  owner.post({type:'presence',cursor:[1,2,0],camera});
  assert.deepEqual(viewer.last('presence'),{type:'presence',by:owner.last('sync').id,camera});
});

test('rejects malformed laser samples and non-positive camera sizes',()=>{
  const h=harness(), owner=h.client(true,'a'),guest=h.client(false,'b');
  owner.post({type:'access',role:'view',id:owner.last('members').users.find(p=>p.name==='b').id});
  owner.post({type:'presence',cursor:['foo',2,1],camera:[0,5,-1,0]});
  assert(!guest.last('presence'));
  owner.post({type:'presence',cursor:null,camera:null});
  assert.equal(guest.last('presence').camera,null);
  for(const trail of [['bad'],[[2,3,4]],[[0,3e8]],Array(6).fill([1,2])]){
    owner.post({type:'presence',cursor:[5,6,1],trail});
    assert.deepEqual(guest.last('presence').cursor,[5,6,1]);
    assert(!('trail' in guest.last('presence')));
  }
});

test('a reconnect after a lost acknowledgement does not apply a transaction twice',()=>{
  const h=harness(), owner=h.client(true,'a'), guest=h.client(false,'b');
  const id=owner.last('members').users.find(p=>p.name==='b').id;
  owner.post({type:'access',id,role:'edit'});
  const edit={type:'edit',tx:'one',ops:rename(guest.last('sync').data,'New name')};
  guest.post(edit);guest.close();h.reload();
  const resume=h.client(false,'b');
  assert.equal(resume.last('sync').last,'one');
  resume.post(edit);
  assert.equal(resume.last('sync').rev,1);
  assert.equal(owner.events.filter(m=>m.type==='edit').length,1);
  resume.post({...edit,tx:'two',mode:'undo',ops:inverse(edit.ops)});
  assert.equal(owner.last('edit').mode,'undo');
  assert.equal(owner.last('edit').rev,2);
});
function meeting(){
  const h=harness(),owner=h.client(true,'a'),editor=h.client(false,'b'),viewer=h.client(false,'c');
  const user=name=>owner.last('members').users.find(p=>p.name===name);
  const grant=(name,role)=>owner.post({type:'access',role,id:user(name).id});
  const present=name=>owner.post({type:'presenter',id:name?user(name).id:null});
  grant('b','edit');grant('c','view');
  return {h,owner,editor,viewer,user,grant,present};
}

test('only a host can delegate and only the presenter can move the camera',()=>{
  const {h,owner,editor,viewer,user,present}=meeting();
  const waiting=h.client(false,'d');
  h.client(false,'e','123456',false);
  owner.post({type:'access',role:'edit',id:user('e').id});
  for(const name of ['c','d','e'])present(name);
  editor.post({type:'presenter',id:user('b').id});
  assert(user('a').presenting);
  present('b');
  assert(user('b').presenting && !user('a').presenting);
  assert.equal(user('b').role,'edit');
  const camera=[50,100,600,400];
  owner.post({type:'presence',camera});
  assert(!viewer.last('presence'));
  editor.post({type:'presence',camera});
  assert.deepEqual(viewer.last('presence').camera,camera);
  assert(!waiting.last('presence'));
  editor.post({type:'access',role:'remove',id:user('c').id});
  editor.post({type:'end'});
  assert(!viewer.last('closed'));
  h.reload();
  viewer.post({type:'presenter',id:null});
  editor.post({type:'presence',camera:[0,0,60,40]});
  assert.equal(viewer.last('presence').camera[2],60);
  editor.post({type:'presenter',id:null});
  assert(user('a').presenting);
  present('b');present(null);
  assert(user('a').presenting);
});

test('leaving, disconnecting, demotion and removal return presentation to host',()=>{
  for(const event of ['leave','disconnect','view','remove']){
    const {h,editor,user,grant,present}=meeting();
    present('b');assert(user('b').presenting);
    if(event==='leave')editor.post({type:'leave'});
    else if(event==='disconnect')h.disconnect(editor);
    else grant('b',event);
    assert(user('a').presenting,event);
  }
});

test('editing signals only carry real device IDs and never change the diagram',()=>{
  const {h,owner,editor,viewer}=meeting(),waiting=h.client(false,'d');
  const id=editor.last('sync').data.nodes[0].id;
  viewer.post({type:'presence',editing:id});
  editor.post({type:'presence',editing:'not-an-id'});
  assert(!owner.last('presence'));
  editor.post({type:'presence',editing:id,field:'private',by:'fake'});
  assert.deepEqual(viewer.last('presence'),{type:'presence',by:editor.last('sync').id,editing:id});
  assert(!waiting.last('presence'));
  editor.post({type:'presence',editing:null});
  assert.equal(viewer.last('presence').editing,null);
  h.disconnect(viewer);h.reload();
  assert.equal(h.client(false,'c').last('sync').rev,0);
});

function versions(ws,action='list',opts={}){
  const request=crypto.randomUUID();
  ws.post({type:'versions',request,action,...opts});
  const reply=ws.last('versions');
  return reply?.request===request?reply:null;
}
function changeName(ws,data,name,generation=0){
  ws.post({type:'edit',tx:crypto.randomUUID(),generation,ops:rename(data,name)});
}

test('only the host can list, preview, save and restore versions',()=>{
  const {h,owner,editor,viewer}=meeting(),pending=h.client(false,'d');
  const start=versions(owner).rows[0];
  assert.equal(start.kind,'start');
  assert.equal(start.nodes,owner.last('sync').data.nodes.length);
  assert.equal(start.editor,'a');
  assert(!('body' in start));
  for(const p of [pending,viewer,editor])for(const action of ['list','preview','save','restore']){
    assert.equal(versions(p,action,{id:start.id,title:'blocked',rev:0}),null);
  }
  assert.equal(versions(owner).rows.length,1);
  assert.equal(versions(owner,'save',{title:'  ',rev:0}).error,'title');
  assert.equal(versions(owner,'save',{title:'a'.repeat(61),rev:0}).error,'title');
  assert.equal(versions(owner,'restore',{id:start.id,rev:0}).error,'same');
  assert.equal(versions(owner,'restore',{id:900,rev:0}).error,'missing');
  assert.equal(versions(owner,'save',{title:'x',rev:4}).error,'stale');
  assert.equal(versions(owner,'preview',{id:start.id}).data.info.name,owner.last('sync').data.info.name);
  assert(!pending.last('sync'));
});

test('restoring preserves the last committed board, ACL and presenter, blocks stale writes and survives eviction',()=>{
  const {h,owner,editor,viewer,present,user}=meeting(),pending=h.client(false,'d');
  const data=owner.last('sync').data,initial=versions(owner).rows[0];
  present('b');
  const next=clone(data);
  next.info.name='after';next.nodes[0].name='new device';next.nodes[0].rackUnit='U4';
  next.info.summary='discussion note';next.pins.push({id:'p999',status:'open',num:999,text:'review'});
  editor.post({type:'edit',ops:changes(data,next),tx:'first'});
  const saved=versions(owner,'save',{title:'  v1 <test>  ',rev:1}).rows[0];
  assert.equal(saved.editor,'b');assert.equal(saved.title,'v1 <test>');
  h.reload();
  assert.deepEqual(versions(owner,'preview',{id:saved.id}).data,next);
  changeName(editor,next,'latest');
  assert.equal(versions(owner,'restore',{id:initial.id,rev:1}).error,'stale');
  assert.equal(versions(owner).rows.length,2);
  h.failWrite();
  assert.equal(versions(owner,'restore',{id:initial.id,rev:2}).error,'storage');
  assert.equal(versions(owner).rows.length,2);
  assert.equal(versions(owner,'preview',{id:saved.id}).rev,2);
  versions(owner,'restore',{id:initial.id,rev:2});
  for(const client of [owner,editor,viewer]){
    const sync=client.last('sync');
    assert.equal(sync.reason,'restored');assert.equal(sync.rev,3);assert.equal(sync.generation,1);
    assert.deepEqual(sync.data,data);
  }
  assert(!pending.last('sync'));assert(user('b').presenting);
  assert.equal(editor.last('sync').role,'edit');assert.equal(viewer.last('sync').role,'view');
  changeName(editor,data,'stale edit');
  assert.equal(editor.last('sync').rev,3);assert.equal(owner.last('edit').rev,2);
  h.reload();
  const backup=versions(owner).rows[0];
  assert.equal(backup.kind,'backup');assert.equal(backup.editor,'b');
  const latest=versions(owner,'preview',{id:backup.id}).data;
  assert.deepEqual(latest,{...next,info:{...next.info,name:'latest'}});
  versions(owner,'restore',{id:backup.id,rev:3});
  assert.deepEqual(viewer.last('sync').data,latest);
  changeName(editor,latest,'ok',2);
  assert.equal(owner.last('edit').rev,5);
});

test('scheduled and edit-count snapshots only capture changes and expire with the meeting',async()=>{
  const {h,owner,editor}=meeting();
  let data=owner.last('sync').data;
  assert.equal(h.alarmAt(),owner.last('sync').until);
  const now=Date.now();
  changeName(editor,data,'one');data=apply(data,editor.last('edit').ops);
  assert(h.alarmAt()>=now+300000&&h.alarmAt()<=Date.now()+300000);
  h.reload();await h.fire();
  assert.equal(versions(owner).rows.length,1);
  await h.fire(true);
  assert.equal(versions(owner).rows[0].rev,1);
  assert.equal(h.alarmAt(),owner.last('sync').until);
  for(let i=0;i<20;i++){changeName(editor,data,'step'+i);data=apply(data,editor.last('edit').ops);}
  assert.deepEqual(versions(owner).rows.map(v=>v.rev),[21,1,0]);
  await h.fire();
  assert.equal(versions(owner).rows.length,3);
  for(let i=0;i<22;i++)versions(owner,'save',{title:'named'+i,rev:21});
  const rows=versions(owner).rows;
  assert.equal(rows.filter(r=>r.kind==='manual').length,20);
  assert.equal(rows.at(-1).kind,'start');assert.equal(rows[0].title,'named21');
  await h.expire();assert(h.empty());
});

test('expiration clears state and closes the session',async()=>{
  const h=harness(), owner=h.client(true,'a');
  await h.expire();assert(h.empty());assert.equal(owner.last('closed').reason,'expired');
});
