// An inert, bounded subset of RTF for the simulated WordPad. Only text and
// presentation properties survive; objects, fields, images and metadata do not.
const MAX_SOURCE=1048576,MAX_TEXT=262144,MAX_PARAGRAPHS=4096,MAX_RUNS=16384,MAX_DEPTH=128;
const FONTS=['Times New Roman','Arial','Courier New','Tahoma','Verdana','Georgia','Symbol'];
const DEFAULT_RUN={font:'Times New Roman',size:12,bold:false,italic:false,underline:false,color:'#000000'};
const DEFAULT_PARAGRAPH={align:'left',before:0,after:0,indent:0,rightIndent:0,firstIndent:0,lineHeight:null,lineHeightRule:'minimum',tabs:[]};
const number=(value,min,max,fallback)=>typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;
function font(value){return FONTS.includes(value)?value:typeof value==='string'&&value.startsWith('Times New Roman ')?'Times New Roman':DEFAULT_RUN.font;}
function runStyle(value={}){return {font:font(value.font),size:number(value.size,4,96,12),bold:value.bold===true,italic:value.italic===true,underline:value.underline===true,color:typeof value.color==='string'&&/^#[\da-f]{6}$/i.test(value.color)?value.color.toLowerCase():'#000000'};}
function paragraphStyle(value={}){return {
 align:['left','center','right','justify'].includes(value.align)?value.align:'left',
 before:number(value.before,0,720,0),after:number(value.after,0,720,0),indent:number(value.indent,0,720,0),rightIndent:number(value.rightIndent,0,720,0),firstIndent:number(value.firstIndent,-720,720,0),
 lineHeight:typeof value.lineHeight==='number'?number(value.lineHeight,0.1,720,null):null,
 lineHeightRule:['minimum','exact','multiple'].includes(value.lineHeightRule)?value.lineHeightRule:'minimum',
 tabs:Array.isArray(value.tabs)?[...new Set(value.tabs.slice(0,32).filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1440))].sort((a,b)=>a-b):[]
};}
const cleanText=value=>typeof value==='string'?value.replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,''):'';
const equalStyle=(a,b)=>a.font===b.font&&a.size===b.size&&a.bold===b.bold&&a.italic===b.italic&&a.underline===b.underline&&a.color===b.color;

export function normalizeRichText(value){
 const input=value&&typeof value==='object'&&Array.isArray(value.paragraphs)?value.paragraphs:[];
 const paragraphs=[];let textLength=0,runCount=0;
 if(input.length>MAX_PARAGRAPHS)throw new RangeError('This rich-text document has too many paragraphs.');
 for(const raw of input){
  if(!raw||typeof raw!=='object'||!Array.isArray(raw.runs))continue;
  const p={...paragraphStyle(raw),runs:[]};
  for(const item of raw.runs){
   if(!item||typeof item!=='object')continue;
   if(++runCount>MAX_RUNS)throw new RangeError('This rich-text document has too many text runs.');
   const text=cleanText(item.text);textLength+=text.length;
   if(textLength>MAX_TEXT)throw new RangeError('This rich-text document is too large.');
   const run={text,...runStyle(item)},last=p.runs.at(-1);
   if(last&&equalStyle(last,run))last.text+=text;else p.runs.push(run);
  }
  if(!p.runs.length)p.runs.push({text:'',...DEFAULT_RUN});paragraphs.push(p);
 }
 if(!paragraphs.length)paragraphs.push({...DEFAULT_PARAGRAPH,tabs:[],runs:[{text:'',...DEFAULT_RUN}]});
 return {version:1,paragraphs};
}

export function plainTextDocument(text){
 if(typeof text!=='string')text='';
 if(text.length>MAX_TEXT)throw new RangeError('This text document is too large.');
 return normalizeRichText({paragraphs:cleanText(text).split('\n').map(text=>({runs:[{text,...DEFAULT_RUN}]}))});
}
export function richTextToText(document){return normalizeRichText(document).paragraphs.map(p=>p.runs.map(r=>r.text).join('')).join('\n');}

