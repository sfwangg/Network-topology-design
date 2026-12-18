// Wire format v1. No browser settings, local file identifiers or raw imports.
const lists = ['nodes','links','groups','zones','notes','ink','rackExtras','pins','marks'];
const fields = ['name','version','editor','notes','topic','date','people','summary'];
const idOK = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(s);
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export const clone = o => JSON.parse(JSON.stringify(o));

export function capture(d) {
  const {version='',editor='',notes=''} = d.fileInfo || {};
  const {topic='',date='',people='',summary='',pins=[],ink:marks=[]} = d.disc || {};
  const {nodes,links,groups,zones,ink,rackExtras=[]} = d;
  return clone({info:{name:d.name,version,editor,notes,topic,date,people,summary},
    nodes,links,groups,zones,notes:d.notes,ink,rackExtras,pins,marks});
}

export function install(d, data) {
  const {info,pins,marks,...rest} = clone(data);
  const {name,topic,date,people,summary,...meta} = info;
  if (d.name !== name && d.fileInfo) d.fileInfo.fileName = '';
  // Reuse the device objects that hold local table scroll positions in WeakMaps.
  const old = new Map(d.nodes.map(n=>[n.id,n]));
  rest.nodes = rest.nodes.map(n=>{
    const target=old.get(n.id);
    if(!target)return n;
    for(const k of Object.keys(target)) if(!Object.hasOwn(n,k))delete target[k];
    return Object.assign(target,n);
  });
  Object.assign(d,rest,{name,disc:{topic,date,people,summary,pins,ink:marks}});
  d.fileInfo = {...d.fileInfo,...meta};
}

// An empty array means "missing", distinct from an explicit null, false or empty string.
function value(o,k) { return Object.hasOwn(o,k) ? [o[k]] : []; }
function diffFields(out,kind,id,a,b) {
  for (const k of new Set([...Object.keys(a),...Object.keys(b)])) {
    const before = value(a,k), after = value(b,k);
    if (!equal(before,after)) out.push([kind,id,k,before,after]);
  }
}
export function changes(a,b) {
  const out = [];
  diffFields(out,'info','',a.info,b.info);
  for (const kind of lists) {
    const old = new Map(a[kind].map(o=>[o.id,o]));
    for (const o of b[kind]) {
      const prev = old.get(o.id);
      if (prev) diffFields(out,kind,o.id,prev,o);
      else out.push([kind,o.id,'',[],[o]]);
      old.delete(o.id);
    }
    for (const [id,o] of old) out.push([kind,id,'',[o],[]]);
  }
  return out;
}
export const inverse = ops => ops.slice().reverse().map(([t,id,k,a,b])=>[t,id,k,b,a]);
function check(v) { if (!v) throw new Error('invalid'); }
function safeKey(k) {
  return typeof k === 'string' && !['__proto__','constructor','prototype'].includes(k)
    && k.length <= 128 && !/[<>"\u0000]/.test(k);
}

// Compare-and-set on a private copy. Failure leaves the original board intact.
export function apply(data,ops) {
  check(Array.isArray(ops) && ops.length && ops.length <= 5000);
  const out = clone(data);
  for (const [t,id,k,from,to] of ops) {
    check(safeKey(k) && Array.isArray(from) && Array.isArray(to) && from.length<=1 && to.length<=1);
    const meta = t === 'info';
    check(meta ? id === '' && fields.includes(k) : lists.includes(t) && idOK(id));
    const list = out[t], index = meta ? -1 : list.findIndex(o=>o.id===id);
    if (!k) {
      check(equal(index<0 ? [] : [list[index]],from) && from.length!==to.length);
      if (to.length) { check(to[0]?.id===id); list.push(to[0]); }
      else list.splice(index,1);
    } else {
      const o = meta ? list : list[index];
      check(o && k!=='id' && equal(value(o,k),from));
      if (to.length) o[k]=to[0]; else delete o[k];
    }
  }
  return validate(out);
}

function safeTree(v,depth=0) {
  check(depth<12);
  if (v===null || typeof v==='boolean') return;
  if (typeof v==='number') return check(Number.isFinite(v));
  if (typeof v==='string') return check(v.length<=65536 && !v.includes('<'));
  if (Array.isArray(v)) { for(const item of v) safeTree(item,depth+1); return; }
  for(const [key,item] of Object.entries(v)) { check(safeKey(key)); safeTree(item,depth+1); }
}
export function validate(d) {
  if(new TextEncoder().encode(JSON.stringify(d)).length>524288) throw new Error('size');
  safeTree(d);
  check(Object.keys(d).length===lists.length+1 && fields.every(k=>typeof d.info[k]==='string'));
  const ids = new Set();
  for(const k of lists) {
    check(Array.isArray(d[k]));
    for(const o of d[k]) {
      check(idOK(o.id) && !ids.has(o.id));
      ids.add(o.id);
      for(const field of ['x','y','w','h','num','ox','oy','ifX','ifY','ifW','ifH','rtX','rtY','rtW','rtH','aiX','aiY','biX','biY'])
        if(o[field]!=null) check(Number.isFinite(o[field]) && Math.abs(o[field])<1e7);
      for (const field of ['type','kind','color','c','status','rackKind','vendor','mode'])
        if(o[field]!=null) check(idOK(o[field]) && !Object.hasOwn(Object.prototype,o[field]));
      for (const field of ['name','text','note','label','ai','bi','issueText','rackUnit','location','rackId','rackSide','sn','version'])
        if(o[field]!=null) check(typeof o[field]==='string');
    }
  }
  const nodes = new Set(d.nodes.map(n=>n.id));
  const groups = new Set(d.groups.map(g=>g.id));
  for (const n of d.nodes) {
    check(['cp','pa','fg','fw','mho','sms','router','l3','sw','lb','ap','internet','wan','cloud',
      'server','vm','users','mgmt','laptop','mobile','nas','storage','sansw'].includes(n.type));
    check(typeof n.name==='string' && Number.isFinite(n.x) && Number.isFinite(n.y) && (!n.group || groups.has(n.group)));
    check(Array.isArray(n.ifs) && Array.isArray(n.routes));
    check(!n.tags || Array.isArray(n.tags) && n.tags.every(x=>typeof x==='string'));
    for (const i of [...n.ifs,...n.routes]) {
      check(i && typeof i==='object' && !Array.isArray(i));
      for(const f of ['n','ip','vlan','note','dst','gw','ifn']) if(i[f]!=null) check(typeof i[f]==='string');
    }
  }
  for(const l of d.links) check(nodes.has(l.a) && nodes.has(l.b) && idOK(l.kind));
  for(const g of d.groups) check(Array.isArray(g.members) && g.members.length>=2 && g.members.every(id=>nodes.has(id)));
  for(const p of d.pins) check(['open','todo','done'].includes(p.status) && Number.isInteger(p.num));
  for(const s of [...d.ink,...d.marks]) check(Array.isArray(s.pts) && s.pts.every(Number.isFinite));
  return d;
}
