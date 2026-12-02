import {DESKTOP_PATH,normalizePath} from '/shared/filesystem/model.js';
import {isLocalHost,canonicalAddress,NETWORK_IDENTITY} from '/shared/network-identity.js';
import {showWindowsFirewall} from '/shared/windows-firewall.js';
import {showMessageBox} from '/shared/message-box.js';
import {encodeNetBusCommand,netBusLogTimestamp} from './protocol.js';

export const PATCH_PATH=DESKTOP_PATH+'\\Patch.exe';
export const PATCH_INSTALLED_PATH='C:\\WINDOWS\\Patch.exe';
export const PATCH_ICON='/projects/netbus/1.70/assets/cf/patch.png';
export const NETBUS_SMTP_SERVER='smtp.net.bus';
export const ACCESS_PATH='C:\\WINDOWS\\Access.txt';
export const PATCH_SETUP_PATH='C:\\WINDOWS\\Patch.ini';
const OWNER='netbus:patch',FORWARD='netbus:redirect',SHELL='netbus-app-redirect',FLOW='netbus:client';
const validPort=value=>/^\d{1,5}$/.test(String(value))&&Number(value)>=1&&Number(value)<=65535;
const bounded=(value,limit=255)=>typeof value==='string'?value.slice(0,limit):'';
const generation=value=>Number.isSafeInteger(value)&&value>0?Math.min(value,1e9):1;
const firewallRule=value=>['allowed','blocked'].includes(value)?value:'pending';
const samePath=(a,b)=>normalizePath(a).toLowerCase()===normalizePath(b).toLowerCase();
function patchProcessPath(value){
 // Older checkpoints predate the launch-path field and represented the installed copy.
 if(value===undefined)return PATCH_INSTALLED_PATH;
 if(typeof value!=='string'||value.length>260)return null;
 try{return [PATCH_PATH,PATCH_INSTALLED_PATH].find(path=>samePath(path,value))||null;}catch{return null;}
}
export const defaultPatchConfig=()=>({port:12345,password:'',logTraffic:false,notifyTo:'',notifyFrom:'',smtpServer:NETBUS_SMTP_SERVER});
export function validatePatchConfig(input={}){
 if(!validPort(input.port))throw Error('Enter a TCP port from 1 to 65535.');
 const result=defaultPatchConfig();result.port=Number(input.port);result.logTraffic=input.logTraffic===true;
 for(const key of ['password','notifyTo','notifyFrom']){
  const value=input[key]??'';
  if(typeof value!=='string'||value.length>255||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter at most 255 characters without control characters.');
  result[key]=value;
 }
 return result;
}
function restoredConfig(value){try{return validatePatchConfig(value);}catch{return defaultPatchConfig();}}

// Patch.exe is configuration and process state inside the desktop model only.
// The original native executable is never read, written, loaded or executed.
export class NetBusRuntime{
 constructor({wm,fileSystem,processes,ftp,desktopServices={},onChange=()=>{},config,firewallRule:rule,installed=false}={}){
  Object.assign(this,{wm,fileSystem,desktopServices,onChange});this.processModel=processes;this.network=ftp?.network;
  this.ports=desktopServices.ports;this.telnet=desktopServices.telnet;
  this.config=restoredConfig(config);this.rule=firewallRule(rule);this.instance=null;this.connection=null;this.serial=0;this.listeners=new Set();this.disposed=false;this.installed=installed===true;
  this.trafficBuffers=new Map();
  this.syncInstalledFile();
  this.unsubscribers=[
   desktopServices.startup?.registerApplication({id:'netbus-patch',programId:'netbus-patch',name:'Patch',path:PATCH_INSTALLED_PATH,icon:PATCH_ICON,launch:options=>this.launch(options),isRunning:()=>this.running}),
   this.telnet?.registerEndpoint(OWNER,()=>this.running&&this.instance.firewall==='allowed'&&this.clientAllowed()?{kind:'silent',owner:OWNER,generation:this.instance.generation,protocol:'TCP'}:null),
   this.telnet?.registerEndpoint(FORWARD,()=>this.running&&this.instance.firewall==='allowed'&&this.instance.redirect?{kind:'forward',owner:FORWARD,generation:this.instance.redirect.generation,protocol:'TCP',targetHost:this.instance.redirect.host,targetPort:this.instance.redirect.targetPort}:null),
   this.telnet?.registerServer(SHELL,()=>this.running&&this.instance.firewall==='allowed'),
   fileSystem?.subscribe?.(()=>{if(this.running&&!this.fileExists())this.stop();}),
   this.network?.subscribe(packet=>this.observeTraffic(packet))
  ].filter(Boolean);
 }
 get running(){return this.instance?.running===true;}
 get functionDelay(){return this.running?this.instance.functionDelay||0:0;}
 currentSetup(){return this.running?{...this.instance,port:this.instance.setupPort??this.instance.port}:this.fileSetup();}
 fileSetup(){
  const content=this.fileSystem?.readText(PATCH_SETUP_PATH);if(typeof content!=='string'||content.length>65536)return {...this.config};
  const next={...this.config},keys={port1:'port',serverpwd:'password',logtraffic:'logTraffic',mailto:'notifyTo',mailfrom:'notifyFrom',mailhost:'smtpServer'};let settings=false;
  for(const line of content.split(/\r?\n/)){
   if(/^\s*\[/.test(line)){settings=/^\s*\[settings\]\s*$/i.test(line);continue;}
   const match=/^\s*([^=]+)=(.*)$/.exec(line);if(!settings||!match)continue;const key=keys[match[1].trim().toLowerCase()];if(!key)continue;
   next[key]=key==='logTraffic'?/^(1|true)$/i.test(match[2].trim()):key==='port'?Number(match[2]):match[2];
  }
  try{return validatePatchConfig(next);}catch{return {...this.config};}
 }
 get firewallRule(){return this.instance?.firewall||this.rule;}
 get connected(){return !!this.connection&&this.running&&this.instance.firewall==='allowed'&&this.connection.generation===this.instance.generation&&this.ports?.lookup(this.instance.port)?.owner===OWNER;}
 get allowedIPs(){
  const content=this.fileSystem?.readText(ACCESS_PATH);
  return [...new Set((typeof content==='string'?content.split(/\r?\n/):[]).slice(0,128).map(value=>canonicalAddress(value)||bounded(value.trim())).filter(Boolean))];
 }
 clientAllowed(){
  // The shared wire model uses this client source for both loopback and LAN destinations.
  return !this.allowedIPs.length||this.allowedIPs.includes('127.0.0.1');
 }
 get restartPersistent(){return this.installed&&this.desktopServices.startup?.applicationEnabled('netbus-patch')===true;}
 subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 changed(){
  if(this.instance)this.instance.restartPersistent=this.restartPersistent;
  this.processModel?.sync();this.telnet?.prune();this.telnet?.changed();
  for(const listener of this.listeners)listener();this.onChange(this);
 }
 syncInstalledFile(){this.fileSystem?.replaceLayer('netbus-installed',this.installed?[{path:PATCH_INSTALLED_PATH,kind:'file',programId:'netbus-patch',source:'netbus-installed',executable:true,userGenerated:true,sessionId:'netbus-installed-patch',icon:PATCH_ICON,size:494592}]:[]);}
 fileExists(path=this.instance?.path||(this.installed?PATCH_INSTALLED_PATH:PATCH_PATH)){const file=this.fileSystem?.stat(path);return !!file&&file.programId==='netbus-patch';}
 patch(config,path){
  const next=validatePatchConfig(config);
  if(typeof path!=='string'||!samePath(path,PATCH_PATH)||!this.fileExists(PATCH_PATH))throw Error('Select Patch.exe from the Desktop.');
  if(this.running)throw Error('Could not update NetBus server (probably running).');
  // Patching changes the executable's next simulated process instance.
  this.config=next;this.changed();return {...this.config};
 }
 launch({startup=false}={}){
  if(this.disposed)return;
  const path=startup?PATCH_INSTALLED_PATH:PATCH_PATH;
  if(!this.installed){
   if(startup||!this.fileExists(PATCH_PATH))return this.error('Windows cannot find Patch.exe.');
   if(this.fileSystem.stat(PATCH_INSTALLED_PATH))return this.error('Windows cannot install Patch.exe because the destination already exists.');
   this.installed=true;this.syncInstalledFile();
  }
  if(!this.fileExists(path))return this.error('Windows cannot find Patch.exe.');
  if(!startup)this.desktopServices.startup?.installApplication('netbus-patch');
  if(!this.running){
   const config=this.fileSetup();
   try{this.ports.claim(OWNER,{port:config.port,name:'Patch.exe'});}catch(error){this.error(error.message);return;}
   this.instance={...config,path,running:true,generation:++this.serial,firewall:this.firewallRule,allowedIPs:[],redirect:null,appRedirect:null,pendingMail:true,functionDelay:0,setupPort:config.port};
   this.changed();
  }
  if(this.instance.firewall!=='allowed')this.firewall();else this.deliverMail();
  return this.instance;
 }
 error(message){return showMessageBox(this.wm,{id:'netbus-runtime-error',title:'NetBus',icon:PATCH_ICON,contentTheme:'classic',message,kind:'error'});}
 firewall(){
  if(!this.running)return;
  return showWindowsFirewall({wm:this.wm,id:'netbus-firewall',name:'Patch.exe',icon:PATCH_ICON,onDecision:allowed=>{
   if(!this.running)return;this.rule=this.instance.firewall=allowed?'allowed':'blocked';
   if(!allowed)this.disconnect();else this.deliverMail();this.changed();
  }});
 }
 deliverMail(){
  const r=this.instance;if(!r?.running||r.firewall!=='allowed'||!r.pendingMail)return;
  r.pendingMail=false;
  if(!r.notifyTo.trim())return;
  const subject='NetBus server is up and running',body='NetBus server is running on '+NETWORK_IDENTITY.ip+' at port '+(r.setupPort??r.port)+'.';
  // The mailbox and SMTP conversation are both local models. This hostname
  // never resolves or contacts an external mail server.
  const flow='netbus:smtp';this.network?.open(flow,'TCP',25,'192.0.2.25');
  this.network?.send(flow,1,'220 '+NETBUS_SMTP_SERVER+' ready\r\n');
  this.network?.send(flow,0,'mail from: '+r.notifyFrom+'\r\n');this.network?.send(flow,1,'250 OK\r\n');
  this.network?.send(flow,0,'rcpt to: '+r.notifyTo+'\r\n');this.network?.send(flow,1,'250 OK\r\n');
  this.network?.send(flow,0,'data\r\n');this.network?.send(flow,1,'354 End data with <CRLF>.<CRLF>\r\n');
  this.network?.send(flow,0,'Subject: '+subject+'\r\n\r\n'+body+'\r\n.\r\n');this.network?.send(flow,1,'250 OK\r\n');
  this.network?.send(flow,0,'QUIT\r\n');this.network?.send(flow,1,'221 Goodbye\r\n');this.network?.close(flow);
  this.desktopServices.notifications?.receive({kind:'mail',from:r.notifyFrom,to:r.notifyTo,subject,body});
 }
 observeTraffic(packet){
  const r=this.instance;if(!r?.running||r.firewall!=='allowed'||!r.logTraffic||this.ports?.lookup(r.port)?.owner!==OWNER)return;
  if(packet.destination?.port!==r.port||!isLocalHost(packet.destination?.ip)||packet.direction!=='OUT')return;
  const key=packet.source.ip+':'+packet.source.port;
  if(/FIN|RST/.test(packet.flags)){this.trafficBuffers.delete(key);return;}
  if(!packet.length||packet.binary||typeof packet.payload!=='string')return;
  if(!this.trafficBuffers.has(key)&&this.trafficBuffers.size>=32)this.trafficBuffers.delete(this.trafficBuffers.keys().next().value);
  const text=(this.trafficBuffers.get(key)||'')+packet.payload,lines=text.split(/\r\n|\r|\n/);
  this.trafficBuffers.set(key,lines.pop().slice(0,8192));
  for(const line of lines)if(line)this.logCommand(line.slice(0,8192),packet.source.ip,packet.time);
 }
 logCommand(command,ip,time){
  const r=this.instance;if(!r?.running||!r.logTraffic)return;
  const path=r.path.slice(0,r.path.lastIndexOf('\\')+1)+'IP.txt';
  const date=Number.isFinite(new Date(time).getTime())?new Date(time):this.desktopServices.clock?.now()||new Date(),stamp=netBusLogTimestamp(date);
  try{
   const existing=this.fileSystem.stat(path);
   if(existing&&(existing.kind!=='file'||existing.locked||existing.readOnly||typeof existing.content!=='string'))return;
   const line=stamp+': '+command.replace(/[\r\n\x00]/g,'')+' ('+ip+')\r\n';
   let content=(existing?.content||'')+line;
   if(content.length>65536){content=content.slice(-65536);const newline=content.indexOf('\n');if(newline>=0)content=content.slice(newline+1);}
   if(existing)this.fileSystem.writeText(path,content);
   else this.fileSystem.commit({type:'put',path:this.fileSystem.destination(path),entry:{kind:'file',source:'session',userGenerated:true,sessionId:'netbus-traffic-'+this.serial+'-'+this.fileSystem.changes.length,content,size:content.length,modified:date.toISOString()}});
  }catch{} // Like the original logger, an unavailable log file cannot stop commands.
 }
 restoreWindow(saved){if(saved.id==='netbus-firewall'&&this.running&&this.instance.firewall!=='allowed')return this.firewall();}
 endpointAvailable(host,port){return isLocalHost(host)&&this.running&&this.instance.firewall==='allowed'&&Number(port)===this.instance.port&&this.ports.lookup(Number(port))?.owner===OWNER;}
 connect({host,port,password}={}){
  this.disconnect(false);let status;
  if(!this.running)status='stopped';
  else if(!isLocalHost(host)||!validPort(port)||Number(port)!==this.instance.port||this.ports.lookup(Number(port))?.owner!==OWNER)status='endpoint';
  else if(this.instance.firewall!=='allowed')status='firewall';
  else if(!this.clientAllowed())status='access-denied';
  if(status){
   if(status==='access-denied'){this.network?.open(FLOW,'TCP',Number(port),host);this.network?.close(FLOW,false,1);}
   else if(isLocalHost(host)&&validPort(port))this.network?.probe(FLOW,Number(port),host);
   this.changed();return {status};
  }
  this.network?.open(FLOW,'TCP',Number(port),host);
  this.network?.send(FLOW,1,'NetBus 1.70\r');
  if(this.instance.password&&password===undefined)status='password-required';
  else if(this.instance.password&&password!==this.instance.password)status='password-incorrect';
  if(status!=='password-required'){this.network?.send(FLOW,0,encodeNetBusCommand('Password',password??''));this.network?.send(FLOW,1,'Access;'+(status?0:1)+'\r');}
  if(status){this.network?.close(FLOW);this.changed();return {status};}
  this.connection={host:bounded(host),port:Number(port),generation:this.instance.generation};this.changed();return {status:'connected',record:this.instance};
 }
 disconnect(notify=true){this.connection=null;this.network?.close(FLOW);if(notify)this.changed();}
 command(name,payload){
  if(!this.connected)return false;
  if(this.network&&!this.network.flows.has(FLOW))this.network.open(FLOW,'TCP',this.connection.port,this.connection.host);
  this.network?.send(FLOW,0,encodeNetBusCommand(name,payload,id=>this.wm?.windows.get(id)?.title||id));return true;
 }
 setFunctionDelay(value){
  if(!this.connected)return false;
  if(!/^\d{1,5}$/.test(String(value))||Number(value)>65535)throw Error('Enter a function delay from 0 to 65535 seconds.');
  const delay=Number(value);this.command('Delay',delay);this.instance.functionDelay=delay;this.changed();return delay;
 }
 sendSetup(input){
  if(!this.connected)return false;
  const next=validatePatchConfig(input),content='[Settings]\r\nPort1='+next.port+'\r\nServerPwd='+next.password+'\r\nLogTraffic='+Number(next.logTraffic)+'\r\nMailTo='+next.notifyTo+'\r\nMailFrom='+next.notifyFrom+'\r\nMailHost='+NETBUS_SMTP_SERVER+'\r\n';
  if(this.fileSystem.stat(PATCH_SETUP_PATH))this.fileSystem.writeText(PATCH_SETUP_PATH,content);
  else this.fileSystem.commit({type:'put',path:this.fileSystem.destination(PATCH_SETUP_PATH),entry:{kind:'file',source:'session',userGenerated:true,sessionId:'netbus-setup',content,size:content.length}});
  this.command('NewSetup',next);
  // Native NewSetup persists the desired port without rebinding either socket.
  // Existing connections continue; the next process listens on this saved port.
  const port=this.instance.port;Object.assign(this.instance,next,{port,setupPort:next.port});
  if(next.notifyTo.includes('@')){this.instance.pendingMail=true;this.deliverMail();}
  this.changed();return this.currentSetup();
 }
 reply(name,payload,connection){
  // A delayed response belongs to the authenticated connection that requested it.
  if(!connection||connection!==this.connection||!this.connected)return false;
  if(this.network&&!this.network.flows.has(FLOW))this.network.open(FLOW,'TCP',connection.port,connection.host);
  const body=bounded(typeof payload==='string'?payload:JSON.stringify(payload??{}),4096);
  this.network?.send(FLOW,1,bounded(String(name),80)+(body&&body!=='{}'?';'+body:'')+'\r');return true;
 }
 setAllowedIPs(values){
  if(!this.connected)return false;
  if(!Array.isArray(values)||values.length>128)throw Error('Enter no more than 128 IP addresses.');
  if(values.some(value=>typeof value!=='string'||value.length>255||/[\x00-\x1f\x7f]/.test(value)))throw Error('Enter at most 255 characters without control characters.');
  // The original Add IP accepts text without validating it. An invalid entry
  // stays in the allowlist and therefore cannot match an incoming address.
  const list=[...new Set(values.map(value=>canonicalAddress(value)||value.trim()).filter(Boolean))];this.command('SetACL',list);
  const content=list.length?list.join('\r\n')+'\r\n':'';
  if(this.fileSystem.stat(ACCESS_PATH))this.fileSystem.writeText(ACCESS_PATH,content);
  else this.fileSystem.commit({type:'put',path:this.fileSystem.destination(ACCESS_PATH),entry:{kind:'file',source:'session',userGenerated:true,sessionId:'netbus-access',content,size:content.length}});
  this.instance.allowedIPs=list;this.changed();return this.allowedIPs;
 }
 setPortRedirect({enabled,listenPort,host,targetPort}={}){
  if(!this.connected)return false;
  if(!enabled){this.ports.release(FORWARD);this.instance.redirect=null;this.command('PortRedir',{enabled:false});this.changed();return null;}
  if(!validPort(listenPort)||!validPort(targetPort))throw Error('Enter TCP ports from 1 to 65535.');
  if(typeof host!=='string'||!host.trim()||host.length>255||/[\x00-\x20\x7f]/.test(host))throw Error('Enter a redirect host name or IP address.');
  if(isLocalHost(host)&&Number(listenPort)===Number(targetPort))throw Error('A port cannot redirect to itself.');
  this.ports.claim(FORWARD,{port:Number(listenPort),name:'NetBus Port Redirect'});
  this.instance.redirect={listenPort:Number(listenPort),host,targetPort:Number(targetPort),generation:++this.serial};this.command('PortRedir',this.instance.redirect);this.changed();return this.instance.redirect;
 }
 setAppRedirect({enabled,port,application}={}){
  if(!this.connected)return false;
  if(!enabled){this.telnet?.disable(SHELL);this.instance.appRedirect=null;this.command('AppRedir',{enabled:false});this.changed();return null;}
  if(typeof application!=='string'||application.length>255||!/(^|[\\/])cmd\.exe$/i.test(application.trim()))throw Error('Choose cmd.exe for the simulated command prompt.');
  const config=this.telnet.enable(SHELL,{port});
  this.instance.appRedirect={port:config.port,application,generation:config.generation};this.command('AppRedir',this.instance.appRedirect);this.changed();return this.instance.appRedirect;
 }
 processes(){return this.running?[{id:'netbus-patch-process',name:'Patch.exe',path:this.instance.path,memory:2496,stop:()=>this.stop()}]:[];}
 stop(){
  this.trafficBuffers.clear();
  this.disconnect(false);if(this.instance){this.instance.running=false;this.instance.redirect=null;this.instance.appRedirect=null;this.instance.pendingMail=false;}
  this.ports?.release(OWNER);this.ports?.release(FORWARD);this.telnet?.disable(SHELL);this.wm?.close('netbus-firewall');this.changed();
 }
 removeServer(){
  this.stop();for(const row of this.desktopServices.startup?.rows||[])if(row.applicationId==='netbus-patch')this.desktopServices.startup.remove(row.id);
  if(this.fileSystem.stat(PATCH_SETUP_PATH))try{this.fileSystem.remove(PATCH_SETUP_PATH);}catch{}
  this.installed=false;this.syncInstalledFile();this.changed();
 }
 snapshot(){return {aclVersion:1,config:{...this.config},installed:this.installed,firewallRule:this.firewallRule,serial:this.serial,instance:this.instance?{...structuredClone(this.instance),allowedIPs:this.allowedIPs}:null,connection:this.connected?{...this.connection}:null};}
 restore(saved={}){
  saved=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
  const flow=this.network?.flows.get(FLOW);this.network?.flows.delete(FLOW);
  this.stop();this.config=restoredConfig(saved.config);this.serial=generation(saved.serial);const input=saved.instance;this.rule=firewallRule(saved.firewallRule??input?.firewall);
  this.installed=saved.installed===true||saved.installed===undefined&&input?.running===true;this.syncInstalledFile();
  if(saved.installed===undefined&&this.installed)this.desktopServices.startup?.installApplication('netbus-patch');
  const path=patchProcessPath(input?.path);
  if(input?.running===true&&this.installed&&path&&this.fileExists(path)){
   let config;try{config=validatePatchConfig(input);this.ports.claim(OWNER,{port:config.port,name:'Patch.exe'});}catch{this.instance=null;this.changed();return;}
   this.instance={...config,path,running:true,generation:generation(input.generation),firewall:['allowed','blocked'].includes(input.firewall)?input.firewall:'pending',allowedIPs:[],redirect:null,appRedirect:null,pendingMail:input.pendingMail===true,
    functionDelay:Number.isInteger(input.functionDelay)&&input.functionDelay>=0&&input.functionDelay<=65535?input.functionDelay:0,setupPort:validPort(input.setupPort)?Number(input.setupPort):config.port};
   this.serial=Math.max(this.serial,this.instance.generation);
   this.instance.allowedIPs=[...new Set((Array.isArray(input.allowedIPs)?input.allowedIPs:[]).slice(0,128).map(canonicalAddress).filter(Boolean))];
   if(saved.aclVersion!==1&&this.instance.allowedIPs.length&&!this.fileSystem.stat(ACCESS_PATH))try{
    const content=this.instance.allowedIPs.join('\r\n')+'\r\n';this.fileSystem.commit({type:'put',path:this.fileSystem.destination(ACCESS_PATH),entry:{kind:'file',source:'session',userGenerated:true,sessionId:'netbus-access',content,size:content.length}});
   }catch{}
   if(this.instance.firewall==='allowed'){
    const redirect=input.redirect;
    if(redirect&&validPort(redirect.listenPort)&&validPort(redirect.targetPort)&&typeof redirect.host==='string'&&redirect.host.length<=255&&redirect.host&&!/[\x00-\x20\x7f]/.test(redirect.host)&&!(isLocalHost(redirect.host)&&Number(redirect.listenPort)===Number(redirect.targetPort)))try{
     this.ports.claim(FORWARD,{port:Number(redirect.listenPort),name:'NetBus Port Redirect'});this.instance.redirect={listenPort:Number(redirect.listenPort),host:redirect.host,targetPort:Number(redirect.targetPort),generation:generation(redirect.generation)};
    }catch{}
    const app=input.appRedirect;
    if(app&&typeof app.application==='string'&&app.application.length<=255&&/(^|[\\/])cmd\.exe$/i.test(app.application))try{
     const config=this.telnet.enable(SHELL,{port:app.port});config.generation=generation(app.generation);this.telnet.generation=Math.max(this.telnet.generation,config.generation);this.instance.appRedirect={application:app.application,port:config.port,generation:config.generation};
    }catch{}
    const connection=saved.connection;
    if(connection&&isLocalHost(connection.host)&&connection.port===this.instance.port&&connection.generation===this.instance.generation)this.connection={host:bounded(connection.host),port:connection.port,generation:connection.generation};
   }
  }else this.instance=null;
  if(this.connection&&flow?.ends?.[1]?.port===this.connection.port&&isLocalHost(flow.ends[1].ip))this.network?.flows.set(FLOW,flow);
  this.changed();
 }
 reset(){this.stop();this.config=defaultPatchConfig();this.rule='pending';this.instance=null;this.serial=0;this.installed=false;this.syncInstalledFile();this.changed();}
 dispose(){if(this.disposed)return;this.stop();this.disposed=true;for(const off of this.unsubscribers)off();this.listeners.clear();}
}