const SKIP=new Set(['stylesheet','listtable','listoverridetable','info','pict','object','objdata','objclass','objname','objtime','datafield','filetbl','revtbl','rsidtbl','generator','themedata','colorschememapping','header','headerl','headerr','footer','footerl','footerr','footnote','annotation','fldinst','pn','pntxta','pntxtb','xmlnstbl','datastore']);
const SPECIAL={emdash:'—',endash:'–',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”',bullet:'•',enspace:' ',emspace:' ',qmspace:' ',tab:'\t',line:'\n'};
const CP1252=['€','\u0081','‚','ƒ','„','…','†','‡','ˆ','‰','Š','‹','Œ','\u008d','Ž','\u008f','\u0090','‘','’','“','”','•','–','—','˜','™','š','›','œ','\u009d','ž','Ÿ'];
const decodeByte=value=>value>=128&&value<=159?CP1252[value-128]:String.fromCharCode(value);

export function parseRtf(source){
 if(typeof source!=='string')return plainTextDocument('');
 if(source.length>MAX_SOURCE)throw new RangeError('This RTF document is too large.');
 if(!/^\s*\{\\rtf\d/.test(source))return plainTextDocument(source);
 let state={style:{...DEFAULT_RUN},paragraph:{...DEFAULT_PARAGRAPH,tabs:[]},destination:'body',fontId:0,uc:1,star:false,marker:false,hidden:false};
 const stack=[],fonts=new Map([[0,'Times New Roman']]),fontNames=new Map(),colors=[];
 let defaultFont=0,rgb=[0,0,0],rgbSet=false,unicodeSkip=0,totalText=0,totalRuns=0;
 const paragraphs=[];let current=null;
 const resolvedStyle=()=>({...state.style,font:fonts.get(state.fontId)||'Times New Roman'});
 function append(text){
  if(state.destination==='skip'||state.hidden)return;
  if(state.destination==='font'){
   const name=(fontNames.get(state.fontId)||'')+text;
   fontNames.set(state.fontId,name);
   if(name.includes(';'))fonts.set(state.fontId,font(name.slice(0,name.indexOf(';')).trim()));
   return;
  }
  if(state.destination==='color'){
   for(const character of text)if(character===';'){
    colors.push(rgbSet?'#'+rgb.map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join(''):'#000000');rgb=[0,0,0];rgbSet=false;
   }
   return;
  }
  if(state.destination!=='body')return;
  if(unicodeSkip){const skipped=Math.min(text.length,unicodeSkip);text=text.slice(skipped);unicodeSkip-=skipped;}
  if(!text)return;
  if(state.marker&&text==='·')text='•';
  totalText+=text.length;if(totalText>MAX_TEXT)throw new RangeError('This RTF document has too much text.');
  const style=resolvedStyle();if(state.marker&&style.font==='Symbol')style.font='Times New Roman';
  current??={...paragraphStyle(state.paragraph),runs:[]};
  // pntext can precede a following pard/li/fi sequence; the body sets its final paragraph geometry.
  if(!state.marker)Object.assign(current,paragraphStyle(state.paragraph));
  const last=current.runs.at(-1);
  if(last&&equalStyle(last,style))last.text+=text;
  else{if(++totalRuns>MAX_RUNS)throw new RangeError('This RTF document has too many text runs.');current.runs.push({text,...style});}
 }
 function finish(){
  if(state.destination!=='body'||state.marker)return;
  const p=current||{...paragraphStyle(state.paragraph),runs:[{text:'',...resolvedStyle()}]};
  Object.assign(p,paragraphStyle(state.paragraph));paragraphs.push(p);current=null;
  if(paragraphs.length>MAX_PARAGRAPHS)throw new RangeError('This RTF document has too many paragraphs.');
 }
 for(let i=0;i<source.length;){
  const character=source[i++];
  if(character==='{'){
   if(stack.length>=MAX_DEPTH)throw new RangeError('This RTF document is nested too deeply.');
   stack.push(state);state={...state,style:{...state.style},paragraph:{...state.paragraph,tabs:[...state.paragraph.tabs]},star:false};continue;
  }
  if(character==='}') {state=stack.pop()||state;unicodeSkip=0;continue;}
  if(character==='\r'||character==='\n')continue;
  if(character!=='\\'){append(character);continue;}
  const symbol=source[i++];if(symbol===undefined)break;
  if(symbol==='\\'||symbol==='{'||symbol==='}'){append(symbol);continue;}
  if(symbol==="'"){
   const hex=source.slice(i,i+2);if(/^[\da-f]{2}$/i.test(hex)){i+=2;append(decodeByte(parseInt(hex,16)));}continue;
  }
  if(symbol==='*'){state.star=true;continue;}
  if(symbol==='~'){append('\u00a0');continue;}if(symbol==='_'){append('‑');continue;}if(symbol==='-'){append('\u00ad');continue;}
  if(!/[a-z]/i.test(symbol))continue;
  let word=symbol;while(i<source.length&&/[a-z]/i.test(source[i]))word+=source[i++];
  let digits='';if(source[i]==='-')digits+=source[i++];while(i<source.length&&/\d/.test(source[i]))digits+=source[i++];
  const parameter=/^-?\d+$/.test(digits)?Number(digits):undefined;
  if(source[i]===' ')i++;
  if(word==='bin'){i+=Math.min(source.length-i,Math.max(0,Number.isFinite(parameter)?parameter:0));continue;}
  if(state.destination==='skip')continue;
  if(state.star){state.star=false;if(!['pntext','listtext','fldrslt'].includes(word)){state.destination='skip';continue;}}
  if(SKIP.has(word)){state.destination='skip';continue;}
  if(word==='fonttbl'){state.destination='font';continue;}
  if(word==='colortbl'){state.destination='color';continue;}
  if(word==='pntext'||word==='listtext'){state.marker=true;continue;}
  if(word==='deff'&&Number.isInteger(parameter)){defaultFont=parameter;state.fontId=parameter;continue;}
  if(word==='f'&&Number.isInteger(parameter)){state.fontId=parameter;continue;}
  if(state.destination==='font')continue;
  if(state.destination==='color'){
   const index=['red','green','blue'].indexOf(word);if(index>=0&&Number.isFinite(parameter)){rgb[index]=parameter;rgbSet=true;}continue;
  }
  if(word==='uc'){state.uc=number(parameter,0,16,1);continue;}
  if(word==='u'&&Number.isInteger(parameter)){
   unicodeSkip=0;append(String.fromCharCode(parameter<0?parameter+65536:parameter));unicodeSkip=state.uc;continue;
  }
  if(word==='plain'){state.style={...DEFAULT_RUN};state.fontId=defaultFont;state.hidden=false;continue;}
  if(word==='pard'){state.paragraph={...DEFAULT_PARAGRAPH,tabs:[]};continue;}
  if(word==='par'||word==='page'){finish();continue;}
  if(word in SPECIAL){append(SPECIAL[word]);continue;}
  if(word==='b'){state.style.bold=parameter!==0;continue;}if(word==='i'){state.style.italic=parameter!==0;continue;}
  if(word==='ul'){state.style.underline=parameter!==0;continue;}if(word==='ulnone'){state.style.underline=false;continue;}
  if(word==='v'){state.hidden=parameter!==0;continue;}
  if(word==='fs'){state.style.size=number(parameter/2,4,96,12);continue;}
  if(word==='cf'){state.style.color=colors[parameter]||'#000000';continue;}
  const alignment={ql:'left',qc:'center',qr:'right',qj:'justify'}[word];if(alignment){state.paragraph.align=alignment;continue;}
  const property={sb:'before',sa:'after',li:'indent',ri:'rightIndent',fi:'firstIndent'}[word];if(property&&Number.isFinite(parameter)){state.paragraph[property]=parameter/20;continue;}
  if(word==='tx'&&Number.isFinite(parameter)){if(state.paragraph.tabs.length<32)state.paragraph.tabs.push(parameter/20);continue;}
  if(word==='sl'&&Number.isFinite(parameter)){state.paragraph.lineHeight=Math.abs(parameter)/20;state.paragraph.lineHeightRule=parameter<0?'exact':'minimum';continue;}
  if(word==='slmult'&&parameter===1){state.paragraph.lineHeight=(state.paragraph.lineHeight||12)/12;state.paragraph.lineHeightRule='multiple';}
 }
 if(current)paragraphs.push(current);
 return normalizeRichText({paragraphs});
}

function escapeRtf(text){
 let result='';
 for(let i=0;i<text.length;i++){
  const code=text.charCodeAt(i),character=text[i];
  if(character==='\n')result+='\\line ';else if(character==='\t')result+='\\tab ';
  else if('\\{}'.includes(character))result+='\\'+character;
  else if(code>=32&&code<127)result+=character;
  else result+='\\u'+(code>32767?code-65536:code)+'?';
 }
 return result;
}
export function richTextToRtf(document){
 const rich=normalizeRichText(document),fonts=[...new Set(rich.paragraphs.flatMap(p=>p.runs.map(r=>r.font)))],colors=[...new Set(rich.paragraphs.flatMap(p=>p.runs.map(r=>r.color)))];
 let result='{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0{\\fonttbl'+fonts.map((name,index)=>'{\\f'+index+' '+name+';}').join('')+'}{\\colortbl;'+colors.map(color=>'\\red'+parseInt(color.slice(1,3),16)+'\\green'+parseInt(color.slice(3,5),16)+'\\blue'+parseInt(color.slice(5,7),16)+';').join('')+'}';
 const twips=n=>Math.round(n*20);
 for(const p of rich.paragraphs){
  result+='\\pard\\'+({left:'ql',center:'qc',right:'qr',justify:'qj'}[p.align])+'\\sb'+twips(p.before)+'\\sa'+twips(p.after)+'\\li'+twips(p.indent)+'\\ri'+twips(p.rightIndent)+'\\fi'+twips(p.firstIndent);
  if(p.lineHeight!==null)result+='\\sl'+(p.lineHeightRule==='multiple'?Math.round(p.lineHeight*240):twips(p.lineHeight)*(p.lineHeightRule==='exact'?-1:1))+'\\slmult'+(p.lineHeightRule==='multiple'?1:0);
  result+=p.tabs.map(tab=>'\\tx'+twips(tab)).join('')+' ';
  for(const [index,run]of p.runs.entries())result+='{\\f'+fonts.indexOf(run.font)+'\\fs'+Math.round(run.size*2)+'\\b'+Number(run.bold)+'\\i'+Number(run.italic)+'\\ul'+Number(run.underline)+'\\cf'+(colors.indexOf(run.color)+1)+' '+escapeRtf(run.text)+(index===p.runs.length-1?'\\par':'')+'}';
  result+='\n';
  if(result.length>65535)throw new RangeError('This rich-text document is too large to save.');
 }
 return result+'}';
}
