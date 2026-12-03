import {el} from './dom.js';
import {DESKTOP_ACCOUNT,subscribeDesktopSettings} from './desktop-account.js';

// Retain the session API for older snapshots; this desktop now has one account.
export const getAccountPicture=()=>DESKTOP_ACCOUNT.name;
export const setAccountPicture=()=>{};
const accountPicture=()=>el('img',{src:DESKTOP_ACCOUNT.avatar,alt:'User account picture: '+DESKTOP_ACCOUNT.name,draggable:false});

// A popup outside the fullscreen element is hidden behind the browser's top
// layer, even with a higher z-index. Keep shared menus in that element while
// retaining their viewport coordinates and normal body host otherwise.
export function desktopPopupHost(anchor,doc=document){
 const fullscreen=doc.fullscreenElement;
 return fullscreen?.contains(anchor)?fullscreen:doc.body;
}
export function desktopHostControl(target,shell){
 const hostNode=node=>node?.closest?.('.desktop-header')||node?.closest?.('.desktop-toolbar-reveal')||node?.closest?.('.desktop-host-dialog')||node?.closest?.('.effect-controls')||node?.closest?.('.effect-stop');
 const direct=hostNode(target);if(direct&&shell?.contains(direct))return true;
 const anchor=hostNode(target?.closest?.('.desktop-menu')?.menuAnchor);
 return !!anchor&&!!shell?.contains(anchor);
}

// Background activity inside the simulated computer must never blur a host
// dropdown. Restoring focus afterwards is too late for native select popups.
export function focusSimulatedControl(target,stage){
 if(desktopHostControl(document.activeElement,stage?.closest?.('.desktop-shell')))return false;
 target?.focus({preventScroll:true});return true;
}

// Host confirmations stay above the simulated machine, including power screens
// and input-lock effects. They are transient and never enter a session recipe.
export function confirmDesktopAction(shell,{title,message,confirmLabel='Confirm',returnFocus=document.activeElement}){
 return new Promise(resolve=>{
  let settled=false;
  const finish=accepted=>{
   if(settled)return;settled=true;
   window.removeEventListener('pagehide',onPageHide);
   dialog.close();dialog.remove();
   if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
   resolve(accepted);
  };
  const onPageHide=()=>finish(false);
  const dialog=el('dialog',{class:'desktop-host-dialog','aria-labelledby':'desktop-confirm-title','aria-describedby':'desktop-confirm-message',
   oncancel:event=>{event.preventDefault();finish(false);},onclose:()=>finish(false)},
   el('h2',{id:'desktop-confirm-title',text:title}),el('p',{id:'desktop-confirm-message',text:message}),
   el('div',{class:'desktop-host-dialog-actions'},
    el('button',{type:'button',autofocus:true,text:'Cancel',onclick:()=>finish(false)}),
    el('button',{type:'button',text:confirmLabel,onclick:()=>finish(true)})));
  document.querySelector('.desktop-menu')?.dismiss();
  shell.append(dialog);window.addEventListener('pagehide',onPageHide,{once:true});dialog.showModal();
 });
}

// Body-mounted menus use screen coordinates, while a changed resolution scales
// the desktop beneath them. Carry that scale across the popup boundary.
export function desktopMenuGeometry(anchor,viewport={width:innerWidth,height:innerHeight}){
 const surface=anchor.closest('.desktop-resolution-surface'),value=Number(surface?.dataset.resolutionScale);
 const active=Number.isFinite(value)&&value>0,scale=active?value:1,rect=surface?.getBoundingClientRect();
 const bounds=rect&&active?{left:Math.max(0,rect.left),top:Math.max(0,rect.top),right:Math.min(viewport.width,rect.right),bottom:Math.min(viewport.height,rect.bottom)}:
  {left:0,top:0,right:viewport.width,bottom:viewport.height};
 return {scale,bounds};
}
export function desktopMenuPosition({bounds,scale},anchor,width,height,{point,start=false,taskbarTop,placement='below',align='start'}={}){
 const size={width:width*scale,height:height*scale},clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
 return {left:clamp(point?.x??(align==='end'?anchor.right-size.width:anchor.left),bounds.left+4,bounds.right-size.width-4),
  top:clamp(point?.y??(start?anchor.top-size.height:placement==='above'?anchor.top-size.height-6:anchor.bottom+6),bounds.top+4,Math.min(bounds.bottom,taskbarTop??bounds.bottom)-size.height-4)};
}
export function desktopSubmenuPosition({bounds,scale},anchor,width,height,taskbarTop,root){
 const physicalWidth=width*scale,physicalHeight=height*scale;
 const left=Math.max(bounds.left+4,Math.min(anchor.right+physicalWidth>bounds.right-4?anchor.left-physicalWidth:anchor.right-2,bounds.right-physicalWidth-4));
 const top=Math.max(bounds.top+4,Math.min(anchor.top,Math.min(bounds.bottom,taskbarTop)-physicalHeight-4));
 // A transformed ancestor establishes the fixed-position containing block.
 return scale===1?{left,top}:{left:(left-root.left)/scale-root.borderLeft,top:(top-root.top)/scale-root.borderTop};
}

