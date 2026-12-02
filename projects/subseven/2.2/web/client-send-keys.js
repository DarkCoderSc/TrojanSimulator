import {el} from './controls.js';
import {SendKeysJob} from './type-keys.js';
import {SEND_KEYS_STATUS} from './send-keys-status.js';
import {Notepad} from '/shared/notepad.js';
import {deliverVirtualKey} from '/shared/virtual-keyboard.js';

export class ClientSendKeys {
 constructor(client){
  this.client=client;this.job=new SendKeysJob();this.lastFields=new WeakMap();this.suspended=false;
  this.focus=event=>{const w=event.target.closest('[data-window]');if(w&&!event.target.closest('.window-titlebar'))this.lastFields.set(w,event.target);};
  client.wm.stage.addEventListener('focusin',this.focus);
 }
 attach(view){
  this.view=view;
  const memo=view.values.get('SK_MEMO');
  // Keep the editable value separate from the notice, within one scrolling memo.
  view.memo=el('div',{class:'vcl-memo send-keys-memo'});view.memo.style.cssText=memo.style.cssText;
  memo.replaceWith(view.memo);memo.style.cssText='';
  view.notice=el('em',{class:'send-keys-notice',role:'status','aria-live':'polite',hidden:true});
  view.memo.append(memo,view.notice);
  memo.addEventListener('input',()=>this.layoutMemo());
  view.memo.addEventListener('click',event=>{if(event.target===view.memo)memo.focus();});
  this.memoObserver=new ResizeObserver(()=>this.layoutMemo());this.memoObserver.observe(view.memo);
  document.fonts.ready.then(()=>this.layoutMemo());this.display();
 }
 layoutMemo(){
  const view=this.view;if(!view)return;const memo=view.values.get('SK_MEMO');
  if(!view.memo.clientWidth)return;
  const scroll=view.memo.scrollTop;
  memo.style.height='0px';memo.style.height=Math.max(memo.scrollHeight,view.notice.hidden?view.memo.clientHeight:0)+'px';
  view.memo.scrollTop=this.revealNotice?view.memo.scrollHeight:scroll;this.revealNotice=false;
 }
 display(message){
  const view=this.view;if(!view)return;const p=this.job.pending;
  const seconds=p?Math.ceil(p.remaining/1000):0;
  const label=message??(p?(seconds?`Sending in ${seconds} ${seconds===1?'second':'seconds'}. Open Notepad from Start → All Programs, then click inside it to try these keys.`:'Sending keys…'):'');
  if(view.notice.textContent!==label){
   this.revealNotice=!!label&&view.notice.hidden;
   view.notice.textContent=label;view.notice.hidden=!label;this.layoutMemo();
  }
  view.values.get('SendTypedKeys').disabled=!!p;
 }
 start(values){
  if(this.client.authorize?.('TypeKeys '+values.get('SK_MEMO').value)===false)return;
  const text=values.get('SK_MEMO').value,clear=values.get('SK_CLEAR').querySelector('input').checked;
  if(this.client.plugins?.require('TypeKeys '+text,()=>{
   if(values.get('SK_MEMO').value===text&&values.get('SK_CLEAR').querySelector('input').checked===clear)this.start(values);
  })===false)return;
  try{this.job.start(values.get('SK_MEMO').value,this.client.connection.id,values.get('SK_CLEAR').querySelector('input').checked);}
  catch(error){this.client.log(SEND_KEYS_STATUS.error,false);this.client.help('SendKeys',error.message);return;}
  this.display();this.arm();
 }
 arm(){
  clearInterval(this.timer);this.previous=Date.now();
  if(this.job.pending&&!this.suspended)this.timer=setInterval(()=>this.tick(),25);
 }
 suspend(){this.suspended=true;clearInterval(this.timer);this.timer=null;}
 resume(){if(!this.suspended)return;this.suspended=false;this.arm();}
 target(){
  const {wm}=this.client,w=wm.windows.get(wm.active);if(!w||w.minimized||w.rolledUp||w.content.inert)return;
  const usable=n=>n?.isConnected&&!n.disabled&&w.content.contains(n)&&!n.closest('[inert]')&&n.getClientRects().length;
  const current=document.activeElement,previous=this.lastFields.get(w.node);
  if(usable(current))return current;
  if(usable(previous))return previous;
  return [...w.content.querySelectorAll('textarea,input,button,select')].find(n=>usable(n)&&!n.disabled)||w.node;
 }
 tick(){
  const now=Date.now(),elapsed=now-this.previous;this.previous=now;
  const {wm}=this.client,p=this.job.pending;if(!p)return;
  if(this.suspended||wm.stage.closest('[inert]'))return; // Wait during restoration and simulated power screens.
  const server=this.client.servers.model.records.get(p.server);
  if(this.client.plugins?.canRun('TypeKeys')===false){this.cancel('Sending cancelled: the keyboard plugin is no longer loaded.');return;}
  if(!server?.running||server.firewall!=='allowed'||this.client.connection?.id!==p.server){this.cancel('Sending cancelled: the server is disconnected.');return;}
  if(this.client.authorize?.('TypeKeys '+p.text,{silent:true})===false){this.cancel('This feature is not authorized by this server.');return;}
  this.job.advance(elapsed);this.display();if(p.remaining)return;
  if(!this.target()){this.cancel('No active application to receive the keys.');return;}
  if(!p.wireSent){if(this.client.wireCommand('TypeKeys '+p.text)===false){this.cancel('This feature is not authorized by this server.');return;}p.wireSent=true;}
  // Small batches keep window focus, moving dialogs and the desktop responsive.
  let captured='';
  for(let i=0;i<4&&this.job.pending===p&&!this.job.done;i++){
   const target=this.target();if(!target){this.client.keyboard.captureKeys(captured);this.cancel('Sending stopped: no active application.');return;}
   const stroke=this.job.take(),keyboard=this.client.keyboard.model;
   if(keyboard.target===p.server){
    const title=wm.windows.get(target.closest('[data-window]')?.dataset.window)?.title||'Desktop';
    for(const [flag,key]of [['ctrlKey','Control'],['altKey','Alt'],['shiftKey','Shift']])if(stroke[flag])captured+=keyboard.record(key,title)||'';
    captured+=keyboard.record(stroke.key,title)||'';const key=keyboard.translate(stroke.key);if(key===null)continue;stroke.key=key;
   }
   deliverVirtualKey({wm,target,stroke,clipboard:this.client.tools});
  }
  this.client.keyboard.captureKeys(captured);this.client.keyboard.refresh();
  if(this.job.pending===p&&this.job.done){
   const memo=this.view?.values.get('SK_MEMO');if(p.clear&&memo?.value===p.text){memo.value='';memo.dispatchEvent(new Event('input',{bubbles:true}));}
   this.job.cancel();clearInterval(this.timer);this.display('Keys sent.');this.client.log(SEND_KEYS_STATUS.pressed);
  }
 }
 cancel(message=''){this.job.cancel();clearInterval(this.timer);this.display(message);}
 clear(values){this.cancel();values.get('SK_MEMO').value='';}
 help(){
  this.client.log('sending "HelpSendKeys" commands...');
  return new Notepad(this.client.wm,{id:'client-sendkeys-help',title:'sendkeys.txt - Notepad',source:'/projects/subseven/2.2/help/sendkeys.txt',readOnly:true,icon:'/shared/windows-xp/hires/txt.png'}).launch();
 }
 snapshot(){return this.job.snapshot();}
 restore(saved){this.job.restore(saved);this.display();this.arm();}
 dispose(){this.cancel();this.memoObserver?.disconnect();this.client.wm.stage.removeEventListener('focusin',this.focus);}
}
