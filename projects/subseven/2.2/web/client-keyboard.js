import {el,button,fillList,surface} from './controls.js';
import {KeyboardModel} from '/shared/keyboard-model.js';
import {installDesktopKeyboard} from '/shared/desktop-keyboard.js';
import {fitDialogContent} from '/shared/dialog-layout.js';
import {Notepad} from '/shared/notepad.js';
import {KEYBOARD_STATUS as status} from './keyboard-status.js';

export class ClientKeyboard {
 constructor(client){
  this.client=client;this.model=new KeyboardModel();this.intent=0;
  const dispose=installDesktopKeyboard({wm:client.wm,model:this.model,
   active:()=>{const server=client.servers.model.records.get(this.model.target);return server?.running===true&&client.plugins?.canRun('StartKeyLogger',server)!==false;},
   onChange:delta=>{this.captureKeys(delta);this.refresh();}});
  if(!client.desktopServices?.recovery){
   this.revert=el('button',{class:'keyboard-revert',type:'button',text:'Keys disabled — Revert',onclick:()=>{this.model.allDisabled=false;this.syncLock();client.log('keys enabled',false);}});
   this.revert.hidden=true;client.wm.stage.closest('.desktop-shell').append(this.revert);
  }
  const unsubscribe=client.servers.subscribe(()=>this.syncLock());
  this.dispose=()=>{dispose();unsubscribe();this.revert?.remove();};
 }
 hasDisruptiveEffects(){
  const {client,model}=this,server=client.servers.model.records.get(model.target);
  return server?.running===true&&client.plugins?.canRun('StartKeyLogger',server)!==false&&!!(model.allDisabled||model.disabled||model.replacements);
 }
 recoverEffects(){
  // Recovery cancels restrictions and late plugin callbacks, but keeps the
  // keylogger's target, listening state and captured history intact.
  const active=this.hasDisruptiveEffects();
  this.intent++;this.model.allDisabled=false;this.model.configure('disabled','');this.model.configure('replacements','');
  if(active)this.client.log('keys enabled',false);
  this.refresh();this.client.desktopServices?.recovery?.refresh();
 }
 captureKeys(delta){
  if(!delta||!this.model.enabled||this.client.connection?.id!==this.model.target)return;
  if(this.client.wireCommand('GetNewKeys',{silent:true})===false)return;this.client.wireReply('logged keys: '+delta);
 }
 disableAll(disabled){
  if(disabled&&!this.client.connection)return this.client.connect();
  const command='DisableKeys '+(disabled?'*':''),intent=this.intent;
  if(disabled&&this.client.plugins?.require(command,()=>{if(intent===this.intent)this.disableAll(true);})===false)return;
  const sent=this.client.wireCommand(command);if(disabled&&sent===false)return;
  this.intent++;
  if(disabled)this.model.target=this.client.connection.id;this.model.allDisabled=disabled;
  this.client.log(disabled?status.disabled:'keys enabled');this.syncLock();
 }
 syncLock(){
  const {client,model}=this,server=client.servers.model.records.get(model.target);
  if(server?.running&&client.plugins?.canRun('StartKeyLogger',server)===false&&(model.enabled||model.allDisabled)){
   this.intent++;model.enabled=false;model.allDisabled=false;model.lastWindow='';
  }
  if(this.revert)this.revert.hidden=!(model.allDisabled&&server?.running);
  client.desktopServices?.recovery?.refresh();
  const live=client.wm.windows.get('client-window-keylogger');
  if(live){
   const toggle=live.get('ToolbarButton973');toggle.setAttribute('aria-pressed',String(model.enabled));
   const image=client.data.lists['Main.ImageList1'][model.enabled?62:61];if(image)toggle.querySelector('img').src=image.url;
  }
 }
 attach(w){
  w.node.classList.add('client-keyboard');
  w.get('Memo1').setAttribute('aria-label',w.form==='keylogger'?'Live captured keys':'Logged keys');
  w.get('Memo1').readOnly=true;
  if(w.form==='LoggedKeys'){
   for(const name of ['Label1','Label2'])surface(w.get(name),'results','page');
   surface(w.get('RxSplitter1'),'splitter');
   w.sessionCapture=()=>({date:w.selectedDate});
   w.sessionRestore=s=>{w.selectedDate=typeof s.date==='string'?s.date:null;this.refresh();};
  }
  this.refresh();
 }
 refresh(){
  this.syncLock();
  const {wm}=this.client;
  const update=(memo,value)=>{if(memo.value!==value){const follow=memo.scrollTop+memo.clientHeight>=memo.scrollHeight-4;memo.value=value;if(follow)memo.scrollTop=memo.scrollHeight;}};
  const live=wm.windows.get('client-window-keylogger');
  if(live){
   update(live.get('Memo1'),this.client.authorize?.('GetNewKeys',{silent:true})===false?'':this.model.live);
  }
  const history=wm.windows.get('client-window-LoggedKeys');
  if(history){
   const dates=this.client.authorize?.('GetLoggedKeys',{silent:true})===false?[]:this.model.days.map(d=>d.date);
   if(!dates.includes(history.selectedDate))history.selectedDate=dates.at(-1);
   if(history.dateList!==dates.join('|')){
    history.dateList=dates.join('|');fillList(history.get('ListBox1'),dates,{onSelect:i=>{history.selectedDate=dates[i];this.refresh();}});
   }
   const list=history.get('ListBox1');list.selection?.clear();
   for(const [i,row]of [...list.children].entries()){
    const selected=dates[i]===history.selectedDate;row.classList.toggle('selected',selected);row.setAttribute('aria-selected',String(selected));if(selected)list.selection?.add(i);
   }
   update(history.get('Memo1'),this.model.days.find(d=>d.date===history.selectedDate)?.text||'');
  }
 }
 action(n,w){
  const {client,model}=this,name=n.name;
  if(w.form==='keylogger'&&name==='ToolbarButton971'){model.clearLive();this.refresh();return;}
  if(!client.connection)return client.connect();
  if(w.form==='keylogger'){
   if(name==='ToolbarButton973'){
    const enable=!model.enabled,command=enable?'StartKeyLogger':'StopKeyLogger',intent=this.intent;
    if(enable&&client.plugins?.require(command,()=>{if(intent===this.intent&&!model.enabled&&client.wm.windows.get(w.id)===w)this.action(n,w);},{owner:w})===false)return;
    const sent=client.wireCommand(command);if(enable&&sent===false)return;
    this.intent++;model.target=client.connection.id;model.enabled=enable;model.lastWindow='';
    client.log(model.enabled?status.enabledPrefix.split(' [dll:')[0]:status.stopped);this.refresh();
   }else if(name==='ToolbarButton975')this.configure('disabled');
   else if(name==='ToolbarButton976')this.configure('replacements');
  }else if(name==='ToolbarButton973'){
   if(client.plugins?.require('GetLoggedKeys',()=>{if(client.wm.windows.get(w.id)===w)this.action(n,w);},{owner:w})===false)return;
   if(client.wireCommand('GetLoggedKeys')===false)return;
   client.wireReply('LKF logged keys ('+model.days.length+' days)\r\n'+model.days.map(d=>'Date: '+d.date+'\r\n'+d.text).join('\r\n\r\n'));
   this.refresh();client.log(model.days.length?status.retrieved:status.empty,false);
  }else if(name==='ToolbarButton971')this.confirmClear();
  else if(name==='ToolbarButton972')this.exportLog();
 }
 configure(kind){
  if(!['disabled','replacements'].includes(kind))return;
  const {client,model}=this,wm=client.wm,id='client-keys-'+kind;
  if(wm.windows.has(id))return wm.restore(id);
  const w=wm.open({id,title:kind==='disabled'?'disable keys':'replace keys',width:390,height:150,parent:'client-window-keylogger',minimize:false,className:'client-help client-key-rules'});
  // Configuration must stay usable even if the current rules disable its keys.
  w.node.dataset.keyboardConfig='true';
  w.sessionRecipe={type:'keyboard-rules',kind};
  const input=el('input',{class:'vcl-edit',value:model[kind],maxLength:256,'aria-label':kind==='disabled'?'Keys to disable':'Key replacements'});
  const error=el('div',{class:'key-rule-error',role:'status'});
  const apply=()=>{
   const draft=input.value,value=draft.slice(0,256),command=(kind==='disabled'?'DisableKeys ':'ReplaceKeys ')+value,intent=this.intent;
   try{new KeyboardModel().configure(kind,value);}catch(e){error.textContent=e.message;return;}
   if(value&&client.plugins?.require(command,()=>{if(intent===this.intent&&wm.windows.get(id)===w&&input.value===draft)apply();},{owner:w})===false)return;
   const sent=client.wireCommand(command);if(value&&sent===false)return;
   this.intent++;model.configure(kind,value);
   model.target=client.connection?.id||model.target;
   client.log(kind==='disabled'?status.disabled:status.replaced);this.syncLock();wm.close(id);
  };
  const layout=el('div',{class:'client-help-layout'},el('div',{class:'client-help-text',text:kind==='disabled'?status.disablePrompt:status.replacePrompt}),input,
   el('div',{class:'client-help-text',text:'Special keys: [RETURN], [TAB], [ESC], [ARROW LEFT]. Leave empty to remove these rules.'}),error,
   el('div',{class:'client-help-actions'},button('ok',apply),button('cancel',()=>wm.close(id))));
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
  w.content.append(layout);fitDialogContent(wm,w,layout);input.focus();
 }
 confirmClear(){
  const {wm}=this.client,id='client-keys-clear';if(wm.windows.has(id))return wm.restore(id);
  const w=wm.open({id,title:'SubSeven',width:270,height:110,parent:'client-window-LoggedKeys',minimize:false,className:'client-help',sound:'question'});
  w.sessionRecipe={type:'keyboard-clear'};
  const clear=()=>{if(this.client.plugins?.require('DeleteLoggedKeys',()=>{if(wm.windows.get(id)===w)clear();},{owner:w})===false)return;if(this.client.wireCommand('DeleteLoggedKeys')===false)return;this.model.clearHistory();this.refresh();this.client.log(status.deleted);wm.close(id);};
  const layout=el('div',{class:'client-help-layout'},el('div',{class:'client-help-text',text:status.deletePrompt}),el('div',{class:'client-help-actions'},
   button('yes',clear,{class:'retro-button vcl-outlook'}),button('no',()=>wm.close(id),{class:'retro-button vcl-outlook'})));
  w.content.append(layout);fitDialogContent(wm,w,layout);
 }
 exportLog(content){
  content=typeof content==='string'?content.slice(0,65536):this.model.days.map(d=>'-------------------- Date: '+d.date+' --------------------\n'+d.text).join('\n\n').slice(0,65536);
  // A text snapshot inside the simulator, without a browser download.
  const pad=new Notepad(this.client.wm,{id:'client-keylog-export',title:'logged_keys.txt - Notepad',content,readOnly:true,icon:'/shared/windows-xp/hires/txt.png'});
  const w=pad.launch();w.sessionRecipe={type:'keyboard-export',content};return w;
 }
}
