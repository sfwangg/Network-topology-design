import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apply,capture,changes,clone,inverse,validate} from './changes.mjs';
import worker,{DiagramRoom} from './worker.mjs';
import {viewProof,linkUpdate} from './links.mjs';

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

const key='a'.repeat(48),ticket='b'.repeat(48);
test('locked links require the separate credential before snapshots or updates, even after eviction',async()=>{
  const h=harness(),owner=h.connect(true),data=capture(sample());
  const proof=await viewProof('test-only',ticket);
  assert.notEqual(proof,await viewProof('test-only',key));
  owner.post({type:'publishLocked',key,ticket,proof,data});
  assert.equal(owner.last('published').locked,true);
  const guest=h.connect();
  guest.post({type:'watch',ticket});
  assert.equal(guest.last('unlock').wrong,false);
  guest.post({type:'watch',ticket,proof:key});
  assert.equal(guest.last('unlock').wrong,true);
  owner.post({type:'replace',data});
  assert.equal(guest.last('snapshot'),undefined);
  assert.equal(owner.last('published').online,0);
  h.reload();
  guest.post({type:'watch',ticket,proof});
  assert.deepEqual(guest.last('snapshot').data,data);
  assert.equal(owner.last('linkStatus').online,1);
  assert.ok(!JSON.stringify(guest.events).includes(proof));
  h.disconnect(guest);
  assert.equal(owner.last('linkStatus').online,0);
  const denied=h.connect();
  for(let i=0;i<3;i++)denied.post({type:'watch',ticket,proof:'bad'});
  assert.equal(denied.last('closed').reason,'rate');
  assert.ok(!denied.last('snapshot'));
  const invalid=harness().connect(true);
  invalid.post({type:'publishLocked',key,ticket,data});
  assert.equal(invalid.last('closed').reason,'invalid');
});
test('share deltas persist, old viewers receive snapshots, stale revisions never overwrite data',()=>{
  const h=harness(),owner=publish(h),modern=h.connect(),legacy=h.connect();
  modern.post({type:'watch',ticket,delta:true});legacy.post({type:'watch',ticket});
  const {data,rev}=modern.last('snapshot'),next=clone(data);
  next.info.name='核心交換器';
  const update=linkUpdate(data,rev,next);
  assert.equal(update.type,'delta');
  assert.equal(linkUpdate(data,rev,data),null);
  const reordered=clone(next);reordered.nodes.reverse();
  assert.equal(linkUpdate(data,rev,reordered).type,'replace');
  owner.post(update);
  assert.deepEqual(apply(data,modern.last('delta').ops),next);
  assert.deepEqual(legacy.last('snapshot').data,next);
  assert.equal(owner.last('published').online,2);
  const bytes=o=>Buffer.byteLength(JSON.stringify(o));
  assert.equal(owner.last('published').bytes,bytes(data)+bytes(update.ops));
  assert.equal(owner.last('published').rev,1);
  h.reload();
  owner.post(update);
  assert.equal(owner.last('needSnapshot').rev,1);
  modern.post({type:'resync'});
  assert.deepEqual(modern.last('snapshot').data,next);
  const admin=h.connect();admin.post({type:'manage',key});
  assert.equal(admin.last('managed').rev,1);
  assert.ok(admin.last('managed').updated);
  assert.equal(admin.last('managed').bytes,owner.last('published').bytes);
  modern.post({...update,base:1});
  assert.equal(modern.last('closed').reason,'expired');
});
test('the edit password is separate and only authorizes the verified viewing socket',async()=>{
  const h=harness(),owner=h.connect(true),data=capture(sample());
  const proof=await viewProof('view-test',ticket),editProof=await viewProof('edit-test',ticket,'edit');
  assert.notEqual(editProof,await viewProof('edit-test',ticket));
  owner.post({type:'publishEditable',key,ticket,proof,editProof,data});
  assert.equal(owner.last('published').editable,true);
  assert.equal(owner.last('published').locked,true);
  const editor=h.connect(),other=h.connect(),denied=h.connect();
  editor.post({type:'watch',ticket,proof:editProof});
  assert.equal(editor.last('snapshot'),undefined);
  for(const ws of [editor,other,denied])ws.post({type:'watch',ticket,proof,delta:true});
  assert.equal(editor.last('snapshot').editable,true);
  editor.post({type:'unlockEdit',proof});
  assert.ok(editor.last('editDenied'));
  editor.post({type:'unlockEdit',proof:editProof});
  assert.ok(editor.last('editGranted'));
  assert.ok(!JSON.stringify(editor.events).includes(editProof));
  for(let n=0;n<3;n++)denied.post({type:'unlockEdit',proof});
  assert.equal(denied.last('closed').reason,'rate');
  other.post({type:'revoke'});
  assert.equal(other.last('closed').reason,'expired');
  assert.equal(h.empty(),false);
  h.reload();
  const fresh=h.connect();
  fresh.post({type:'watch',ticket,proof});
  fresh.post({type:'replace',base:0,data});
  assert.equal(fresh.last('published'),undefined);
  const guest=h.connect();guest.post({type:'watch',ticket,proof});
  await editor.post({type:'revoke'});
  assert.equal(h.empty(),true);
  for(const ws of [guest,editor,owner])assert.equal(ws.last('closed').reason,'expired');
});

