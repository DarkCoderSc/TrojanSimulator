import {createListTypeAhead} from '../list-typeahead.js';

// Selection belongs to a folder view, independently of keyboard focus.
export function createExplorerSelection(list){
 let folder,selected=null;
 const search=createListTypeAhead();
 const items=()=>[...list.children].filter(item=>item.dataset.file!==undefined);
 const paint=()=>{
  list.tabIndex=selected===null?0:-1;
  for(const item of items()){
   const active=item.dataset.file===selected;
   item.tabIndex=active?0:-1;
   item.classList.toggle('selected',active);item.setAttribute('aria-pressed',String(active));
  }
 };
 const select=event=>{
  const item=items().find(row=>row===event.target||row.contains(event.target));
  selected=item?.dataset.file??null;paint();return item;
 };
 const pointerdown=event=>{if(event.button===0){search.reset();select(event);}};
 const click=event=>{
  const item=select(event);
  // Safari doesn't focus a button when clicked. Send the next keystroke to
  // the same folder item (or the empty view when the user clicked its floor).
  if(event.detail>0)(item||list).focus({preventScroll:true});
 };
 const focusout=event=>{if(!list.contains(event.relatedTarget))search.reset();};
 const keydown=event=>{
  if(event.defaultPrevented||event.isComposing||event.metaKey)return;
  const key=event.key,printable=[...key].length===1;
  if(!printable&&(event.ctrlKey||event.altKey))return;
  const rows=items();if(!rows.length)return;
  const index=rows.findIndex(row=>row.dataset.file===selected);
  let next;
  if(printable){
   next=search.match(event,rows.map(row=>row.getAttribute('aria-label')),index);
   if(next===null)return;
  }else{
   switch(key){
    case 'Home':next=0;break;
    case 'End':next=rows.length-1;break;
    case 'ArrowLeft':next=Math.max(0,index-1);break;
    case 'ArrowRight':next=Math.min(rows.length-1,index+1);break;
    case 'ArrowUp':case 'ArrowDown':{
     const nextRow=rows.findIndex(row=>row.offsetTop!==rows[0].offsetTop);
     const columns=nextRow===-1?rows.length:nextRow;
     next=index;
     if(index<0)next=0;
     else if(key==='ArrowUp'&&index>=columns)next=index-columns;
     else if(key==='ArrowDown'&&(Math.floor(index/columns)+1)*columns<rows.length)next=Math.min(index+columns,rows.length-1);
     break;
    }
    default:return;
   }
   search.reset();
  }
  event.preventDefault();event.stopPropagation();
  if(next>=0){rows[next].focus({preventScroll:true});rows[next].scrollIntoView({block:'nearest',inline:'nearest'});}
 };
 list.addEventListener('pointerdown',pointerdown);
 list.addEventListener('click',click);
 list.addEventListener('focusin',select);
 list.addEventListener('focusout',focusout);
 list.addEventListener('keydown',keydown);
 return {
  reconcile(nextFolder,focusedFile){
   const entries=items();
   if(nextFolder!==folder){selected=null;search.reset();}
   else if(!entries.some(item=>item.dataset.file===selected))selected=null;
   folder=nextFolder;paint();
   if(focusedFile)(entries.find(item=>item.dataset.file===focusedFile)||list).focus({preventScroll:true});
  },
  dispose(){list.removeEventListener('pointerdown',pointerdown);list.removeEventListener('click',click);list.removeEventListener('focusin',select);list.removeEventListener('focusout',focusout);list.removeEventListener('keydown',keydown);}
 };
}
