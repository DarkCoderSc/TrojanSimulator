import {desktopHostControl,focusSimulatedControl} from '/shared/desktop-menu.js';

// Scope the lock to the simulated computer. Host toolbar and browser controls
// remain available, including their popups when fullscreen.
export function lockBoosterDesktop({wm,prefix}){
 const shell=wm.stage.closest('.desktop-shell'),previousFocus=document.activeElement;
 const stop=()=>shell.querySelector('.effect-stop');
 const options=()=>shell.querySelector('.effect-options');
 shell.classList.add('twitch-locked');
 for(const menu of document.querySelectorAll('.desktop-menu,.popup-menu'))if(!desktopHostControl(menu,shell))menu.dismiss?.();
 const originals=new Map();
 const inert=node=>{if(!node)return;if(!originals.has(node))originals.set(node,node.inert);node.inert=true;};
 const isMessage=id=>id===prefix+'-installed'||id.startsWith(prefix+'-popup-');
 const sync=()=>{
  for(const node of originals.keys())if(!node.isConnected)originals.delete(node);
  for(const node of shell.querySelectorAll('.taskbar,.desktop-icons,.crystal-dock'))inert(node);
  for(const w of wm.windows.values()){
   if(isMessage(w.id)){inert(w.chrome.querySelector('.window-controls'));for(const grip of w.node.querySelectorAll('.window-resizer'))inert(grip);}
   else inert(w.node);
  }
 };
 const allowed=target=>{
  const button=target?.closest?.('button');
  if(button&&(button===stop()||button===options())&&!button.disabled)return button;
  if(button?.closest('.twitch-logoff-overlay')&&!button.disabled)return button;
  if(shell.querySelector('.twitch-logoff-overlay'))return null;
  const win=button?.closest('.retro-window');
  return win&&isMessage(win.dataset.window)&&button.closest('.shared-message-actions')&&!button.disabled?button:null;
 };
 const messageWindow=target=>{
  if(shell.querySelector('.twitch-logoff-overlay'))return null;
  const win=target?.closest?.('.retro-window');
  return win&&isMessage(win.dataset.window)&&!target.closest('.window-controls,.window-resizer')?win:null;
 };
 const buttons=()=>[...shell.querySelectorAll('.desktop-header a,.desktop-header button:not(:disabled),.desktop-header select:not(:disabled),.desktop-toolbar-reveal')].filter(n=>!n.closest('[inert],[hidden]')&&n.getClientRects().length)
  .concat([...shell.querySelectorAll('.shared-message-actions button,.twitch-logoff-close')].filter(n=>allowed(n)&&n.getClientRects().length),[options(),stop()].filter(n=>n&&!n.disabled&&!n.hidden&&n.getClientRects().length));
 const focus=()=>{const list=buttons().filter(button=>allowed(button)&&button!==options()&&button!==stop());focusSimulatedControl(list.at(-1)||stop(),wm.stage);};
 const browserKey=e=>e.key==='F5'||e.key==='F11'||e.key==='F12'||((e.ctrlKey||e.metaKey)&&['r','w','l','t','n','+','-','0'].includes(e.key.toLowerCase()))||(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key));
 const block=event=>{
  if(desktopHostControl(event.target,shell)&&!(event.key==='Tab'&&event.target.closest?.('.effect-controls,.effect-stop')))return;
  if(event.type==='keydown'||event.type==='keyup'){
   if(browserKey(event))return;
   if(event.key==='Tab'){
    if(event.type==='keydown'){
     const list=buttons(),i=list.indexOf(document.activeElement);
     list[(i+(event.shiftKey?-1:1)+list.length)%list.length]?.focus({preventScroll:true});
    }
   }else if(event.key==='Escape'&&event.target.closest?.('.twitch-logoff-overlay'))return;
   else if(allowed(event.target)&&['Enter',' '].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey)return;
   else if(messageWindow(event.target)&&event.target.closest('.window-titlebar')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey)return;
  }else if(event.type==='focusin'){
   const win=messageWindow(event.target);if(win){wm.focus(win.dataset.window);return;}
   if(allowed(event.target))return;
   focus();
  }else if((allowed(event.target)||messageWindow(event.target))&&!['contextmenu','auxclick','dblclick','wheel','dragstart','drop'].includes(event.type)&&(event.button===undefined||event.button===0||event.type==='pointermove'))return;
  if(event.cancelable)event.preventDefault();event.stopImmediatePropagation();
 };
 // Window capture precedes desktop hotkeys and the window manager's handlers.
 const types=['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','contextmenu','auxclick','wheel','dragstart','drop','keydown','keyup','focusin'];
 for(const type of types)window.addEventListener(type,block,{capture:true,passive:false});
 const unsubscribe=wm.subscribe(sync);sync();focus();
 return ()=>{
  unsubscribe();for(const type of types)window.removeEventListener(type,block,true);
  for(const [node,value]of originals)node.inert=value;
  for(const w of wm.windows.values())wm.updateBlocked(w);
  shell.classList.remove('twitch-locked');
  if(previousFocus?.isConnected)focusSimulatedControl(previousFocus,wm.stage);
 };
}
