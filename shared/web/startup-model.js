import {normalizePath} from './filesystem/model.js';
import {localIcon} from './session/data.js';

// DFM captions from Edit Server's normal-mode startup-method page. These are
// inert simulation labels; the host registry and startup folders are untouched.
export const STARTUP_METHODS=Object.freeze([
 ['FlatCheckBox3','registry Run'],
 ['FlatCheckBox4','registry RunServices'],
 ['FlatCheckBox5','win.ini [windows 9x ONLY]'],
 ['FlatCheckBox6','system.ini [windows 9x ONLY]'],
 ['FlatCheckBox7','new method #1 [windows 9x ONLY]'],
 ['FlatCheckBox8','new method #2 [explorer]'],
 ['FlatCheckBox9','new method #3 [marklord]']
].map(([field,mode])=>Object.freeze({field,mode})));
const key=(serverId,method)=>serverId+':'+method;
const validLegacyId=id=>typeof id==='string'&&/^generated-server-[1-9]\d{0,8}:FlatCheckBox[3-9]$/.test(id);
const validId=id=>validLegacyId(id)||typeof id==='string'&&/^startup-entry-[1-9]\d{0,9}$/.test(id);
const samePath=(a,b)=>normalizePath(a).toLowerCase()===normalizePath(b).toLowerCase();
const registrationKey=row=>row.path.toLowerCase()+':'+row.method;
const defaultIcon='/shared/windows-xp/png/executable-32.png';
const LIMIT=896;
const APPLICATION_RUN='application-run';
const RUN_LOCATION='HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run';
const savedPath=value=>{if(typeof value!=='string'||value.length>4096)return null;try{const path=normalizePath(value);return path.startsWith('C:\\')&&/\\[^\\]+\.exe$/i.test(path)?path:null;}catch{return null;}};

