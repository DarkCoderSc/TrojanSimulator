import {el} from '/shared/dom.js';

export const columnWidth=value=>Math.max(16,Math.min(4096,Math.round(value)));

// Widths belong to this desktop session; resetting the environment clears them.
export function installListColumns(container,definitions) {
 const head=container.querySelector('.list-head'),headers=[...head.children];
 const widths=definitions.map(c=>columnWidth(c.Width??50));
 const automatic=new Set(definitions.flatMap((c,i)=>c.AutoSize?[i]:[]));
 const apply=()=>{
  const viewport=container.clientWidth;
  if(viewport&&automatic.size){
   const fixed=widths.reduce((sum,width,i)=>sum+(automatic.has(i)?0:width),0);
   for(const i of automatic)widths[i]=Math.max(50,Math.floor((viewport-fixed)/automatic.size));
  }
  const total=widths.reduce((sum,width)=>sum+width,0);
  head.style.width=Math.max(viewport,total)+'px';
  headers.forEach((header,i)=>{
   header.style.width=widths[i]+'px';header.style.flex='0 0 '+widths[i]+'px';
   header.querySelector('.column-resizer')?.setAttribute('aria-valuenow',String(widths[i]));
  });
  for(const row of container.querySelectorAll('.list-row')){
   row.style.width=total+'px';
   [...row.children].forEach((cell,i)=>{cell.style.width=widths[i]+'px';cell.style.flex='0 0 '+widths[i]+'px';});
  }
 };
 headers.forEach((header,index)=>{
  const grip=el('span',{class:'column-resizer',role:'separator',tabIndex:0,'aria-orientation':'vertical',
   'aria-label':'Resize '+(definitions[index].Caption||'unnamed')+' column','aria-valuemin':16,'aria-valuemax':4096});
  header.append(grip);
  grip.addEventListener('pointerdown',event=>{
   if(event.button!==0)return;
   event.preventDefault();event.stopPropagation();grip.focus();grip.setPointerCapture(event.pointerId);
   const start=event.clientX,width=widths[index],scale=container.getBoundingClientRect().width/container.offsetWidth;
   automatic.delete(index);
   const move=e=>{widths[index]=columnWidth(width+(e.clientX-start)/scale);apply();};
   const end=()=>{
    grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',end);grip.removeEventListener('pointercancel',end);
    if(grip.hasPointerCapture(event.pointerId))grip.releasePointerCapture(event.pointerId);
   };
   grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',end);grip.addEventListener('pointercancel',end);
  });
  grip.addEventListener('keydown',event=>{
   if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();automatic.delete(index);
   widths[index]=columnWidth(widths[index]+(event.key==='ArrowLeft'?-1:1)*(event.shiftKey?1:10));apply();
  });
 });
 container.applyColumns=apply;
 container.columnState=()=>({widths:[...widths],automatic:[...automatic]});
 container.restoreColumns=s=>{if(!Array.isArray(s?.widths))return;automatic.clear();s.widths.slice(0,widths.length).forEach((width,i)=>{if(typeof width==='number'&&Number.isFinite(width))widths[i]=columnWidth(width);});if(Array.isArray(s.automatic))for(const i of s.automatic)if(Number.isInteger(i)&&i>=0&&i<widths.length)automatic.add(i);apply();};
 const observer=new ResizeObserver(apply);observer.observe(container);apply();
 return ()=>observer.disconnect();
}
