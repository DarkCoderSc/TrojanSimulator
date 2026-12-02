import {fillList,place,surface,frameArea} from './controls.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const fraction=(value,fallback)=>typeof value==='number'&&Number.isFinite(value)?clamp(value,0,1):fallback;

// The original Recorded DFM supplies its controls and toolbar glyphs. Only
// synthetic records supplied by the simulator are displayed here.
export function attachRecordedPasswords(client,w){
 const body=w.get('Panel5'),toolbar=w.get('Panel1'),bottom=w.get('Panel2'),left=w.get('Panel3'),right=w.get('Panel4');
 const list=w.get('ListBox1'),edits=w.get('Memo1'),passwords=w.get('Memo2');
 const horizontal=w.get('RxSplitter1'),vertical=w.get('RxSplitter2');
 let rows=[],selected=null,topRatio=97/242,leftRatio=.49;
 const disposers=[];
 w.node.classList.add('client-recorded-passwords');
 for(const element of [body,bottom,left,right,list,edits,passwords])surface(element,'results','page');
 for(const name of ['Label1','Label2','Label3'])surface(w.get(name),'results','page');
 for(const element of [edits,passwords]){element.readOnly=true;element.spellcheck=false;element.wrap='off';}
 list.setAttribute('aria-label','Recorded windows');
 edits.setAttribute('aria-label','Recorded edit boxes');passwords.setAttribute('aria-label','Recorded passwords');
 horizontal.classList.add('recorded-splitter','recorded-splitter-horizontal');
 vertical.classList.add('recorded-splitter','recorded-splitter-vertical');

 const selection=()=>{
  const index=rows.findIndex(row=>row.id===selected),entry=rows[index];
  list.selection?.clear();
  [...list.children].forEach((node,i)=>{node.classList.toggle('selected',i===index);node.setAttribute('aria-selected',String(i===index));});
  if(index>=0){list.selection?.add(index);list.setAttribute('aria-activedescendant',list.children[index].id);}
  else list.removeAttribute('aria-activedescendant');
  edits.value=entry?.editBoxes.join('\n')||'';passwords.value=entry?.passwords.join('\n')||'';
 };
 const select=index=>{selected=rows[index]?.id??null;selection();};
 const listKey=event=>{
  if(!rows.length||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  const current=rows.findIndex(row=>row.id===selected);
  const index=event.key==='Home'?0:event.key==='End'?rows.length-1:clamp(current+(event.key==='ArrowUp'?-1:1),0,rows.length-1);
  select(index);list.children[index]?.scrollIntoView({block:'nearest'});
 };
 list.addEventListener('keydown',listKey);disposers.push(()=>list.removeEventListener('keydown',listKey));
 w.renderRecorded=(records,selectedId)=>{
  rows=Array.isArray(records)?records:[];
  if(selectedId!==undefined)selected=selectedId;
  if(!rows.some(row=>row.id===selected))selected=null;
  fillList(list,rows.map(row=>row.title),{onSelect:select});
  [...list.children].forEach((node,index)=>{node.id=w.id+'-recorded-'+index;});
  selection();
 };
 const dimensions=()=>{const frame=frameArea(w.width,w.height);return {width:Math.max(1,frame.width),height:Math.max(1,w.height-frame.bodyTop-frame.bottom)};};
 const bounds=axis=>{
  const d=dimensions(),size=(axis==='horizontal'?d.height:d.width)-3;
  const minimum=Math.min(axis==='horizontal'?32:64,Math.max(0,size/3));
  const maximum=Math.max(minimum,size-(axis==='horizontal'?44:minimum));
  return {size,min:minimum,max:maximum};
 };
 const layout=()=>{
  const {width,height}=dimensions(),h=bounds('horizontal'),v=bounds('vertical');
  const top=clamp(Math.round(h.size*topRatio),h.min,h.max),split=clamp(Math.round(v.size*leftRatio),v.min,v.max),lower=height-top-3;
  const frame=frameArea(w.width,w.height);place(toolbar,frame.left,frame.top,width,frame.toolbarBottom-frame.top);place(body,frame.left,frame.bodyTop,width,height);
  place(w.get('Label1'),0,0,width,13);place(list,0,13,width,Math.max(0,top-13));
  place(horizontal,0,top,width,3);place(bottom,0,top+3,width,lower);
  place(left,0,0,split,lower);place(vertical,split,0,3,lower);place(right,split+3,0,width-split-3,lower);
  place(w.get('Label2'),0,0,split,13);place(edits,0,13,split,Math.max(0,lower-13));
  place(w.get('Label3'),0,0,width-split-3,13);place(passwords,0,13,width-split-3,Math.max(0,lower-13));
  for(const [grip,value,limits] of [[horizontal,top,h],[vertical,split,v]]){
   grip.setAttribute('aria-valuenow',String(Math.round(value)));grip.setAttribute('aria-valuemin',String(Math.round(limits.min)));grip.setAttribute('aria-valuemax',String(Math.round(limits.max)));
  }
 };
 function installSplitter(grip,axis){
  grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-orientation',axis);
  grip.setAttribute('aria-label',axis==='horizontal'?'Resize recorded windows area':'Resize recorded edit boxes area');
  const set=value=>{const limits=bounds(axis),ratio=limits.size>0?clamp(value,limits.min,limits.max)/limits.size:.5;if(axis==='horizontal')topRatio=ratio;else leftRatio=ratio;layout();};
  let endDrag=()=>{};
  const down=event=>{
   if(event.button!==0)return;
   event.preventDefault();event.stopPropagation();endDrag();grip.focus();grip.setPointerCapture(event.pointerId);
   const pointer=event.pointerId,start=axis==='horizontal'?event.clientY:event.clientX;
   const initial=axis==='horizontal'?parseFloat(grip.style.top):parseFloat(grip.style.left);
   const rect=body.getBoundingClientRect(),logical=dimensions();
   const scale=axis==='horizontal'?rect.height/logical.height:rect.width/logical.width;
   const move=next=>{if(next.pointerId!==pointer)return;set(initial+((axis==='horizontal'?next.clientY:next.clientX)-start)/(scale||1));};
   endDrag=()=>{
    grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',endDrag);grip.removeEventListener('pointercancel',endDrag);grip.removeEventListener('lostpointercapture',endDrag);
    if(grip.hasPointerCapture(pointer))grip.releasePointerCapture(pointer);
    endDrag=()=>{};
   };
   grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',endDrag);grip.addEventListener('pointercancel',endDrag);grip.addEventListener('lostpointercapture',endDrag);
  };
  const key=event=>{
   const negative=axis==='horizontal'?'ArrowUp':'ArrowLeft',positive=axis==='horizontal'?'ArrowDown':'ArrowRight';
   if(![negative,positive,'Home','End'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();const limits=bounds(axis),current=Number(grip.getAttribute('aria-valuenow'));
   set(event.key==='Home'?limits.min:event.key==='End'?limits.max:current+(event.key===negative?-1:1)*(event.shiftKey?1:10));
  };
  grip.addEventListener('pointerdown',down);grip.addEventListener('keydown',key);
  disposers.push(()=>{endDrag();grip.removeEventListener('pointerdown',down);grip.removeEventListener('keydown',key);});
 }
 installSplitter(horizontal,'horizontal');installSplitter(vertical,'vertical');
 w.recordedAction=name=>{
  if(name==='ToolbarButton973')return client.passwords.refreshRecorded();
  if(name==='ToolbarButton971')return client.passwords.clearRecorded();
 };
 w.sessionCapture=()=>({selected,topRatio,leftRatio});
 w.sessionRestore=s=>{
  selected=typeof s?.selected==='string'?s.selected.slice(0,100):null;
  topRatio=fraction(s?.topRatio,97/242);leftRatio=fraction(s?.leftRatio,.49);layout();selection();
 };
 w.onResize=layout;w.disposers??=[];w.disposers.push(()=>disposers.forEach(dispose=>dispose()));layout();selection();
}
