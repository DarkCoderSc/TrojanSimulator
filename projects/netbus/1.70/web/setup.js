import {el} from '/shared/dom.js';
import {DESKTOP_PATH} from '/shared/filesystem/model.js';
import {virtualFilePicker} from '/shared/virtual-file-picker.js';
import {NETBUS_SMTP_SERVER} from './runtime.js';

const place=(node,x,y,width,height)=>{Object.assign(node.style,{position:'absolute',left:x+'px',top:y+'px',width:width+'px',height:height+'px'});return node;};
export function setupDraft(input={}){
 const text=(key,max,fallback='')=>typeof input?.[key]==='string'?input[key].slice(0,max):fallback;
 return {port:text('port',5,String(Number.isInteger(input?.port)?input.port:12345)),password:text('password',128),logTraffic:input?.logTraffic===true,
  notifyTo:text('notifyTo',254),notifyFrom:text('notifyFrom',254),smtpServer:NETBUS_SMTP_SERVER};
}
export function setupConfig(draft){
 if(!/^\d{1,5}$/.test(draft.port)||Number(draft.port)<1||Number(draft.port)>65535)throw Error('Choose a TCP port from 1 to 65535.');
 if(/[\x00-\x1f\x7f]/.test(draft.password))throw Error('The password cannot contain control characters.');
 return {...setupDraft(draft),port:Number(draft.port)};
}

export class NetBusSetup{
 constructor({wm,runtime,frameSize,keepClientSize,clientId,clientIcon,message}){Object.assign(this,{wm,runtime,frameSize,keepClientSize,clientId,clientIcon,message});this.draft=setupDraft(runtime.config);}
 snapshot(){this.read();return setupDraft(this.draft);}
 restore(value){this.draft=setupDraft(value||this.runtime.config);}
 read(){const w=this.wm.windows.get('netbus-server-setup');if(!w)return;for(const [key,input]of w.refs){this.draft[key]=input.type==='checkbox'?input.checked:input.value;}this.draft=setupDraft(this.draft);for(const[key,input]of w.refs)if(input.type!=='checkbox'&&input.value!==this.draft[key])input.value=this.draft[key];}
 open({restoring=false}={}){
  const id='netbus-server-setup';if(this.wm.windows.has(id)){this.wm.restore(id);return this.wm.windows.get(id);}
  if(this.runtime.connected&&!restoring){this.draft=setupDraft(this.runtime.currentSetup?.()||this.runtime.instance);this.runtime.command('GetSetup');}
  const w=this.wm.open({id,owner:this.clientId,title:'Server setup',...this.frameSize(297,227),className:'xp-dialog netbus-setup',contentTheme:'classic',icon:this.clientIcon,minimize:false,taskbar:false,processId:false,onClose:()=>this.read()});
  this.keepClientSize(this.wm,w,297,227);
  const body=el('div',{class:'netbus-setup-body'});
  for(const [text,key,x,y,width]of [['TCP-port:','port',20,16,55],['Password:','password',16,40,59],['When server is connected, send notify e-mail to:','notifyTo',12,68,276],['E-mail from:','notifyFrom',12,107,100],['SMTP-server:','smtpServer',12,147,100]])body.append(place(el('label',{text,htmlFor:id+'-'+key}),x,y,width,14));
  const fields=[['port','TCP-port',78,12,92,21,0,5],['password','Password',78,37,91,21,2,128],['notifyTo','Notify e-mail to',12,82,273,21,3,254],['notifyFrom','E-mail from',12,121,273,21,4,254],['smtpServer','SMTP-server',12,161,273,21,5,255]];
  const ordered=[];
  for(const[key,label,x,y,width,height,order,maxLength]of fields){
   const input=el('input',{id:id+'-'+key,'data-field':key,'aria-label':label,type:key==='password'?'password':'text',value:this.draft[key],disabled:key==='smtpServer',maxLength,oninput:()=>this.read()});
   w.refs.set(key,input);ordered.push([order,place(input,x,y,width,height)]);
  }
  const log=el('input',{id:id+'-logTraffic',type:'checkbox',checked:this.draft.logTraffic,onchange:()=>this.read()});w.refs.set('logTraffic',log);
  ordered.push([1,place(el('label',{class:'netbus-checkbox'},log,el('span',{text:'Log traffic'})),184,16,100,17)]);
  ordered.push([6,place(el('button',{class:'xp-button',text:'Send setup',onclick:()=>this.send()}),44,194,81,25)],
   [7,place(el('button',{class:'xp-button',text:'Patch svr',onclick:()=>this.pick()}),131,194,75,25)],
   [8,place(el('button',{class:'xp-button',text:'Close',onclick:()=>this.wm.close(id)}),212,194,75,25)]);
  ordered.sort((a,b)=>a[0]-b[0]).forEach(([,node])=>body.append(node));w.content.append(body);return w;
 }
 send(){
  if(!this.runtime.connected)return false;
  this.read();try{return this.runtime.sendSetup(setupConfig(this.draft));}catch(error){this.message('setup-error',error.message);return false;}
 }
 pick(){
  this.read();try{setupConfig(this.draft);}catch(error){this.message('setup-error',error.message);return;}
  return virtualFilePicker(this.wm,{id:'netbus-patch-picker',parent:'netbus-server-setup',modalScope:'application',fileSystem:this.runtime.fileSystem,folder:DESKTOP_PATH,folderLabel:'Desktop',
   typeLabel:'Executable files (*.exe)',acceptFile:entry=>entry.programId==='netbus-patch'&&entry.path.toLowerCase()===(DESKTOP_PATH+'\\Patch.exe').toLowerCase(),
   onAccept:path=>{this.read();this.runtime.patch(setupConfig(this.draft),path);return true;}});
 }
 restoreWindow(saved){if(saved.id==='netbus-server-setup')return this.open({restoring:true});if(saved.id==='netbus-patch-picker'){this.open({restoring:true});return this.pick();}}
}
