// One synchronous read pass. Never carry geometry across edits or layer changes.
function withLayoutFrame(build,view){
 const previous=S.frame,doc=D();
 const nodes=new Map(),links=new Map(),groups=new Map(),used=new Map();
 for(const n of doc.nodes){nodes.set(n.id,n);used.set(n.id,new Set())}
 for(const l of doc.links){
  links.set(l.id,l);
  if(l.ai)used.get(l.a)?.add(l.ai);
  if(l.bi)used.get(l.b)?.add(l.bi);
 }
 for(const g of doc.groups)groups.set(g.id,g);
 S.frame={nodes,links,groups,used,view,widths:new Map(),ip:new Map(),autoIP:new Map(),rt:new Map()};
 try{return build()}finally{S.frame=previous}
}

function textWidth(ctx,text,font,cache){
 text=String(text);
 if(!cache){ctx.font=font;return ctx.measureText(text).width}
 let widths=cache.get(font);
 if(!widths)cache.set(font,widths=new Map());
 if(!widths.has(text)){
  ctx.font=font;
  widths.set(text,ctx.measureText(text).width);
 }
 return widths.get(text);
}

// Only the exact same export view can share its SVG and slide geometry.
function layoutFor(view){
 const frame=S.frame;
 if(!frame||frame.view!==view)return linkLayout(view);
 return frame.layout??=linkLayout(view);
}
