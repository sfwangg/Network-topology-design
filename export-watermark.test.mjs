import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,start);
  return html.slice(a,b);
}
test('圖層圖片 ZIP 使用 UTF-8 名稱、正確 CRC 及各檔案的獨立位置',async()=>{
  const archive=Function(section('async function imageArchive(', '/* ---------- PowerPoint export')+'return imageArchive;')();
  const files=['01-網路層.svg','02-儲存層.svg','03-機櫃.svg'].map(name=>({name,data:new Blob(['123456789'])}));
  const bytes=Buffer.from(await (await archive(files)).arrayBuffer());
  const end=bytes.length-22;
  assert.equal(bytes.readUInt32LE(end),0x06054b50);
  assert.equal(bytes.readUInt16LE(end+10),3);
  let i=bytes.readUInt32LE(end+16);
  for(const {name} of files){
    assert.equal(bytes.readUInt32LE(i),0x02014b50);
    const local=bytes.readUInt32LE(i+42),size=bytes.readUInt16LE(i+28);
    assert.equal(bytes.readUInt32LE(local),0x04034b50);
    assert.equal(bytes.readUInt16LE(local+6),0x800);
    assert.equal(bytes.readUInt32LE(local+14),0xcbf43926);
    assert.equal(bytes.toString('utf8',i+46,i+46+size),name);
    assert.equal(bytes.toString('utf8',local+30,local+30+size),name);
    assert.equal(bytes.toString('utf8',local+30+size,local+39+size),'123456789');
    i+=46+size;
  }
  assert.equal(i,end);
});

function issueExports(){
  return Function('visibleTopology',[
    section('const issueColor=', 'const ISSUE_YELLOW='),
    section('function exportIssues(', 'function chooseExport('),
    'return {exportIssues,exportIssueView};'
  ].join('\n'))((doc,key)=>doc[key]);
}

test('問題點依所選圖層的可見設備計算，跨層共用設備只算一次',()=>{
  const {exportIssues}=issueExports();
  const shared={id:'A',issue:true},yellow={id:'B',issue:true,issueColor:'yellow'};
  const layers={network:{nodes:[shared,{id:'C',issue:false}]},storage:{nodes:[{...shared},yellow]}};
  assert.deepEqual(exportIssues(layers,[]),[]);
  assert.deepEqual(exportIssues(layers,['network','storage'],new Set(['B'])),[yellow]);
  assert.deepEqual(exportIssues(layers,['network'],new Set(['B'])),[]);
  assert.deepEqual(exportIssues(layers,['network']),[shared]);
  assert.deepEqual(exportIssues(layers,['network','storage']).map(n=>n.id),['A','B']);
});

test('匯出可獨立略過紅黃問題點及重複的演練描述，保留原圖與其他備註',()=>{
  const {exportIssueView}=issueExports();
  const red={issue:true,issueText:'斷線',note:'演練情境：斷線記錄斷線時間'};
  const yellow={issue:true,issueColor:'yellow',issueText:'待確認',note:'待確認'};
  const doc={nodes:[red,yellow,{issue:false,note:'測試'}]};
  const before=structuredClone(doc);
  assert.equal(exportIssueView(doc),doc);
  assert.equal(exportIssueView(doc,['red','yellow']),doc);
  const onlyYellow=exportIssueView(doc,['yellow']).nodes;
  assert.equal(onlyYellow[0].issue,false);
  assert.equal(onlyYellow[0].issueText,'');
  assert.equal(onlyYellow[0].note,'記錄斷線時間');
  assert.equal(onlyYellow[1],yellow);
  const onlyRed=exportIssueView(doc,['red']).nodes;
  assert.equal(onlyRed[0],red);
  assert.equal(onlyRed[1].note,'');
  assert.equal(onlyRed[1].issue,false);
  assert.ok(exportIssueView(doc,[]).nodes.every(n=>!n.issue));
  assert.deepEqual(doc,before);
});

function exportsFor(doc,LS=new Map(),document={}){
  const handlers={};
  LS.del=k=>LS.delete(k);
  const pop={addEventListener:(type,fn)=>handlers[type]=fn};
  const api=Function('D','LS','pop','document',[
    section('const esc=', 'let _u='),
    section('const clamp=', 'const LS='),
    section('let watermarkOn=',"$('#exportB').onclick"),
    section('const markColor=','// The SVG is normally hidden'),
    section('function exportSVG(', 'async function saveFile('),
    "const F_UI='sans-serif',tw=s=>Array.from(s).length*24,SVGCSS='',PAL={light:{bg:'#fff'}};",
    "const captureTopology=()=>({bb:{x:-300,y:20,width:1000,height:550},inner:'<g id=\"world\"/>'});",
    "const legendSVG=()=>({h:0,s:''});",
    'return {exportSVG,watermarkSlides,watermarkSheets,watermarkTile,exportMark,saveWatermarkText,customWatermark};'
  ].join('\n'))(()=>doc,LS,pop,document);
  return {...api,toggle:checked=>handlers.change({target:{id:'exportWatermark',checked}})};
}

