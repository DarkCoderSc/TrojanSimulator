import {text,list,record,choice,localIcon,plainData} from './session/data.js';
import {DESKTOP_PATH,normalizePath} from './filesystem/model.js';
import {SimulatedListeners} from './simulated-listeners.js';
import {isLocalHost,NETWORK_IDENTITY} from './network-identity.js';
import {STARTUP_METHODS} from './startup-model.js';
export const SERVER_INSTALL_DIRECTORY='C:\\WINDOWS\\system32';
const executableName=value=>typeof value==='string'&&value.length>0&&value.length<=200&&/\.exe$/i.test(value)&&!/[\\/<>:"|?*\x00-\x1f]/.test(value)&&!/[. ]$/.test(value)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value);
const samePath=(a,b)=>normalizePath(a).toLowerCase()===normalizePath(b).toLowerCase();
const runsInPlace=fields=>STARTUP_METHODS.some(({field})=>Object.hasOwn(fields||{},field))&&!STARTUP_METHODS.some(({field})=>fields?.[field]===true);
const runtimePlugins=value=>{
 if(!Array.isArray(value)||value.length>128)return null;
 const names=[],seen=new Set();
 for(const name of value){if(typeof name!=='string'||name.length>200||!name||/[\\/<>:"|?*\x00-\x1f]/.test(name)||!/\.dll$/i.test(name))return null;
  const canonical=name.toLowerCase();if(!seen.has(canonical)){seen.add(canonical);names.push(canonical);}}
 return names;
};
// A model of simulated desktop files and processes. No sockets or executable bytes.
export class SimulatedServers {
 constructor({ports=new SimulatedListeners(),getPath=()=>null,getInstalledPath=()=>null,fileAt=()=>null,random=Math.random}={}){this.ports=ports;this.getPath=getPath;this.getInstalledPath=getInstalledPath;this.fileAt=fileAt;this.random=random;this.records=new Map();this.sequence=0;this.listeners=new Set();this.lifecycle=new Set();}
 pathFor(r){return normalizePath(this.getPath(r.id)||r.path||DESKTOP_PATH+'\\'+r.name);}
 runtimePathFor(r){return r?.installedPath?normalizePath(this.getInstalledPath(r.id)||r.installedPath):null;}
 runtimeName(r){return this.runtimePathFor(r)?.split('\\').at(-1)||r.name;}
 findByPath(path){return [...this.records.values()].find(r=>!r.ephemeral&&r.sourcePresent!==false&&samePath(this.pathFor(r),path))||null;}
 findInstalledByPath(path){return [...this.records.values()].find(r=>r.installedPath&&samePath(this.runtimePathFor(r),path))||null;}
 isRunningFile(path){return [...this.records.values()].some(r=>r.running&&samePath(this.runtimePathFor(r)||this.pathFor(r),path));}
 reserve(r,port=r.port){return this.ports.claim('sub7:'+r.id,{port,name:this.runtimeName(r)});}
 subscribe(listener){this.listeners.add(listener);return ()=>this.listeners.delete(listener);}
 subscribeLifecycle(listener){this.lifecycle.add(listener);return()=>this.lifecycle.delete(listener);}
 started(record,kind='started'){
  // Keep one pending notification for the current start/install. Opening the
  // firewall releases it once; ordinary settings changes never recreate it.
  record.pendingNotification=kind;this.deliverNotification(record);
 }
 deliverNotification(record){
  if(record.firewall!=='allowed'||!record.pendingNotification||!(record.running||record.pendingReboot))return;
  const kind=record.pendingNotification;record.pendingNotification=null;
  for(const listener of this.lifecycle)listener({record,kind});
 }
 changed(){for(const listener of this.listeners)listener();}
 spawnScenario({port}={}){
  // A runnable scenario endpoint, deliberately not a generated desktop file.
  const id='scenario-server-subseven';
  let r=this.records.get(id);
  if(!r)r={id,name:'SubSeven scenario',port:27374,password:'',get label(){return NETWORK_IDENTITY.host;},icon:'',settings:{},startupMessage:null,runtimePlugins:null,ephemeral:true};
  this.reserve(r,port??r.port);if(port!==undefined)r.port=Number(port);if(!r.running){r.processGeneration=(r.processGeneration||0)+1;r.runtimePlugins=null;}r.running=true;r.firewall='allowed';this.records.set(id,r);this.changed();return r;
 }
 removeScenario(){this.ports.release('sub7:scenario-server-subseven');if(this.records.delete('scenario-server-subseven'))this.changed();}
 generate(config={}){
  let {name='server.exe',port,password='',icon,label='',settings={},startupMessage=null,replaceId,replace=false}=config;
  if(!/^\d{1,5}$/.test(String(port))||Number(port)<1||Number(port)>65535)throw new Error('Choose a port from 1 to 65535.');
  name=String(name).split(/[\\/]/).pop().trim();
  if(!name||name.length>200||/[<>:"|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))throw new Error('Choose a valid file name.');
  if(!name.toLowerCase().endsWith('.exe'))name+='.exe';
  // Unnamed model fixtures get a unique convenience name. The Save As UI
  // always supplies an explicit name and must confirm replacement instead.
  if(!Object.hasOwn(config,'name')){const base=name.slice(0,-4);let suffix=2;while(this.findByPath(DESKTOP_PATH+'\\'+name))name=base+' ('+(suffix++)+').exe';}
  const path=normalizePath(config.path||DESKTOP_PATH+'\\'+name),existing=this.findByPath(path);
  if(this.isRunningFile(path))throw Object.assign(Error('The file is being used by another person or program. Close any programs that might be using the file and try again.'),{code:'FILE_IN_USE'});
  if(existing&&!replace&&replaceId!==existing.id)throw Object.assign(Error(name+' already exists.\nDo you want to replace it?'),{code:'EXISTING_FILE',record:existing});
  if(replaceId&&existing?.id!==replaceId)throw Error('The selected file has changed. Save the server again.');
  const record={id:'generated-server-'+ ++this.sequence,name,path,port:Number(port),password:String(password),icon,label,
   settings:structuredClone(settings),startupMessage:startupMessage?structuredClone(startupMessage):null,sourcePresent:true,installedPath:null,installationGeneration:0,processGeneration:0,pendingReboot:false,pendingNotification:null,runtimePlugins:null,running:false,firewall:'pending'};
  if(existing){existing.sourcePresent=false;if(!existing.installedPath)this.records.delete(existing.id);}
  this.records.set(record.id,record);this.changed();return record;
 }
 install(record){
  if(record.ephemeral||record.installedPath)return false;
  if(record.sourcePresent===false)throw Error('Windows cannot find the specified file.');
  const fields=record.settings?.fields||{};let name;
  // Explicitly disabling all startup methods runs the source in place. Old
  // snapshots without startup fields retain their original install behavior.
  if(runsInPlace(fields))return false;
  if(fields.FlatRadioButton2===true){
   name=String(fields.FlatEdit7||'').trim();
   if(!executableName(name))throw Error('Enter a valid executable file name for the System32 copy.');
  }else{
   for(let attempt=0;attempt<256;attempt++){
    name='srv'+Math.floor(this.random()*0x100000000).toString(16).padStart(8,'0')+(attempt?'-'+attempt:'')+'.exe';
    const path=SERVER_INSTALL_DIRECTORY+'\\'+name;if(!this.findInstalledByPath(path)&&!this.fileAt(path))break;name=null;
   }
   if(!name)throw Error('Windows could not create a unique server file.');
  }
  const path=SERVER_INSTALL_DIRECTORY+'\\'+name;
  if(this.findInstalledByPath(path)||this.fileAt(path))throw Object.assign(Error('Cannot copy '+name+': A file with that name already exists in System32.\n\nChoose another server filename and try again.'),{code:'INSTALL_COLLISION'});
  record.installedPath=path;record.installationPath=path;record.installationGeneration=(record.installationGeneration||0)+1;record.pendingReboot=fields.FlatCheckBox2===true;
  if(fields.FlatCheckBox1===true)record.sourcePresent=false;
  return true;
 }
 launch(id,{startup=false,path}={}){const record=this.records.get(id);if(!record)return;
  if(path&&!((record.sourcePresent!==false&&samePath(this.pathFor(record),path))||(record.installedPath&&samePath(this.runtimePathFor(record),path))))throw Error('Windows cannot find the specified file.');
  if(record.running)return record;
  const installed=this.install(record);
  if(record.pendingReboot&&!startup){if(installed){this.changed();this.started(record,'installed');}return record;}
  try{this.reserve(record);}catch(error){if(installed)this.changed();throw error;}
  record.pendingReboot=false;record.runtimePlugins=null;record.processGeneration=(record.processGeneration||0)+1;record.running=true;this.changed();this.started(record,installed?'installed':'started');return record;
 }

 setRuntimePlugins(id,names){
  const record=this.records.get(id),plugins=runtimePlugins(names);if(!record?.running)throw Error('The selected server is not running.');
  if(plugins===null)throw Error('Choose valid plugin filenames.');
  record.runtimePlugins=plugins;this.changed();return record;
 }

 authorize(id,allow){const record=this.records.get(id);if(!record)return;record.firewall=allow?'allowed':'blocked';this.deliverNotification(record);this.changed();}
 changePort(id,value){
  const record=this.records.get(id);if(!record)throw Error('The selected server no longer exists.');
  if(!/^\d{1,5}$/.test(String(value))||Number(value)<1||Number(value)>65535)throw Error('Choose a port from 1 to 65535.');
  const port=Number(value);
  if(record.running)this.reserve(record,port);
  record.port=port;this.changed();return record;
 }
 setPassword(id,value){
  const record=this.records.get(id);if(!record)throw Error('The selected server no longer exists.');
  if(typeof value!=='string'||value.length>1024||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter a password of at most 1024 characters without control characters.');
  record.password=value;this.changed();return record;
 }
 restart(id){
  const record=this.records.get(id);if(!record)return;
  if(record.pendingReboot)return record;
  if(!record.ephemeral&&!record.installedPath){this.stop(id);return this.launch(id);}
  const firewall=record.firewall;this.stop(id);
  // The same simulated executable restarts under its existing firewall rule.
  this.reserve(record);record.runtimePlugins=null;record.processGeneration=(record.processGeneration||0)+1;record.running=true;record.firewall=firewall;this.changed();this.started(record);return record;
 }
 remove(id){const record=this.records.get(id);if(!record)return;this.ports.release('sub7:'+id);record.running=false;this.records.delete(id);this.changed();return record;}
 removeFile(path){
  const installed=this.findInstalledByPath(path);
  if(installed){
   if(installed.running)throw Error('Cannot delete '+this.runtimeName(installed)+': Access is denied.\n\nMake sure the disk is not full or write-protected\nand that the file is not currently in use.');
   installed.installedPath=null;installed.pendingReboot=false;installed.pendingNotification=null;installed.firewall='pending';
   if(installed.sourcePresent===false)this.records.delete(installed.id);this.changed();return installed;
  }
  const source=this.findByPath(path);if(!source)return;
  if(source.running&&!source.installedPath)throw Error('Cannot delete '+source.name+': The file is being used by another person or program.');
  source.sourcePresent=false;if(!source.installedPath)this.records.delete(source.id);this.changed();return source;
 }
 stop(id){const record=this.records.get(id);if(!record)return;this.ports.release('sub7:'+id);record.running=false;record.pendingNotification=null;record.runtimePlugins=null;this.changed();}
 stopAll(){this.ports.releasePrefix('sub7:');for(const record of this.records.values()){record.running=false;record.pendingNotification=null;record.runtimePlugins=null;}this.records.delete('scenario-server-subseven');this.changed();}
 clear(){this.ports.releasePrefix('sub7:');this.records.clear();this.changed();}
 snapshot(){return [...this.records.values()].map(r=>({...r,...(!r.ephemeral?{path:this.pathFor(r),installedPath:this.runtimePathFor(r)}:{})}));}
 restore(saved){
  this.ports.releasePrefix('sub7:');this.records.clear();this.sequence=0;
  for(const input of list(saved,128)){
   const r=record(input),match=/^generated-server-([1-9]\d{0,5})$/.exec(r.id);
   if(r.id==='scenario-server-subseven'&&r.ephemeral===true&&r.running===true){
    this.records.set(r.id,{id:r.id,name:'SubSeven scenario',port:Number.isInteger(r.port)&&r.port>=1&&r.port<=65535?r.port:27374,password:text(r.password,1024),get label(){return NETWORK_IDENTITY.host;},icon:'',settings:{},startupMessage:null,processGeneration:Number.isSafeInteger(r.processGeneration)&&r.processGeneration>0?r.processGeneration:1,runtimePlugins:runtimePlugins(r.runtimePlugins),ephemeral:true,running:true,firewall:'allowed'});continue;
   }
   if(!match||this.records.has(r.id)||!executableName(r.name)||!Number.isInteger(r.port)||r.port<1||r.port>65535)continue;
   const m=record(r.startupMessage),startupMessage=r.startupMessage?{title:text(m.title,200),message:text(m.message,12000),kind:choice(m.kind,['error','warning','info','question','[none]']),buttons:choice(m.buttons,['OK','Abort, Retry, Ignore','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'])}:null;
   this.records.set(r.id,{id:r.id,name:r.name,port:r.port,password:text(r.password,1024),label:text(r.label,256),icon:localIcon(r.icon),settings:plainData(record(r.settings)),startupMessage,sourcePresent:r.sourcePresent!==false,installedPath:null,installationGeneration:Number.isSafeInteger(r.installationGeneration)&&r.installationGeneration>0?r.installationGeneration:1,pendingReboot:r.pendingReboot===true,runtimePlugins:r.running===true?runtimePlugins(r.runtimePlugins):null,running:r.running===true,firewall:choice(r.firewall,['pending','allowed','blocked'])});
   if(typeof r.path==='string'&&r.path.length<=4096){try{const path=normalizePath(r.path);if(path.startsWith('C:\\'))this.records.get(r.id).path=path;}catch{}}
   const restored=this.records.get(r.id);
   restored.processGeneration=Number.isSafeInteger(r.processGeneration)&&r.processGeneration>=0?r.processGeneration:restored.running?1:0;
   if(typeof r.installedPath==='string')try{
    const path=normalizePath(r.installedPath),name=path.split('\\').at(-1),existing=this.fileAt(path);
    if(path.slice(0,path.lastIndexOf('\\')).toLowerCase()===SERVER_INSTALL_DIRECTORY.toLowerCase()&&executableName(name)&&!this.findInstalledByPath(path)&&(!existing||existing.programId===r.id&&existing.serverRole==='installed'))restored.installedPath=path;
   }catch{}
   restored.installationPath=restored.installedPath;
   if(restored.installedPath&&typeof r.installationPath==='string')try{
    const path=normalizePath(r.installationPath);if(path.slice(0,path.lastIndexOf('\\')).toLowerCase()===SERVER_INSTALL_DIRECTORY.toLowerCase()&&executableName(path.split('\\').at(-1)))restored.installationPath=path;
   }catch{}
   // Older sessions ran the generated file directly; migrate active instances
   // to a detached System32 copy while retaining their firewall decision.
   if(restored.running&&!restored.installedPath){try{this.install(restored);restored.pendingReboot=false;}catch{restored.running=false;}}
   if(!restored.installedPath&&!(restored.running&&restored.sourcePresent&&runsInPlace(restored.settings?.fields))){restored.running=false;restored.pendingReboot=false;if(!restored.sourcePresent)this.records.delete(r.id);}
   if(restored.running)restored.pendingReboot=false;
   else restored.runtimePlugins=null;
   restored.pendingNotification=restored.firewall!=='allowed'&&(restored.running||restored.pendingReboot)&&['installed','started'].includes(r.pendingNotification)?r.pendingNotification:null;
   this.sequence=Math.max(this.sequence,Number(match[1]));
  }
  // Old snapshots could contain duplicate ports. Preserve their files while
  // only the first valid listener resumes; the others can be launched later.
  for(const r of this.records.values())if(r.running){try{this.reserve(r);}catch{r.running=false;r.runtimePlugins=null;}}
  this.changed();
 }
 connect({host,port,password,serverId}){
  const records=[...this.records.values()];
  if(!records.length)return {status:'missing'};
  const running=records.filter(record=>record.running);
  if(!running.length)return {status:'stopped',records};
  const loopback=isLocalHost(host);
  const validPort=/^\d{1,5}$/.test(String(port));
  const candidates=running.filter(record=>serverId===undefined||record.id===serverId);
  const record=loopback&&validPort?candidates.find(record=>record.port===Number(port)&&record.firewall==='allowed')||candidates.find(record=>record.port===Number(port)):null;
  if(!record)return {status:'endpoint',records:running};
  if(record.firewall!=='allowed')return {status:'firewall',record};
  if(record.password&&password===undefined)return {status:'password-required',record};
  if(record.password&&password!==record.password)return {status:'password-incorrect',record};
  return {status:'connected',record};
 }
}
