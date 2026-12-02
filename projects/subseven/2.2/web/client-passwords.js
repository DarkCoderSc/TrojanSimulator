import {el,button} from './controls.js';
import {PasswordsModel,passwordReply,recordedPasswordLines} from './passwords-model.js';
import {fitDialogContent} from '/shared/dialog-layout.js';
import {openICQSignIn} from './icq-signin.js';

const pages={CachedPasswords:['cached','CP_MEMO'],RASPasswords:['ras','RAS_MEMO'],ICQPasswords:['icq','ICQ_MEMO'],AIMPasswords:['aim','AIM_MEMO'],picqpass:['stolen','pstolenicqpassmemo']};
const requests={GetCachedPasswords:'cached',GetRASPasswords:'ras',GetICQPasswords:'icq',GetAIMPasswords:'aim'};
const promptId='client-demo-icq-password';
export class ClientPasswords{
 constructor(client){this.client=client;this.model=new PasswordsModel();this.views=new Map();}
 handles(command){return Object.hasOwn(requests,command)||['pstealicqpass','GetScreenSaverPassword'].includes(command);}
 attach(view){
  const definition=pages[view.name];if(!definition)return;
  this.views.set(view.name,view);view.values.get(definition[1]).readOnly=true;this.render();
 }
 render(){
  const server=this.client.connection?.id,state=server?this.model.state(server):null,accounts=server?this.model.accounts(server):null;
  for(const [name,view]of this.views){
   const [kind,key]=pages[name],memo=view.values.get(key);
   const reply=kind==='stolen'?state?.stolen.map(index=>this.stolenReply(accounts.icq[index])).join('|')||'':state?.received.includes(kind)?passwordReply(accounts,kind):'';
   const value=reply.replaceAll('|','\n');if(memo.value!==value)memo.value=value;
  }
  this.client.wm.windows.get('client-window-Recorded')?.renderRecorded(server?this.model.recorded(server):[]);
 }
 action(command){
  const server=this.client.connection?.id;if(!server)return this.client.connect();
  if(command==='GetScreenSaverPassword'){
   if(this.client.wireCommand(command)===false)return;this.client.log('no password found for screensaver.');return;
  }
  if(command==='pstealicqpass'){
   if(this.client.wireCommand('stealicqpass')===false)return;this.openICQPrompt(server);return;
  }
  const kind=requests[command];if(!kind)return;
  if(this.client.wireCommand(command)===false)return;this.model.receive(server,kind);
  this.client.wireReply(passwordReply(this.model.accounts(server),kind));this.render();
  this.client.log(kind+' passwords received',false);
 }
 stolenReply(account){return 'stolen icq pass: '+account.password;}
 openICQPrompt(server=this.client.connection?.id){
  if(!server||this.client.connection?.id!==server)return;
  const {wm}=this.client;if(wm.windows.has(promptId)){wm.restore(promptId);return wm.windows.get(promptId);}
  const account=this.model.accounts(server).icq[0];
  const submit=()=>{
   if(this.client.connection?.id!==server){wm.close(promptId);return;}
   if(this.client.authorize?.('stealicqpass')===false)return;
   if(this.client.plugins?.require('stealicqpass',submit,{owner:wm.windows.get(promptId)})===false)return;
   this.model.captureICQ(server);this.client.wireReply(this.stolenReply(account));this.render();
   this.client.log('stolen icq pass received',false);wm.close(promptId);
  };
  const w=openICQSignIn(wm,{id:promptId,account:'DarkCoderSc',password:account.password,onSignIn:submit});
  w.sessionRecipe={type:'demo-icq-password',server};return w;
 }
 cancelPrompt(){this.client.wm.close(promptId);}
 refreshRecorded(){
  const server=this.client.connection?.id;if(!server)return this.client.connect();
  if(this.client.wireCommand('GetRecordedPasswords')===false)return;const rows=this.model.refreshRecorded(server);
  if(rows.length)this.client.wireReply('RCP01 recorded passwords\r\n'+recordedPasswordLines(rows));
  else this.client.wireReply('no recorded passwords found');
  this.render();this.client.log(rows.length?'recorded passwords retrieved.':'no recorded passwords found',false);
 }
 clearRecorded(){
  const server=this.client.connection?.id;if(!server)return this.client.connect();
  const {wm}=this.client,id='client-recorded-passwords-clear';
  if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  const w=wm.open({id,title:'SubSeven',width:270,height:110,parent:'client-window-Recorded',minimize:false,className:'client-help',sound:'question'});
  w.sessionRecipe={type:'recorded-passwords-clear',server};
  const clear=()=>{if(this.client.connection?.id!==server)return;
   if(this.client.plugins?.require('ClearRecordedPasswords',clear,{owner:w})===false)return;
   if(this.client.wireCommand('ClearRecordedPasswords')===false)return;this.model.clearRecorded(server);this.render();this.client.log('passwords cleared');wm.close(id);
  };
  const layout=el('div',{class:'client-help-layout'},el('div',{class:'client-help-text',text:'clear recorded passwords?'}),el('div',{class:'client-help-actions'},
   button('yes',clear,{class:'retro-button vcl-outlook'}),
   button('no',()=>wm.close(id),{class:'retro-button vcl-outlook'})));
  w.content.append(layout);fitDialogContent(wm,w,layout);return w;
 }
 snapshot(){return this.model.snapshot();}
 restore(saved){this.model.restore(saved);this.render();}
}
