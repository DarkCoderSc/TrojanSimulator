import {isLocalHost,localAddress} from './network-identity.js';
import {normalizePath,parentPath} from './filesystem/model.js';
import {SimulatedNetwork} from './simulated-network.js';

const local=isLocalHost;
const inside=(path,root)=>path.toLowerCase()===root.toLowerCase()||path.toLowerCase().startsWith(root.toLowerCase().replace(/\\$/,'')+'\\');
const passivePort=port=>Number.isInteger(port)&&port>=49152&&port<=65535;
const safeId=id=>typeof id==='string'&&id.length>0&&id.length<=90&&!/[\x00-\x1f\x7f]/.test(id);
const identity=entry=>entry?.sessionId||entry?.documentId||entry?.programId||entry?.path;
const cleanError=error=>String(error?.message||error).replace(/[\x00-\x1f\x7f]/g,' ').slice(0,512);
const matches=(name,mask)=>{let i=0,j=0,star=-1,retry=0;name=name.toLowerCase();mask=mask.toLowerCase()==='*.*'?'*':mask.toLowerCase();while(i<name.length){if(mask[j]==='?'||mask[j]===name[i]){i++;j++;}else if(mask[j]==='*'){star=j++;retry=i;}else if(star>=0){j=star+1;i=++retry;}else return false;}while(mask[j]==='*')j++;return j===mask.length;};
const modified=entry=>{const date=new Date(entry.modified||'2004-08-04T12:00:00Z');return Number.isFinite(date.getTime())?date:new Date('2004-08-04T12:00:00Z');};
const entryLine=entry=>{const date=modified(entry),pad=value=>String(value).padStart(2,'0');return `${pad(date.getUTCMonth()+1)}/${pad(date.getUTCDate())}/${date.getUTCFullYear()}  ${pad(date.getUTCHours()%12||12)}:${pad(date.getUTCMinutes())} ${date.getUTCHours()<12?'AM':'PM'} ${(entry.kind==='directory'?'<DIR>':String(entry.size||0)).padStart(14)} ${entry.name}`;};
// A simulated service over the virtual filesystem. No sockets, real files or transfers.
export class VirtualFTP {
 constructor(fs,isRunning=()=>true,{ports,network=new SimulatedNetwork(),firewallAllows=()=>true}={}){this.fs=fs;this.isRunning=isRunning;this.firewallAllows=firewallAllows;this.ports=ports;this.configs=new Map();this.sessions=new Map();this.dataSessions=new Map();this.listeners=new Set();this.generation=0;this.passiveGeneration=0;this.network=network;}
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 changed(){for(const fn of this.listeners)fn();}
 enable(server,{port,maxClients,folder,password}){
  port=Number(port);maxClients=Number(maxClients);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Enter an FTP port from 1 to 65535.');
  if(!Number.isInteger(maxClients)||maxClients<1||maxClients>100)throw Error('Enter a maximum of 1 to 100 clients.');
  const root=this.fs.stat(normalizePath(folder));if(root?.kind!=='directory')throw Error('Choose an existing folder on the simulated C: drive.');
  if(!this.ports&&[...this.configs.values()].some(c=>c.server!==server&&c.port===port&&this.isRunning(c.server)))throw Error('Another simulated FTP server is already using that port.');
  if(!this.isRunning(server))throw Error('The simulated server is not running.');
  this.prune();this.ports?.claim('ftp:'+server,{port,name:'FTP Server'});
  const config={server,port,maxClients,root:root.path,password:String(password||'').slice(0,256),generation:++this.generation};
  this.configs.set(server,config);this.prune();this.changed();return config;
 }
 disable(server){this.ports?.release('ftp:'+server);this.configs.delete(server);this.prune();this.changed();}
 prune(){for(const [id]of this.configs)if(!this.isRunning(id)){this.ports?.release('ftp:'+id);this.configs.delete(id);}for(const [id,s]of this.sessions)if(!this.config(s)){this.exchange(id,'','421 Service not available, closing control connection.');this.close(id);}for(const [id,s]of this.dataSessions)if(!s.closed&&!this.dataConfig(s))this.finishData(id,true);}
 config(s){const c=s&&this.configs.get(s.server);return c&&c.generation===s.generation&&this.isRunning(c.server)&&this.firewallAllows(c.server)?c:null;}
 open(id,host,port=21,restoring=false){
  this.prune();const c=safeId(id)&&local(host)&&[...this.configs.values()].find(c=>c.port===Number(port)&&this.config(c));
  if(!c)return {error:'ftp: connect :Connection refused'};
  if(!restoring){this.close(id);this.network.open('ftp:'+id,'FTP',c.port,host);}
  if([...this.sessions].filter(([key,s])=>key!==id&&s.server===c.server).length>=c.maxClients){if(restoring)this.network.flows.delete('ftp:'+id);else{this.exchange(id,'','421 Too many users. Please try again later.');this.network.close('ftp:'+id);}return {error:'421 Too many users. Please try again later.'};}
  const session={server:c.server,generation:c.generation,host:String(host).toLowerCase(),cwd:'/',authenticated:false,username:'',pendingUser:false,type:'A',passive:null,rename:null};this.sessions.set(id,session);
  const reply='220 SubSeven FTP Server ready.';if(!restoring)this.exchange(id,'',reply);return {session,reply};
 }
 exchange(id,command,reply){this.network.exchange('ftp:'+id,command,reply);}
 user(id,username,command='USER '+username){const s=this.sessions.get(id);if(this.config(s)){this.releasePassive(id);s.authenticated=false;s.username=String(username).slice(0,80);s.pendingUser=true;s.rename=null;this.exchange(id,command,'331 Password required for '+username+'.');}}
 login(id,username,password,command='PASS '+password){const s=this.sessions.get(id),c=this.config(s);if(!c)return false;this.releasePassive(id);s.rename=null;s.authenticated=c.password===String(password);s.username=String(username).slice(0,80);s.pendingUser=true;this.exchange(id,command,s.authenticated?'230 User logged in.':'530 Login incorrect.');return s.authenticated;}
 close(id,quit=false){if(quit)this.exchange(id,'QUIT','221 Goodbye.');this.releasePassive(id);this.network.close('ftp:'+id,!quit);this.sessions.delete(id);}
 activeTransfer(id,command,payload,opening){
  const port=this.network.nextPort(),key='ftp-data:'+id,host=localAddress(this.sessions.get(id)?.host)||'127.0.0.1';
  this.exchange(id,`PORT ${host.replaceAll('.',',')},${port>>8},${port&255}`,'200 PORT command successful.');
  this.exchange(id,command,opening);
  this.network.open(key,'FTP-DATA',20,host,{clientPort:port,serverFirst:true});
  if(payload)this.network.send(key,1,payload);
  this.network.close(key,false,1);this.exchange(id,'','226 Transfer complete.');
 }
 listing(id,command,listing){
  this.activeTransfer(id,command,listing?listing.replace(/\r?\n/g,'\r\n')+'\r\n':'','150 Opening ASCII mode data connection for file list.');
 }
 readableText(target){
  const entry=this.fs.stat(target.real);
  if(entry?.kind!=='file'||entry.locked||entry.executable)throw Error('550 Only readable simulated text files can be retrieved.');
  const content=this.fs.readText(target.real);
  if(typeof content!=='string')throw Error('550 Only readable simulated text files can be retrieved.');
  return content;
 }
 // Passive endpoints are registry entries and in-memory streams, never sockets.
 releasePassive(id){
  const session=this.sessions.get(id);if(!session?.passive)return;
  const dataId=session.passive.dataId;session.passive=null;this.ports?.release('ftp-data:'+id);
  if(dataId)this.finishData(dataId,true);
 }
 passive(id,saved=null){
  const session=this.sessions.get(id);if(!this.config(session)||!session.authenticated)return null;
  this.releasePassive(id);
  const available=port=>!this.ports?.lookup(port)&&![...this.configs.values()].some(c=>c.port===port)&&![...this.sessions.values()].some(s=>s.passive?.port===port);
  let port;
  if(saved){
   if(!passivePort(saved.port)||!Number.isSafeInteger(saved.generation)||saved.generation<1||saved.generation>1e12)return null;
   // An accepted stream no longer owns a listener. Restore its association
   // without taking the port away from a service that subsequently bound it.
   if(saved.dataId!=null){if(!safeId(saved.dataId))return null;this.passiveGeneration=Math.max(this.passiveGeneration,saved.generation);return session.passive={port:saved.port,generation:saved.generation,dataId:null,restoringDataId:saved.dataId};}
   if(!available(saved.port))return null;port=saved.port;
  }
  else for(let attempt=0;attempt<16384;attempt++){const candidate=this.network.nextPort();if(available(candidate)){port=candidate;break;}}
  if(!port)return null;
  try{this.ports?.claim('ftp-data:'+id,{port,name:'FTP passive data'});}catch{return null;}
  const generation=saved?.generation||++this.passiveGeneration;this.passiveGeneration=Math.max(this.passiveGeneration,generation);
  return session.passive={port,generation,dataId:null};
 }
 dataConfig(session){
  if(!session||session.closed)return null;
  const control=this.sessions.get(session.controlId),config=this.config(control),passive=control?.passive;
  return config&&control.authenticated&&session.server===control.server&&session.generation===control.generation&&passive?.port===session.port&&passive.generation===session.passiveGeneration&&this.dataSessions.get(passive.dataId)===session?config:null;
 }
 openData(id,host,port,restoring=false){
  this.prune();port=Number(port);
  const failure={error:'ftp: data connection refused'};
  if(!safeId(id)||!local(host)||!passivePort(port))return failure;
  const found=[...this.sessions].find(([,s])=>this.config(s)&&s.authenticated&&s.passive?.port===port&&!s.passive.dataId&&(!s.passive.restoringDataId||restoring&&s.passive.restoringDataId===id));
  if(!found||this.dataSessions.size>=64&&!this.dataSessions.has(id))return failure;
  const [controlId,control]=found;
  if(!restoring)this.closeData(id);
  const session={controlId,server:control.server,generation:control.generation,passiveGeneration:control.passive.generation,host:String(host).toLowerCase(),port,output:'',closed:false};
  this.dataSessions.set(id,session);control.passive.dataId=id;delete control.passive.restoringDataId;
  this.ports?.release('ftp-data:'+controlId);
  if(!restoring)this.network.open('ftp-data:'+id,'FTP-DATA',port,host);
  return {session};
 }
 dataInput(id,line){
  const session=this.dataSessions.get(id);if(!this.dataConfig(session))return false;
  this.network.send('ftp-data:'+id,0,String(line).slice(0,4096).replace(/\r?\n/g,'\r\n')+'\r\n');return true;
 }
 finishData(id,reset=false){
  const session=this.dataSessions.get(id);if(!session||session.closed)return;
  session.closed=true;this.network.close('ftp-data:'+id,reset,1);
  const control=this.sessions.get(session.controlId);
  if(control?.passive?.dataId===id){control.passive=null;this.ports?.release('ftp-data:'+session.controlId);}
 }
 closeData(id){this.finishData(id,true);this.dataSessions.delete(id);}
 restoreDataSession(id,saved){
  if(!saved||!safeId(id)||!safeId(saved.controlId)||!local(saved.host)||!passivePort(saved.port)||typeof saved.output!=='string'||saved.output.length>65536)return null;
  const control=this.sessions.get(saved.controlId);
  if(!this.config(control)||!control.authenticated||saved.server!==control.server||saved.generation!==control.generation)return null;
  if(saved.closed===true){
   if(this.dataSessions.size>=64&&!this.dataSessions.has(id))return null;
   const session={controlId:saved.controlId,server:control.server,generation:control.generation,passiveGeneration:0,host:saved.host,port:saved.port,output:saved.output,closed:true};this.dataSessions.set(id,session);return session;
  }
  if(saved.closed!==false||control.passive?.port!==saved.port||control.passive.generation!==saved.passiveGeneration)return null;
  const opened=this.openData(id,saved.host,saved.port,true).session;if(!opened)return null;opened.output=saved.output;return opened;
 }
 rawPath(id,value){if(typeof value!=='string'||/[^\x20-\x7e]/.test(value))throw Error('550 Invalid path.');return this.path(id,value);}
 rawEntries(id,value='.'){
  let path=value||'.',mask=null;
  if(/[?*]/.test(path)){const index=Math.max(path.lastIndexOf('/'),path.lastIndexOf('\\'));mask=path.slice(index+1);path=index<0?'.':path.slice(0,index+1);}
  const target=this.rawPath(id,path),entry=this.fs.stat(target.real);if(!entry)throw Error('550 The system cannot find the path specified.');
  if(mask&&entry.kind!=='directory')throw Error('550 Not a directory.');
  return (entry.kind==='directory'?this.fs.list(target.real):[entry]).filter(e=>!mask||matches(e.name,mask)).slice(0,1000);
 }
 control(id,line){
  const session=this.sessions.get(id),config=this.config(session),unavailable='421 Service not available, closing control connection.';
  if(!config){if(session){this.exchange(id,'',unavailable);this.close(id);this.changed();}return {reply:unavailable,closed:true};}
  const respond=reply=>{this.exchange(id,line,reply);this.changed();return {reply};};
  if(typeof line!=='string'||line.length>4096||/[\x00-\x1f\x7f]/.test(line)){line='';return respond('500 Invalid command line.');}
  const match=/^([a-z]+)(?: +(.*))?$/i.exec(line);if(!match)return respond('500 Command not understood.');
  const verb=match[1].toUpperCase(),argument=match[2]??'';
  if(verb!=='RNTO')session.rename=null;
  if(verb==='QUIT'){const reply='221 Goodbye.';this.exchange(id,line,reply);this.releasePassive(id);this.network.close('ftp:'+id);this.sessions.delete(id);this.changed();return {reply,closed:true};}
  if(verb==='USER'){
   if(!argument||argument.length>80||/[^\x20-\x7e]/.test(argument))return respond('501 Enter a user name of 1 to 80 ASCII characters.');
   this.user(id,argument,line);this.changed();return {reply:'331 Password required for '+argument+'.'};
  }
  if(verb==='PASS'){
   if(!session.pendingUser)return respond('503 Login with USER first.');
   if(argument.length>256)return respond('501 Password is too long.');
   const authenticated=this.login(id,session.username,argument,line);this.changed();return {reply:authenticated?'230 User logged in.':'530 Login incorrect.'};
  }
  if(verb==='NOOP')return respond('200 NOOP command successful.');
  if(verb==='SYST')return respond('215 Windows_NT');
  if(verb==='HELP')return respond('214-Commands available:\r\n USER PASS QUIT NOOP SYST FEAT HELP STAT TYPE PWD CWD CDUP\r\n PASV EPSV LIST NLST RETR SIZE MDTM MKD RMD DELE RNFR RNTO\r\n214 End of help.');
  if(verb==='FEAT')return respond('211-Features:\r\n EPSV\r\n PASV\r\n SIZE\r\n MDTM\r\n211 End');
  if(verb==='STAT'&&!argument)return respond('211-SubSeven FTP Server status:\r\n '+(session.authenticated?'Logged in as '+session.username:'Not logged in')+'\r\n TYPE '+session.type+'\r\n211 End of status.');
  if(!session.authenticated)return respond('530 Please login with USER and PASS.');
  try{
   if(verb==='TYPE'){if(!['A','A N','I'].includes(argument.toUpperCase()))return respond('504 Unsupported transfer type.');session.type=argument.toUpperCase().startsWith('A')?'A':'I';return respond('200 Type set to '+session.type+'.');}
   if(verb==='PWD'||verb==='XPWD')return respond('257 "'+session.cwd+'" is current directory.');
   if(verb==='CWD'||verb==='CDUP'){const path=verb==='CDUP'?'..':argument;if(!path)return respond('501 Enter a directory name.');this.rawPath(id,path);return respond('250 CWD command successful. "'+this.cd(id,path)+'" is current directory.');}
   if(verb==='PASV'||verb==='EPSV'){
    if(argument&&!(verb==='EPSV'&&argument==='1'))return respond('522 Only the simulated IPv4 adapter is supported.');
    const passive=this.passive(id);if(!passive)return respond('425 Cannot open a passive data listener.');
    return respond(verb==='EPSV'?'229 Entering Extended Passive Mode (|||'+passive.port+'|).':'227 Entering Passive Mode ('+localAddress(session.host).replaceAll('.',',')+','+(passive.port>>8)+','+(passive.port&255)+').');
   }
   if(verb==='STAT')return respond('213-Status of '+argument+':\r\n'+this.rawEntries(id,argument).map(entryLine).join('\r\n')+'\r\n213 End of status.');
   if(['LIST','NLST','RETR'].includes(verb)){
    const dataId=session.passive?.dataId,data=this.dataSessions.get(dataId);
    if(!this.dataConfig(data))return respond('425 Open a passive data connection with PASV or EPSV first.');
    let payload;
    if(verb==='RETR'){
     if(!argument)return respond('501 Enter a file name.');
     const content=this.readableText(this.rawPath(id,argument));
     payload=session.type==='A'?content.replace(/\r?\n/g,'\r\n'):content;
    }else{const entries=this.rawEntries(id,argument);payload=entries.map(entry=>verb==='NLST'?entry.name:entryLine(entry)).join('\r\n');if(payload)payload+='\r\n';}
    const start='150 Opening '+(session.type==='A'?'ASCII':'binary')+' mode data connection.',end='226 Transfer complete.';
    this.exchange(id,line,start);if(payload)this.network.send('ftp-data:'+dataId,1,payload);data.output=(data.output+payload).slice(-65536);this.finishData(dataId);this.exchange(id,'',end);this.changed();return {reply:start+'\r\n'+end};
   }
   if(['SIZE','MDTM','MKD','RMD','DELE','RNFR','RNTO'].includes(verb)){
    if(!argument)return respond('501 Enter a file or directory name.');
    const target=this.rawPath(id,argument),entry=this.fs.stat(target.real);
    if(verb==='MKD'){this.fs.createFolder(target.real);return respond('257 "'+target.virtual+'" created.');}
    if(verb==='RNTO'){
     const from=session.rename;session.rename=null;
     if(!from)return respond('503 Send RNFR before RNTO.');
     const source=this.fs.stat(from.real);if(!source||identity(source)!==from.identity)throw Error('550 The rename source is no longer available.');
     if(parentPath(from.real).toLowerCase()!==parentPath(target.real)?.toLowerCase())throw Error('550 Renaming to another directory is not supported.');
     this.fs.rename(from.real,target.real.slice(target.real.lastIndexOf('\\')+1));return respond('250 Rename successful.');
    }
    if(!entry)throw Error('550 The file or directory does not exist.');
    if(verb==='RNFR'){if(target.virtual==='/')throw Error('550 The FTP root cannot be renamed.');this.fs.assertMutable(target.real);this.fs.assertNotInUse(target.real);session.rename={real:entry.path,identity:identity(entry)};return respond('350 File exists, ready for destination name.');}
    if(verb==='RMD'){if(target.virtual==='/')throw Error('550 The FTP root cannot be removed.');if(entry.kind!=='directory')throw Error('550 Not a directory.');if(this.fs.list(target.real).length)throw Error('550 The directory is not empty.');this.fs.remove(target.real);return respond('250 Directory removed.');}
    if(entry.kind!=='file')throw Error('550 Not a file.');
    if(verb==='DELE'){this.fs.remove(target.real);return respond('250 File deleted.');}
    if(verb==='SIZE')return respond('213 '+Math.max(0,Number(entry.size)||0));
    return respond('213 '+modified(entry).toISOString().replace(/\D/g,'').slice(0,14));
   }
   return respond('502 Command not implemented.');
  }catch(error){const message=cleanError(error);return respond(/^\d{3} /.test(message)?message:'550 '+message);}
 }
 path(id,path='.'){
  const s=this.sessions.get(id),c=this.config(s);if(!c||!s.authenticated)throw Error('530 Please login with USER and PASS.');
  if(typeof path!=='string'||path.length>1024||/[:\x00-\x1f]/.test(path))throw Error('550 Invalid path.');
  const parts=(path.startsWith('/')||path.startsWith('\\')?path:s.cwd+'/'+path).replaceAll('\\','/').split('/'),clean=[];
  for(const p of parts){if(!p||p==='.')continue;if(p==='..'){if(!clean.length)continue;clean.pop();}else clean.push(p);}
  const virtual='/'+clean.join('/'),real=normalizePath(c.root+'\\'+clean.join('\\'));
  if(!inside(real,c.root))throw Error('550 Access denied.');return {virtual,real};
 }
 cd(id,path){const p=this.path(id,path),entry=this.fs.stat(p.real);if(entry?.kind!=='directory')throw Error('550 The system cannot find the path specified.');this.sessions.get(id).cwd=p.virtual;return p.virtual;}
 list(id,path='.'){const p=this.path(id,path);if(this.fs.stat(p.real)?.kind!=='directory')throw Error('550 The system cannot find the path specified.');return this.fs.list(p.real);}
 browserEndpoints(){
  return [...this.configs.values()].filter(config=>this.config(config)).map(({port,generation})=>({port,generation,address:'ftp://127.0.0.1'+(port===21?'':':'+port)+'/'}));
 }
 browserEndpoint(address){
  let url;
  try{url=new URL(address);}catch{return null;}
  if(url.protocol!=='ftp:'||!local(url.hostname)||url.username||url.password||url.search||url.hash)return null;
  const port=Number(url.port||21);
  return this.browserEndpoints().find(endpoint=>endpoint.port===port)??null;
 }
 browse(address,credentials){
  const endpoint=this.browserEndpoint(address);
  if(!endpoint)return {kind:'offline'};
  const url=new URL(address),id='ie-browser';
  const opened=this.open(id,url.hostname,endpoint.port);
  if(opened.error)return {kind:'ftp-error',message:opened.error};
  try{
   const username=String(credentials?.username||'anonymous'),password=String(credentials?.password||'');
   if(/[\x00-\x1f\x7f]/.test(username+password)||username.length>80||password.length>256)return {kind:'ftp-error',message:'530 Invalid login.'};
   this.user(id,username);
   if(!this.login(id,username,password))return {kind:'auth',protocol:'ftp',endpoint:url.host,revision:endpoint.generation};
   const path=decodeURIComponent(url.pathname||'/'),target=this.path(id,path),entry=this.fs.stat(target.real);
   if(!entry)throw Error('550 File or folder not found.');
   if(entry.kind==='directory'){
    const cwd=this.cd(id,path);this.exchange(id,'CWD '+path,'250 Directory changed.');
    const entries=this.list(id).slice(0,1000);
    this.listing(id,'LIST',entries.map(entryLine).join('\r\n'));
    return {kind:'ftp',folder:cwd,entries:entries.map(({name,kind,size})=>({name,kind,size}))};
   }
   const content=this.readableText(target);
   this.activeTransfer(id,'RETR '+target.virtual,content.replace(/\r?\n/g,'\r\n'),'150 Opening ASCII mode data connection.');
   return {kind:'ftp',file:entry.name,content};
  }catch(error){return {kind:'ftp-error',message:cleanError(error)};}
  finally{this.close(id,true);}
 }
 snapshot(){return [...this.configs.values()].map(c=>({...c}));}
 restore(saved){
  this.reset();for(const c of (Array.isArray(saved)?saved:[]).slice(0,64)){
   if(typeof c?.server!=='string'||c.server.length>100||!this.isRunning(c.server))continue;
   try{const config=this.enable(c.server,{...c,folder:c.root});if(Number.isSafeInteger(c.generation)&&c.generation>0){config.generation=c.generation;this.generation=Math.max(this.generation,c.generation);}}catch{}
  }
 }
 restoreSession(id,s){
  if(!s||!this.config(s)||!local(s.host))return null;
  const c=this.config(s),opened=this.open(id,s.host,c.port,true).session;if(!opened)return null;
  opened.authenticated=s.authenticated===true;opened.username=typeof s.username==='string'?s.username.replace(/[\x00-\x1f\x7f]/g,'').slice(0,80):'';
  opened.pendingUser=s.pendingUser===true||opened.authenticated;opened.type=s.type==='I'?'I':'A';
  try{this.cd(id,s.cwd);}catch{}
  // Never restore an unfinished rename: its original file may have changed.
  if(s.passive&&opened.authenticated)this.passive(id,s.passive);return opened;
 }
 reset(){for(const id of this.sessions.keys())this.releasePassive(id);for(const id of this.configs.keys())this.ports?.release('ftp:'+id);this.configs.clear();this.sessions.clear();this.dataSessions.clear();this.network.reset();this.changed();}
}
