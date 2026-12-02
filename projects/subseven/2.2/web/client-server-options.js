import {el,button,place} from './controls.js';
import {showMessageBox} from '/shared/message-box.js';

const commands=new Set(['DoChangePort','DoSetPassword','ChangePass','DoRemoveServer','DoCloseServer','RestartServer','Update','DoUpdateFromURL']);

// Implements only operations on an existing simulated server record. Prompts
// and wire names follow the original commands.cfg; no executable is updated.
export class ClientServerOptions {
 constructor(client){this.client=client;}
 handles(command){return commands.has(String(command).trim());}
 current(id){const c=this.client,r=c.servers.model.records.get(id);return c.connection?.id===id&&r?.running&&r.firewall==='allowed'?r:null;}
 fail(error,owner){if(error.code==='PORT_IN_USE')showMessageBox(this.client.wm,{id:'client-port-error',title:'Windows',message:error.message,kind:'error',parent:owner});else this.client.help('SubSeven',error.message||String(error),undefined,undefined,undefined,undefined,owner);return false;}
 validatePort(id,value){
  if(!/^\d{1,5}$/.test(String(value))||Number(value)<1||Number(value)>65535)throw Error('Choose a port from 1 to 65535.');
  const port=Number(value),c=this.client;
  c.servers.model.ports.assertAvailable('sub7:'+id,port);
  return port;
 }
 prompt(command,id=this.client.connection?.id){
  if(!this.current(id))return;
  const c=this.client,isPort=command==='DoChangePort';
  const w=c.editor.prompt(isPort?'new port:':'new password:','',value=>{
   if(!this.current(id))return;
   if(value==='')return;
   try{
    if(isPort){
     const port=this.validatePort(id,value);if(c.wireCommand('ChangePort '+port)===false)return;c.wireReply('server port changed to '+port+'.');
     // Close the old session before changing the record used by wireCommand.
     c.disconnect();c.servers.changePort(id,port);c.log('server port changed to '+port+'.',false);
    }else{
     if(value.length>1024||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter a password of at most 1024 characters without control characters.');
     if(c.wireCommand('ChangePass '+value)===false)return;c.servers.setPassword(id,value);c.log('server password changed.');
    }
    c.wm.changed();
   }catch(error){return this.fail(error,w.id);}
  },'client',{width:241});
  w.sessionRecipe={type:'server-option-prompt',command,serverId:id};
  w.get('FlatEdit1').setAttribute('aria-label',isPort?'New server port':'New server password');
  w.get('FlatEdit1').maxLength=isPort?5:1024;
  return w;
 }
 confirm(command,id=this.client.connection?.id){
  if(!this.current(id))return;
  const c=this.client,remove=command==='DoRemoveServer';
  const w=c.wm.open({id:'client-server-option-confirm',title:'SubSeven',width:300,height:112,parent:'client',minimize:false,sound:'question'});
  const accept=()=>{
   c.wm.close(w.id);if(!this.current(id))return;
   if(c.wireCommand(remove?'RemoveServer':'CloseServer')===false)return;c.wireReply(remove?'removing server.':'closing server.');c.disconnect();
   if(remove)c.servers.remove(id);else c.servers.stop(id);
   c.log(remove?'server removed.':'server closed.',false);c.wm.changed();
  };
  w.content.append(place(el('span',{text:remove?'are you sure you want to remove server?':'close server?',style:{whiteSpace:'normal'}}),8,29,284,40),
   place(button('yes',accept,{class:'retro-button vcl-outlook'}),167,80,57,25),place(button('no',()=>c.wm.close(w.id),{class:'retro-button vcl-outlook'}),234,80,57,25));
  w.sessionRecipe={type:'server-option-confirm',command,serverId:id};return w;
 }
 action(command){
  command=String(command).trim();if(!this.handles(command))return false;
  const c=this.client,id=c.connection?.id;if(!this.current(id)){if(!c.wm.stage.inert)c.connect();return true;}
  if(command==='DoChangePort'||command==='DoSetPassword'){this.prompt(command,id);return true;}
  if(command==='DoRemoveServer'||command==='DoCloseServer'){this.confirm(command,id);return true;}
  if(command==='Update'||command==='DoUpdateFromURL'){c.help('SubSeven','Updating the server '+(command==='Update'?'from a file':'from a URL')+' is not implemented in this simulation.');return true;}
  if(command==='ChangePass'){if(c.wireCommand('ChangePass ')===false)return;c.servers.setPassword(id,'');c.log('server password removed.');c.wm.changed();return true;}
  if(command==='RestartServer'){
   if(c.wireCommand('RestartServer')===false)return;c.wireReply('restarting server.');c.disconnect();c.servers.restart(id);c.log('server restarted.',false);c.wm.changed();return true;
  }
  return true;
 }
}
