import {editKey,deliverVirtualKey} from '/shared/virtual-keyboard.js';

const MAX_TEXT=32768;
const bounded=value=>typeof value==='string'?value.slice(-MAX_TEXT):'';
const countOf=value=>{const count=Number(value);return Number.isFinite(count)?Math.max(0,Math.min(100,Math.trunc(count))):1;};
// NetBus ignores AltGr. Recover the base French AZERTY character when browsers
// have already translated the physical key into its AltGr symbol.
const FRENCH_ALTGR_KEYS={Digit2:['~','é','2'],Digit3:['#','"','3'],Digit4:['{',"'",'4'],Digit5:['[','(','5'],Digit6:['|','-','6'],Digit7:['`','è','7'],Digit8:['\\','_','8'],Digit9:['^','ç','9'],Digit0:['@','à','0'],Minus:[']',')','°'],Equal:['}','=','+'],KeyE:['€','e','E']};
function listenStroke(key,event={}){
 const stroke={key,shiftKey:!!event.shiftKey,ctrlKey:!!event.ctrlKey,altKey:!!event.altKey,metaKey:!!event.metaKey};
 if(typeof event.code==='string')stroke.code=event.code;
 if(Number.isInteger(event.keyCode))stroke.virtualKey=event.keyCode;
 if(event.getModifierState?.('AltGraph')!==true||stroke.metaKey)return stroke;
 const mapping=FRENCH_ALTGR_KEYS[event.code];
 if(mapping&&mapping.includes(key))stroke.key=mapping[stroke.shiftKey?2:1];
 stroke.ctrlKey=false;stroke.altKey=false;return stroke;
}

// The listener behaves as an editor, including caret movement and deletion.
// Only keys delivered inside the simulated desktop enter this bounded buffer.
export function editListenText(value,selection,key,stroke={}){
 value=bounded(value);
 const clamp=number=>Number.isInteger(number)?Math.max(0,Math.min(value.length,number)):value.length;
 const a=clamp(selection?.start),b=clamp(selection?.end);
 const next=editKey(value,Math.min(a,b),Math.max(a,b),selection?.direction||'none',key,stroke);
 if(!next)return null;
 const removed=Math.max(0,next.value.length-MAX_TEXT);
 return {...next,value:next.value.slice(removed),start:Math.max(0,next.start-removed),end:Math.max(0,next.end-removed)};
}

