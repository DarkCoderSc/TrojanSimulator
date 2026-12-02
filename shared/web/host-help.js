import {desktopPopupHost} from './desktop-menu.js';

let nextHelpId=0;
const MARGIN=8,GAP=9;

// One presenter follows replaced controls throughout the shell. Desktop hints
// and host help retain their own presentation and hover timings.
export function installHostHelp(root,{delay=1500}={}){
 const doc=root.ownerDocument,win=doc.defaultView,id='host-help-'+(++nextHelpId);
 const listeners=[];
 let timer=null,pending=null,active=null,hover=null,focus=null,focusTarget=null;
 let nativeSelect=null,suppressed=null,keyboard=true,point=null,disposed=false;
 const target=node=>{const anchor=node?.closest?.('[data-hint],[data-help]');return anchor&&root.contains(anchor)?anchor:null;};
 const hintText=anchor=>(anchor.getAttribute('data-hint')??anchor.getAttribute('data-help')??'').trim();
 const desktopHint=anchor=>anchor.getAttribute('data-hint')!==null||anchor.getAttribute('data-help-style')==='file'||anchor.closest('.desktop-machine');
 const eligible=anchor=>anchor?.isConnected&&root.contains(anchor)&&(!anchor.disabled||desktopHint(anchor))&&!anchor.closest('[hidden],[inert],.blocked')&&anchor.getClientRects().length&&hintText(anchor);
 const blocked=anchor=>!!nativeSelect||anchor?.getAttribute('aria-expanded')==='true'||[...doc.querySelectorAll('[role="menu"]')].some(menu=>menu.getClientRects().length);
 const forgetDescription=()=>{
  if(!active)return;
  const node=active.described,ids=(node.getAttribute('aria-describedby')||'').split(/\s+/).filter(value=>value&&value!==id);
  if(ids.length)node.setAttribute('aria-describedby',ids.join(' '));else node.removeAttribute('aria-describedby');
 };
 const clear=()=>{
  win.clearTimeout(timer);timer=null;pending=null;observer?.disconnect();
  forgetDescription();active?.node.remove();active=null;
 };
 const dismiss=()=>{suppressed=active?.anchor||pending?.anchor||hover||focus;clear();};
 const observe=anchor=>{
  observer?.observe(doc.body,{childList:true,subtree:true});
  observer?.observe(anchor,{attributes:true,attributeFilter:['hidden','disabled','aria-expanded','data-hint','data-help']});
 };
 const position=(node,anchor,pointer)=>{
  const viewport=win.visualViewport,left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0;
  const width=viewport?.width||doc.documentElement.clientWidth||win.innerWidth,height=viewport?.height||doc.documentElement.clientHeight||win.innerHeight;
  node.style.maxWidth=Math.max(1,Math.min(320,width-MARGIN*2))+'px';node.style.maxHeight=Math.max(1,height-MARGIN*2)+'px';
  const rect=anchor.getBoundingClientRect(),box=node.getBoundingClientRect();
  const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
  node.style.left=clamp(pointer?pointer.x+8:(rect.left+rect.right-box.width)/2,left+MARGIN,left+width-box.width-MARGIN)+'px';
  const below=pointer?pointer.y+18:rect.bottom+GAP,above=(pointer?pointer.y:rect.top)-box.height-GAP;
  node.style.top=clamp(below+box.height<=top+height-MARGIN?below:above,top+MARGIN,top+height-box.height-MARGIN)+'px';
 };
 const show=entry=>{
  if(disposed||pending!==entry)return;
  timer=null;pending=null;
  if(!eligible(entry.anchor)||blocked(entry.anchor)||suppressed===entry.anchor){clear();return;}
  const xp=desktopHint(entry.anchor);
  const node=doc.createElement('div');node.className=xp?'host-help-bubble xp-file-hint':'host-help-bubble';node.id=id;node.setAttribute('role','tooltip');node.textContent=hintText(entry.anchor);
  const described=focus===entry.anchor&&focusTarget?focusTarget:entry.anchor;
  active={...entry,node,described};desktopPopupHost(entry.anchor,doc).append(node);position(node,entry.anchor,xp&&entry.source==='pointer'?point:null);
  const ids=new Set((described.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));ids.add(id);described.setAttribute('aria-describedby',[...ids].join(' '));
 };
 const arm=(anchor,source)=>{
  clear();if(disposed||!eligible(anchor)||blocked(anchor)||suppressed===anchor)return;
  const entry={anchor,source};pending=entry;observe(anchor);timer=win.setTimeout(()=>show(entry),anchor.getAttribute('data-hint')!==null?500:delay);
 };
 const pointerOver=event=>{
  if(event.pointerType&&event.pointerType!=='mouse')return;
  const anchor=target(event.target);if(anchor===hover)return;
  hover=anchor;point={x:event.clientX,y:event.clientY};suppressed=null;
  if(anchor&&!event.buttons)arm(anchor,'pointer');else clear();
 };
 const pointerMove=event=>{
  if(event.pointerType&&event.pointerType!=='mouse')return;
  if(event.buttons){dismiss();return;}
  const anchor=target(event.target);if(anchor!==hover){pointerOver(event);return;}
  if(!anchor||active?.anchor===anchor)return;
  if(point?.x===event.clientX&&point?.y===event.clientY)return;
  point={x:event.clientX,y:event.clientY};
  if(pending?.anchor!==anchor||anchor.getAttribute('data-hint')===null)arm(anchor,'pointer');
 };
 const pointerOut=event=>{
  if(!hover||hover.contains(event.relatedTarget))return;
  hover=null;point=null;suppressed=null;clear();
 };
 const pointerLeave=()=>{hover=null;point=null;suppressed=null;clear();};
 const focusIn=event=>{
  const anchor=target(event.target);focus=anchor;focusTarget=anchor?event.target:null;
  if(nativeSelect&&!nativeSelect.contains(event.target))nativeSelect=null;
  if(suppressed!==anchor)suppressed=null;
  if(keyboard&&anchor)arm(anchor,'focus');
 };
 const focusOut=event=>{
  if(nativeSelect&&!nativeSelect.contains(event.relatedTarget))nativeSelect=null;
  if(focus?.contains(event.relatedTarget))return;
  focus=null;focusTarget=null;suppressed=null;clear();
 };
 const pointerDown=event=>{
  keyboard=false;nativeSelect=event.target?.closest?.('select')||null;dismiss();
 };
 const click=event=>{const select=event.target?.closest?.('select');if(select)nativeSelect=select;dismiss();};
 const keyDown=event=>{
  keyboard=true;
  if(event.key==='Escape'){nativeSelect=null;dismiss();return;}
  const select=event.target?.closest?.('select');
  // Native popup visibility is not exposed consistently across browsers. Once
  // a select is used, suppress help until blur instead of covering its popup.
  if(select&&!['Tab','Shift','Control','Alt','Meta'].includes(event.key))nativeSelect=select;
  dismiss();
 };
 const observer=typeof win.MutationObserver==='function'?new win.MutationObserver(()=>{
  const entry=active||pending;if(!entry)return;
  if(!eligible(entry.anchor)||blocked(entry.anchor)){dismiss();return;}
  if(active&&active.node.textContent!==hintText(entry.anchor)){
   if(!desktopHint(entry.anchor)){dismiss();return;}
   active.node.textContent=hintText(entry.anchor);position(active.node,entry.anchor,entry.source==='pointer'?point:null);
  }
 }):null;
 const listen=(node,type,callback,capture=false)=>{if(!node)return;node.addEventListener(type,callback,capture);listeners.push(()=>node.removeEventListener(type,callback,capture));};
 for(const[type,callback]of [['pointerover',pointerOver],['pointermove',pointerMove],['pointerout',pointerOut],['pointerleave',pointerLeave],['focusin',focusIn],['focusout',focusOut]])listen(root,type,callback);
 // Install with the host shell, before effect locks. Window capture still sees
 // Escape/click when a simulated application's lock stops document events.
 listen(win,'pointerdown',pointerDown,true);listen(win,'click',click,true);listen(win,'keydown',keyDown,true);
 listen(doc,'scroll',event=>{
  const anchor=(active||pending)?.anchor;
  if(!anchor||!desktopHint(anchor)||event.target?.contains?.(anchor))dismiss();
 },true);
 listen(doc,'fullscreenchange',dismiss);
 listen(win,'resize',dismiss);listen(win,'blur',dismiss);listen(win.visualViewport,'resize',dismiss);listen(win.visualViewport,'scroll',dismiss);
 return {dismiss,dispose(){if(disposed)return;disposed=true;clear();for(const remove of listeners)remove();hover=focus=focusTarget=nativeSelect=suppressed=null;}};
}
