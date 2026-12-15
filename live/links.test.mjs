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
  for(const [id,interval] of Object.entries({fast:0,short:5,slow:30,manual:-1,unset:undefined})){
    storage.setItem('nds:publish:'+id,JSON.stringify({id,interval,key:'owner',docId:d.id,until:Date.now()+86400000}));
  }
  class Socket{
    constructor(url){this.readyState=1;this.frames=[];sockets.set(url.split('/').pop(),this)}
    send(raw){this.frames.push(JSON.parse(raw))}
    receive(type,rev){this.onmessage({data:JSON.stringify({type,rev,delta:true,online:0})})}
    close(){assert.fail('unexpected socket timeout')}
  }
  const stub={addEventListener(){}};
  const location={origin:'https://test',pathname:'/'};
  for(const [key,value] of Object.entries({window:stub,document:stub,location,localStorage:storage,WebSocket:Socket})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]});
  }
  const dialog={open:false,querySelectorAll:()=>[],addEventListener(type,fn){handlers[type]=fn}};
  let panel;
  const links=createLinks({dialog,doc:()=>d,$:()=>null,toast:assert.fail,esc:String,modeTabs:()=>''},
    {endpoint:'ws://test/',frame:(_,html)=>{panel=html}});
  links.panel('test');
  const selects=[...panel.matchAll(/<select [^>]*(?:id="linkInterval"|data-link="interval")[^>]*>(.*?)<\/select>/gs)];
  assert.equal(selects.length,6);
  for(const [i,match] of selects.entries()){
    const opts=[...match[1].matchAll(/<option value="(-?\d+)"( selected)?>(.*?)<\/option>/g)];
    assert.deepEqual(opts.map(o=>[o[1],o[3]]),[['30','每 30 秒'],['-1','手動']]);
    assert.deepEqual(opts.filter(o=>o[2]).map(o=>o[1]),[i===4?'-1':'30']);
  }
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
  assert.equal(sockets.size,0);
  t.mock.timers.tick(5000);
  assert.equal(sockets.size,0);
  edit('B');
  t.mock.timers.tick(24999);
  assert.equal(sockets.size,0);
  t.mock.timers.tick(1);
  assert.equal(sockets.size,4);
  for(const id of ['fast','short','slow','unset'])assert.equal(read(id).interval,30);
  const fast=connect('fast','B'),short=connect('short','B'),slow=connect('slow','B');
  const unset=connect('unset','B');
  assert.equal(read('manual').pending,true);
  assert.equal(sockets.has('manual'),false);
  await click('manual','now');
  const manual=connect('manual','B');
  edit('B');
  assert.equal(read('manual').pending,false);
  edit('C');
  await click('slow','pause');
  const change=(id,value)=>handlers.change({target:{dataset:{link:'interval'},value,closest:()=>({dataset:{id}})}});
  change('unset','-1');
  t.mock.timers.tick(29999);
  assert.equal(short.frames.length,2);
  t.mock.timers.tick(1);
  for(const ws of [fast,short]){
    assert.equal(ws.frames.at(-1).type,'delta');
    ws.receive('published',2);
  }
  assert.equal(unset.frames.length,2);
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
  change('unset','30');
  t.mock.timers.tick(29999);
  assert.equal(unset.frames.length,2);
  t.mock.timers.tick(1);
  assert.equal(unset.frames.at(-1).type,'delta');
  unset.receive('published',2);
  assert.equal(read('unset').pending,false);
});