export class NetBusInputController{
 constructor(features){
  this.features=features;this.wm=features.wm;this.runtime=features.runtime;
  this.listening=false;this.pointerControl=false;this.suspended=false;this.disposed=false;
  this.selection=null;this.remoteId=null;this.fields=new Map();this.textContext=null;this.lastPointer=0;
  const remember=event=>this.rememberTarget(event.target);
  const move=event=>this.reportPointer(event);
  this.wm.stage.addEventListener('focusin',remember,true);
  this.wm.stage.addEventListener('pointerdown',remember,true);
  this.wm.stage.addEventListener('pointermove',move,{passive:true});
  this.unsubscribe=this.runtime.subscribe?.(()=>this.sync())||(()=>{});
  this.removeEvents=()=>{this.wm.stage.removeEventListener('focusin',remember,true);this.wm.stage.removeEventListener('pointerdown',remember,true);this.wm.stage.removeEventListener('pointermove',move);};
 }
 get available(){return !this.disposed&&!this.suspended&&this.runtime.connected&&!this.wm.stage.inert&&!this.wm.stage.closest?.('[inert]');}
 isClientWindow(w){
  if(!w)return true;
  if(this.wm.belongsTo)return this.wm.belongsTo(w,this.features.clientId);
  return w.id===this.features.clientId||w.owner===this.features.clientId||w.parent===this.features.clientId;
 }
 remoteWindow(target){
  const id=target?.closest?.('[data-window]')?.dataset.window,w=this.wm.windows.get(id);
  return w&&!this.isClientWindow(w)?w:null;
 }
 rememberTarget(target){
  if(!target||!this.wm.stage.contains(target))return;
  const w=this.remoteWindow(target);if(!w)return;
  this.remoteId=w.id;
  if(w.content.contains(target)&&target.matches?.('input,textarea,button,select,[tabindex]'))this.fields.set(w.id,target);
 }
 target(){
  const active=this.wm.windows.get(this.wm.active);
  if(active&&!this.isClientWindow(active))this.remoteId=active.id;
  let w=this.wm.windows.get(this.remoteId);
  if(!w||this.isClientWindow(w)||w.minimized||w.remoteHidden||this.wm.isHidden?.(w))return null;
  const usable=target=>target?.isConnected&&this.wm.stage.contains(target)&&!target.disabled&&!target.closest?.('[inert]');
  const direct=typeof document!=='undefined'?document.activeElement:null;
  if(this.remoteWindow(direct)===w&&w.content.contains(direct)&&usable(direct)&&direct.matches?.('input,textarea,button,select,[tabindex]'))return direct;
  const remembered=this.fields.get(w.id)||this.features.remoteTarget;
  if(usable(remembered)&&this.remoteWindow(remembered)===w&&w.content.contains(remembered))return remembered;
  return [...(w.content.querySelectorAll?.('input,textarea,button,select,[tabindex="0"]')||[])].find(usable)||w.node;
 }
 focusWindow(id){
  const requested=this.wm.windows.get(id);if(!requested||requested.inputDisabled)return false;
  this.wm.restore(id);
  // WindowManager can redirect activation to an application's modal child.
  // Move actual DOM keyboard focus into that active window as well as raising it.
  const active=this.wm.windows.get(this.wm.active);
  if(!active||active.inputDisabled||active.minimized||this.wm.isHidden?.(active))return false;
  const usable=node=>node?.isConnected&&!node.disabled&&this.wm.stage.contains(node)&&!node.closest?.('[inert],[hidden]')&&(!node.getClientRects||node.getClientRects().length>0);
  let target;
  if(!this.isClientWindow(active)){this.remoteId=active.id;target=this.target();}
  else target=active.focusedButton;
  if(!usable(target))target=[...(active.content.querySelectorAll?.('input,textarea,button,select,[tabindex="0"]')||[])].find(usable)||active.node;
  if(!usable(target))return false;
  target.focus?.({preventScroll:true});this.rememberTarget(target);return true;
 }
 paint(){this.features.paintListen();this.features.paintMainCaption('ListenButton');this.features.paintMainCaption('ControlButton');}
 mainCaption(name,fallback){if(name==='ListenButton')return this.listening?'Stop listen':'Listen';if(name==='ControlButton')return this.pointerControl?'Stop control':'Control mouse';return fallback;}
 startListen(){
  return this.features.command('Listen',{},()=>{this.listening=true;this.features.keyboardModel.enabled=true;this.paint();});
 }
 installListen(w){
  const memo=w.refs.get('ListenMemo');
  const send=event=>{
   if(!event.isTrusted||event.isComposing||!this.available||!this.listening)return;
   if(event.key==='Tab')return;
   event.preventDefault();event.stopPropagation();
   const stroke=listenStroke(event.key,event);
   if(['Shift','Control','Alt','AltGraph','Meta','Dead','Unidentified'].includes(stroke.key))return;
   this.features.command('Send key',stroke,()=>this.deliver(stroke));
  };
  memo?.addEventListener('keydown',send);
  (w.disposers??=[]).push(()=>memo?.removeEventListener('keydown',send));
  if(!this.features.restoring&&!this.listening)this.startListen();
  this.features.keyboardModel.enabled=this.listening&&this.runtime.connected;this.paint();
 }
 toggleListen(){
  if(this.listening){this.features.command('Stop listen',{},()=>this.stopListen());return;}
  const exists=this.wm.windows.has('netbus-listen');this.features.listen();
  if(exists&&!this.listening)this.startListen();
 }
 stopListen(){this.listening=false;this.features.keyboardModel.enabled=false;this.paint();this.features.changed();}
 closeListen(){
  if(this.listening&&!this.features.restoring&&!this.disposed&&this.runtime.connected)this.runtime.command('Stop listen',{});
  this.stopListen();
 }
 clearListen(){this.features.state.listenText='';this.selection=null;this.features.keyboardModel.clearLive();this.paint();this.features.changed();}
 recordKey(key,event){
  if(!this.available||!this.listening||!this.remoteWindow(event?.target))return;
  this.rememberTarget(event.target);const stroke=listenStroke(key,event);this.appendKey(stroke.key,stroke);
 }
 appendKey(key,stroke={}){
  if(!this.listening||!this.available)return;
  const next=editListenText(this.features.state.listenText,this.selection,key,stroke);if(!next)return;
  const previous=this.features.state.listenText;
  this.features.state.listenText=next.value;this.selection={start:next.start,end:next.end,direction:next.direction};
  if(previous!==next.value){this.features.paintListen();this.runtime.reply?.('Keystroke',{key},this.runtime.connection);}
  this.features.changed();
 }
 deliver(stroke){
  if(!this.available)return false;
  const target=this.target();if(!target)return false;
  const key=this.features.keyboardModel.translate(stroke.key);if(key===null)return false;
  const sent={...stroke,key};
  const result=deliverVirtualKey({wm:this.wm,target,stroke:sent,clipboard:this.features.services.desktopServices});
  if(result){this.appendKey(key,sent);if(typeof document!=='undefined')this.rememberTarget(document.activeElement);}
  return result;
 }
 sendSpecial(key){
  const count=key==='Start'?1:countOf(this.wm.windows.get('netbus-listen')?.refs.get('NumEdit')?.value);
  return this.features.command('Send key',{key,count},()=>this.applyKey({key,count}));
 }
 applyKey(stroke){
  const {key}=stroke,count=countOf(stroke.count??1);
  if(!['Start','AltTab','Tab'].includes(key))return this.deliver(stroke);
   if(key==='Start'){const shell=this.wm.stage.closest?.('.desktop-shell');if(shell&&!shell.querySelector('.xp-start-menu'))shell.querySelector('.start-button')?.click();return;}
   if(key==='AltTab'){
    if(!count)return;
    // Keep a stable ordering for the whole repeated ALT-TAB operation.
    const windows=[...this.wm.windows.values()].filter(w=>w.taskbar!==false&&!this.isClientWindow(w)&&!w.remoteHidden&&!w.inputDisabled).sort((a,b)=>(b.z||0)-(a.z||0));
    if(!windows.length)return;
    let index=windows.findIndex(w=>w.id===this.remoteId);if(index<0)index=-1;
    this.focusWindow(windows[(index+count)%windows.length].id);return;
   }
   if(key==='Tab'){
    const target=this.target(),w=this.remoteWindow(target);if(!w)return;
    this.wm.restore(w.id);target.focus?.({preventScroll:true});
    for(let i=0;i<count;i++)this.deliver({key:'Tab'});
   }
 }
 textInputOptions(){return {
  submitDelay:5,
  onCountdownStart:()=>{this.textContext=this.features.replyContext();},
  onCountdownCapture:()=>this.features.captureReply(this.textContext),
  onCountdownRestore:saved=>{this.textContext=this.features.replyContext(saved);return this.features.validReply(this.textContext);},
  canSubmit:()=>this.features.canReply(this.textContext),
  onCancel:()=>{this.textContext=null;}
 };}
 sendText(value){
  const context=this.textContext;this.textContext=null;
  if(!this.features.canReply(context))return false;
  const text=typeof value==='string'?value.slice(0,4096):'';
  return this.features.command('Send text',{text},()=>{
   for(const key of text){if(!this.features.canReply(context))break;this.deliver({key:key==='|'?'Enter':key});}
  });
 }
 setMousePosition(){
  const main=this.wm.windows.get(this.features.clientId),x=Number(main?.refs.get('MouseXEdit')?.value),y=Number(main?.refs.get('MouseYEdit')?.value);
  if(!Number.isFinite(x)||!Number.isFinite(y))return this.features.error(Error('Enter numeric X and Y coordinates.'));
  return this.features.command('Set mouse position',{x:Math.trunc(x),y:Math.trunc(y)},()=>this.features.services.effects.mouse.setPosition(Math.trunc(x),Math.trunc(y)));
 }
 toggleMouseControl(){if(!this.runtime.connected)return false;this.pointerControl=!this.pointerControl;this.paint();this.features.changed();return true;}
 reportPointer(event){
  if(!this.pointerControl||!this.available||event.pointerType==='touch')return;
  const now=Date.now();if(now-this.lastPointer<40)return;this.lastPointer=now;
  const box=this.wm.stage.getBoundingClientRect();if(!box.width||!box.height)return;
  const clamp=(number,max)=>Math.max(0,Math.min(max-1,Math.round(number)));
  const x=clamp((event.clientX-box.left)*this.wm.stage.clientWidth/box.width,this.wm.stage.clientWidth),y=clamp((event.clientY-box.top)*this.wm.stage.clientHeight/box.height,this.wm.stage.clientHeight);
  const main=this.wm.windows.get(this.features.clientId);
  for(const [field,value]of [['MouseXEdit',x],['MouseYEdit',y]]){const input=main?.refs.get(field);if(input)input.value=String(value);}
  this.features.command('Set mouse position',{x,y},()=>this.features.services.effects.mouse.setPosition(x,y));this.features.changed();
 }
 sync(){
  if(!this.runtime.connected){
   this.listening=false;this.pointerControl=false;this.features.keyboardModel.enabled=false;this.textContext=null;
   const pending=this.wm.windows.get('netbus-input-text');if(pending?.inputCountdown?.active)this.wm.close(pending.id);
  }
  this.paint();
 }
 snapshot(){return {listening:this.listening,mouseControl:this.pointerControl,selection:this.selection,remoteId:this.remoteId};}
 restore(value){
  this.listening=this.runtime.connected&&(value?.listening===true||!value&&this.features.keyboardModel.enabled);
  this.pointerControl=this.runtime.connected&&value?.mouseControl===true;
  const length=this.features.state.listenText.length,valid=number=>Number.isInteger(number)&&number>=0&&number<=length;
  this.selection=valid(value?.selection?.start)&&valid(value?.selection?.end)?{start:value.selection.start,end:value.selection.end,direction:value.selection.direction==='backward'?'backward':'forward'}:null;
  this.remoteId=typeof value?.remoteId==='string'?value.remoteId.slice(0,200):null;this.fields.clear();this.textContext=null;
  this.features.keyboardModel.enabled=this.listening;
 }
 recover(){this.pointerControl=false;this.features.services.effects.mouse.setPosition?.(null);this.paint();}
 suspend(){this.suspended=true;this.wm.windows.get('netbus-input-text')?.inputCountdown?.suspend();}
 resume(){if(this.disposed)return;this.suspended=false;this.sync();this.wm.windows.get('netbus-input-text')?.inputCountdown?.resume();}
 dispose(){this.disposed=true;this.suspended=true;this.textContext=null;this.wm.windows.get('netbus-input-text')?.inputCountdown?.suspend();this.unsubscribe();this.removeEvents();this.fields.clear();}
}
