import {el} from './dom.js';
import {installIconLayout} from './desktop-icon-layout.js';

export function marqueeBounds(a,b) {
 return {left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)};
}

export function intersects(a,b) {
 return a.right>a.left&&a.bottom>a.top&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
}

// Shared desktop behavior; program identities and launchers belong to each project.
export function installDesktopSelection(stage,icons,launch,{onContextMenu,onDelete,onLayoutChange=()=>{},enabled=()=>true,getDropTarget}={}) {
 let items=[...icons.querySelectorAll('[data-program]')];
 const selected=new Set();let anchor=0,cancelGesture,suppressClickUntil=0;
 const layout=installIconLayout(stage,icons,()=>items);
 const paint=()=>items.forEach(item=>{
  const active=selected.has(item.dataset.program);
  item.classList.toggle('selected',active);item.setAttribute('aria-pressed',String(active));
 });
 const selectOne=(item,additive=false,range=false)=>{
  const index=items.indexOf(item),id=item.dataset.program;
  if(range){selected.clear();items.slice(Math.min(anchor,index),Math.max(anchor,index)+1).forEach(n=>selected.add(n.dataset.program));}
  else if(additive){selected.has(id)?selected.delete(id):selected.add(id);anchor=index;}
  else {selected.clear();selected.add(id);anchor=index;}
  paint();
 };
 stage.tabIndex=0;stage.setAttribute('aria-label','Desktop');
 const pointerdown=event=>{
  if(!enabled()||event.button!==0||event.target.closest('.retro-window, .crystal-dock'))return;
  cancelGesture?.();
  const item=event.target.closest('.desktop-icon');
  if(item){
   const additive=event.ctrlKey||event.metaKey,retain=selected.has(item.dataset.program)&&!additive&&!event.shiftKey;
   if(!retain)selectOne(item,additive,event.shiftKey);
   const current=layout.layout();
   const dropTarget=getDropTarget?.(),fixed=node=>node.dataset.locked==='true'||node.dataset.position==='watermark';
   if(!current||(!dropTarget&&fixed(item))||!selected.has(item.dataset.program)||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
   const chosen=items.filter(node=>selected.has(node.dataset.program)),ids=chosen.map(node=>node.dataset.program);
   const moving=fixed(item)?[]:chosen.filter(node=>!fixed(node));
   const origin=stage.getBoundingClientRect(),scaleX=origin.width/stage.offsetWidth||1,scaleY=origin.height/stage.offsetHeight||scaleX;
   const doc=stage.ownerDocument,view=doc?.defaultView;
   let dragged=false,ghost,delta={x:0,y:0};
   const cleanup=()=>{
    stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerup',end);stage.removeEventListener('pointercancel',end);
    stage.removeEventListener('lostpointercapture',lostCapture);view?.removeEventListener('blur',cancel);
    doc?.removeEventListener('keydown',escape,{capture:true});
    if(stage.hasPointerCapture?.(event.pointerId))stage.releasePointerCapture(event.pointerId);
    ghost?.remove();
    moving.forEach(node=>{node.classList.remove('dragging');node.style.removeProperty('transform');});cancelGesture=null;
   };
   const move=e=>{
    if(e.pointerId!==event.pointerId)return;
    if(!enabled()){cancel();return;}
    const dx=e.clientX-event.clientX,dy=e.clientY-event.clientY;
    if(!dragged&&Math.max(Math.abs(dx),Math.abs(dy))<4)return;
    if(!dragged){
     dragged=true;stage.setPointerCapture(event.pointerId);
     // Keyboard focus can move to a body-mounted overflow menu during the drag.
     doc?.addEventListener('keydown',escape,{capture:true});
     if(fixed(item)){
      // Copy a fixed shortcut without displacing its desktop artwork.
      ghost=item.cloneNode(true);ghost.removeAttribute('data-program');ghost.setAttribute('aria-hidden','true');
      ghost.tabIndex=-1;ghost.style.pointerEvents='none';ghost.classList.add('dragging');icons.append(ghost);
     }
     moving.forEach(node=>node.classList.add('dragging'));
    }
    e.preventDefault();delta={x:dx/scaleX,y:dy/scaleY};
    const transform=`translate(${delta.x}px, ${delta.y}px)`;
    for(const node of moving)node.style.transform=transform;
    if(ghost)ghost.style.transform=transform;
    dropTarget?.externalDrag(e,ids);
   };
   const end=e=>{
    if(e.pointerId!==event.pointerId)return;
    cleanup();
    if(dragged){
     suppressClickUntil=Date.now()+250;
     const commit=e.type==='pointerup'&&enabled();
     const copied=commit&&dropTarget?.externalDrop(e,ids);
     dropTarget?.cancelExternalDrag();
     if(commit&&!copied&&moving.length&&layout.move(ids,item.dataset.program,delta))onLayoutChange();
     layout.layout();
    }
    else if(retain&&selected.size>1&&e.type!=='pointercancel')selectOne(item);
   };
   const cancel=()=>end({type:'pointercancel',pointerId:event.pointerId});
   const escape=e=>{
    if(e.key!=='Escape')return;
    e.preventDefault();e.stopImmediatePropagation();cancel();selected.clear();paint();
   };
   const lostCapture=e=>{if(e.target===stage&&e.pointerId===event.pointerId)cancel();};
   cancelGesture=cancel;view?.addEventListener('blur',cancel);stage.addEventListener('lostpointercapture',lostCapture);
   stage.addEventListener('pointermove',move);stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);return;
  }
  event.preventDefault();stage.focus({preventScroll:true});
  const additive=event.ctrlKey||event.metaKey||event.shiftKey,initial=new Set(additive?selected:[]);
  if(!additive){selected.clear();paint();}
  const origin=stage.getBoundingClientRect(),scale=origin.width/stage.offsetWidth;
  const point=e=>({x:Math.max(0,Math.min(stage.clientWidth,(e.clientX-origin.left)/scale)),y:Math.max(0,Math.min(stage.clientHeight,(e.clientY-origin.top)/scale))});
  const start=point(event),marquee=el('div',{class:'desktop-marquee','aria-hidden':'true',hidden:true});
  stage.append(marquee);stage.setPointerCapture(event.pointerId);
  const move=e=>{
   if(e.pointerId!==event.pointerId)return;
   const bounds=marqueeBounds(start,point(e));
   if(marquee.hidden&&Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)*scale<3)return;
   marquee.hidden=false;
   Object.assign(marquee.style,{left:bounds.left+'px',top:bounds.top+'px',width:(bounds.right-bounds.left)+'px',height:(bounds.bottom-bounds.top)+'px'});
   selected.clear();initial.forEach(id=>selected.add(id));
   for(const icon of items){
    const rect=icon.getBoundingClientRect();
    const local={left:(rect.left-origin.left)/scale,right:(rect.right-origin.left)/scale,top:(rect.top-origin.top)/scale,bottom:(rect.bottom-origin.top)/scale};
    if(intersects(bounds,local))selected.add(icon.dataset.program);
   }
   paint();
  };
  const end=e=>{
   if(e.pointerId!==event.pointerId)return;
   marquee.remove();stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerup',end);stage.removeEventListener('pointercancel',end);
   if(stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);
   cancelGesture=null;
  };
  cancelGesture=()=>end({pointerId:event.pointerId});
  stage.addEventListener('pointermove',move);stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);
 };
 stage.addEventListener('pointerdown',pointerdown);
 const keydown=event=>{
  if(!enabled()||event.target!==stage&&!event.target.closest('.desktop-icon'))return;
  const key=event.key;
  if(key==='Enter'){
   event.preventDefault();event.stopPropagation();if(event.repeat)return;
   for(const item of items)if(selected.has(item.dataset.program))launch(item.dataset.program);
  }else if(key==='Delete'&&onDelete&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
   event.preventDefault();event.stopPropagation();if(!event.repeat)onDelete([...selected]);
  }else if((event.ctrlKey||event.metaKey)&&key.toLowerCase()==='a'){
   event.preventDefault();items.forEach(item=>selected.add(item.dataset.program));paint();
  }else if(key==='Escape'){cancelGesture?.();selected.clear();paint();}
  else if(['ArrowDown','ArrowRight','ArrowUp','ArrowLeft','Home','End',' '].includes(key)){
   event.preventDefault();const current=Math.max(0,items.indexOf(event.target.closest('.desktop-icon')));
   const index=key==='Home'?0:key==='End'?items.length-1:key===' '?current:Math.max(0,Math.min(items.length-1,current+(['ArrowDown','ArrowRight'].includes(key)?1:-1)));
   const item=items[index];if(!item)return;
   if(!(event.ctrlKey||event.metaKey)||key===' ')selectOne(item,(event.ctrlKey||event.metaKey)&&key===' ',event.shiftKey);
   item.focus({preventScroll:true});
  }
 };
 stage.addEventListener('keydown',keydown);
 const contextmenu=event=>{
  const item=event.target.closest('.desktop-icon');if(!enabled()||!item||!onContextMenu)return;
  event.preventDefault();event.stopPropagation();
  if(!selected.has(item.dataset.program))selectOne(item);
  onContextMenu({item,ids:[...selected],event});
 };
 icons.addEventListener('contextmenu',contextmenu);
 const stopDraggedClick=event=>{if(Date.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}};
 icons.addEventListener('click',stopDraggedClick,true);icons.addEventListener('dblclick',stopDraggedClick,true);
 const preventNativeDrag=event=>event.preventDefault();icons.addEventListener('dragstart',preventNativeDrag);
 layout.layout();
 paint();
 return {snapshot:()=>[...selected],restore(ids){selected.clear();if(Array.isArray(ids))for(const id of ids)if(items.some(item=>item.dataset.program===id))selected.add(id);paint();},refresh(){cancelGesture?.();items=[...icons.querySelectorAll('[data-program]')];for(const id of selected)if(!items.some(item=>item.dataset.program===id))selected.delete(id);anchor=Math.min(anchor,Math.max(0,items.length-1));layout.layout();paint();},
  layout:()=>{cancelGesture?.();return layout.layout();},layoutSnapshot:()=>layout.snapshot(),restoreLayout:saved=>layout.restore(saved),resetLayout(){cancelGesture?.();layout.reset();onLayoutChange();},
  dispose(){cancelGesture?.();stage.removeEventListener('pointerdown',pointerdown);stage.removeEventListener('keydown',keydown);icons.removeEventListener('contextmenu',contextmenu);icons.removeEventListener('click',stopDraggedClick,true);icons.removeEventListener('dblclick',stopDraggedClick,true);icons.removeEventListener('dragstart',preventNativeDrag);}};
}
