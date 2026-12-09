import {updateShellIconOutline} from './windows-xp/shell-icon.js';
import {el} from './dom.js';
import {openDesktopMenu,desktopMenuGeometry,desktopMenuPosition} from './desktop-menu.js';

const applicationNames={'notepad.exe':'Notepad','cmd.exe':'Command Prompt','iexplore.exe':'Internet Explorer',
 'explorer.exe':'Windows Explorer','modplug.exe':'ModPlug Player','rundll32.exe':'Windows Picture and Fax Viewer'};
export const TASK_GROUP_HOVER_DELAY=1600;

// Application identity is independent from the changing document/window title.
// Unidentified windows retain their own button; modal children use their owner.
export function taskIdentity(w){
 const explicit=w.taskGroup;
 if(explicit&&typeof explicit.id==='string')return {key:'app:'+explicit.id,label:explicit.label||explicit.id,icon:explicit.icon||w.icon};
 if(explicit!==false&&w.processName){const name=w.processName.toLowerCase();return {key:'process:'+name,label:applicationNames[name]||w.processName.replace(/\.exe$/i,''),icon:w.icon};}
 return {key:'window:'+w.id,label:w.title||w.form||w.id,icon:w.icon};
}
export function collectTaskGroups(windows,{active,isHidden=()=>false}={}){
 const groups=new Map();let owner=windows.get(active);const seen=new Set();
 while((owner?.parent||owner?.owner)&&windows.has(owner.parent||owner.owner)&&!seen.has(owner.id)){seen.add(owner.id);owner=windows.get(owner.parent||owner.owner);}
 for(const w of windows.values()){
  if(w.parent||w.taskbar===false)continue;
  const identity=taskIdentity(w);
  if(!groups.has(identity.key))groups.set(identity.key,{...identity,members:[],visible:[],active:false});
  const group=groups.get(identity.key);group.members.push(w);
  if(isHidden(w))continue;
  group.visible.push(w);if(owner===w&&!w.minimized)group.active=true;
 }
 return groups;
}

