import {shellIconImage} from './windows-xp/shell-icon.js';
import {el} from './dom.js';
import {openDesktopMenu} from './desktop-menu.js';
import {createTaskClock} from './taskbar.js';

// Shared notification area. Each simulation owns and removes its own entry.
export function createSystemTray() {
 const icons=el('div',{class:'tray-icons','aria-label':'Notification icons'});
 const clock=createTaskClock();clock.className='tray-time';
 const node=el('div',{class:'task-clock task-tray'},icons,clock);
 const entries=new Map();
 const remove=id=>{
  const button=entries.get(id);if(!button)return;
  const menu=document.querySelector('.desktop-menu');
  if(menu?.menuAnchor===button)menu.dismiss();
  button.remove();entries.delete(id);
 };
 const update=(id,{label,badge}={})=>{
  const button=entries.get(id);if(!button)return;
  if(label!==undefined){button.dataset.hint=label;button.setAttribute('aria-label',label);}
  if(badge!==undefined){
   const counter=button.querySelector('.tray-counter');counter.textContent=badge??'';counter.hidden=badge===null;
   button.classList.toggle('has-counter',badge!==null);
  }
 };
 const add=({id,label,icon,activate,actions=[],badge=null})=>{
  remove(id);
  const button=el('button',{class:'tray-icon','data-hint':label,'aria-label':label,'aria-haspopup':actions.length?'menu':null,
   onclick:activate,oncontextmenu:event=>{event.preventDefault();event.stopPropagation();menu();},
   onkeydown:event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();menu();}}},
   shellIconImage(icon),el('span',{class:'tray-counter','aria-hidden':'true',hidden:true}));
  const menu=()=>{if(actions.length)return openDesktopMenu(button,actions.map(action=>el('button',{role:'menuitem',text:action.label,onclick:action.run})),'tray-menu',{dismissOnAnchor:true});};
  icons.append(button);entries.set(id,button);
  update(id,{badge});
  return ()=>remove(id);
 };
 return {node,add,update,get:id=>entries.get(id),reset:()=>{for(const id of entries.keys())remove(id);}};
}
