import {el} from './dom.js';
import {parseRtf,normalizeRichText,plainTextDocument,richTextToRtf} from './rtf.js';

const icon='/shared/windows-xp/hires/rtf.png';
const points=value=>Number.parseFloat(value)||0;
const hexColor=value=>/^#[0-9a-f]{6}$/i.test(value)?value:(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(value||'')?.slice(1).reduce((s,n)=>s+Number(n).toString(16).padStart(2,'0'),'#')||'#000000');

// Only text and a bounded set of paragraph/run properties cross this boundary.
// Browser markup, embedded objects and external resources are never persisted.
export function readWordPadDocument(root){
 const paragraphs=[];
 const base={font:'Times New Roman',size:12,bold:false,italic:false,underline:false,color:'#000000'};
 const readRun=(node,inherited,runs)=>{
  if(node.nodeType===3){runs.push({...inherited,text:node.textContent});return;}
  if(node.nodeType!==1||['SCRIPT','STYLE','IFRAME','OBJECT','IMG','SVG'].includes(node.tagName))return;
  if(node.tagName==='BR'){runs.push({...inherited,text:'\n'});return;}
  const s=node.style,style={...inherited};
  if(s.fontFamily)style.font=s.fontFamily.replace(/["']/g,'');
  if(s.fontSize)style.size=points(s.fontSize)*(s.fontSize.endsWith('px')?.75:1);
  if(s.fontWeight)style.bold=s.fontWeight==='bold'||Number(s.fontWeight)>=600;
  if(s.fontStyle)style.italic=s.fontStyle==='italic';
  if(s.textDecorationLine||s.textDecoration)style.underline=(s.textDecorationLine||s.textDecoration).includes('underline');
  if(s.color)style.color=hexColor(s.color);
  if(['B','STRONG'].includes(node.tagName))style.bold=true;
  if(['I','EM'].includes(node.tagName))style.italic=true;
  if(node.tagName==='U')style.underline=true;
  if(node.tagName==='SPAN'&&!node.childNodes.length)runs.push({...style,text:''});
  for(const child of node.childNodes)readRun(child,style,runs);
 };
 let inline=[];
 const flush=()=>{if(inline.length){paragraphs.push({runs:inline});inline=[];}};
 for(const node of root.childNodes){
  if(node.nodeType===1&&['P','DIV'].includes(node.tagName)){
   flush();const s=node.style,runs=[];readRun(node,base,runs);
   // A browser placeholder BR represents an empty paragraph, not two lines.
   if(!node.textContent){const empty=runs.find(run=>run.text==='')||{...base,text:''};runs.splice(0,runs.length,empty);}
   else if(runs.length===1&&runs[0].text==='\n')runs[0].text='';
   paragraphs.push({align:s.textAlign,before:points(s.marginTop),after:points(s.marginBottom),indent:points(s.marginLeft),rightIndent:points(s.marginRight),firstIndent:points(s.textIndent),
    lineHeight:node.dataset.lineHeight?Number(node.dataset.lineHeight):null,lineHeightRule:node.dataset.lineHeightRule,
    tabs:(node.dataset.tabs||'').split(',').filter(Boolean).map(Number),runs});
  }else readRun(node,base,inline);
 }
 flush();return normalizeRichText({version:1,paragraphs});
}

export function renderWordPadDocument(root,value){
 const rich=normalizeRichText(value);
 root.replaceChildren(...rich.paragraphs.map(paragraph=>{
  const p=el('p',{style:{textAlign:paragraph.align,marginTop:paragraph.before+'pt',marginBottom:paragraph.after+'pt',marginLeft:paragraph.indent+'pt',marginRight:paragraph.rightIndent+'pt',textIndent:paragraph.firstIndent+'pt'}});
  const size=Math.max(...paragraph.runs.map(run=>run.size),1);
  p.style.fontSize=size+'pt';p.style.fontFamily='"Times New Roman",Times,serif';
  if(paragraph.lineHeight){
   p.dataset.lineHeight=String(paragraph.lineHeight);p.dataset.lineHeightRule=paragraph.lineHeightRule;
   p.style.lineHeight=paragraph.lineHeightRule==='multiple'?String(paragraph.lineHeight):
    (paragraph.lineHeightRule==='exact'?paragraph.lineHeight:Math.max(paragraph.lineHeight,size*1.15))+'pt';
  }
  if(paragraph.tabs?.length){p.dataset.tabs=paragraph.tabs.join(',');p.style.tabSize=paragraph.tabs[0]+'pt';}
  for(const run of paragraph.runs)p.append(el('span',{text:run.text,style:{fontFamily:run.font,fontSize:run.size+'pt',fontWeight:run.bold?'700':'400',fontStyle:run.italic?'italic':'normal',textDecoration:run.underline?'underline':'none',color:run.color}}));
  if(!paragraph.runs.some(run=>run.text))p.append(el('br'));
  return p;
 }));return rich;
}

export class WordPad{
 constructor(wm,{id,title='Document - WordPad',content,richText,source,readOnly=false,onChange,icon:captionIcon=icon}={}){
  Object.assign(this,{wm,id,title,content,richText,source,readOnly,onChange,icon:captionIcon});
 }
 launch(){
  if(this.wm.windows.has(this.id)){this.wm.restore(this.id);return this.wm.windows.get(this.id);}
  const w=this.wm.open({id:this.id,title:this.title,width:Math.min(900,this.wm.stage.clientWidth-24),height:Math.min(600,this.wm.stage.clientHeight-24),minWidth:320,minHeight:180,
   className:'xp-dialog xp-notepad xp-wordpad',processName:'wordpad.exe',processMemory:5500,icon:this.icon,captionIcon:this.icon,resizable:true,maximize:true});
  const menu=el('div',{class:'notepad-menubar','aria-label':'WordPad menu'},...['File','Edit','View','Insert','Format','Help'].map(text=>el('span',{text})));
  const page=el('div',{class:'wordpad-page',role:'textbox',tabIndex:0,'aria-label':this.title.split(' - ')[0]+' contents','aria-multiline':'true'});
  const status=el('div',{class:'wordpad-status',role:'status'});
  let rich=plainTextDocument(''),value=this.content,ready=false;
  const setReadOnly=readOnly=>{this.readOnly=readOnly===true;page.contentEditable=String(!this.readOnly);page.setAttribute('aria-readonly',String(this.readOnly));status.textContent=this.readOnly?'Read-only':'Rich Text Document';};
  setReadOnly(this.readOnly);w.content.append(menu,page,status);
  const commit=()=>{
   if(!ready||this.readOnly)return;
   try{const next=readWordPadDocument(page),nextValue=richTextToRtf(next);this.onChange?.(nextValue);rich=next;value=nextValue;status.textContent='Rich Text Document';this.wm.changed();}
   catch(error){renderWordPadDocument(page,rich);status.textContent=error?.message||'Unable to save this document.';}
  };
  page.addEventListener('input',commit);
  const selection=()=>{const s=window.getSelection();return s?.rangeCount&&page.contains(s.getRangeAt(0).commonAncestorContainer)?s:null;};
  const insert=text=>{
   if(this.readOnly||!ready)return;
   const s=selection();if(!s)return;
   const range=s.getRangeAt(0);range.deleteContents();const node=document.createTextNode(text.slice(0,65536));range.insertNode(node);range.setStartAfter(node);range.collapse(true);s.removeAllRanges();s.addRange(range);commit();
  };
  page.addEventListener('paste',event=>{event.preventDefault();insert(event.clipboardData?.getData('text/plain')||'');});
  page.addEventListener('drop',event=>event.preventDefault());
  const moveSelection=(s,direction,unit,extend)=>{
   const anchor=s.anchorNode,anchorOffset=s.anchorOffset,backward=direction==='backward';
   if(typeof s.modify==='function')s.modify(extend?'extend':'move',direction,unit);
   else{
    // A text-position fallback keeps edits usable without Selection.modify.
    if(!extend&&!s.isCollapsed&&unit==='character'){
     const range=s.getRangeAt(0),node=backward?range.startContainer:range.endContainer,offset=backward?range.startOffset:range.endOffset;
     s.setBaseAndExtent(node,offset,node,offset);return;
    }
    const prefix=document.createRange();prefix.selectNodeContents(page);prefix.setEnd(s.focusNode,s.focusOffset);
    const value=page.textContent,at=prefix.toString().length;let next=at;
    if(unit==='documentboundary')next=backward?0:value.length;
    else if(unit==='lineboundary')next=backward?value.lastIndexOf('\n',at-1)+1:(value.indexOf('\n',at)<0?value.length:value.indexOf('\n',at));
    else if(unit==='word')next=backward?at-(value.slice(0,at).match(/\S*\s*$/u)?.[0].length||0):at+(value.slice(at).match(/^\s*\S*/u)?.[0].length||0);
    else if(unit==='line'){
     const start=value.lastIndexOf('\n',at-1)+1,end=value.indexOf('\n',at),column=at-start;
     if(backward){const previous=value.lastIndexOf('\n',Math.max(0,start-2))+1;next=start?Math.min(start-1,previous+column):0;}
     else{const following=end<0?value.length:end+1,last=value.indexOf('\n',following);next=Math.min(last<0?value.length:last,following+column);}
    }else next=backward?Math.max(0,at-([...value.slice(0,at)].at(-1)?.length||1)):Math.min(value.length,at+(value.codePointAt(at)>65535?2:1));
    const walker=document.createTreeWalker(page,4);let node,point=[page,backward?0:page.childNodes.length],left=next;
    while((node=walker.nextNode())){if(left<=node.textContent.length){point=[node,left];break;}left-=node.textContent.length;}
    s.setBaseAndExtent(extend?anchor:point[0],extend?anchorOffset:point[1],...point);
   }
   // Native selection movement must never escape into the simulated desktop.
   if(!page.contains(s.focusNode)||!page.contains(s.anchorNode)){
    const offset=backward?0:page.childNodes.length;
    s.setBaseAndExtent(extend?anchor:page,extend?anchorOffset:offset,page,offset);
   }
  };
  const deleteSelection=s=>{
   const range=s.getRangeAt(0);if(range.collapsed)return;
   const paragraph=node=>{while(node&&node.parentNode!==page)node=node.parentNode;return node&&['P','DIV'].includes(node.tagName)?node:null;};
   const start=paragraph(range.startContainer),end=paragraph(range.endContainer);
   range.deleteContents();
   // Deleting across a paragraph break joins the retained rich-text runs.
   if(start&&end&&start!==end&&start.parentNode===page&&end.parentNode===page){start.append(...end.childNodes);end.remove();}
   range.collapse(true);s.removeAllRanges();s.addRange(range);commit();
  };
  page.addEventListener('keydown',event=>{
   if(event.defaultPrevented||!ready)return;
   if(!event.isTrusted&&!event.metaKey&&!event.altKey){
    if(event.ctrlKey&&event.key.toLowerCase()==='a'){
     event.preventDefault();const s=window.getSelection(),range=document.createRange();range.selectNodeContents(page);s?.removeAllRanges();s?.addRange(range);return;
    }
    const direction=['ArrowLeft','ArrowUp','Home','PageUp','Backspace'].includes(event.key)?'backward':'forward';
    const units={ArrowLeft:event.ctrlKey?'word':'character',ArrowRight:event.ctrlKey?'word':'character',ArrowUp:'line',ArrowDown:'line',Home:event.ctrlKey?'documentboundary':'lineboundary',End:event.ctrlKey?'documentboundary':'lineboundary',PageUp:'line',PageDown:'line'};
    if(units[event.key]){
     event.preventDefault();const s=selection();if(!s)return;
     for(let i=0;i<(event.key.startsWith('Page')?8:1);i++)moveSelection(s,direction,units[event.key],event.shiftKey===true);
     return;
    }
    if(event.key==='Backspace'||event.key==='Delete'){
     event.preventDefault();if(this.readOnly)return;const s=selection();if(!s)return;
     if(s.isCollapsed)moveSelection(s,direction,event.ctrlKey?'word':'character',true);
     deleteSelection(s);return;
    }
   }
   if(this.readOnly)return;
   if(event.key==='Tab'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();insert('\t');}
   // Remote simulated key delivery does not invoke the browser's native edit.
   else if(!event.isTrusted&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&(event.key==='Enter'||[...event.key].length===1)){event.preventDefault();insert(event.key==='Enter'?'\n':event.key);}
  });
  const bookmark=()=>{
   const s=selection();if(!s)return undefined;
   const locate=node=>{const path=[];while(node!==page&&node?.parentNode){path.unshift([...node.parentNode.childNodes].indexOf(node));node=node.parentNode;}return node===page?path:null;};
   return {anchor:locate(s.anchorNode),anchorOffset:s.anchorOffset,focus:locate(s.focusNode),focusOffset:s.focusOffset};
  };
  const restoreBookmark=data=>{
   const locate=path=>Array.isArray(path)&&path.length<=32?path.reduce((node,i)=>Number.isInteger(i)&&i>=0?node?.childNodes[i]:null,page):null;
   const a=locate(data?.anchor),f=locate(data?.focus);if(!a||!f)return;
   const offset=(node,n)=>Math.max(0,Math.min(Number.isInteger(n)?n:0,node.nodeType===3?node.textContent.length:node.childNodes.length));
   page.focus();window.getSelection()?.setBaseAndExtent(a,offset(a,data.anchorOffset),f,offset(f,data.focusOffset));
  };
  w.documentEditor={getValue:()=>value,setReadOnly};
  w.sessionCapture=()=>({...(this.readOnly?{}:{richText:rich}),selection:bookmark(),focused:document.activeElement===page});
  w.sessionRestore=data=>{
   if(!this.readOnly&&data?.richText){try{const next=normalizeRichText(data.richText),nextValue=richTextToRtf(next);this.onChange?.(nextValue);rich=renderWordPadDocument(page,next);value=nextValue;}catch{}}
   if(data?.focused===true)restoreBookmark(data.selection);
  };
  w.ready=(this.source&&this.content===undefined?fetch(this.source).then(response=>{if(!response.ok)throw Error('Document unavailable');return response.text();}):Promise.resolve(this.content)).then(content=>{
   if(this.wm.windows.get(this.id)!==w)return;
   value=typeof content==='string'?content:'';
   rich=renderWordPadDocument(page,/^\s*\{\\rtf\d/i.test(value)?parseRtf(value):(this.richText||plainTextDocument(value)));
   ready=true;page.scrollTop=0;page.scrollLeft=0;
   if(this.wm.active===w.id){page.focus();const range=document.createRange();range.selectNodeContents(page);range.collapse(true);const s=window.getSelection();s?.removeAllRanges();s?.addRange(range);}
  }).catch(()=>{if(this.wm.windows.get(this.id)===w){page.textContent='Unable to open this local document.';setReadOnly(true);}});
  return w;
 }
}