test('an edited share survives stale editor writes and automatic publisher sync',()=>{
  const h=harness(),owner=h.connect(true),data=capture(sample()),editProof='c'.repeat(48);
  owner.post({type:'publishEditable',key,ticket,editProof,data});
  const first=h.connect(),second=h.connect(),reader=h.connect();
  for(const ws of [first,second,reader])ws.post({type:'watch',ticket,delta:true});
  for(const ws of [first,second])ws.post({type:'unlockEdit',proof:editProof});
  first.post({type:'delta',base:0,ops:rename(data,'新版本')});
  assert.equal(first.last('published').rev,1);
  assert.equal(first.last('delta'),undefined);
  assert.equal(reader.last('delta').rev,1);
  assert.equal(owner.last('linkStatus').edited,true);
  second.post({type:'replace',base:0,data});
  assert.equal(second.last('editConflict').data.info.name,'新版本');
  h.reload();
  owner.post({type:'replace',data});
  assert.equal(owner.last('protected').rev,1);
  second.post({type:'replace',base:1,data});
  assert.equal(second.last('published').rev,2);
  owner.post({type:'replace',overwrite:1,data});
  assert.equal(owner.last('protected').rev,2);
  owner.post({type:'replace',overwrite:2,data});
  assert.equal(owner.last('published').edited,false);
  assert.equal(reader.last('snapshot').rev,3);
  const invalid=harness().connect(true);
  invalid.post({type:'publishEditable',ticket,key,editProof:ticket,data});
  assert.equal(invalid.last('closed').reason,'invalid');
  const readonly=harness();publish(readonly);
  const v=readonly.connect();v.post({type:'watch',ticket});
  v.post({type:'unlockEdit',proof:editProof});
  assert.equal(v.last('editGranted'),undefined);
});
function publish(h,days=7){
  const owner=h.connect(true);
  owner.post({type:'publish',key,ticket,days,data:capture(sample())});
  return owner;
}
test('published links have an absolute lifetime even across updates and eviction',async()=>{
  for(const [days,expected] of [[1,1],[3,3],[7,7],[8,7],[999,7],[null,7]]){
    const h=harness(),start=Date.now(),owner=publish(h,days);
    const {until}=owner.last('published');
    assert.ok(until>=start+expected*86400000 && until<=Date.now()+expected*86400000);
    assert.equal(h.alarmAt(),until);
    h.disconnect(owner);h.reload();
    const viewer=h.connect();viewer.post({type:'watch',ticket});
    assert.equal(viewer.last('snapshot').until,until);
    assert.ok(!JSON.stringify(viewer.events).includes(key));
    const manager=h.connect();manager.post({type:'manage',key});
    assert.equal(manager.last('managed').until,until);
    const data=capture(sample());data.info.name='revised';
    manager.post({type:'replace',data,until:until+1000});
    assert.equal(h.alarmAt(),until);
    assert.equal(viewer.last('snapshot').data.info.name,'revised');
    assert.equal(viewer.last('snapshot').until,until);
    await h.expire();
    assert.equal(viewer.last('closed').reason,'expired');
    assert.ok(h.empty());
  }
});
test('only an admitted viewer can explicitly end a share without an edit password',async()=>{
  for(const locked of [false,true]){
    const h=harness(),owner=h.connect(true),data=capture(sample()),proof='d'.repeat(48);
    owner.post({type:locked?'publishLocked':'publish',key,ticket,proof,data});
    const end={type:'revokeView',confirm:true};
    const stranger=h.connect();
    if(locked)stranger.post({type:'watch',ticket});
    await stranger.post(end);
    assert.equal(h.empty(),false);
    const unconfirmed=h.connect();
    unconfirmed.post({type:'watch',ticket,proof});
    await unconfirmed.post({type:'revokeView',confirm:false});
    assert.equal(h.empty(),false);
    const a=h.connect(),b=h.connect();
    for(const ws of [a,b])ws.post({type:'watch',ticket,proof});
    h.reload();
    await a.post(end);
    assert.ok(h.empty());
    for(const ws of [owner,a,b])assert.equal(ws.last('closed').reason,'expired');
  }
});
test('direct viewer termination checks edit password without granting edit access',async()=>{
  const h=harness(),owner=h.connect(true),data=capture(sample()),editProof='c'.repeat(48);
  owner.post({type:'publishEditable',key,ticket,editProof,data});
  const viewer=h.connect(),other=h.connect();
  for(const ws of [viewer,other])ws.post({type:'watch',ticket});
  const end={type:'revokeView',confirm:true};
  await viewer.post({...end,proof:ticket});
  assert.ok(viewer.last('revokeDenied'));
  assert.equal(h.empty(),false);
  other.post({type:'unlockEdit',proof:ticket});
  other.post(end);
  other.post(end);
  assert.equal(other.last('closed').reason,'rate');
  assert.equal(h.empty(),false);
  await viewer.post({...end,proof:editProof});
  assert.equal(viewer.last('editGranted'),undefined);
  assert.equal(owner.last('closed').reason,'expired');
  assert.ok(h.empty());
});
test('viewers cannot modify, use publisher commands or join as meeting participants, owner can revoke immediately',async()=>{
  const h=harness(),owner=publish(h);
  const viewer=h.connect();viewer.post({type:'watch',ticket});
  const data=capture(sample());data.info.name='forged';
  for(const m of [{type:'replace',data},{type:'edit'},{type:'revoke'},{type:'manage',key:ticket},
    {type:'hello',ticket,key,password:'test-only'},{type:'publish',key,ticket,data}]){
    const attacker=h.connect();attacker.post({type:'watch',ticket});attacker.post(m);
    assert.ok(attacker.last('closed'));
    assert.ok(!attacker.last('sync'));
  }
  const stranger=h.connect();stranger.post({type:'watch',ticket:key});
  assert.ok(!stranger.last('snapshot'));
  assert.notEqual(viewer.last('snapshot').data.info.name,'forged');
  await owner.post({type:'revoke'});
  assert.equal(viewer.last('closed').reason,'expired');
  assert.ok(h.empty());
  const again=h.connect();again.post({type:'watch',ticket});
  assert.equal(again.last('closed').reason,'expired');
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
