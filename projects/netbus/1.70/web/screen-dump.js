import {el} from '/shared/dom.js';
import {captureSimulatedDesktop,capturePNG} from '/shared/desktop-capture.js';
import {openDesktopMenu,desktopHostControl,focusSimulatedControl} from '/shared/desktop-menu.js';

// One frozen remote frame. It is transient; only an explicit Save writes a
// bounded PNG into the simulation's Desktop.
export class NetBusScreenDump{
 constructor({wm,documents,onError=()=>{},onSaved=()=>{},onClose=()=>{},onProgress=()=>{},canShow=()=>true,capture=captureSimulatedDesktop,encode=capturePNG,setTimer=(callback,delay)=>setTimeout(callback,delay),clearTimer=id=>clearTimeout(id)}){
  Object.assign(this,{wm,documents,onError,onSaved,onClose,onProgress,canShow,capture,encode,setTimer,clearTimer});this.generation=0;this.disposed=false;this.pending=false;this.transfer=null;
 }
 available(){return !this.disposed&&this.canShow()&&!this.wm.stage.inert&&!this.wm.stage.closest('[inert]');}
 progress(value){if(this.percent===value)return;this.percent=value;this.onProgress(value);}
 receive(frame,generation){
  // Model receipt of a 24-bit DIB in bounded chunks. No image bytes leave the
  // page, and this percentage belongs only to NetBus's main status panel.
  const width=Math.max(1,Math.min(1920,Number(frame.width)||Number(frame.canvas.width)||1)),height=Math.max(1,Math.min(1200,Number(frame.height)||Number(frame.canvas.height)||1));
  const expected=Math.ceil(width*3/4)*4*height+54;
  return new Promise(resolve=>{
   const transfer={received:0,expected,timer:null,resolve};this.transfer=transfer;
   const tick=()=>{
    if(this.transfer!==transfer)return;transfer.timer=null;
    if(generation!==this.generation||!this.available()){this.transfer=null;resolve(false);return;}
    transfer.received=Math.min(transfer.expected,transfer.received+256*1024);this.progress(Math.floor(transfer.received/transfer.expected*100));
    if(transfer.received===transfer.expected){this.transfer=null;resolve(true);return;}
    transfer.timer=this.setTimer(tick,40);
   };
   transfer.timer=this.setTimer(tick,40);
  });
 }
 cancelPending(){
  const transfer=this.transfer;this.transfer=null;if(transfer){this.clearTimer(transfer.timer);transfer.resolve(false);}
  if(this.pending){this.pending=false;this.progress(null);}
 }
 async show(){
  if(!this.available())return false;
  this.close();const generation=++this.generation,abort=new AbortController();this.abort=abort;this.pending=true;this.progress(0);
  try{
   const hiddenTasks=new Set([...(this.wm.windows?.values()||[])].filter(w=>w.id.startsWith('netbus-')).map(w=>w.task).filter(Boolean));
   const frame=await this.capture(this.wm.stage,{signal:abort.signal,exclude:node=>hiddenTasks.has(node)||Boolean(node.matches?.('.netbus-feature,.netbus-window,[data-window^="netbus-"]'))});
   if(generation!==this.generation||!this.available())return false;
   if(!await this.receive(frame,generation)||generation!==this.generation||!this.available())return false;
   const host=this.wm.stage.closest('.desktop-machine');if(!host)return false;
   this.previousFocus=document.activeElement;this.frame=frame;
   const root=el('section',{class:'netbus-screen-dump',role:'dialog','aria-label':'Screendump',tabIndex:-1,'data-capture-exclude':'',onclick:()=>this.close(),oncontextmenu:event=>this.menu(event)});
   frame.canvas.className='netbus-screen-dump-image';frame.canvas.setAttribute('aria-label','Simulated desktop snapshot');root.append(frame.canvas);host.append(root);this.root=root;
   this.keydown=event=>{
    if(!this.root||!this.available()||desktopHostControl(event.target,host.closest('.desktop-shell'))||this.contextMenu?.contains(event.target))return;
    if(event.key==='Escape'||event.key==='Enter'||event.key===' '){event.preventDefault();event.stopImmediatePropagation();this.close();}
    else if(event.key==='Tab'){event.preventDefault();event.stopImmediatePropagation();root.focus({preventScroll:true});}
   };
   this.focusin=event=>{
    if(!this.root||!this.available()||desktopHostControl(event.target,host.closest('.desktop-shell'))||this.contextMenu?.contains(event.target))return;
    if(host.contains(event.target)&&!root.contains(event.target))focusSimulatedControl(root,this.wm.stage);
   };
   document.addEventListener('keydown',this.keydown,true);document.addEventListener('focusin',this.focusin,true);
   this.pending=false;focusSimulatedControl(root,this.wm.stage);return true;
  }catch(error){if(generation===this.generation&&error?.name!=='AbortError'&&this.available())this.onError(error);return false;}
  finally{if(generation===this.generation&&this.pending)this.cancelPending();}
 }
 menu(event){
  event.preventDefault();event.stopPropagation();if(!this.root||!this.available())return;
  this.contextMenu=openDesktopMenu(this.root,[
   el('button',{type:'button',role:'menuitem',text:'Close',onclick:()=>this.close()}),
   el('button',{type:'button',role:'menuitem',text:'Save',disabled:!!this.saving,onclick:()=>this.save()})
  ],'tray-menu',{point:{x:event.clientX,y:event.clientY},onDismiss:()=>{this.contextMenu=null;}});
 }
 async save(){
  if(!this.frame||this.saving||!this.available())return false;
  const generation=this.generation,frame=this.frame;this.saving=true;
  try{
   const blob=await this.encode(frame.canvas,{signal:this.abort.signal});
   if(generation!==this.generation||!this.available())return false;
   const result=await this.documents.saveCapture({blob,name:'temp1.png',destination:'desktop',numbered:true,capturedAt:frame.capturedAt,signal:this.abort.signal});
   if(generation!==this.generation||!this.available())return false;
   this.onSaved(result);return true;
  }catch(error){if(generation===this.generation&&error?.name!=='AbortError'&&this.available()){this.close();this.onError(error);}return false;}
  finally{if(generation===this.generation)this.saving=false;}
 }
 close(){
  const visible=!!this.root;
  this.generation++;this.cancelPending();this.abort?.abort();this.abort=null;this.contextMenu?.dismiss();this.contextMenu=null;
  document.removeEventListener('keydown',this.keydown,true);document.removeEventListener('focusin',this.focusin,true);
  this.root?.remove();this.root=null;this.frame=null;this.saving=false;
  if(this.previousFocus?.isConnected)focusSimulatedControl(this.previousFocus,this.wm.stage);this.previousFocus=null;
  if(visible)this.onClose();
 }
 dispose(){this.close();this.disposed=true;this.progress(null);}
}
