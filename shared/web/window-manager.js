import {shellIconImage} from './windows-xp/shell-icon.js';
import {el} from './dom.js';
import {resizeBounds} from './window-geometry.js';
import {playDialogSound,prepareDialogSound} from './dialog-sound.js';
import {TaskbarGroups} from './taskbar-groups.js';
import {desktopHostControl,focusSimulatedControl} from './desktop-menu.js';
import {upgradeFileIcon} from './windows-xp/file-icons.js';

const editable = target => (target.closest?target:target.parentElement)?.closest('input, textarea, [contenteditable="true"]');
const MODAL_DING_DELAY_MS=250;

export class WindowManager {
 constructor(stage,tasks,scale=()=>1) {
  Object.assign(this,{stage,tasks,scale,windows:new Map(),z:10,listeners:new Set()});
  this.taskbarGroups=new TaskbarGroups(this);
  // Desktop controls must not start browser selection or native image drags.
  document.addEventListener('dragstart',event=>event.preventDefault());
  for(const type of ['dragenter','dragover','drop'])document.addEventListener(type,event=>event.preventDefault());
  document.addEventListener('selectstart',event=>{if(!editable(event.target))event.preventDefault();});
  document.addEventListener('contextmenu',event=>event.preventDefault(),true);
  document.addEventListener('auxclick',event=>event.preventDefault());
  document.addEventListener('mousedown',event=>{if(event.button===1)event.preventDefault();});
  document.addEventListener('keydown',event=>this.keydown(event));
  stage.addEventListener('pointerdown',event=>{
   if(event.target.closest('.retro-window'))return;
   for(const w of this.windows.values()){w.node.classList.remove('active');w.task?.classList.remove('active');}
   this.active=null;
  });
 }
 children(id) {return [...this.windows.values()].filter(w=>w.parent===id);}
 // Ownership and modality are independent: modeless tools belong to an
 // application without preventing its other windows from receiving input.
 ownerOf(w){return this.windows.get(w?.parent||w?.owner);}
 belongsTo(w,id){
  const seen=new Set();
  while(w&&!seen.has(w.id)){if(w.id===id)return true;seen.add(w.id);w=this.ownerOf(w);}
  return false;
 }
 applicationRoot(w){
  const seen=new Set();let root=w;
  while(root&&!seen.has(root.id)){seen.add(root.id);const owner=this.ownerOf(root);if(!owner)break;root=owner;}
  return root?.id;
 }
 modalBlocker(w){
  if(!w)return null;
  const root=this.applicationRoot(w);
  const modal=[...this.windows.values()].filter(candidate=>candidate.parent&&candidate.modalScope==='application'&&
   this.applicationRoot(candidate)===root).at(-1);
  return (modal&&!this.belongsTo(w,modal.id)?modal:null)||this.children(w.id).at(-1)||null;
 }
 refreshBlocked(){for(const w of this.windows.values())this.updateBlocked(w);}
 redirectBlockedInput(w,attention){
  if(this.isHidden(w)||w.minimized)return;
  this.focus(w.id);
  const modal=this.windows.get(this.active);
  if(!modal||modal.inputDisabled||modal.minimized||this.isHidden(modal)||this.applicationRoot(w)!==this.applicationRoot(modal)||this.modalBlocker(modal))return;
  if(!modal.node.contains(document.activeElement)){
   const controls=[...modal.node.querySelectorAll('input,textarea,select,button,[tabindex="0"]')].filter(n=>!n.disabled&&n.offsetParent!==null&&!n.closest('[inert]'));
   const target=controls.includes(modal.lastFocusedControl)?modal.lastFocusedControl:controls[0];
   focusSimulatedControl(target||modal.node,this.stage);
  }
  if(!attention)return;
  if(modal.attentionTimer===undefined){
   modal.node.classList.add('modal-attention');
   modal.attentionTimer=setTimeout(()=>{modal.node.classList.remove('modal-attention');delete modal.attentionTimer;},720);
  }
  // Unlock audio on the gesture, then wait for a pause in blocked clicks.
  prepareDialogSound(this,'attention');
  clearTimeout(modal.dingTimer);
  modal.dingTimer=setTimeout(()=>{
   delete modal.dingTimer;
   if(this.active===modal.id&&!modal.inputDisabled&&!modal.node.hidden&&!this.modalBlocker(modal))playDialogSound(this,'attention');
  },MODAL_DING_DELAY_MS);
 }
 rememberButtonFocus(w,target){
  if(w.buttonFocus!=='classic'||!w.content.contains(target))return;
  const button=target.closest?.('.xp-button');
  if(button&&!button.disabled){
   if(w.focusedButton!==button){w.focusedButton?.classList.remove('xp-button-default','xp-button-focus');w.focusedButton=button;}
   button.classList.add('xp-button-default','xp-button-focus');
  }else w.focusedButton?.classList.remove('xp-button-focus');
 }
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 changed(){this.taskbarGroups?.sync();this.listeners?.forEach(fn=>fn());}
 setTitle(id,title){
  const w=this.windows.get(id);if(!w)return;
  const name=title.trim()||w.form||id;
  w.title=title;
  w.node.setAttribute('aria-label',name);
  w.chrome.querySelector('.window-title').textContent=title;
  w.chrome.setAttribute('aria-label','Move '+name);
  w.chrome.querySelector('.close')?.setAttribute('aria-label','Close '+name);
  w.chrome.querySelector('.minimize')?.setAttribute('aria-label','Minimize '+name);
  w.chrome.querySelector('.maximize')?.setAttribute('aria-label',(w.maximized?'Restore ':'Maximize ')+name);
  w.node.querySelector('.resize-grip')?.setAttribute('aria-label','Resize '+name);
  this.changed();
 }
 keydown(event) {
  if(desktopHostControl(event.target,this.stage?.closest?.('.desktop-shell')))return;
  // Keep browser save/find/print/select-all actions out of the embedded desktop.
  const field=editable(event.target),command=event.ctrlKey||event.metaKey;
  if(command&&(['s','f','g','p'].includes(event.key.toLowerCase())||(!field&&event.key.toLowerCase()==='a')))event.preventDefault();
  if(!field&&(event.key==='Backspace'||(event.key===' '&&!event.target.closest('button'))))event.preventDefault();
  const popup=document.querySelector('.popup-menu');
  if(event.key==='Escape'&&popup){popup.dismiss();popup.menuAnchor.focus();event.preventDefault();return;}
  const active=this.windows.get(this.active);
  if(event.key==='Escape'&&active?.parent){event.preventDefault();if(active.onRequestClose)this.requestClose(active.id);else this.close(active.id);return;}
  if(event.key!=='Tab'||!active?.parent)return;
  const nodes=[...active.node.querySelectorAll('button,input,textarea,select,[tabindex="0"]')].filter(n=>!n.disabled&&n.offsetParent!==null&&!n.closest('[inert]'));
  if(!nodes.length)return;
  const index=nodes.indexOf(document.activeElement);
  if(index<0||(event.shiftKey&&index===0)||(!event.shiftKey&&index===nodes.length-1)){
   event.preventDefault();nodes[event.shiftKey?nodes.length-1:0].focus();
  }
 }
 open(options) {
  if(this.windows.has(options.id)){this.restore(options.id);return this.windows.get(options.id);}
  // Caption artwork can intentionally differ from the classic executable icon
  // used by desktop files. A null caption suppresses the icon entirely.
  options={...options,icon:upgradeFileIcon(options.icon),captionIcon:options.captionIcon==='/shared/windows-xp/hires/application-window.png'?options.captionIcon:upgradeFileIcon(options.captionIcon,16)};
  const {id,title='',width,height,parent=null,icon='',minimize=true,closable=true}=options;
  const node=el('section',{class:'retro-window '+(options.className||'xp-dialog'),role:'dialog','aria-label':title.trim()||options.form||id,'aria-modal':parent?'true':null,tabIndex:-1});
  node.dataset.window=id;
  const content=el('div',{class:'window-content'});
  // Legacy applications can retain classic client controls while their frame
  // continues to follow the desktop theme. Only known factory options opt in.
  if(options.contentTheme==='classic')content.dataset.contentTheme='classic';
  const chrome=el('header',{class:'window-titlebar',tabIndex:0,'aria-label':'Move '+(title||id)},
   ...(options.captionIcon===null?[]:[shellIconImage(options.captionIcon||icon||'/shared/windows-xp/png/executable-16.png',{class:'window-caption-icon'})]),el('span',{class:'window-title',text:title}));
  const controls=el('div',{class:'window-controls'});
  if(minimize&&!parent)controls.append(el('button',{class:'system-button minimize','aria-label':'Minimize '+(title||id),onclick:()=>this.minimize(id)}));
  if(options.maximize&&!parent)controls.append(el('button',{class:'system-button maximize','aria-label':'Maximize '+title,disabled:Boolean(options.maximizeDisabled),onclick:()=>this.toggleMaximize(id)}));
  controls.append(el('button',{class:'system-button close','aria-label':'Close '+(title||id),disabled:!closable,onclick:()=>this.requestClose(id)}));
  chrome.append(controls);node.append(content,chrome);
  const owner=this.windows.get(parent||options.owner);
  const buttonFocus=options.buttonFocus==='classic'||(options.buttonFocus!==false&&owner?.buttonFocus==='classic')?'classic':undefined;
  if(buttonFocus)content.dataset.buttonFocus=buttonFocus;
  if(owner?.rolledUp)this.toggleRollup(owner.id);
  const focused=document.activeElement?.closest('button');
  const opener=parent?(options.opener||(focused&&owner?.node.contains(focused)?focused:owner?.lastTrigger)):null;
  const w={...options,id,node,content,chrome,parent,width,height,opener,buttonFocus,z:0,minimized:false,refs:new Map()};
  this.windows.set(id,w);
  const sw=this.stage.clientWidth,sh=this.stage.clientHeight;
  const count=[...this.windows.values()].filter(w=>!w.parent).length-1;
  const centered=options.centerOnDesktop;
  const x=options.x??(owner&&!centered?owner.x+(owner.width-width)/2:Math.round((sw-width)/2)+(parent?0:count*24));
  const y=options.y??(owner&&!centered?owner.y+(owner.height-height)/2:Math.max(0,Math.round((sh-height)/2))+(parent?0:-20+count*20));
  this.position(w,Math.min(x,Math.max(0,sw-width)),Math.min(y,Math.max(0,sh-height)));
  Object.assign(node.style,{width:width+'px',height:height+'px'});this.stage.append(node);
  if(owner)opener?.classList.add('modal-trigger');
  this.refreshBlocked();
  for(const type of ['pointerdown','mousedown','click','dblclick','contextmenu','keydown','focusin']){
   node.addEventListener(type,event=>{
    if(w.inputDisabled){event.preventDefault();event.stopImmediatePropagation();return;}
    if(this.modalBlocker(w)){
     event.preventDefault();event.stopImmediatePropagation();
     if(type==='pointerdown'||type==='focusin'||(type==='click'&&event.detail===0))this.redirectBlockedInput(w,type!=='focusin');
     return;
    }
    if(type==='pointerdown'){
     w.lastTrigger=event.target.closest('button');
     if(event.target.closest('.xp-button'))this.rememberButtonFocus(w,event.target);
     this.focus(id);
    }
    if(type==='focusin'){w.lastFocusedControl=event.target;this.rememberButtonFocus(w,event.target);this.focus(id);}
   },true);
  }
  this.drag(chrome,w);
  if(w.captionRollup)chrome.addEventListener('contextmenu',event=>{
   event.preventDefault();event.stopPropagation();
   if(!event.target.closest('button'))this.toggleRollup(id);
  });
  chrome.addEventListener('keydown',event=>{
   const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[event.key];
   if(delta){event.preventDefault();this.position(w,w.x+delta[0],w.y+delta[1]);}
  });
  if(options.resizable)this.resizeGrip(w,options);
  if(options.maximize)chrome.addEventListener('dblclick',event=>{if(!event.target.closest('button'))this.toggleMaximize(id);});
  this.refreshVisibility();this.focus(id);this.changed();if(options.sound)playDialogSound(this,options.sound);return w;
 }
 updateBlocked(w) {
  const blocked=Boolean(this.modalBlocker(w));
  w.node.classList.toggle('blocked',blocked);w.content.inert=blocked||Boolean(w.rolledUp)||Boolean(w.inputDisabled);w.chrome.inert=blocked||Boolean(w.inputDisabled);
  if(w.content.inert)w.endResize?.();
 }
 isHidden(w){
  const seen=new Set();
  while(w&&!seen.has(w.id)){if(w.remoteHidden)return true;seen.add(w.id);w=this.ownerOf(w);if(w?.minimized)return true;}
  return false;
 }
 refreshVisibility(){
  for(const w of this.windows.values()){
   w.node.hidden=Boolean(w.minimized||this.isHidden(w));
   if(w.node.hidden)w.endResize?.();
  }
  this.taskbarGroups?.sync();
 }
 setHidden(id,hidden){
  const w=this.windows.get(id);if(!w)return false;
  w.remoteHidden=Boolean(hidden);this.refreshVisibility();
  if(this.active&&this.isHidden(this.windows.get(this.active))){this.active=null;for(const other of this.windows.values()){other.node.classList.remove('active');other.task?.classList.remove('active');}}
  this.changed();return true;
 }
 setEnabled(id,enabled){
  const w=this.windows.get(id);if(!w)return false;
  w.inputDisabled=!enabled;this.updateBlocked(w);w.node.setAttribute('aria-disabled',String(!enabled));
  if(!enabled&&this.active===id){this.active=null;w.node.classList.remove('active');w.task?.classList.remove('active');}
  this.changed();return true;
 }
 setCloseEnabled(id,enabled){
  const w=this.windows.get(id),button=w?.chrome.querySelector('.close');if(!w||!button||w.closable===false)return false;
  w.closeDisabled=!enabled;button.disabled=!enabled;this.changed();return true;
 }
 drag(chrome,w) {
  chrome.addEventListener('pointerdown',event=>{
   if(event.button!==0||event.target.closest('button')||this.modalBlocker(w)||w.maximized)return;
   event.preventDefault();chrome.setPointerCapture(event.pointerId);
   const ox=event.clientX,oy=event.clientY,x=w.x,y=w.y;
   const move=e=>this.position(w,x+(e.clientX-ox)/this.scale(),y+(e.clientY-oy)/this.scale());
   const end=()=>{chrome.removeEventListener('pointermove',move);chrome.removeEventListener('pointerup',end);chrome.removeEventListener('pointercancel',end);};
   chrome.addEventListener('pointermove',move);chrome.addEventListener('pointerup',end);chrome.addEventListener('pointercancel',end);
  });
 }
 resizeGrip(w,options) {
  const limits=()=>({minWidth:options.minWidth??options.width,minHeight:options.minHeight??options.height,right:this.stage.clientWidth,bottom:this.stage.clientHeight});
  for(const direction of ['n','e','s','w','ne','nw','se','sw']){
   const grip=el('div',{class:'window-resizer resize-'+direction+(direction==='se'?' resize-grip':''),
    role:direction==='se'?'slider':null,'aria-label':direction==='se'?'Resize '+(w.title?.trim()||w.form||w.id):null,tabIndex:direction==='se'?0:-1});
   grip.dataset.resizeDirection=direction;
   w.node.append(grip);
   if(direction==='se')grip.addEventListener('keydown',event=>{
    const delta={ArrowRight:[10,0],ArrowLeft:[-10,0],ArrowDown:[0,10],ArrowUp:[0,-10]}[event.key];
    if(!delta||w.maximized||w.content.inert)return;event.preventDefault();event.stopPropagation();
    this.setBounds(w,resizeBounds(w,'se',...delta,limits()));
   });
  }
  w.node.addEventListener('pointerdown',event=>{
   if(event.button!==0||event.isPrimary===false||this.stage.dataset.resizing||w.maximized||w.content.inert)return;
   const {pointerId,clientX,clientY}=event;
   // Touch target adjustment can send a press on a narrow rail to a nearby input.
   const grip=event.pointerType==='touch'?w.node.ownerDocument.elementFromPoint(clientX,clientY):event.target;
   const direction=grip?.dataset?.resizeDirection;
   if(!direction||grip.parentElement!==w.node)return;
   event.preventDefault();event.stopPropagation();grip.setPointerCapture(pointerId);
   const rect={x:w.x,y:w.y,width:w.width,height:w.height};
   const listeners=new AbortController();
   const view=grip.ownerDocument.defaultView;
   this.stage.style.setProperty('--window-resize-cursor',view.getComputedStyle(grip).cursor);
   this.stage.dataset.resizing=direction;
   const move=e=>{
    if(e.pointerId===pointerId)this.setBounds(w,resizeBounds(rect,direction,(e.clientX-clientX)/this.scale(),(e.clientY-clientY)/this.scale(),limits()));
   };
   const end=e=>{
    if(e?.pointerId!=null&&e.pointerId!==pointerId)return;
    listeners.abort();
    delete w.endResize;
    delete this.stage.dataset.resizing;
    this.stage.style.removeProperty('--window-resize-cursor');
    if(grip.hasPointerCapture(pointerId))grip.releasePointerCapture(pointerId);
   };
   w.endResize=end;
   const {signal}=listeners;
   // A scrollable control selected by touch adjustment can still begin a pan
   // after pointer capture. Suppress that gesture only for this frame press.
   if(event.pointerType==='touch'&&event.target!==grip){
    w.node.addEventListener('touchstart',touch=>touch.preventDefault(),{capture:true,passive:false,once:true,signal});
   }
   grip.addEventListener('pointermove',move,{signal});
   for(const type of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(type,end,{signal});
   view.addEventListener('blur',end,{signal});
   view.addEventListener('pagehide',end,{signal});
  },true);
 }
 setBounds(w,{x,y,width,height}) {
  w.width=width;w.height=height;this.position(w,x,y);
  Object.assign(w.node.style,{width:width+'px',height:height+'px'});w.onResize?.(width,height);
 }
 toggleMaximize(id) {
  const w=this.windows.get(id);if(!w||!w.maximize||w.maximizeDisabled||this.modalBlocker(w))return;
  w.endResize?.();
  if(w.rolledUp)this.toggleRollup(id);
  if(w.maximized){w.maximized=false;this.setBounds(w,w.restoreBounds);}
  else {w.restoreBounds={x:w.x,y:w.y,width:w.width,height:w.height};w.maximized=true;this.setBounds(w,{x:0,y:0,width:this.stage.clientWidth,height:this.stage.clientHeight});}
  w.node.classList.toggle('maximized',w.maximized);
  w.chrome.querySelector('.maximize').setAttribute('aria-label',(w.maximized?'Restore ':'Maximize ')+w.title);
  this.focus(id);
 }

 // Rolled-up project frames keep their full geometry for restoration.
 toggleRollup(id) {
  const w=this.windows.get(id);if(!w?.captionRollup)return;
  if(this.modalBlocker(w))return this.focus(id);
  w.rolledUp=!w.rolledUp;
  w.node.classList.toggle('rolled-up',w.rolledUp);
  w.content.hidden=w.rolledUp;this.updateBlocked(w);
  w.chrome.setAttribute('aria-expanded',String(!w.rolledUp));
  this.focus(id);
 }
 visibleHeight(w){return w.rolledUp?w.node.offsetHeight:w.height;}

 position(w,x,y) {
  w.x=Math.round(Math.max(0,Math.min(x,Math.max(0,this.stage.clientWidth-60))));
  w.y=Math.round(Math.max(0,Math.min(y,Math.max(0,this.stage.clientHeight-26))));
  Object.assign(w.node.style,{left:w.x+'px',top:w.y+'px'});
 }
 focus(id) {
  const w=this.windows.get(id);if(!w)return;
  if(w.inputDisabled||this.isHidden(w))return;
  const blocker=this.modalBlocker(w);if(blocker)return this.focus(blocker.id);
  for(const other of this.windows.values()){other.node.classList.remove('active');other.task?.classList.remove('active');}
  w.node.style.zIndex=String(w.z=++this.z);w.node.classList.add('active');
  const owner=this.windows.get(this.applicationRoot(w))||w;
  owner.task?.classList.add('active');this.active=id;
  this.taskbarGroups?.sync();
 }
 requestClose(id){
  const w=this.windows.get(id);
  if(w?.blockUserClose){this.restore(id);return;}
  if(w?.onRequestClose){w.onRequestClose();return;}
  this.close(id);
 }
 close(id) {
  const w=this.windows.get(id);if(!w)return;
  if(w.attentionTimer!==undefined)clearTimeout(w.attentionTimer);
  if(w.dingTimer!==undefined)clearTimeout(w.dingTimer);
  w.endResize?.();
  for(const child of [...this.windows.values()].filter(child=>(child.parent||child.owner)===id))this.close(child.id);
  this.windows.delete(id);w.disposers?.forEach(dispose=>dispose());w.node.remove();if(!this.taskbarGroups)w.task?.remove();
  if(w.opener&&![...this.windows.values()].some(other=>other.opener===w.opener))w.opener.classList.remove('modal-trigger');
  const owner=this.ownerOf(w);
  this.refreshBlocked();
  if(owner){
   this.focus(owner.id);
   if(w.parent&&!this.modalBlocker(owner)){
    const target=w.opener&&owner.node.contains(w.opener)&&!w.opener.disabled?w.opener:owner.lastFocusedControl;
    if(target&&owner.node.contains(target)&&!target.disabled)focusSimulatedControl(target,this.stage);
   }
  }
  else if(this.active===id)this.active=null;
  w.onClose?.();
  this.changed();
 }
 minimize(id) {
  const w=this.windows.get(id);if(!w)return;
  if(this.modalBlocker(w))return this.focus(id);
  w.minimized=true;this.refreshVisibility();w.task?.classList.remove('active');this.changed();
 }
 restore(id) {const w=this.windows.get(id);if(w){
  w.minimized=false;w.remoteHidden=false;
  const seen=new Set([id]);let owner=this.ownerOf(w);
  while(owner&&!seen.has(owner.id)){seen.add(owner.id);owner.minimized=false;owner=this.ownerOf(owner);}
  this.refreshVisibility();if(w.rolledUp)this.toggleRollup(id);this.focus(id);this.changed();
 }}
 reset() {for(const id of [...this.windows.keys()])this.close(id);}
}