export class StartupModel{
 constructor({servers=()=>[],pathFor=record=>record.installedPath,fileAt}={}){
  this.servers=servers;this.pathFor=pathFor;this.fileAt=fileAt||((path)=>{
   const server=[...this.servers()||[]].find(r=>r?.installedPath&&this.pathFor(r)&&samePath(this.pathFor(r),path));
   return server?{path,kind:'file',programId:server.id,serverRole:'installed'}:null;
  });
  this.registrations=new Map();this.applications=new Map();this.ignored=new Set();this.sequence=0;this.listeners=new Set();this.signature='';
 }
 subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 // Projects supply capabilities in code. Saved startup data can select an
 // existing capability, but cannot introduce executable paths or callbacks.
 registerApplication({id,path,name,icon,programId,launch,isRunning=()=>false}){
  path=savedPath(path);
  if(typeof id!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(id)||!path||typeof programId!=='string'||typeof launch!=='function')throw Error('Invalid simulated startup application.');
  const entry={id,path,name:String(name||path.split('\\').at(-1)),icon:localIcon(icon)||defaultIcon,programId,launch,isRunning};
  this.applications.set(id,entry);
  return()=>{if(this.applications.get(id)===entry)this.applications.delete(id);};
 }
 applicationRow(application,id,enabled=true){return {id,applicationId:application.id,method:APPLICATION_RUN,name:application.name,path:application.path,mode:'registry Run (HKLM)',location:RUN_LOCATION,icon:application.icon,enabled};}
 installApplication(id){
  const application=this.applications.get(id);if(!application)return false;
  const existing=[...this.registrations.values()].find(row=>row.applicationId===id&&samePath(row.path,application.path));
  if(existing)return existing.id;
  if(this.registrations.size>=LIMIT)return false;
  let registration;do{registration='startup-entry-'+ ++this.sequence;}while(this.registrations.has(registration));
  const row=this.applicationRow(application,registration);this.ignored.delete(registrationKey(row));this.registrations.set(registration,row);this.sync();return registration;
 }
 applicationEnabled(id){return this.rows.some(row=>row.applicationId===id&&row.enabled&&!row.missing);}
 launchApplication(entry){
  const application=this.applications.get(entry.applicationId),file=this.file(entry.path);
  if(!application||!samePath(application.path,entry.path)||file?.programId!==application.programId||application.isRunning())return null;
  if(!this.applicationEnabled(application.id))return null;
  return application.launch({startup:true,path:application.path});
 }
 candidates(){
  const rows=[];
  for(const server of this.servers()||[]){
   if(!server||server.ephemeral||!server.installedPath||typeof server.id!=='string'||!server.id.startsWith('generated-server-'))continue;
   // The path written into startup is the installation target. Renaming a
   // stopped copy does not rewrite that registration; a fresh installation does.
   const raw=server.installationPath||this.pathFor(server);if(typeof raw!=='string')continue;
   let path;try{path=normalizePath(raw);}catch{continue;}
   for(const {field,mode} of STARTUP_METHODS)if(server.settings?.fields?.[field]===true){
    rows.push({id:key(server.id,field),serverId:server.id,method:field,name:path.split('\\').at(-1),path,mode,icon:server.icon||defaultIcon,enabled:true});
   }
  }
  return rows;
 }
 capture(){
  const existing=new Set([...this.registrations.values()].map(registrationKey));
  for(const row of this.candidates()){
   const identity=registrationKey(row);if(this.ignored.has(identity))continue;
   // Replacing a file at a registered path preserves that method's enabled
   // setting instead of creating duplicate startup entries for the same path.
   if(existing.has(identity))continue;
   if(this.registrations.size>=LIMIT)break;
   // A source can install again at a different random path, and model server
   // IDs can be reused after all files are removed. Neither changes the identity
   // of a literal startup registration that still points to its old path.
   let id;do{id='startup-entry-'+ ++this.sequence;}while(this.registrations.has(id));
   this.registrations.set(id,{...row,id});existing.add(identity);
  }
 }
 file(path){try{const file=this.fileAt(path);return file?.kind==='file'?file:null;}catch{return null;}}
 get rows(){
  this.capture();
  return [...this.registrations.values()].map(row=>{const missing=!this.file(row.path);return {...row,missing,status:missing?'Missing':row.enabled?'Enabled':'Disabled'};});
 }
 sync(){
  const signature=JSON.stringify(this.rows);
  if(signature===this.signature)return;
  this.signature=signature;for(const listener of this.listeners)listener();
 }
 setEnabled(id,enabled){
  this.capture();const row=this.registrations.get(id);if(!row)return false;
  row.enabled=enabled!==false;this.sync();return true;
 }
 remove(id){
  this.capture();const row=this.registrations.get(id);if(!row)return false;
  this.registrations.delete(id);this.ignored.add(registrationKey(row));this.sync();return true;
 }
 launchPlan(){
  const rows=this.rows,seen=new Set(),servers=new Map([...this.servers()||[]].map(r=>[r.id,r]));
  const target=path=>{
   const file=this.file(path),server=servers.get(file?.programId);
   if(!file||file.serverRole==='source'||!server?.installedPath)return null;
   const current=this.pathFor(server);if(typeof current!=='string'||!samePath(current,path))return null;
   return {serverId:server.id,path:file.path||path,name:(file.path||path).split('\\').at(-1)};
  };
  const plan=rows.flatMap(row=>{
   const canonical=row.path.toLowerCase();if(!row.enabled||row.missing||seen.has(canonical))return [];
   const application=this.applications.get(row.applicationId);
   const entry=row.applicationId?(application&&samePath(application.path,row.path)&&this.file(row.path)?.programId===application.programId?{applicationId:application.id,path:application.path,name:application.name}:null):target(row.path);if(!entry)return [];
   seen.add(canonical);return [entry];
  });
  // Waiting for reboot without a persistent method activates once. Explicitly
  // disabled registrations at the same path continue to take precedence.
  for(const server of servers.values()){
   if(!server?.pendingReboot||!server.installedPath||STARTUP_METHODS.some(({field})=>server.settings?.fields?.[field]))continue;
   const path=this.pathFor(server);if(typeof path!=='string'||seen.has(path.toLowerCase())||rows.some(row=>samePath(row.path,path)))continue;
   const entry=target(path);if(!entry)continue;
   seen.add(path.toLowerCase());plan.push(entry);
  }
  return plan;
 }
 snapshot(){this.capture();return {version:3,sequence:this.sequence,registrations:[...this.registrations.values()].map(row=>({...row})),ignored:[...this.ignored].slice(0,LIMIT).map(identity=>{const split=identity.lastIndexOf(':');return {path:identity.slice(0,split),method:identity.slice(split+1)};})};}
 restore(saved){
  this.registrations.clear();this.ignored.clear();this.sequence=Number.isSafeInteger(saved?.sequence)&&saved.sequence>=0&&saved.sequence<=9999999999?saved.sequence:0;
  if(saved?.version===2||saved?.version===3){
   const seen=new Set();
   for(const raw of Array.isArray(saved.registrations)?saved.registrations.slice(0,LIMIT):[]){
    if(raw?.applicationId){
     const application=this.applications.get(raw.applicationId),path=savedPath(raw.path);
     if(!application||!validId(raw.id)||validLegacyId(raw.id)||raw.method!==APPLICATION_RUN||!path||!samePath(path,application.path))continue;
     const row=this.applicationRow(application,raw.id,raw.enabled!==false);
     if(this.registrations.has(row.id)||seen.has(registrationKey(row)))continue;
     this.registrations.set(row.id,row);seen.add(registrationKey(row));this.sequence=Math.max(this.sequence,Number(row.id.slice('startup-entry-'.length)));continue;
    }
    if(!validId(raw?.id)||typeof raw.serverId!=='string'||!/^generated-server-[1-9]\d{0,8}$/.test(raw.serverId))continue;
    if(validLegacyId(raw.id)&&raw.id!==key(raw.serverId,raw.method))continue;
    const method=STARTUP_METHODS.find(entry=>entry.field===raw.method);if(!method)continue;
    try{
     const path=savedPath(raw.path);if(!path)continue;
     const row={id:raw.id,serverId:raw.serverId,method:raw.method,name:path.split('\\').at(-1),path,mode:method.mode,icon:localIcon(raw.icon)||defaultIcon,enabled:raw.enabled!==false};
     if(this.registrations.has(row.id)||seen.has(registrationKey(row)))continue;
     this.registrations.set(row.id,row);seen.add(registrationKey(row));
     const serial=/^startup-entry-(\d+)$/.exec(row.id);if(serial)this.sequence=Math.max(this.sequence,Number(serial[1]));
    }catch{}
   }
   if(saved.version===3){
    for(const row of Array.isArray(saved.ignored)?saved.ignored.slice(0,LIMIT):[]){
     const path=savedPath(row?.path);if(path&&STARTUP_METHODS.some(method=>method.field===row.method))this.ignored.add(registrationKey({path,method:row.method}));
    }
   }else{
    const candidates=new Map(this.candidates().map(row=>[row.id,row]));
    for(const id of Array.isArray(saved.ignored)?saved.ignored.slice(0,LIMIT):[]){const row=candidates.get(id);if(validLegacyId(id)&&row&&!this.registrations.has(id))this.ignored.add(registrationKey(row));}
   }
  }else if(saved?.version===1){
   this.capture();
   for(const row of Array.isArray(saved.overrides)?saved.overrides.slice(0,LIMIT):[]){
    if(!validLegacyId(row?.id))continue;
    const entry=[...this.registrations.values()].find(entry=>key(entry.serverId,entry.method)===row.id);if(!entry)continue;
    if(row.enabled===false)entry.enabled=false;
    else if(row.enabled===null){this.registrations.delete(entry.id);this.ignored.add(registrationKey(entry));}
   }
  }
  this.sync();
 }
 reset(){this.registrations.clear();this.ignored.clear();this.sequence=0;this.sync();}
}
