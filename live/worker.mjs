import {apply, validate} from './changes.mjs';

const site = 'https://sfwangg.github.io';
const uuid = () => crypto.randomUUID();
const wireBytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
const secret = s => typeof s==='string' && /^[0-9a-f]{48}$/.test(s);
const send = (ws,m) => { try { ws.send(JSON.stringify(m)); } catch {} };
function stop(ws,reason) {
  send(ws,{type:'closed',reason});
  try { ws.close(4001,reason); } catch {}
}

// These frames are deliberately transient. Identity comes from the socket,
// and only the current presenter may publish a camera. Never persist them as room edits.
function presence(m,u,room) {
  const event={type:'presence',by:u.id};
  const point=v=>Array.isArray(v) && v.every(n=>Number.isFinite(n)&&Math.abs(n)<=2e7);
  // Ignore legacy mouse positions without dropping camera or editing fields.
  if(point(m.cursor)&&m.cursor.length===3&&m.cursor[2]===1){
    event.cursor=m.cursor;
    if(Array.isArray(m.trail)&&m.trail.length<=5&&m.trail.every(p=>point(p)&&p.length===2))
      event.trail=m.trail;
  }
  if(m.editing===null || (typeof m.editing==='string' && room.data.nodes.some(n=>n.id===m.editing)))
    event.editing=m.editing;
  if((room.presenter ? room.presenter===u.id : u.role==='host') && (m.camera===null || (point(m.camera)&&m.camera.length===4&&
     m.camera[2]>0&&m.camera[3]>0)))event.camera=m.camera;
  return 'cursor' in event || 'camera' in event || 'editing' in event ? event : null;
}

export default {
  async fetch(req,env) {
    const url = new URL(req.url);
    if(url.pathname==='/health') return Response.json({service:'network-sketch-live',protocol:1});
    const path = /^\/v1\/(new|[0-9a-f-]{36})$/.exec(url.pathname);
    if(!path || req.method!=='GET' || req.headers.get('Upgrade')?.toLowerCase()!=='websocket')
      return new Response(null,{status:404});
    if(req.headers.get('Origin')!==(env.TEST_ORIGIN || site)) return new Response(null,{status:403});
    if(env.CONNECTIONS) {
      const key = (path[1]==='new'?'start:':'join:')+req.headers.get('CF-Connecting-IP');
      if(!(await env.CONNECTIONS.limit({key})).success) return new Response(null,{status:429});
    }
    const id = path[1]==='new' ? uuid() : path[1];
    return env.ROOMS.getByName(id).fetch('https://room/'+id+(path[1]==='new'?'/start':''),req);
  }
};

