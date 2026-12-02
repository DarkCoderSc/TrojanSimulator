import {SimulatedServers} from './simulated-servers.js';
import {showMessageBox} from './message-box.js';
import {showWindowsFirewall} from './windows-firewall.js';

export function createServerDesktop({wm,addProgram,removeProgram,ports,getPath,getFileSystem=()=>null,onLaunch=()=>{},onStartupConflict=null,notify=()=>{}}){
 let restoring=false,watchedFileSystem=null;
 const model=new SimulatedServers({ports,getPath,
  fileAt:path=>getFileSystem()?.stat(path),
  getInstalledPath:id=>!restoring&&[...getFileSystem()?.entries.values()||[]].find(file=>file.programId===id&&file.serverRole==='installed')?.path}),entries=new Set();
 const program=record=>({allPrograms:false,id:record.id,name:model.pathFor(record).split('\\').pop(),file:model.pathFor(record).split('\\').pop(),desktopPath:model.pathFor(record),sessionId:record.id,serverRole:'source',userGenerated:true,icon:record.icon||'/shared/windows-xp/png/executable-32.png',launch:()=>launch(record.id,{path:model.pathFor(record)})});
 const alertId=id=>'firewall-'+id;
 const messageId=id=>'startup-message-'+id;
 const launch=(id,{restore=false,startup=false,path}={})=>{
  if(wm.windows.has(alertId(id))){wm.restore(alertId(id));return model.records.get(id);}
  const previous=model.records.get(id),wasRunning=previous?.running;let record;
  try{record=restore?previous:model.launch(id,{startup,path});}catch(error){
   if(startup&&error.code==='PORT_IN_USE'&&onStartupConflict){
    onStartupConflict({record:previous,error,conflict:model.ports.lookup(error.port)});
   }else showMessageBox(wm,{id:'server-listen-error',title:previous?.name||'Application Error',message:error.message,kind:'error',buttons:['OK']});
   return;
  }
  if(!record||restore&&!record.running)return;
  if(!record.running){
   if(record.pendingReboot&&!startup)notify('The server has been installed as '+model.runtimeName(record)+'. It will start after Windows is restarted.');
   return record;
  }
  if(!restore&&wasRunning&&record.firewall==='allowed'){
   showMessageBox(wm,{id:'server-running-'+id,title:model.runtimeName(record),message:'This server is already running.\n\n'+model.runtimeName(record)+' is listening on port '+record.port+'.',kind:'info',buttons:['OK']});
   return record;
  }
  if(!restore&&!wasRunning){
   onLaunch(record,model.runtimePathFor(record)||model.pathFor(record));
   if(record.startupMessage&&!wm.windows.has(messageId(id)))showMessageBox(wm,{...record.startupMessage,id:messageId(id),captionIcon:null});
  }
  if(record.firewall==='allowed')return record;
  showWindowsFirewall({wm,id:alertId(id),name:model.runtimeName(record),icon:record.icon,onDecision:allowed=>model.authorize(id,allowed)});
  return record;
 };
 const syncFiles=()=>{
  const fileSystem=getFileSystem();
  if(fileSystem&&watchedFileSystem!==fileSystem){
   watchedFileSystem=fileSystem;
   fileSystem.subscribe(()=>{
    if(restoring)return;
    for(const file of fileSystem.entries.values()){
     const record=model.records.get(file.programId);if(!record)continue;
     if(file.serverRole==='installed')record.installedPath=file.path;
     else if(record.sourcePresent!==false)record.path=file.path;
    }
   });
  }
  for(const id of [...entries])if(!model.records.has(id)||model.records.get(id).sourcePresent===false){entries.delete(id);removeProgram(id);}
  for(const record of model.records.values())if(!record.ephemeral&&record.sourcePresent!==false&&!entries.has(record.id)){entries.add(record.id);addProgram(program(record));}
  getFileSystem()?.replaceLayer('server-installations',[...model.records.values()].filter(record=>record.installedPath).map(record=>({
   path:model.runtimePathFor(record),kind:'file',source:'server-installation',programId:record.id,sessionId:record.id+'-installed-'+record.installationGeneration,serverRole:'installed',
   userGenerated:true,executable:true,size:56065,icon:record.icon||'/shared/windows-xp/png/executable-32.png'
  })));
 };
 model.subscribe(syncFiles);
 return {
  model,launch,findByPath:path=>model.findByPath(path),pathFor:record=>model.pathFor(record),runtimePathFor:record=>model.runtimePathFor(record),isRunningFile:path=>model.isRunningFile(path),
  snapshot:()=>model.snapshot(),
  restore(saved){
   restoring=true;
   try{for(const id of entries)removeProgram(id);entries.clear();getFileSystem()?.replaceLayer('server-installations',[]);model.restore(saved);}
   finally{restoring=false;}
  },
  restoreWindow(id){
   if(id.startsWith('firewall-generated-server-'))return launch(id.slice(9),{restore:true});
   if(id.startsWith('server-wait-generated-server-'))return true;
   if(id.startsWith('startup-message-generated-server-')){const r=model.records.get(id.slice(16));if(r?.startupMessage)return showMessageBox(wm,{...r.startupMessage,id,captionIcon:null});}
  },
  generate(config){
   const record=model.generate(config);
   for(const id of [...entries])if(!model.records.has(id)){entries.delete(id);wm.close(alertId(id));wm.close(messageId(id));removeProgram(id);}
   return record;
  },
  connect:request=>model.connect(request),subscribe:listener=>model.subscribe(listener),
  changePort:(id,port)=>model.changePort(id,port),setPassword:(id,password)=>model.setPassword(id,password),
  setRuntimePlugins:(id,names)=>model.setRuntimePlugins(id,names),
  stop(id){model.stop(id);wm.close(alertId(id));wm.close(messageId(id));},
  restart(id){wm.close(alertId(id));wm.close(messageId(id));const r=model.restart(id);if(r?.running)onLaunch(r,model.runtimePathFor(r)||model.pathFor(r));return r;},
  removeFile(path){const removed=model.removeFile(path);if(removed&&!removed.running){wm.close(alertId(removed.id));wm.close(messageId(removed.id));wm.close('server-wait-'+removed.id);}return removed;},
  remove(id){
   const record=model.remove(id);if(!record)return;
   wm.close(alertId(id));wm.close(messageId(id));
   // The generated desktop entry also owns its virtual filesystem layer.
   // Removing it removes that file even if File Manager renamed it earlier.
   if(entries.delete(id))removeProgram(id);return record;
  },
  stopAll:()=>{model.stopAll();for(const id of model.records.keys()){wm.close(alertId(id));wm.close(messageId(id));wm.close('server-wait-'+id);}},
  processes:()=>[...model.records.values()].filter(record=>record.running).map(record=>({id:record.id,name:model.runtimeName(record),path:model.runtimePathFor(record)||model.pathFor(record),memory:2496,stop:()=>{model.stop(record.id);wm.close(alertId(record.id));wm.close(messageId(record.id));}})),
  reset(){for(const id of model.records.keys()){wm.close(alertId(id));wm.close(messageId(id));wm.close('server-wait-'+id);}model.clear();}
 };
}