test('image watermark is opt-in, reflects renames and persists outside the diagram',()=>{
  const doc={name:'A & <B>'},ls=new Map(),api=exportsFor(doc,ls);
  const plain=api.exportSVG();
  assert.doesNotMatch(plain.s,/diagram-watermark/);
  api.toggle(true);
  const marked=api.exportSVG();
  assert.equal(marked.w,plain.w);
  assert.equal(marked.h,plain.h);
  assert.ok(marked.s.match(/A &amp; &lt;B&gt;/g).length>=6);
  assert.match(marked.s,/rotate\(-30\)/);
  assert.deepEqual(doc,{name:'A & <B>'});
  doc.name='分點';
  assert.match(exportsFor(doc,ls).exportSVG().s,/分點/);
  api.toggle(false);
  assert.deepEqual(exportsFor(doc,ls).exportSVG(),plain);
});

test('watermark text is local to one diagram and follows its name again after reset',()=>{
  const a={id:'a',name:'總部'},b={id:'b',name:'分點'},ls=new Map();
  const api=exportsFor(a,ls);
  assert.equal(api.saveWatermarkText(a,'  機密 & <QA>  '),true);
  assert.equal(api.exportMark(a),'');
  api.toggle(true);
  const reloaded=exportsFor(a,ls);
  assert.equal(reloaded.exportMark(a),'機密 & <QA>');
  assert.equal(reloaded.exportMark(b),'分點');
  assert.match(reloaded.exportSVG().s,/機密 &amp; &lt;QA&gt;/);
  assert.deepEqual(a,{id:'a',name:'總部'});
  a.name='新總部';
  assert.equal(reloaded.exportMark(a),'機密 & <QA>');
  assert.equal(reloaded.saveWatermarkText(a,'  '),true);
  assert.equal(reloaded.customWatermark(a),'');
  assert.equal(exportsFor(a,ls).exportMark(a),'新總部');
});

test('watermark editor reports when browser storage rejects a change',()=>{
  const doc={id:'a',name:'Office'},ls=new Map(),api=exportsFor(doc,ls);
  ls.set=()=>false;
  assert.equal(api.saveWatermarkText(doc,'Draft'),false);
  assert.equal(api.customWatermark(doc),'');
});

test('long names wrap without splitting surrogate pairs, blank names have a fallback',()=>{
  const api=exportsFor({});api.toggle(true);
  assert.equal(api.exportMark({name:'  '}),'未命名架構圖');
  const name='機房🖥與伺服器'.repeat(7);
  const {lines,size}=api.watermarkTile(name);
  assert.ok(lines.length>1&&lines.length<=3&&size>0);
  assert.equal(lines.join(''),name);
  for(const line of lines)assert.ok(line.isWellFormed());
});

test('PowerPoint tiles every slide including additional table pages',()=>{
  const api=exportsFor({});
  const slides=Array.from({length:3},()=>({marks:[],addText(s,opts){this.marks.push({s,...opts})}}));
  api.watermarkSlides({slides},'',13.333,7.5,'Arial');
  assert.ok(slides.every(s=>s.marks.length===0));
  api.watermarkSlides({slides},'總部',13.333,7.5,'Arial');
  for(const slide of slides){
    assert.equal(slide.marks.length,12);
    assert.ok(slide.marks.every(m=>m.s==='總部'&&m.rotate===330&&m.transparency===86));
  }
});

test('Excel reuses the stamp and fits it inside short, long and uneven worksheets',()=>{
  const ctx={scale(){},translate(){},rotate(){},fillText(){}};
  const api=exportsFor({},new Map(),{createElement:()=>({getContext:()=>ctx,toDataURL:()=>''})});
  const sheets=[[15,21,15],[18,395,10,21,40,55,22]].map(rows=>({
    rows,rowCount:rows.length,getRow:i=>({height:rows[i-1]}),
    marks:[],addImage(id,range){this.marks.push({id,...range})}
  }));
  const book={worksheets:sheets,images:0,addImage(){return ++this.images}};
  api.watermarkSheets(book,'');
  assert.equal(book.images,0);
  api.watermarkSheets(book,'總部');
  assert.equal(book.images,1);
  for(const sheet of sheets){
    assert.ok(sheet.marks.length>=3);
    for(const {tl,ext,id} of sheet.marks){
      assert.equal(id,1);
      const offset=tl.nativeRowOff/12700;
      assert.ok(offset>=0&&offset<sheet.rows[tl.nativeRow]);
      const remaining=sheet.rows.slice(tl.nativeRow).reduce((a,b)=>a+b,0)-offset;
      assert.ok(ext.height*.75<=remaining+.001);
    }
  }
});
