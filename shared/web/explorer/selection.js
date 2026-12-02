// Selection belongs to a folder view, independently of keyboard focus.
export function createExplorerSelection(list){
 let folder,selected=null;
 const items=()=>[...list.children].filter(item=>item.dataset.file!==undefined);
 const paint=()=>{for(const item of items()){
  const active=item.dataset.file===selected;
  item.classList.toggle('selected',active);item.setAttribute('aria-pressed',String(active));
 }};
 const select=event=>{
  const item=items().find(item=>item===event.target||item.contains(event.target));
  selected=item?.dataset.file??null;paint();
 };
 const pointerdown=event=>{if(event.button===0)select(event);};
 list.addEventListener('pointerdown',pointerdown);
 list.addEventListener('click',select);
 list.addEventListener('focusin',select);
 return {
  reconcile(nextFolder){
   if(nextFolder!==folder||!items().some(item=>item.dataset.file===selected))selected=null;
   folder=nextFolder;paint();
  },
  dispose(){list.removeEventListener('pointerdown',pointerdown);list.removeEventListener('click',select);list.removeEventListener('focusin',select);}
 };
}
