import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLinks} from './links.mjs';

test('each read-only link has its own timer, pending state and manual override',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const sockets=new Map(),handlers={};
  const d=JSON.parse(readFileSync(new URL('../guide/hq-branch.json',import.meta.url)));
  d.id='drawing';
  const storage=Object.create({
    setItem(k,v){this[k]=v},getItem(k){return this[k]??null},removeItem(k){delete this[k]}
  });
  const read=id=>JSON.parse(storage['nds:publish:'+id]);
  for(const [id,interval] of Object.entries({fast:0,short:5,slow:30,manual:-1})){
    storage.setItem('nds:publish:'+id,JSON.stringify({id,interval,key:'owner',docId:d.id,until:Date.now()+86400000}));
  }
  class Socket{
    constructor(url){this.readyState=1;this.frames=[];sockets.set(url.split('/').pop(),this)}
    send(raw){this.frames.push(JSON.parse(raw))}
    receive(type,rev){this.onmessage({data:JSON.stringify({type,rev,delta:true,online:0})})}
    close(){assert.fail('unexpected socket timeout')}
  }
  const stub={addEventListener(){}};
  for(const [key,value] of Object.entries({window:stub,document:stub,localStorage:storage,WebSocket:Socket})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]});
  }
  const dialog={open:false,querySelectorAll:()=>[],addEventListener(type,fn){handlers[type]=fn}};
  const links=createLinks({dialog,doc:()=>d,$:()=>null,toast:assert.fail},{endpoint:'ws://test/'});
  const edit=name=>{d.name=name;links.sync(d)};
  const click=(id,link)=>handlers.click({target:{closest:()=>({dataset:{link},closest:()=>({dataset:{id}})})}});
  function connect(id,name){
    const ws=sockets.get(id);
    ws.onopen();
    assert.equal(ws.frames[0].type,'manage');
    ws.receive('managed',0);
    assert.equal(ws.frames[1].data.info.name,name);
    ws.receive('published',1);
    return ws;
  }
  edit('A');
  assert.deepEqual([...sockets.keys()],['fast']);
  const fast=connect('fast','A');
  t.mock.timers.tick(4999);
  edit('B');
  assert.equal(fast.frames.at(-1).type,'delta');
  fast.receive('published',2);
  assert.equal(sockets.size,1);
  t.mock.timers.tick(1);
  const short=connect('short','B');
  t.mock.timers.tick(24999);
  assert.equal(sockets.size,2);
  t.mock.timers.tick(1);
  const slow=connect('slow','B');
  assert.equal(read('manual').pending,true);
  assert.equal(sockets.has('manual'),false);
  await click('manual','now');
  const manual=connect('manual','B');
  edit('B');
  assert.equal(read('manual').pending,false);
  edit('C');
  fast.receive('published',3);
  await click('slow','pause');
  t.mock.timers.tick(5000);
  assert.equal(short.frames.at(-1).type,'delta');
  short.receive('published',2);
  t.mock.timers.tick(25000);
  assert.equal(slow.frames.length,2);
  assert.equal(manual.frames.length,2);
  await click('slow','now');
  assert.equal(slow.frames.at(-1).type,'delta');
  slow.receive('needSnapshot',2);
  assert.equal(slow.frames.at(-1).data.info.name,'C');
  edit('C');
  slow.receive('published',3);
  assert.equal(read('slow').pending,false);
  assert.equal(read('slow').paused,true);
  assert.equal(read('manual').pending,true);
  assert.equal(read('short').rev,2);
});
