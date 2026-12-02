import {text,number,list,record} from './data.js';

export const MAX_SAVED_WINDOWS=64;

const fields=w=>[...w.content.querySelectorAll('input:not([type=file]),textarea,select')];
// Some SubSeven spin edits prohibit typing but remain editable through arrows.
// Read-only logs/documents still never become restored input fields.
const persistedField=n=>n.dataset?.sessionExclude!=='true'&&(!n.readOnly||(n.tagName==='INPUT'&&n.type==='number'&&n.classList.contains('vcl-flat-spin')));
const fieldKey=(node,index)=>[index,node.tagName,node.dataset?.simulatedPassword==='true'?'password':node.type||'',node.closest('[data-control]')?.dataset.control||node.id||node.getAttribute('aria-label')||''].join(':');
const scrollHistory=new WeakMap();
function captureScroll(root,periodic){
 let history=scrollHistory.get(root);
 if(!history&&root.addEventListener){
  history={targets:new WeakSet(),active:false};
  root.addEventListener('scroll',event=>{
   if(event.target===root)return;
   history.targets.add(event.target);history.active=true;
  },true);
  scrollHistory.set(root,history);
  periodic=false; // Seed the window, including elements scrolled before the first checkpoint.
 }
 if(periodic&&history&&!history.active)return [];
 const candidates=periodic&&history?history.targets:null,points=[],targets=new WeakSet();
 const nodes=root.querySelectorAll('*');
 for(let i=0;i<nodes.length;i++){
  const node=nodes[i];
  if(candidates&&!candidates.has(node))continue;
  const x=node.scrollLeft,y=node.scrollTop;
  if(x||y){
   targets.add(node);
   if(points.length<128)points.push({i,x,y});
  }
 }
 if(history){history.targets=targets;history.active=points.length>0;}
 return points;
}
export function captureWindows(wm,{periodic=false}={}){
 if(wm.windows.size>MAX_SAVED_WINDOWS)throw Error('Too many open windows to save');
 return [...wm.windows.values()].map(w=>{
  const snapshot={id:w.id,parent:w.parent,form:w.form,
  x:w.x,y:w.y,width:w.width,height:w.height,z:w.z,minimized:w.minimized,rolledUp:!!w.rolledUp,maximized:!!w.maximized,restoreBounds:w.restoreBounds,
  recipe:w.sessionRecipe,data:w.sessionCapture?.(),
  interaction:{hidden:!!w.remoteHidden,disabled:!!w.inputDisabled,closeDisabled:!!w.closeDisabled,caption:typeof w.captionOverride==='string'?w.captionOverride.slice(0,256):undefined}};
  const controls=fields(w),focused=controls.indexOf(document.activeElement);
  return {...snapshot,
  focusedField:focused>=0?fieldKey(controls[focused],focused):undefined,
  fields:controls.slice(0,512).flatMap((n,index)=>persistedField(n)?[{key:fieldKey(n,index),value:n.type==='checkbox'||n.type==='radio'?n.checked:text(n.value,65536),
   caret:typeof n.selectionStart==='number'?{start:n.selectionStart,end:n.selectionEnd,direction:n.selectionDirection}:undefined}]:[]),
  scroll:captureScroll(w.content,periodic),
  selections:[...w.content.querySelectorAll('.vcl-listview,.vcl-listbox')].map(n=>({name:n.dataset.control,rows:[...(n.selection||[])]})),
  columns:[...w.content.querySelectorAll('.vcl-listview')].map(n=>({name:n.dataset.control,state:n.columnState?.()})),
  tabs:[...w.content.querySelectorAll('[role=tab]')].flatMap((n,i)=>n.getAttribute('aria-selected')==='true'?[i]:[])
  };
 });
}
export async function restoreWindows(wm,saved,open,active){
 const pending=list(saved,MAX_SAVED_WINDOWS).filter(s=>s&&typeof s.id==='string'&&s.id.length<=300);
 const restored=[];
 // Parents before children; unknown recipes are skipped, never evaluated.
 for(let pass=0;pass<4&&pending.length;pass++)for(const s of [...pending]){
  if(s.parent&&!wm.windows.has(s.parent))continue;
  pending.splice(pending.indexOf(s),1);
  try{if(!wm.windows.has(s.id))await open(s);}catch{continue;}
  const w=wm.windows.get(s.id);if(!w)continue;
  // Some windows build all their controls synchronously, then load media.
  if(!w.sessionFieldsReady)await w.ready;
  const tabs=[...w.content.querySelectorAll('[role=tab]')];for(const i of list(s.tabs,20))if(Number.isInteger(i))tabs[i]?.click();
  const controls=fields(w),byKey=new Map(controls.map((n,i)=>[fieldKey(n,i),n]));
  for(const item of list(s.fields,512)){
   const n=byKey.get(item?.key);if(!n||!persistedField(n)||n.type==='file')continue;
   if(n.type==='checkbox'||n.type==='radio'){if(typeof item.value!=='boolean')continue;n.checked=item.value;}
   else {if(typeof item.value!=='string')continue;if(n.tagName==='SELECT'&&![...n.options].some(o=>o.value===item.value))continue;n.value=text(item.value,65536);}
   n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));
   if(typeof n.selectionStart==='number'&&item.caret){const caret=record(item.caret);n.setSelectionRange(number(caret.start,0,n.value.length),number(caret.end,0,n.value.length),caret.direction==='backward'?'backward':'forward');}
  }
  w.sessionRestore?.(record(s.data),list(s.scroll,128));
  for(const item of list(s.selections,128)){
   const n=[...w.content.querySelectorAll('[data-control]')].find(n=>n.dataset.control===item?.name);if(!n?.selection)continue;
   n.selection.clear();for(const row of n.querySelectorAll('.list-row.selected')){row.classList.remove('selected');row.setAttribute('aria-selected','false');}
   const selected=list(item.rows,512);
   if(selected.length){
    const rows=n.querySelectorAll('.list-row');
    for(const index of selected)if(Number.isInteger(index)&&index>=0&&index<rows.length){
     n.selection.add(index);rows[index].classList.add('selected');rows[index].setAttribute('aria-selected','true');
    }
   }
  }
  for(const column of list(s.columns,64)){const n=[...w.content.querySelectorAll('.vcl-listview')].find(n=>n.dataset.control===column?.name);n?.restoreColumns?.(column.state);}
  const bounds=record(s.maximized?s.restoreBounds:s);
  wm.setBounds(w,{x:number(bounds.x,0,wm.stage.clientWidth),y:number(bounds.y,0,wm.stage.clientHeight),
   width:w.resizable?number(bounds.width,w.minWidth||120,Math.max(w.minWidth||120,wm.stage.clientWidth),w.width):w.width,
   height:w.resizable?number(bounds.height,w.minHeight||80,Math.max(w.minHeight||80,wm.stage.clientHeight),w.height):w.height});
  if(s.maximized===true&&w.maximize&&!w.maximized)wm.toggleMaximize(w.id);
  const scroll=list(s.scroll,128);
  if(scroll.length){
   const nodes=w.content.querySelectorAll('*');
   for(const item of scroll)if(Number.isInteger(item?.i)&&item.i>=0&&item.i<nodes.length){
    nodes[item.i].scrollLeft=number(item.x);nodes[item.i].scrollTop=number(item.y);
   }
  }
  restored.push([w,s]);
 }
 for(const [w,s]of restored.sort((a,b)=>number(a[1].z)-number(b[1].z))){
  const interaction=record(s.interaction);
  if(typeof interaction.caption==='string'){w.captionOverride=text(interaction.caption,256);wm.setTitle(w.id,w.captionOverride);}
  wm.focus(w.id);if(w.captionRollup&&s.rolledUp===true&&!w.rolledUp)wm.toggleRollup(w.id);if(s.minimized===true)wm.minimize(w.id);
  if(interaction.closeDisabled===true)wm.setCloseEnabled(w.id,false);
  if(interaction.disabled===true)wm.setEnabled(w.id,false);
  if(interaction.hidden===true)wm.setHidden(w.id,true);
 }
 if(typeof active==='string'&&wm.windows.has(active)&&!wm.windows.get(active).minimized&&!wm.windows.get(active).inputDisabled&&!wm.isHidden(wm.windows.get(active))){
  wm.focus(active);const entry=restored.find(([w])=>w.id===active);
  if(entry){const [w,s]=entry,n=fields(w).find((n,i)=>fieldKey(n,i)===s.focusedField);if(n)setTimeout(()=>{if(wm.active===w.id&&n.isConnected&&!n.disabled&&!n.closest('[inert]'))n.focus({preventScroll:true});},0);}
 }
 else if(active===null){wm.active=null;for(const w of wm.windows.values()){w.node.classList.remove('active');w.task?.classList.remove('active');}}
}