// A room is an independent single writer. No network awaits between checking
// current state, committing a revision, and emitting the corresponding event.
export class DiagramRoom {
  constructor(ctx,env) {
    this.meetingPassword=env?.MEETING_PASSWORD;
    this.ctx=ctx;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS session (id INTEGER PRIMARY KEY, body TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY AUTOINCREMENT, rev INTEGER, kind TEXT, title TEXT, at INTEGER, editor TEXT, nodes INTEGER, links INTEGER, body TEXT)');
    const row=this.sql.exec('SELECT body FROM session WHERE id=1').toArray()[0];
    this.room=row ? JSON.parse(row.body) : null;
    this.locks=new Map();
  }
  save(room=this.room) {
    this.sql.exec('INSERT OR REPLACE INTO session VALUES (1,?)',JSON.stringify(room));
  }
  record(r,kind,title) {
    const keep={start:1,auto:12,manual:20,backup:10}[kind];
    this.sql.exec('INSERT INTO versions (rev,kind,title,at,editor,nodes,links,body) VALUES (?,?,?,?,?,?,?,?)',
      r.rev,kind,title,Date.now(),r.author||r.users.find(u=>u.role==='host')?.name||'主持人',
      r.data.nodes.length,r.data.links.length,JSON.stringify(r.data));
    this.sql.exec('DELETE FROM versions WHERE id IN (SELECT id FROM versions WHERE kind=? ORDER BY id DESC LIMIT -1 OFFSET ?)',kind,keep);
  }
  // Keep the initial snapshot for the entire meeting, including rooms upgraded mid-session.
  checkpoint(r,kind,title) {
    const next={...r,savedRev:r.rev,due:0};
    this.ctx.storage.transactionSync(()=>{
      this.record(r,kind,title);
      this.save(next);
    });
    this.room=next;
  }
  versionRequest(ws,m) {
    const reply=msg=>send(ws,{type:'versions',request:m.request,...msg});
    const list=()=>this.sql.exec('SELECT id,rev,kind,title,at,editor,nodes,links FROM versions ORDER BY id DESC').toArray();
    try{
      if(this.room.savedRev==null)this.checkpoint(this.room,'start','開始記錄');
      const r=this.room;
      if(m.action==='list')return reply({rows:list()});
      if(m.action==='save'){
        const title=typeof m.title==='string'?m.title.trim():'';
        if(!title||title.length>60)return reply({error:'title'});
        if(m.rev!==r.rev)return reply({error:'stale'});
        this.checkpoint(r,'manual',title);
        return reply({rows:list(),saved:true});
      }
      if(!Number.isSafeInteger(m.id)||!['preview','restore'].includes(m.action))return reply({error:'invalid'});
      const row=this.sql.exec('SELECT body,title FROM versions WHERE id=?',m.id).toArray()[0];
      if(!row)return reply({error:'missing',rows:list()});
      const data=validate(JSON.parse(row.body));
      if(m.action==='preview')return reply({id:m.id,data,rev:r.rev});
      if(m.rev!==r.rev)return reply({error:'stale'});
      if(row.body===JSON.stringify(r.data))return reply({error:'same'});
      if([...this.locks.values()].some(lock=>lock.until>Date.now()))return reply({error:'busy'});
      // Preserve the current board and install the chosen revision in one transaction.
      // Room lifetime, user permissions and the presenter are never rolled back.
      const rev=r.rev+1;
      const next={...r,data,rev,savedRev:rev,due:0,generation:(r.generation||0)+1,
        author:r.users.find(u=>u.role==='host').name,restoredTitle:row.title,
        users:r.users.map(u=>({...u,last:null}))};
      this.ctx.storage.transactionSync(()=>{
        this.record(r,'backup','還原前備份');
        this.save(next);
      });
      this.room=next;this.locks.clear();
      for(const [socket,user] of this.peers())if(user.role!=='pending')this.sync(socket,user,'restored');
    }catch{
      reply({error:'storage'});
    }
  }
  async fetch(req) {
    const [,id,action]=new URL(req.url).pathname.split('/');
    const [client,ws]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({id,create:action==='start',time:Date.now()});
    if(!this.room?.shared && this.ctx.getWebSockets().length>24) stop(ws,'full');
    else if(!action && (!this.room || Date.now()>=this.room.until)) stop(ws,'expired');
    else if(action) {
      await this.ctx.storage.setAlarm(Date.now()+60000);
      send(ws,{type:'created',id});
    }
    return new Response(null,{status:101,webSocket:client});
  }
  peers() {
    const pairs=[];
    if(this.room&&!this.room.shared) for(const ws of this.ctx.getWebSockets()) {
      const a=ws.deserializeAttachment();
      const user=this.room.users.find(u=>u.id===a?.uid && u.conn===a.conn);
      if(user && ws.readyState===1) pairs.push([ws,user]);
    }
    return pairs;
  }
  members() {
    const online=this.peers();
    const active=new Set(online.map(([,p])=>p.id));
    const room=this.room;
    if(!room||room.shared)return;
    // A delegation ends as soon as the named editor is no longer eligible.
    if(room.presenter&&!online.some(([,p])=>p.id===room.presenter&&p.role==='edit'&&p.canPresent)){
      delete room.presenter;this.save();
    }
    const presenter=room.presenter||room.users.find(p=>p.role==='host')?.id;
    for(const [ws,u] of online) if(u.role!=='pending') {
      const users=this.room.users
        .filter(p=>active.has(p.id) ? p.role!=='pending'||u.role==='host' : u.role==='host' && p.role!=='pending')
        .map(p=>({id:p.id,name:p.name,role:p.role,offline:!active.has(p.id),
          presenting:p.id===presenter,canPresent:!!p.canPresent}));
      send(ws,{type:'members',users});
    }
  }
  sync(ws,u,reason='') {
    const {until,rev,data,generation=0,restoredTitle}=this.room;
    send(ws,{type:'sync',role:u.role,id:u.id,until,rev,data,generation,restoredTitle,reason,last:u.last});
  }
  hello(ws,a,m) {
    if(Date.now()-a.time>20000 || !secret(m.key) || !secret(m.ticket) ||
       typeof m.name!=='string' || !m.name.trim() || m.name.length>30 ||
       typeof m.pin!=='string' || !/^\d{6}$/.test(m.pin)) return stop(ws,'invalid');
    if(a.create && !this.room) {
      if(!this.meetingPassword || m.password!==this.meetingPassword)return stop(ws,'password');
      // Cap requests from older clients that still offer four hours.
      const minutes=Number.isFinite(m.minutes)?Math.min(m.minutes,120):60;
      const until=Date.now()+([30,60,120].includes(minutes)?minutes:60)*60000;
      const data=validate(m.data);
      this.room={until,ticket:m.ticket,pin:m.pin,data,rev:0,users:[]};
      this.ctx.waitUntil(this.ctx.storage.setAlarm(until));
    }
    const r=this.room;
    if(!r || r.ticket!==m.ticket || r.pin!==m.pin) return stop(ws,'code');
    const conn=uuid();
    let u=r.users.find(x=>x.key===m.key);
    if(!u) {
      const active=new Set(this.peers().map(([,p])=>p.id));
      r.users=r.users.filter(p=>p.role!=='pending'||active.has(p.id));
      if(r.users.length>=12) return stop(ws,'full');
      u={id:uuid(),name:m.name.trim(),key:m.key,role:a.create?'host':'pending',last:null};
      r.users.push(u);
    } else {
      for(const [s,p] of this.peers()) if(p===u) stop(s,'replaced');
    }
    u.conn=conn;u.canPresent=m.canPresent===true;
    ws.serializeAttachment({uid:u.id,conn});
    if(r.savedRev==null)this.checkpoint(r,'start',r.rev?'開始記錄':'開始共享');
    else this.save();
    if(u.role==='pending') send(ws,{type:'waiting',until:r.until});
    else this.sync(ws,u);
    this.members();
  }
  // A viewing ticket alone cannot write or end a share. Only admitted viewers
  // can confirm termination, with a separate edit proof when configured.
  watchers(except){
    return this.ctx.getWebSockets().filter(s=>s!==except&&s.readyState===1&&s.deserializeAttachment()?.watching);
  }
  linkStats(type){
    const r=this.room;
    return {type,until:r.until,online:this.watchers().length,rev:r.rev||0,
      bytes:r.bytes||0,updated:r.updated||0,locked:!!r.proof,delta:true,
      editable:!!r.editProof,edited:!!r.edited};
  }
  notifyManagers(except){
    if(!this.room?.shared)return;
    const stats=this.linkStats('linkStatus');
    if(except?.deserializeAttachment()?.watching)stats.online=this.watchers(except).length;
    for(const s of this.ctx.getWebSockets())if(s!==except&&s.deserializeAttachment()?.publisher)send(s,stats);
  }
  sharedLink(ws,a,m) {
    const r=this.room,now=Date.now();
    if(!r && a.create && ['publish','publishLocked','publishEditable'].includes(m.type) && now-a.time<=20000) {
      if(m.type==='publishLocked'&&!secret(m.proof))return stop(ws,'invalid');
      const editable=m.type==='publishEditable';
      if(editable&&(!secret(m.editProof)||[m.ticket,m.key,m.proof].includes(m.editProof)||
         (m.proof!=null&&!secret(m.proof))))return stop(ws,'invalid');
      if(!secret(m.key)||!secret(m.ticket)||m.key===m.ticket)return stop(ws,'invalid');
      const days=[1,3,7].includes(m.days)?m.days:7;
      const until=now+days*86400000;
      const next={shared:true,until,key:m.key,ticket:m.ticket,data:validate(m.data),
        proof:m.type==='publish'?null:m.proof||null,editProof:editable?m.editProof:null,rev:0,updated:now,bytes:wireBytes(m.data)};
      this.save(next);this.room=next;
      this.ctx.waitUntil(this.ctx.storage.setAlarm(until));
      ws.serializeAttachment({publisher:true});
      return send(ws,this.linkStats('published'));
    }
    if(!r?.shared)return stop(ws,'expired');
    const snapshot=()=>send(ws,{type:'snapshot',until:r.until,data:r.data,rev:r.rev||0,editable:!!r.editProof});
    // Direct termination does not grant edit privileges. Both paths share
    // the same failed-attempt counter for the edit password.
    const ending=m.type==='revokeView'&&m.confirm===true;
    if(a.watching&&ending&&!r.editProof)return this.finish();
    if(a.watching&&r.editProof&&(m.type==='unlockEdit'||ending)){
      if(!secret(m.proof)||m.proof!==r.editProof){
        a.editAttempts=(a.editAttempts||0)+1;
        if(a.editAttempts>=3)return stop(ws,'rate');
        ws.serializeAttachment(a);
        return send(ws,{type:ending?'revokeDenied':'editDenied'});
      }
      if(ending)return this.finish();
      ws.serializeAttachment({...a,editor:true,editAttempts:0});
      return send(ws,{type:'editGranted'});
    }
    if(a.watching&&m.type==='resync')return snapshot();
    if(m.type==='watch' && m.ticket===r.ticket && !a.publisher&&!a.watching){
      if(r.proof&&(!secret(m.proof)||m.proof!==r.proof)){
        if(m.proof!=null){
          a.attempts=(a.attempts||0)+1;
          if(a.attempts>=3)return stop(ws,'rate');
          ws.serializeAttachment(a);
        }
        return send(ws,{type:'unlock',wrong:m.proof!=null});
      }
      if(this.watchers().length>=24)return stop(ws,'full');
      ws.serializeAttachment({watching:true,delta:m.delta===true});
      snapshot();this.notifyManagers();return;
    }
    if(m.type==='manage' && m.key===r.key && !a.watching) {
      ws.serializeAttachment({publisher:true});
      return send(ws,this.linkStats('managed'));
    }
    const editing=!!(r.editProof&&a.watching&&a.editor);
    if(!a.publisher&&!editing)return stop(ws,'expired');
    if(m.type==='revoke')return this.finish();
    if(!['replace','delta'].includes(m.type))return stop(ws,'invalid');
    const delta=m.type==='delta',rev=r.rev||0;
    if(editing&&m.base!==rev)return send(ws,{type:'editConflict',data:r.data,rev});
    // A publisher must explicitly acknowledge the exact edited revision before replacing it.
    if(a.publisher&&r.edited&&m.overwrite!==rev)return send(ws,this.linkStats('protected'));
    if(delta&&m.base!==rev)return send(ws,this.linkStats('needSnapshot'));
    const data=delta?apply(r.data,m.ops):validate(m.data);
    const next={...r,data,rev:rev+1,edited:editing,updated:now,bytes:(r.bytes||0)+wireBytes(delta?m.ops:data)};
    this.save(next);this.room=next;
    for(const peer of this.watchers(ws)){
      if(delta&&peer.deserializeAttachment().delta)
        send(peer,{type:'delta',rev:next.rev,ops:m.ops});
      else send(peer,{type:'snapshot',until:r.until,data,rev:next.rev,editable:!!r.editProof});
    }
    send(ws,this.linkStats('published'));
    this.notifyManagers(ws);
  }
  webSocketMessage(ws,raw) {
    const r=this.room,a=ws.deserializeAttachment();
    if(r && Date.now()>=r.until) return this.finish();
    if(raw==='ping' && (a.uid||a.watching||a.publisher)) { send(ws,{type:'pong'});return; }
    if(typeof raw!=='string'||raw.length>1250000||(!a.create&&!a.uid&&!a.publisher&&!a.editor&&raw.length>1024)) return stop(ws,'size');
    const now=Date.now();
    if(!a.start || now-a.start>=1000) {a.start=now;a.count=0;}
    if(++a.count>35) return stop(ws,'rate');
    ws.serializeAttachment(a);
    let u;
    try {
      const m=JSON.parse(raw);
      if(r?.shared||m.type==='publish'||m.type==='publishLocked'||m.type==='publishEditable')return this.sharedLink(ws,a,m);
      if(!a.uid && m.type==='hello') return this.hello(ws,a,m);
      u=r?.users.find(p=>p.id===a.uid && p.conn===a.conn);
      if(!u) return stop(ws,'expired');
      if(m.type==='leave' || m.type==='end' && u.role==='host') {
        if(u.role==='host') return this.finish();
        r.users=r.users.filter(p=>p!==u);this.save();stop(ws,'left');this.members();return;
      }
      if(m.type==='versions'){
        if(u.role==='host')this.versionRequest(ws,m);
        return;
      }
      if(m.type==='presenter'){
        if(m.id===null){
          if(u.role!=='host'&&r.presenter!==u.id)return;
          delete r.presenter;
        }else{
          if(u.role!=='host')return;
          const target=this.peers().find(([,p])=>p.id===m.id&&p.role==='edit'&&p.canPresent);
          if(!target)return;
          r.presenter=target[1].id;
        }
        this.save();this.members();return;
      }
      if(m.type==='access' && u.role==='host' && ['view','edit','remove'].includes(m.role)) {
        const p=r.users.find(p=>p.id===m.id && p!==u);
        if(!p)return;
        const s=this.peers().find(([,peer])=>peer===p)?.[0];
        if(m.role==='remove') {r.users=r.users.filter(x=>x!==p);if(s)stop(s,'removed');}
        else {p.role=m.role;if(s)this.sync(s,p,'role');}
        for(const [id,lock] of this.locks)if(lock.uid===p.id)this.locks.delete(id);
        this.save();this.members();return;
      }
      if(!['host','edit'].includes(u.role)) return;
      if(m.type==='presence'){
        if(raw.length>400)return;
        const message=presence(m,u,r);
        if(!message)return;
        for(const [s,p] of this.peers())if(p!==u && p.role!=='pending')send(s,message);
        return;
      }
      if(m.type==='lock' && Array.isArray(m.ids) && m.ids.length<=100) {
        for(const id of m.ids) if(r.data.nodes.some(n=>n.id===id)) {
          const lock=this.locks.get(id);
          if(!lock||lock.until<=now||lock.uid===u.id)
            this.locks.set(id,{uid:u.id,until:now+8000});
        }
        return;
      }
      if(m.type==='preview' && Array.isArray(m.points) && m.points.length<=20) {
        const points=m.points.filter(([id,x,y])=>{
          const lock=this.locks.get(id);
          if(!lock||lock.uid!==u.id||!Number.isFinite(x)||!Number.isFinite(y))return false;
          lock.until=now+8000;return true;
        });
        if(points.length)for(const [s,p] of this.peers())if(p!==u&&p.role!=='pending')
          send(s,{type:'preview',by:u.id,name:u.name,points});
        return;
      }
      if(m.type!=='edit') return;
      if(typeof m.tx!=='string'||m.tx.length>48) throw Error();
      if((m.generation??0)!==(r.generation||0))return this.sync(ws,u,'restored');
      if(u.last===m.tx) return this.sync(ws,u);
      for(const [t,id] of m.ops) if(t==='nodes') {
        const lock=this.locks.get(id);
        if(lock && lock.until>now && lock.uid!==u.id) return this.sync(ws,u,'locked');
      }
      const next=apply(r.data,m.ops);
      for(const [,id] of m.ops) this.locks.delete(id);
      const updated={...r,data:next,author:u.name,rev:r.rev+1,
        users:r.users.map(user=>user===u?{...user,last:m.tx}:user)};
      if(updated.rev-(r.savedRev||0)>=20 || (r.due && now>=r.due)){
        this.checkpoint(updated,'auto','自動儲存');
      }else{
        if(!r.due&&now+300000<r.until){
          updated.due=now+300000;
          this.ctx.waitUntil(this.ctx.storage.setAlarm(updated.due));
        }
        this.save(updated);this.room=updated;
      }
      for(const [s,p] of this.peers()) if(p.role!=='pending')
        send(s,{type:'edit',rev:updated.rev,by:u.id,at:now,mode:['undo','redo'].includes(m.mode)?m.mode:'edit',tx:m.tx,ops:m.ops});
    } catch (e) {
      if(u && u.role!=='pending') this.sync(ws,u,e.message==='size'?'size':'conflict');
      else stop(ws,e.message==='size'?'size':'invalid');
    }
  }
  webSocketClose(ws,code,reason) {
    try {ws.close(code,reason);} catch {}
    if(this.room?.shared){if(ws.deserializeAttachment()?.watching)this.notifyManagers(ws);return}
    const uid=ws.deserializeAttachment()?.uid;
    for(const [k,v] of this.locks) if(v.uid===uid) this.locks.delete(k);
    this.members();
  }
  webSocketError(ws) { this.webSocketClose(ws,1011,'connection'); }
  async finish() {
    this.room=null;
    for(const ws of this.ctx.getWebSockets()) stop(ws,'expired');
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
  async alarm() {
    const r=this.room,now=Date.now();
    if(!r||now>=r.until)return this.finish();
    if(r.due&&now>=r.due)this.checkpoint(r,'auto','自動儲存');
    return this.ctx.storage.setAlarm(this.room.due||r.until);
  }
}
