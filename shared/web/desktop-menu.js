import {shellIconImage} from './windows-xp/shell-icon.js';
import {el} from './dom.js';
import {DESKTOP_ACCOUNT,subscribeDesktopSettings} from './desktop-account.js';

export const SOURCE_CODE_URL='https://github.com/DarkCoderSc/TrojanSimulator';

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
   onkeydown:event=>{
    if(event.key!=='Escape')return;
    event.preventDefault();event.stopPropagation();finish(false);
   },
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
 if(placement==='menubar'){
  const below=Math.max(0,bounds.bottom-anchor.bottom),above=Math.max(0,anchor.top-bounds.top);
  const opensUp=size.height>below&&above>below;
  const room=opensUp?above:below;
  const position={left:clamp(anchor.left,bounds.left,bounds.right-size.width),
   top:opensUp?anchor.top-Math.min(size.height,room):anchor.bottom};
  if(size.height>room)position.maxHeight=room/scale;
  return position;
 }
 return {left:clamp(point?.x??(align==='end'?anchor.right-size.width:anchor.left),bounds.left+4,bounds.right-size.width-4),
  top:clamp(point?.y??(start?anchor.top-size.height:placement==='above'?anchor.top-size.height-6:anchor.bottom+6),bounds.top+4,Math.min(bounds.bottom,taskbarTop??bounds.bottom)-size.height-4)};
}
export function desktopSubmenuPosition({bounds,scale},anchor,width,height,taskbarTop,root){
 const physicalWidth=width*scale,physicalHeight=height*scale;
 const roomRight=bounds.right-4-anchor.right,roomLeft=anchor.left-bounds.left-4;
 const openRight=physicalWidth<=roomRight||(physicalWidth>roomLeft&&roomRight>=roomLeft);
 const left=Math.max(bounds.left+4,Math.min(openRight?anchor.right-2:anchor.left-physicalWidth,bounds.right-physicalWidth-4));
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
 if(className==='xp-start-menu'&&document.documentElement.dataset.desktopTheme==='crystal-clear'){
  node.style.maxHeight=Math.max(40,(anchorRect.top-geometry.bounds.top-4)/geometry.scale)+'px';
  node.style.maxWidth=Math.max(40,(geometry.bounds.right-geometry.bounds.left-8)/geometry.scale)+'px';
 }
 if(placement==='above')node.style.maxHeight=Math.max(40,(anchorRect.top-geometry.bounds.top-12)/geometry.scale)+'px';
 else if(anchor.closest('.desktop-header'))node.style.maxHeight=Math.max(40,(geometry.bounds.bottom-anchorRect.bottom-10)/geometry.scale)+'px';
 const position=desktopMenuPosition(geometry,anchorRect,node.offsetWidth,node.offsetHeight,{point,start:className==='xp-start-menu',taskbarTop:taskbar?.getBoundingClientRect().top,placement,align});
 if(position.maxHeight!==undefined)node.style.maxHeight=position.maxHeight+'px';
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
  e.preventDefault();buttons[next]?.focus({preventScroll:className!=='xp-start-menu'&&scope.scrollHeight<=scope.clientHeight});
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
export function startMenu(anchor,{programs,pinnedPrograms=programs,fixedPrograms=[],launch,closeAll,reset,switchProject,openSource,confirmPower}){
 const activeTheme=document.documentElement.dataset.desktopTheme;
 const classic=activeTheme==='classic',crystal=activeTheme==='crystal-clear';
 const item=(label,src,action,detail)=>el('button',{role:'menuitem',onclick:action},shellIconImage(src),el('span',{},el('strong',{text:label}),detail?el('small',{text:detail}):null));
 const branches=new Map(),open=[];
 let hoverClose;
 const closeFrom=depth=>{for(const branch of open.splice(depth).reverse()){branch.menu.hidden=true;branch.button.setAttribute('aria-expanded','false');}};
 // Allow a diagonal pointer path across the programs list and narrow places
 // rail. Settling on another root item still dismisses the flyout.
 const hoverRootItem=()=>{
  clearTimeout(hoverClose);
  if(crystal&&open.length)hoverClose=setTimeout(()=>closeFrom(0),300);
  else closeFrom(0);
 };
 const reveal=(branch,keyboard=false)=>{
  clearTimeout(hoverClose);
  closeFrom(branch.depth);branch.menu.hidden=false;branch.button.setAttribute('aria-expanded','true');open.push(branch);
  const menu=branch.menu,root=menu.closest('.desktop-menu'),geometry=root.menuGeometry;
  const rect=root.getBoundingClientRect(),buttonRect=branch.button.getBoundingClientRect();
  const edge=crystal&&branch.depth===0?rect:buttonRect;
  let bottom=crystal?root.querySelector('.start-footer').getBoundingClientRect().top:anchor.getBoundingClientRect().top;
  if(crystal)menu.style.maxWidth=Math.max(40,(geometry.bounds.right-geometry.bounds.left-8)/geometry.scale)+'px';
  if(crystal&&branch.depth===0&&menu.offsetWidth*geometry.scale>Math.max(geometry.bounds.right-edge.right,edge.left-geometry.bounds.left)-4){
   bottom=Math.min(bottom,buttonRect.top);
  }
  if(crystal||geometry.scale!==1)menu.style.maxHeight=Math.max(40,(Math.min(geometry.bounds.bottom,bottom)-geometry.bounds.top-8)/geometry.scale)+'px';
  const position=desktopSubmenuPosition(geometry,{left:edge.left,right:edge.right,top:buttonRect.top},menu.offsetWidth,menu.offsetHeight,bottom,
   {left:rect.left,top:rect.top,borderLeft:root.clientLeft,borderTop:root.clientTop});
  menu.style.left=position.left+'px';menu.style.top=position.top+'px';
  if(keyboard){root.dataset.navigation='keyboard';menu.querySelector('button')?.focus({preventScroll:true});}
 };
 const folder=(button,entries,depth)=>{
  const menu=el('div',{class:'start-all-list',role:'menu','aria-label':button.textContent,hidden:true});
  if(crystal){
   menu.id='start-flyout-'+branches.size;
   button.setAttribute('aria-controls',menu.id);
   menu.addEventListener('pointerenter',()=>clearTimeout(hoverClose));
  }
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
  // Crystal Clear keeps its footer fixed; the program rows can scroll beneath
  // it. Mount flyouts beside that scroller so scaled desktops cannot clip them.
  return el('div',{class:'start-menu-folder'},button,crystal?null:menu);
 };
 const allButton=el('button',{class:'start-all-programs',role:'menuitem'},el('span',{text:'All Programs'}),el('span',{class:'start-arrow','aria-hidden':'true'}));
 const all=folder(allButton,programs,0);
 const pinned=pinnedPrograms.map(p=>{const button=item(p.name,p.icon,()=>launch(p.id),p.file);button.addEventListener('pointerenter',hoverRootItem);return button;});
 const picture=accountPicture(),accountLabel=el('strong',{text:DESKTOP_ACCOUNT.name});
 const group=(className,label,...items)=>el('div',{class:className,role:'group','aria-label':label},
  classic?el('div',{class:'start-group-caption','aria-hidden':'true',text:label}):null,...items);
 const programGroup=group('start-programs','Programs',...pinned,all);
 const simulatorGroup=group('start-places','Trojan Simulator',
  item('Switch project','/shared/windows-xp/hires/folder.png',switchProject),el('hr'),
  item('Close all windows','/shared/windows-xp/close-all-windows.svg',closeAll),
  item('Reset Environment','/shared/windows-xp/png/reset-environment.png',reset),el('hr'),
  item('GitHub','/shared/assets/trojan-simulator/github.png',openSource),
  ...fixedPrograms.map(p=>item(p.name,p.icon,()=>launch(p.id))));
 if(crystal){
  for(const button of simulatorGroup.querySelectorAll('button')){
   const label=button.querySelector('strong').textContent;
   button.setAttribute('aria-label',label);
   button.title=label;
   button.addEventListener('pointerenter',hoverRootItem);
  }
 }
 let unsubscribeAccount;
 const node=openDesktopMenu(anchor,[
  el('header',{class:'start-user'},el('span',{class:'start-avatar'},picture),accountLabel),
  el('div',{class:'start-columns'},classic?[simulatorGroup,programGroup]:[programGroup,simulatorGroup]),
  classic?null:crystal?el('footer',{class:'start-footer'},
   item('Log Off','/shared/windows-xp/crystal-clear/icons/log-off.png',()=>confirmPower('logoff')),
   item('Turn Off Computer','/shared/windows-xp/crystal-clear/icons/turn-off.png',()=>confirmPower('shutdown'))
  ):el('footer',{class:'start-footer','aria-hidden':'true'}),
  ...(crystal?[...branches.values()].map(branch=>branch.menu):[])
 ],'xp-start-menu',{onDismiss:()=>{clearTimeout(hoverClose);unsubscribeAccount?.();}});
 if(node)unsubscribeAccount=subscribeDesktopSettings(({name,avatar})=>{
  accountLabel.textContent=name;picture.src=avatar;picture.alt='User account picture: '+name;
 });
 if(node)node.handleMenuKey=e=>{
  const branch=branches.get(document.activeElement);
  if(e.key==='ArrowRight'&&branch){reveal(branch,true);return true;}
  if((e.key==='ArrowLeft'||e.key==='Escape')&&open.length){node.dataset.navigation='keyboard';const last=open.at(-1);closeFrom(last.depth);last.button.focus({preventScroll:true});return true;}
  return false;
 };
 return node;
}
