import {el} from './dom.js';

const hideDelay=3000;
const iconRoot='/shared/assets/fontawesome-free/solid/';

export function installFullscreenToolbar({shell,header,actions,pinned,savePinned,onLayout}){
 const doc=shell.ownerDocument,win=doc.defaultView;
 const listeners=new AbortController(),listen=(node,type,handler)=>node.addEventListener(type,handler,{signal:listeners.signal});
 const icon=el('img',{class:'desktop-control-icon',alt:'',width:16,height:16,draggable:false});
 const pin=el('button',{type:'button',class:'desktop-icon-action desktop-toolbar-pin','aria-label':'Pin action bar',hidden:true},icon);
 const reveal=el('button',{type:'button',class:'desktop-toolbar-reveal','aria-label':'Show action bar',hidden:true});
 header.id='desktop-action-bar';
 reveal.setAttribute('aria-controls',header.id);
 actions.append(pin);header.after(reveal);

 let timer,hovered=false,keyboardFocus=false,selectInUse=false;
 const supportsOpen=win.CSS?.supports('selector(select:open)');
 function scheduleHide(){
  win.clearTimeout(timer);
  if(pin.hidden||pinned||header.inert||hovered||keyboardFocus||header.querySelector('[aria-expanded="true"]'))return;
  timer=win.setTimeout(()=>{
   // Native pickers can extend outside the toolbar. Older engines only expose
   // the select's interaction events, so wait for change, Escape or blur.
   if(supportsOpen?header.querySelector('select:open'):selectInUse){scheduleHide();return;}
   header.inert=true;
   reveal.hidden=false;
  },hideDelay);
 }
 function show(){
  header.inert=false;
  reveal.hidden=true;
  scheduleHide();
 }
 function syncMode(){
  const fullscreen=doc.fullscreenElement===shell;
  const floating=fullscreen&&!pinned;
  const layoutChanged=shell.classList.contains('toolbar-floating')!==floating;
  pin.hidden=!fullscreen;
  pin.setAttribute('aria-pressed',String(pinned));
  pin.setAttribute('data-help',pinned?'Unpin the action bar to hide it when the pointer leaves.':'Pin the action bar to keep it visible.');
  icon.src=iconRoot+(pinned?'thumbtack':'thumbtack-slash')+'.svg';
  shell.classList.toggle('toolbar-floating',floating);
  show();
  if(layoutChanged)onLayout();
 }
 listen(doc,'fullscreenchange',syncMode);
 listen(header,'pointerenter',event=>{if(event.pointerType!=='touch'){hovered=true;scheduleHide();}});
 listen(header,'pointerleave',()=>{hovered=false;scheduleHide();});
 listen(header,'focusin',event=>{keyboardFocus=event.target.matches(':focus-visible');scheduleHide();});
 listen(header,'focusout',event=>{
  if(event.target.matches('select'))selectInUse=false;
  if(!header.contains(event.relatedTarget)){keyboardFocus=false;scheduleHide();}
 });
 listen(header,'keydown',event=>{keyboardFocus=true;if(event.key==='Escape')selectInUse=false;scheduleHide();});
 listen(header,'pointerdown',event=>{keyboardFocus=false;selectInUse=event.target.matches('select');scheduleHide();});
 listen(header,'change',()=>{selectInUse=false;scheduleHide();});
 const menuObserver=new win.MutationObserver(scheduleHide);
 menuObserver.observe(header,{subtree:true,attributes:true,attributeFilter:['aria-expanded']});

 // Pointer users can peek at the toolbar while continuing to type in an app.
 for(const button of [pin,reveal])listen(button,'mousedown',event=>event.preventDefault());
 listen(pin,'click',()=>{pinned=!pinned;savePinned(pinned);syncMode();});
 listen(reveal,'click',event=>{show();if(event.detail===0)pin.focus({preventScroll:true});});
 syncMode();
 return {show,dispose(){win.clearTimeout(timer);menuObserver.disconnect();listeners.abort();}};
}
