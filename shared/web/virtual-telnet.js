import {isLocalHost} from './network-identity.js';
import {SimulatedNetwork} from './simulated-network.js';
import {parseHTTPRequest,serializeHTTPResponse} from './virtual-http.js';

const local=isLocalHost;
const validPort=port=>Number.isInteger(port)&&port>=1&&port<=65535;

// Telnet is a terminal for the in-memory listeners, not an operating-system
// socket. Each listener owns its own command or protocol interpreter.
export class VirtualTelnet {
 constructor(fs,isRunning=()=>true,{network=new SimulatedNetwork(),portInUse=()=>false,ports,ftp,socks,http,servers}={}){
  Object.assign(this,{fs,isRunning,network,portInUse,ports,ftp,socks,http,servers});this.configs=new Map();this.services=this.configs;
  this.sessions=new Map();this.textPrograms=new Map();this.listeners=new Set();this.generation=0;
  this.endpointProviders=new Map();this.serverProviders=new Map();
  this.disposers=[ftp,socks,http,servers].filter(Boolean).map(service=>service.subscribe(()=>{this.prune();this.changed();}));
  // Claims are committed before their owning service updates its configuration.
  // Defer registry notifications until both parts of that change are complete.
  if(ports?.subscribe)this.disposers.push(ports.subscribe(()=>{if(this.queued)return;this.queued=true;queueMicrotask(()=>{this.queued=false;this.prune();this.changed();});}));
 }
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 changed(){for(const fn of this.listeners)fn();}
 registerEndpoint(owner,resolve){
  this.endpointProviders.set(owner,resolve);
  return ()=>{if(this.endpointProviders.get(owner)===resolve){this.endpointProviders.delete(owner);this.prune();this.changed();}};
 }
 registerServer(server,isRunning){
  this.serverProviders.set(server,isRunning);
  return ()=>{if(this.serverProviders.get(server)===isRunning){this.serverProviders.delete(server);this.disable(server);}};
 }
 serverRunning(server){return this.serverProviders.has(server)?this.serverProviders.get(server)()===true:this.isRunning(server);}
 enable(server,{port=23}={}){
  port=Number(port);
  if(typeof server!=='string'||!server||server.length>100||!this.serverRunning(server))throw Error('The simulated server is not running.');
  if(!validPort(port))throw Error('Enter a Telnet port from 1 to 65535.');
  if(!this.ports&&(this.portInUse(port,server)||[...this.configs.values()].some(c=>c.server!==server&&c.port===port&&this.serverRunning(c.server))))throw Error('This port is already used by another simulated service.');
  if(!this.configs.has(server)&&this.configs.size>=64)throw Error('Too many simulated Telnet services.');
  this.prune();this.ports?.claim('telnet:'+server,{port,name:'Telnet Server'});
  const config={server,port,generation:++this.generation};this.configs.set(server,config);this.prune();this.changed();return config;
 }
 disable(server){this.ports?.release('telnet:'+server);this.configs.delete(server);this.prune();this.changed();}
 endpoint(host,port){
  const site=this.http?.resolve(host,port);
  if(site)return {kind:'http',owner:site.id,generation:site.generation,address:site.address,protocol:'HTTP'};
  if(!local(host))return null;
  const claim=this.ports?.lookup(port,'TCP'),owned=owner=>!this.ports||claim?.owner===owner;
  const shell=[...this.configs.values()].find(c=>c.port===port&&this.serverRunning(c.server)&&owned('telnet:'+c.server));
  if(shell)return {...shell,kind:'shell',owner:'telnet:'+shell.server,protocol:'TELNET'};
  const ftp=[...this.ftp?.configs.values()||[]].find(c=>c.port===port&&this.ftp.config(c)&&owned('ftp:'+c.server));
  if(ftp)return {...ftp,kind:'ftp',owner:'ftp:'+ftp.server,protocol:'FTP'};
  if(claim?.owner.startsWith('ftp-data:'))return {kind:'ftp-data',owner:claim.owner,protocol:'FTP-DATA'};
  const proxy=this.socks?.config;
  if(proxy?.enabled&&proxy.port===port&&owned('socks'))return {kind:'proxy',owner:'socks',generation:this.socks.revision,protocol:'HTTP'};
  if(claim?.owner.startsWith('sub7:')){
   const server=claim.owner.slice(5),record=this.servers?.records?.get(server);
   if(record?.running&&record.firewall==='allowed'&&record.port===port)return {kind:'silent',server,owner:claim.owner,generation:record.processGeneration,protocol:'SubSeven'};
   return null;
  }
  if(claim&&this.endpointProviders.has(claim.owner))return this.endpointProviders.get(claim.owner)({host,port,claim})||null;
  if(claim&&(claim.owner.startsWith('ftp:')||claim.owner.startsWith('telnet:')||claim.owner==='socks'))return null;
  // Binary-only Windows services accept a TCP connection but do not answer
  // arbitrary text. UDP listeners never reach this branch.
  if(claim)return {kind:'silent',owner:claim.owner,generation:claim.owner.startsWith('windows-tcp-')?0:claim.revision??0,protocol:'TCP'};
  return null;
 }
 config(session,depth=0){
  if(!session)return null;
  if(depth>4)return null;
  if(session.forward){
   const c=this.endpoint(session.host,session.port),f=session.forward;
   return c?.kind==='forward'&&c.owner===f.owner&&c.generation===f.generation&&c.targetHost===f.targetHost&&c.targetPort===f.targetPort&&this.config(this.sessions.get(session.serviceId),depth+1)?c:null;
  }
  if(!session.kind||session.kind==='shell'){
   const c=this.configs.get(session.server);return c&&c.generation===session.generation&&this.serverRunning(c.server)&&(!this.ports||this.ports.lookup(c.port)?.owner==='telnet:'+c.server)?c:null;
  }
  if(session.kind==='ftp-data')return this.ftp?.dataConfig(this.ftp.dataSessions.get(session.serviceId));
  const current=this.endpoint(session.host,session.port);
  if(!current||current.kind!==session.kind||current.owner!==session.owner||current.generation!==session.generation)return null;
  if(session.kind==='ftp'&&!this.ftp.config(this.ftp.sessions.get(session.serviceId)))return null;
  return current;
 }
 prune(){
  for(const [id] of this.configs)if(!this.serverRunning(id)){this.ports?.release('telnet:'+id);this.configs.delete(id);}
  for(const [id,session] of this.sessions)if(!this.config(session)){
   // Keep a completed data response until its terminal has consumed it.
   let terminal=session;
   for(let hop=0;terminal?.forward&&hop<5;hop++)terminal=this.sessions.get(terminal.serviceId);
   if(terminal?.kind==='ftp-data'&&this.ftp?.dataSessions.get(terminal.serviceId)?.closed)continue;
   this.close(id,true);
  }
 }
 open(id,host,port=23,restoring=false,depth=0){
  this.prune();port=Number(port);
  const failed=()=>({error:'Could not open connection to the host, on port '+(validPort(port)?port:23)+': Connect failed'});
  if(depth>4||typeof id!=='string'||!id||id.length>80||typeof host!=='string'||host.length>253||!validPort(port))return failed();
  const config=this.endpoint(host,port);
  if(!config){if(!restoring&&local(host))this.network.probe('telnet-refused:'+id,port,host);return failed();}
  // Reserve a slot for each forwarding parent before opening its child.
  if(this.sessions.size+depth>=16&&!this.sessions.has(id))return {error:'The Telnet server has reached its session limit.'};
  if(!restoring)this.close(id);
  if(config.kind==='forward'){
   const serviceId='fwd:'+id,result=this.open(serviceId,config.targetHost,config.targetPort,restoring,depth+1);
   if(result.error)return result;
   const session={kind:result.session.kind,server:result.session.server,host:String(host).toLowerCase(),port,serviceId,
    forward:{owner:config.owner,generation:config.generation,targetHost:config.targetHost,targetPort:config.targetPort}};
   this.sessions.set(id,session);
   if(!restoring){this.network.open('telnet:'+id,'TCP',port,host);if(result.reply)this.network.send('telnet:'+id,1,result.reply+'\r\n');}
   if(result.closed)this.close(id);
   return {session,reply:result.reply,closed:result.closed};
  }
  const session={kind:config.kind,server:config.server,owner:config.owner,generation:config.generation,address:config.address,host:String(host).toLowerCase(),port};
  let reply='';
  if(config.kind==='ftp'||config.kind==='ftp-data'){
   session.serviceId='telnet:'+id;
   const result=config.kind==='ftp'?this.ftp.open(session.serviceId,host,port,restoring):this.ftp.openData(session.serviceId,host,port,restoring);
   if(result.error)return result;
   if(config.kind==='ftp')reply='220 SubSeven FTP Server ready.';
   else session.offset=0;
  }else if(config.kind==='text-program'){
   const program=config.openProgram();
   if(!program)return failed();
   reply=program.welcome||'';
   if(!restoring){
    this.network.open('telnet:'+id,config.protocol,port,host);
    if(reply)this.network.send('telnet:'+id,1,reply);
   }
   if(!program.input){
    if(!restoring)this.network.close('telnet:'+id,false,1);
    return {session,reply,closed:true};
   }
   this.textPrograms.set(id,program);
  }else if(config.kind!=='shell'){
   session.request='';
   if(!restoring)this.network.open('telnet:'+id,config.protocol,port,config.address||host);
  }
  this.sessions.set(id,session);
  if(!restoring&&config.kind==='shell'){
   this.network.open('telnet:'+id,'TELNET',port,host);
   // IAC WILL ECHO / WILL SUPPRESS-GO-AHEAD, acknowledged by the client.
   this.network.send('telnet:'+id,1,new Uint8Array([255,251,1,255,251,3]),{binary:true});
   this.network.send('telnet:'+id,0,new Uint8Array([255,253,1,255,253,3]),{binary:true});
  }
  return {session,reply};
 }
 exchange(id,command,reply){
  const session=this.sessions.get(id);if(!this.config(session)||session.kind&&session.kind!=='shell')return false;
  const key='telnet:'+id;
  if(session.forward)this.exchange(session.serviceId,command,reply);
  if(!this.network.flows.has(key))this.network.open(key,session.forward?'TCP':'TELNET',session.port,session.host);
  if(command!==null&&command!==undefined)this.network.send(key,0,String(command).replace(/\r?\n/g,'\r\n')+'\r\n');
  if(reply)this.network.send(key,1,String(reply).replace(/\r?\n/g,'\r\n'));
  return true;
 }
 receive(id,line){
  const session=this.sessions.get(id);if(!this.config(session))return {closed:true};
  line=String(line).slice(0,4096);
  if(session.forward){
   this.network.send('telnet:'+id,0,line+'\r\n');const result=this.receive(session.serviceId,line);
   if(result.reply)this.network.send('telnet:'+id,1,result.reply);
   if(result.closed)this.close(id);return result;
  }
  if(session.kind==='ftp')return this.ftp.control(session.serviceId,line);
  if(session.kind==='ftp-data'){this.ftp.dataInput(session.serviceId,line);return {};}
  const key='telnet:'+id;this.network.send(key,0,line+'\r\n');
  if(session.kind==='text-program'){
   const reply=this.textPrograms.get(id).input(line.slice(0,512));
   if(reply===null){this.close(id);return {closed:true};}
   if(reply)this.network.send(key,1,reply);
   return {reply};
  }
  if(session.kind!=='http'&&session.kind!=='proxy')return {};
  session.request+=line+'\r\n';
  let parsed;
  if(new TextEncoder().encode(session.request).length>16384)parsed={error:{status:431,reason:'Request Header Fields Too Large',body:'Request headers are too large.'}};
  else if(line==='')parsed=parseHTTPRequest(session.request);
  else return {};
  const request=parsed.request;
  const response=parsed.error||(session.kind==='http'?this.http.handle(session.host,session.port,request):this.socks.httpResponse({...request,host:session.host,port:session.port}));
  const reply=serializeHTTPResponse(response,{method:request?.method});
  this.network.send(key,1,reply);this.network.close(key,false,1);this.sessions.delete(id);
  return {reply,closed:true};
 }
 read(id){
  const session=this.sessions.get(id);
  if(session?.forward){const reply=this.read(session.serviceId);if(reply)this.network.send('telnet:'+id,1,reply);return reply;}
  if(session?.kind!=='ftp-data')return '';
  const data=this.ftp.dataSessions.get(session.serviceId),output=data?.output||'',reply=output.slice(session.offset||0);session.offset=output.length;return reply;
 }
 programPrompt(id){
  const session=this.sessions.get(id);
  return session?.forward?this.programPrompt(session.serviceId):this.textPrograms.get(id)?.prompt()||'';
 }
 snapshotSession(id){
  const session=this.sessions.get(id);if(!session)return undefined;
  if(session.forward)return {...session,forwardSession:this.snapshotSession(session.serviceId)};
  if(session.kind==='text-program')return {...session,program:this.textPrograms.get(id).snapshot()};
  return {...session,...(session.kind==='ftp'?{ftp:this.ftp.sessions.get(session.serviceId)}:session.kind==='ftp-data'?{data:this.ftp.dataSessions.get(session.serviceId)}:{})};
 }
 close(id,reset=false){
  const session=this.sessions.get(id);this.sessions.delete(id);
  this.textPrograms.delete(id);
  if(session?.forward)this.close(session.serviceId,reset);
  else if(session?.kind==='ftp')this.ftp.close(session.serviceId);
  else if(session?.kind==='ftp-data')this.ftp.closeData(session.serviceId);
  this.network.close('telnet:'+id,reset);
 }
 snapshot(){return [...this.configs.values()].map(c=>({...c}));}
 restore(saved){
  this.reset();for(const source of (Array.isArray(saved)?saved:[]).slice(0,64)){
   try{const config=this.enable(source?.server,{port:source?.port});if(Number.isSafeInteger(source.generation)&&source.generation>0){config.generation=source.generation;this.generation=Math.max(this.generation,source.generation);}}catch{}
  }
 }
 restoreSession(id,saved){
  const session=this.restoreValidSession(id,saved);
  if(!session)this.discardRestoredSession(id);
  return session;
 }
 discardRestoredSession(id){
  if(typeof id==='string'&&id.length<=80){
   // Restoring an invalid endpoint must not leave a ghost ESTABLISHED row or
   // fabricate disconnect packets for a connection that was never resumed.
   for(let hop=0,key=id;hop<=4&&key.length<=80;hop++,key='fwd:'+key){
    for(const prefix of ['telnet:','ftp:telnet:','ftp-data:telnet:'])this.network.flows.delete(prefix+key);
   }
  }
 }
 restoreValidSession(id,saved,depth=0){
  if(depth>4||!saved||typeof id!=='string'||id.length>80||typeof saved.host!=='string'||saved.host.length>253||!validPort(saved.port))return null;
  if(this.sessions.size+depth>=16&&!this.sessions.has(id))return null;
  const endpoint=this.endpoint(saved.host,saved.port),kind=saved.kind||'shell';
  if(saved.forward){
   const f=saved.forward;
   if(endpoint?.kind!=='forward'||f.owner!==endpoint.owner||f.generation!==endpoint.generation||f.targetHost!==endpoint.targetHost||f.targetPort!==endpoint.targetPort||saved.forwardSession?.host!==String(endpoint.targetHost).toLowerCase()||saved.forwardSession?.port!==endpoint.targetPort)return null;
   const serviceId='fwd:'+id,child=this.restoreValidSession(serviceId,saved.forwardSession,depth+1);
   if(!child)return null;
   const session={kind:child.kind,server:child.server,host:saved.host,port:saved.port,serviceId,forward:{owner:endpoint.owner,generation:endpoint.generation,targetHost:endpoint.targetHost,targetPort:endpoint.targetPort}};
   this.sessions.set(id,session);return session;
  }
  if(kind==='ftp-data'){
   if(!local(saved.host)||saved.data?.host!==saved.host||saved.data?.port!==saved.port)return null;
   const data=this.ftp?.restoreDataSession('telnet:'+id,saved.data);if(!data)return null;
   const session={kind,host:saved.host,port:saved.port,serviceId:'telnet:'+id,offset:Number.isInteger(saved.offset)?Math.max(0,Math.min(saved.offset,data.output.length)):0};this.sessions.set(id,session);return session;
  }
  if(!endpoint||endpoint.kind!==kind||kind!=='http'&&endpoint.generation!==saved.generation||saved.owner&&endpoint.owner!==saved.owner||saved.server&&endpoint.server!==saved.server)return null;
  if(kind==='http'&&(saved.owner!==endpoint.owner||saved.address!==endpoint.address))return null;
  if(kind==='ftp'){
   if(!saved.ftp||saved.ftp.server!==endpoint.server||saved.ftp.generation!==endpoint.generation||saved.ftp.host!==saved.host||!this.ftp.restoreSession('telnet:'+id,saved.ftp))return null;
  }
  if(kind==='text-program'){
   if(saved.owner!==endpoint.owner||!saved.program)return null;
   const program=endpoint.openProgram(saved.program);
   if(!program?.input)return null;
   this.textPrograms.set(id,program);
  }
  const session={kind,server:endpoint.server,owner:endpoint.owner,generation:endpoint.generation,address:endpoint.address,host:saved.host,port:saved.port};
  if(kind==='ftp')session.serviceId='telnet:'+id;
  if(kind==='http'||kind==='proxy')session.request=typeof saved.request==='string'&&saved.request.length<=16384?saved.request:'';
  this.sessions.set(id,session);return session;
 }
 reset(){
  for(const id of this.sessions.keys())this.close(id,true);
  for(const id of this.configs.keys())this.ports?.release('telnet:'+id);
  this.sessions.clear();this.configs.clear();this.changed();
 }
 dispose(){this.reset();for(const off of this.disposers)off();}
}