// Module menus never inherit an emulated application's custom skin.
export function openDesktopMenu(anchor, content, className='simulator-menu',{point,dismissOnAnchor=false,onDismiss,placement='below',align='start',positionAnchor=anchor}={}) {
 const previous=document.querySelector('.desktop-menu'),same=previous?.menuAnchor===anchor;
 previous?.dismiss();if(same&&!point)return;
 const node=el('div',{class:'desktop-menu '+className,role:'menu',tabIndex:-1,'data-navigation':'pointer'},content);
 node.menuAnchor=anchor;anchor.setAttribute('aria-expanded','true');desktopPopupHost(anchor).append(node);
 const geometry=desktopMenuGeometry(anchor);node.menuGeometry=geometry;
 if(geometry.scale!==1){
  node.style.transformOrigin='0 0';node.style.transform=`scale(${geometry.scale})`;
  node.style.maxHeight=Math.max(40,(geometry.bounds.bottom-geometry.bounds.top-8)/geometry.scale)+'px';
 }
 const taskbar=className==='tray-menu'?anchor.closest('.taskbar'):null,anchorRect=positionAnchor.getBoundingClientRect();
 if(placement==='above')node.style.maxHeight=Math.max(40,(anchorRect.top-geometry.bounds.top-12)/geometry.scale)+'px';
 const position=desktopMenuPosition(geometry,anchorRect,node.offsetWidth,node.offsetHeight,{point,start:className==='xp-start-menu',taskbarTop:taskbar?.getBoundingClientRect().top,placement,align});
 node.style.left=position.left+'px';node.style.top=position.top+'px';
 let dismissed=false;
 const dismiss=()=>{if(dismissed)return;dismissed=true;node.remove();anchor.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keydown,true);document.removeEventListener('fullscreenchange',dismiss);window.removeEventListener('resize',dismiss);onDismiss?.();};
 const outside=e=>{if(!node.contains(e.target)&&!(!dismissOnAnchor&&!point&&anchor.matches('button')&&anchor.contains(e.target)))dismiss();};
 const keydown=e=>{
  if(node.handleMenuKey?.(e)){e.preventDefault();e.stopImmediatePropagation();return;}
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss();anchor.focus();return;}
  if(e.key==='Tab')node.dataset.navigation='keyboard';
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  node.dataset.navigation='keyboard';
  const scope=document.activeElement?.closest('[role="menu"]')||node;
  const buttons=[...scope.querySelectorAll('button:not(:disabled)')].filter(button=>button.getClientRects().length&&button.closest('[role="menu"]')===scope),index=buttons.indexOf(document.activeElement);
  const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:index<0?(e.key==='ArrowUp'?buttons.length-1:0):(index+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;
  e.preventDefault();buttons[next]?.focus({preventScroll:true});
 };
 node.addEventListener('pointermove',e=>{
  node.dataset.navigation='pointer';
  const button=e.target.closest('button:not(:disabled)');
  const target=button&&node.contains(button)?button:node;
  if(document.activeElement!==target)target.focus({preventScroll:true});
 });
 node.addEventListener('pointerleave',()=>{node.dataset.navigation='pointer';node.focus({preventScroll:true});});
 node.dismiss=dismiss;node.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('[data-keep-open]'))dismiss();});
 document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keydown,true);document.addEventListener('fullscreenchange',dismiss);window.addEventListener('resize',dismiss);node.focus({preventScroll:true});return node;
}
export function simulatorMenu(anchor,items){return openDesktopMenu(anchor,items.map(item=>item==='-'?el('hr'):el('button',{role:'menuitem',text:item.label,onclick:item.action})));}
export function startMenu(anchor,{programs,pinnedPrograms=programs,fixedPrograms=[],launch,closeAll,reset,switchProject,openSource,projectTitle}){
 const icon=src=>el('img',{src,alt:'',draggable:false});
 const item=(label,src,action,detail)=>el('button',{role:'menuitem',onclick:action},icon(src),el('span',{},el('strong',{text:label}),detail?el('small',{text:detail}):null));
 const branches=new Map(),open=[];
 const closeFrom=depth=>{for(const branch of open.splice(depth).reverse()){branch.menu.hidden=true;branch.button.setAttribute('aria-expanded','false');}};
 const reveal=(branch,keyboard=false)=>{
  closeFrom(branch.depth);branch.menu.hidden=false;branch.button.setAttribute('aria-expanded','true');open.push(branch);
  const r=branch.button.getBoundingClientRect(),menu=branch.menu,root=menu.closest('.desktop-menu'),geometry=root.menuGeometry;
  if(geometry.scale!==1)menu.style.maxHeight=Math.max(40,(geometry.bounds.bottom-geometry.bounds.top-8)/geometry.scale)+'px';
  const rect=root.getBoundingClientRect(),position=desktopSubmenuPosition(geometry,r,menu.offsetWidth,menu.offsetHeight,anchor.getBoundingClientRect().top,
   {left:rect.left,top:rect.top,borderLeft:root.clientLeft,borderTop:root.clientTop});
  menu.style.left=position.left+'px';menu.style.top=position.top+'px';
  if(keyboard)menu.querySelector('button')?.focus({preventScroll:true});
 };
 const folder=(button,entries,depth)=>{
  const menu=el('div',{class:'start-all-list',role:'menu','aria-label':button.textContent,hidden:true});
  const branch={button,menu,depth};branches.set(button,branch);
  button.setAttribute('data-keep-open','true');button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');
  button.addEventListener('click',()=>reveal(branch));
  button.addEventListener('pointerenter',()=>reveal(branch));
  for(const p of entries){
   const child=item(p.name,p.icon,p.children?undefined:()=>p.launch?p.launch():launch(p.id));
   child.addEventListener('pointerenter',()=>{if(!p.children)closeFrom(depth+1);});
   if(p.children){child.append(el('span',{class:'start-submenu-arrow','aria-hidden':'true'}));menu.append(folder(child,p.children,depth+1));}
   else menu.append(child);
  }
  return el('div',{class:'start-menu-folder'},button,menu);
 };
 const allButton=el('button',{class:'start-all-programs'},el('span',{text:'All Programs'}),el('span',{class:'start-arrow','aria-hidden':'true'}));
 const all=folder(allButton,programs,0);
 const pinned=pinnedPrograms.map(p=>{const button=item(p.name,p.icon,()=>launch(p.id),p.file);button.addEventListener('pointerenter',()=>closeFrom(0));return button;});
 const picture=accountPicture(),accountLabel=el('strong',{text:DESKTOP_ACCOUNT.name});
 let unsubscribeAccount;
 const node=openDesktopMenu(anchor,[
  el('header',{class:'start-user'},el('span',{class:'start-avatar'},picture),accountLabel),
  el('div',{class:'start-columns'},
   el('div',{class:'start-programs'},el('div',{class:'start-project-name',text:projectTitle}),...pinned,all),
   el('div',{class:'start-places'},
    item('Switch project','/shared/windows-xp/hires/folder.png',switchProject),el('hr'),
    item('Close all windows','/shared/windows-xp/close-all-windows.svg',closeAll),
    item('Reset Environment','/shared/windows-xp/png/reset-environment.png',reset),el('hr'),
    item('GitHub','/shared/assets/trojan-simulator/github.png',openSource),
    ...fixedPrograms.map(p=>item(p.name,p.icon,()=>launch(p.id))))),
  el('footer',{class:'start-footer','aria-hidden':'true'})
 ],'xp-start-menu',{onDismiss:()=>unsubscribeAccount?.()});
 if(node)unsubscribeAccount=subscribeDesktopSettings(({name,avatar})=>{
  accountLabel.textContent=name;picture.src=avatar;picture.alt='User account picture: '+name;
 });
 if(node)node.handleMenuKey=e=>{
  const branch=branches.get(document.activeElement);
  if(e.key==='ArrowRight'&&branch){reveal(branch,true);return true;}
  if((e.key==='ArrowLeft'||e.key==='Escape')&&open.length){const last=open.at(-1);closeFrom(last.depth);last.button.focus({preventScroll:true});return true;}
  return false;
 };
 return node;
}