export class TaskbarGroups{
 constructor(wm,{makeElement=el,openMenu=openDesktopMenu,geometry=desktopMenuGeometry,position=desktopMenuPosition,
  schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
  Object.assign(this,{wm,makeElement,openMenu,geometry,position,schedule,cancel,groups:new Map(),menu:null,hoverTimer:null,leaveTimer:null});
 }
 clearTimers(){this.cancel(this.hoverTimer);this.cancel(this.leaveTimer);this.hoverTimer=this.leaveTimer=null;}
 makeGroup(key){
  const e=this.makeElement,icon=e('img',{alt:'',draggable:false,onload:updateShellIconOutline,onerror:updateShellIconOutline}),label=e('span',{class:'task-label'}),
   mark=e('span',{class:'task-group-mark','aria-hidden':'true',hidden:true}),button=e('button',{class:'task','data-task-group':key},icon,label,mark);
  const entry={key,button,iconNode:icon,labelNode:label,mark,visible:[],members:[]};
  button.addEventListener('click',()=>{
   this.clearTimers();
   if(entry.visible.length>1){if(this.menu?.group===entry)this.menu.node.dismiss();else this.showMenu(entry);return;}
   this.menu?.node.dismiss();const w=entry.visible[0];if(!w)return;
   if(w.minimized||w.rolledUp)this.wm.restore(w.id);else if(this.wm.active===w.id)this.wm.minimize(w.id);else this.wm.focus(w.id);
  });
  button.addEventListener('contextmenu',event=>{event.preventDefault();event.stopPropagation();this.showMenu(entry);});
  button.addEventListener('pointerenter',event=>{
   this.clearTimers();if(event.pointerType==='touch'||entry.visible.length<2)return;
   this.hoverTimer=this.schedule(()=>{this.hoverTimer=null;this.showMenu(entry);},TASK_GROUP_HOVER_DELAY);
  });
  button.addEventListener('pointerleave',()=>{this.cancel(this.hoverTimer);this.hoverTimer=null;if(this.menu?.group===entry)this.scheduleDismiss();});
  button.addEventListener('keydown',event=>{
   if(!['ArrowUp','ArrowDown','ContextMenu'].includes(event.key)&&!(event.shiftKey&&event.key==='F10'))return;
   event.preventDefault();event.stopPropagation();this.showMenu(entry,true);
  });
  this.wm.tasks.append(button);return entry;
 }
 sync(){
  const current=collectTaskGroups(this.wm.windows,{active:this.wm.active,isHidden:w=>this.wm.isHidden(w)});
  for(const [key,entry]of this.groups)if(!current.has(key)){
   if(this.menu?.group===entry)this.menu.node.dismiss();entry.button.remove();this.groups.delete(key);this.clearTimers();
  }
  for(const [key,group]of current){
   let entry=this.groups.get(key);if(!entry){entry=this.makeGroup(key);this.groups.set(key,entry);}
   const previous=entry.signature;Object.assign(entry,group);
   entry.signature=group.visible.map(w=>`${w.id}\0${w.title}\0${!!w.minimized}\0${!!w.inputDisabled}`).join('\n');
   const multiple=group.visible.length>1,first=group.visible[0],label=multiple?group.label:first?.title||first?.form||group.label;
   entry.labelNode.textContent=label;entry.iconNode.src=group.icon||first?.icon||'/shared/windows-xp/png/executable-16.png';
   entry.iconNode.hidden=!group.icon&&!first?.icon;entry.mark.hidden=!multiple;
   entry.button.hidden=!group.visible.length;entry.button.classList.toggle('task-grouped',multiple);entry.button.classList.toggle('active',group.active);
   entry.button.setAttribute('aria-label',multiple?`${label} (${group.visible.length} windows)`:label);
   entry.button.setAttribute('aria-haspopup',multiple?'menu':'false');
   entry.button.dataset.hint=multiple?`${label} — ${group.visible.length} windows`:label;
   for(const w of group.members)w.task=entry.button;
   if(this.menu?.group===entry){
    if(!group.visible.length)this.menu.node.dismiss();else if(previous!==entry.signature)this.renderMenu(entry,this.menu.node);
   }
  }
 }
 scheduleDismiss(){this.cancel(this.leaveTimer);this.leaveTimer=this.schedule(()=>this.menu?.node.dismiss(),300);}
 showMenu(entry,keyboard=false){
  this.clearTimers();
  if(!entry.visible.length||entry.button.closest('[inert]')||!entry.button.getClientRects().length)return;
  if(this.menu?.group===entry){if(keyboard)this.menu.node.querySelector('button:not(:disabled)')?.focus();return;}
  this.menu?.node.dismiss();
  const node=this.openMenu(entry.button,[],'task-group-menu',{onDismiss:()=>{if(this.menu?.group===entry)this.menu=null;this.clearTimers();}});if(!node)return;
  this.menu={group:entry,node};node.setAttribute('aria-label',entry.labelNode.textContent+' windows');
  node.addEventListener('pointerenter',()=>{this.cancel(this.leaveTimer);this.leaveTimer=null;});
  node.addEventListener('pointerleave',()=>this.scheduleDismiss());
  this.renderMenu(entry,node);if(keyboard)node.querySelector('button:not(:disabled)')?.focus();
 }
 renderMenu(entry,node){
  const focused=node.querySelector('button:focus')?.dataset.taskWindow,e=this.makeElement;
  node.replaceChildren(...entry.visible.map(w=>e('button',{role:'menuitem','data-task-window':w.id,disabled:!!w.inputDisabled,
   'aria-label':w.title||w.form||w.id,onclick:()=>{node.dismiss();this.wm.restore(w.id);}},
   e('img',{src:w.icon||entry.iconNode.src,alt:'',draggable:false,onload:updateShellIconOutline,onerror:updateShellIconOutline}),e('span',{class:'task-group-window-title',text:w.title||w.form||w.id}),
   w.minimized?e('span',{class:'task-group-window-state','aria-hidden':'true',text:'minimized'}):null)));
  const geometry=this.geometry(entry.button),rect=entry.button.getBoundingClientRect();
  node.style.maxHeight=Math.max(26,(rect.top-geometry.bounds.top-8)/geometry.scale)+'px';
  const pos=this.position(geometry,rect,node.offsetWidth,node.offsetHeight,{start:true});
  node.style.left=pos.left+'px';node.style.top=pos.top+'px';
  if(focused)[...node.querySelectorAll('button')].find(b=>b.dataset.taskWindow===focused)?.focus({preventScroll:true});
 }
 dispose(){this.menu?.node.dismiss();this.clearTimers();for(const entry of this.groups.values())entry.button.remove();this.groups.clear();}
}
