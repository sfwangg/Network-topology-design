import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apply,capture,changes,clone,inverse,validate} from './changes.mjs';
import worker,{DiagramRoom} from './worker.mjs';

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
function harness(){
  let body,alarm;
  const clients=[];
  const ctx={getWebSockets:()=>clients.filter(c=>c.readyState===1),waitUntil(){},
    storage:{
      sql:{exec(sql,arg){
        if(sql.startsWith('INSERT'))body=arg;
        return {toArray:()=>body?[{body}]:[]};
      }},
      async setAlarm(t){alarm=t;}, async deleteAlarm(){alarm=null;},async deleteAll(){body=null;}
    }};
  let room=new DiagramRoom(ctx);
  function client(create,key,pin='123456',canPresent=true){
    let state={create,time:Date.now()};
    const socket={readyState:1,events:[],serializeAttachment(v){state=v;},deserializeAttachment(){return state;},
      send(raw){this.events.push(JSON.parse(raw));},close(){this.readyState=3;},
      post(m){return room.webSocketMessage(this,JSON.stringify(m));},
      last(t){return this.events.filter(m=>m.type===t).at(-1);}};
    clients.push(socket);
    socket.post({type:'hello',canPresent,key:key.repeat(48),ticket:'f'.repeat(48),pin,name:key,...(create?{data:capture(sample())}:{})});
    return socket;
  }
  return {client,disconnect(socket){socket.close();room.webSocketClose(socket,1000,'bye');},reload(){room=new DiagramRoom(ctx);},expire(){room.room.until=1;return room.alarm();},empty:()=>!body&&!alarm};
}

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

test('expiration clears state and closes the session',async()=>{
  const h=harness(), owner=h.client(true,'a');
  await h.expire();assert(h.empty());assert.equal(owner.last('closed').reason,'expired');
});
