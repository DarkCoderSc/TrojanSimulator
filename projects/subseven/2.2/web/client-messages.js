import {el,fillList,surface} from './controls.js';
import {showMessageBox} from '/shared/message-box.js';
import {makeICQContacts,restoreICQContacts} from './messaging-model.js';
import {MESSAGING_STATUS as status} from './messaging-status.js';
import {icqPayload,messageCommand} from './client-wire-data.js';
import {ClientSpies} from './client-spies.js';
import {SPY_SERVICES} from './spies-model.js';
const takeoverPrompt='client-icq-takeover-confirm';
const icqDirectory='C:\\Program Files\\ICQ';

const kinds={FlatSpeedButton1:'[none]',FlatSpeedButton5:'warning',FlatSpeedButton4:'info',FlatSpeedButton3:'error',FlatSpeedButton2:'question'};
export class ClientMessages {
 constructor(client){this.client=client;this.contacts=[];this.spies=new ClientSpies(client);}
 attach(w){
  if(w.form==='Spies')return this.spies.attach(w);
  if(w.form==='MsgManager'){
   w.messageKind='error';surface(w.get('Panel1'),'page');
   for(const [name,kind]of Object.entries(kinds)){
    const b=w.get(name);b.classList.add('client-message-icon');b.setAttribute('aria-label',kind==='[none]'?'No icon':kind);
    const asset=this.client.editor.data.pictures['MsgManager.Panel1.'+name]?.[0];
    b.replaceChildren(...(asset?[el('img',{src:asset.url,width:asset.width,height:asset.height,alt:'',draggable:false})]:[]),el('span',{text:kind}));
   }
   w.get('FlatEdit1').maxLength=200;w.get('FlatEdit2').maxLength=8192;
   w.sessionCapture=()=>({kind:w.messageKind});w.sessionRestore=s=>{if(Object.values(kinds).includes(s.kind))w.messageKind=s.kind;this.refreshIcons(w);};this.refreshIcons(w);
  }
  if(w.form==='icqtakeover'){
   w.sessionCapture=()=>({uin:w.selectedUin});
   w.sessionRestore=s=>{
    const index=this.contacts.findIndex(c=>c.uin===s.uin);
    if(index<0)return;
    const list=w.get('uins'),row=list.querySelectorAll('.list-row')[index];
    if(row){list.selection.add(index);row.classList.add('selected');row.setAttribute('aria-selected','true');w.selectedUin=s.uin;}
   };
   this.refreshICQ(w);
  }
 }
 refreshIcons(w){for(const [name,kind]of Object.entries(kinds)){const b=w.get(name);b.classList.toggle('pressed',w.messageKind===kind);b.setAttribute('aria-pressed',String(w.messageKind===kind));}}
 refreshICQ(w){w.selectedUin=null;fillList(w.get('uins'),this.contacts.map(row=>[row.uin,row.nickname]),{columns:true,onSelect:index=>{w.selectedUin=this.contacts[index].uin;}});}
 action(n,w){
  const {client}=this;
  if(w.form==='MsgManager'){
   if(kinds[n.name]){w.messageKind=kinds[n.name];this.refreshIcons(w);return;}
   if(!['OutlookBtn25','OutlookBtn26'].includes(n.name))return;
   const remote=n.name==='OutlookBtn26';if(remote&&!client.connection)return client.connect();
   const labels=[...w.refs.values()].find(n=>n.classList.contains('radio')&&n.input.checked)?.textContent||'OK';
   if(remote)if(client.wireCommand(messageCommand({title:w.get('FlatEdit1').value,text:w.get('FlatEdit2').value,kind:w.messageKind,buttons:labels}))===false)return;
   showMessageBox(client.wm,{id:'client-message-'+ ++client.dialogSequence,title:w.get('FlatEdit1').value+(remote?' [remote]':' [local]'),
    message:w.get('FlatEdit2').value,kind:w.messageKind,captionIcon:null,buttons:labels.split(',').map(s=>s.trim()),onChoice:label=>client.log((remote?'remote':'local')+' message: '+label,remote)});
   return;
  }
  if(w.form==='Spies'){
   const service=SPY_SERVICES.find(service=>service.button===n.name);if(service)this.spies.toggle(service.id);return;
  }
  if(w.form==='icqtakeover'){
   if(n.name==='ToolbarButton973'){
    if(!client.connection)return client.connect();
    if(client.plugins?.require('GetUINs',()=>this.action(n,w),{owner:w})===false)return;
    if(client.wireCommand('GetUINs')===false)return;if(!this.contacts.length)this.contacts=makeICQContacts();
    client.wireReply(icqPayload(this.contacts));this.refreshICQ(w);client.log(status.uins,false);
   }else if(n.name==='ToolbarButton971'){
    const selected=this.contacts.find(c=>c.uin===w.selectedUin);
    if(!selected)return;
    if(!client.connection)return client.connect();
    return this.openTakeover(selected.uin,client.connection.id,client.connection.processGeneration);
   }
  }
 }
 openTakeover(uin,serverId,generation,{restoring=false}={}){
  const {client}=this, {wm}=client;
  const contact=this.contacts.find(row=>row.uin===uin);
  const owner=wm.windows.get('client-window-icqtakeover');
  const sameProcess=()=>!!client.connection&&client.connection.id===serverId&&client.connection.processGeneration===generation;
  if(!contact||!owner||!sameProcess())return;
  const command='TakeOverUIN '+uin;
  if(restoring&&(!client.plugins.canRun(command)||!client.authorize(command,{silent:true})))return;
  if(wm.windows.has(takeoverPrompt)){
   wm.restore(takeoverPrompt);return wm.windows.get(takeoverPrompt);
  }
  // The installed file contains only the two display fields of a fictional row.
  const content='Trojan Simulator ICQ profile\r\nUIN: '+uin+'\r\nNickname: '+contact.nickname+'\r\n';
  const size=new TextEncoder().encode(content).length;
  if(!restoring){
   if(client.plugins.require(command,()=>this.openTakeover(uin,serverId,generation),{owner})===false||client.wireCommand(command)===false)return;
   client.wireReply('UIN database size: '+size);client.log('takeover file size retrieved',false);
  }
  const w=showMessageBox(wm,{id:takeoverPrompt,title:'SubSeven',parent:owner.id,kind:'question',buttons:['Yes','No'],
   message:'UIN database size: '+size+' bytes. are you sure you want to download and install it?',
   onChoice:choice=>{
    if(choice!=='Yes'||!sameProcess()||client.wireCommand('DownloadUIN '+uin)===false)return;
    const fs=client.fileSystem,path=icqDirectory+'\\'+uin+'.UIN.DB',sessionId='icq-profile-'+uin;
    try{
     client.wireReply(content);client.log('icq takeover file received',false);
     client.log('icq database retrieved. saving file...',false);
     if(!fs.stat(icqDirectory))fs.createFolder(icqDirectory);
     const file=fs.stat(path);
     if(file&&file.sessionId!==sessionId)throw Error('A file with that name already exists.');
     client.log('installing uin...',false);
     if(!file)fs.commit({type:'put',path:fs.destination(path),entry:{kind:'file',source:'session',sessionId,content,size}});
     else if(file.content!==content)fs.writeText(path,content);
     client.log('uin installed. restart icq and if needed use the icq database converter.',false);
    }catch(error){client.log(error.message,false);}
   }});
  w.sessionRecipe={type:'icq-takeover-confirm',server:serverId,generation,uin};
  return w;
 }
 closeTakeover(){this.client.wm.close(takeoverPrompt);}
 snapshot(){return {contacts:this.contacts,spies:this.spies.snapshot()};}
 restore(s){this.contacts=restoreICQContacts(s?.contacts);this.spies.restore(s?.spies);}
}
