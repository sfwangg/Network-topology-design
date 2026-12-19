// Only the newest entry must be complete. Each smaller entry describes how
// to recover the previous JSON from its successor, so evicting the oldest is safe.
function historyDelta(before,after){
 if(before.length<256)return before;
 let start=0,oldEnd=before.length,end=after.length;
 // Compare long unchanged runs in native string operations, then find the
 // exact edit boundary without ever advancing the two ends past one another.
 const step=4096,limit=Math.min(oldEnd,end);
 while(start+step<=limit&&before.slice(start,start+step)===after.slice(start,start+step))start+=step;
 while(start<limit&&before.charCodeAt(start)===after.charCodeAt(start))start++;
 while(oldEnd-start>=step&&end-start>=step&&before.slice(oldEnd-step,oldEnd)===after.slice(end-step,end)){
  oldEnd-=step;end-=step;
 }
 while(oldEnd>start&&end>start&&before.charCodeAt(oldEnd-1)===after.charCodeAt(end-1)){
  oldEnd--;end--;
 }
 const length=oldEnd-start;
 // Avoid retaining the full source through a substring. UTF-16 also preserves
 // a shared prefix/suffix ending midway through a surrogate pair.
 if(length*2+128>=before.length)return before;
 const units=new Uint16Array(length);
 for(let i=0;i<length;i++)units[i]=before.charCodeAt(start+i);
 return {start,end,units};
}

function historyPush(stack,raw){
 const top=stack.length-1;
 if(top>=0)stack[top]=historyDelta(stack[top],raw);
 stack.push(raw);
 if(stack.length>120)stack.shift();
}

function historyPop(stack){
 const raw=stack.pop(),top=stack.length-1;
 if(top>=0&&typeof stack[top]!=='string'){
  const {start,end,units}=stack[top];
  let text='';
  for(let i=0;i<units.length;i+=8192)text+=String.fromCharCode(...units.subarray(i,i+8192));
  stack[top]=raw.slice(0,start)+text+raw.slice(end);
 }
 return raw;
}
