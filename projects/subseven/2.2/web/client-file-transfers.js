import {el,fillList,setHint,surface} from './controls.js';
import {FileTransferQueue,transferDuration} from './file-transfer-model.js';
import {fileSize} from './file-manager-model.js';
import {DOCUMENTS_PATH,normalizePath,parentPath} from '/shared/filesystem/model.js';
import {normalizePlugins} from './project-package.js';
import {requiredPlugin} from './client-plugin-model.js';

const DOWNLOADS=DOCUMENTS_PATH+'\\Downloads';
const PLUGIN_INSTALL_DURATION=600;
const pluginRequest=(value,name)=>typeof value==='string'&&value.length<=65536&&(value===''||requiredPlugin(value)===name);
const pathKey=path=>normalizePath(path).toLowerCase();
function gauge(w,name,label){
 const old=w.get(name),node=el('div',{class:'sub7-transfer-gauge',role:'progressbar','aria-label':label,'aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':0},el('span',{text:'0%'}));
 node.style.cssText=old.style.cssText;node.dataset.control=name;surface(node,'progress','page');old.replaceWith(node);w.refs.set(name,node);return node;
}
function setGauge(node,value){
 if(!node)return;value=Math.max(0,Math.min(100,Math.floor(value)));
 if(node.getAttribute('aria-valuenow')===String(value)&&node.dataset.painted)return;
 node.dataset.painted='true';node.setAttribute('aria-valuenow',String(value));node.style.setProperty('--transfer-progress',value+'%');node.firstElementChild.textContent=value+'%';
}
function ensureDirectory(fs,path,created=new Set()){
 const current=fs.stat(path);if(current){if(current.kind!=='directory')throw Error('The destination is not a folder.');return;}
 if(created.has(pathKey(path)))throw Error('The destination folder has been deleted.');
 const parent=parentPath(path);if(parent)ensureDirectory(fs,parent,created);fs.createFolder(path);created.add(pathKey(path));
}
function availablePath(fs,path,reserved){
 const parent=parentPath(path),name=path.slice(path.lastIndexOf('\\')+1),dot=name.lastIndexOf('.'),stem=dot>0?name.slice(0,dot):name,extension=dot>0?name.slice(dot):'';
 let result=path,index=2;while(fs.stat(result)||reserved.has(pathKey(result)))result=parent+'\\'+stem+' ('+(index++)+')'+extension;
 reserved.add(pathKey(result));return result;
}

export class ClientFileTransfers{
 constructor(client){
  this.client=client;this.suspended=false;this.disposed=false;this.uploadJob=null;this.restoringPlugin=false;this.selected=new Set();this.timer=null;this.createdDirectories=new Set();
  this.externalTransfers=new Map();this.transferSlots=Array(7).fill(null);
  this.queue=new FileTransferQueue({onStart:job=>this.beginDownload(job),onComplete:job=>this.finishDownload(job),onChange:()=>{this.paint();this.schedule();}});
  this.unsubscribe=client.servers.subscribe(()=>this.connectionChanged());
 }
 connected(){return Boolean(this.client.connection&&this.client.connection.running!==false);}
 beginDownload(job){
  if(!this.connected())throw Error('Not connected.');
  if(this.client.authorize?.((job.elapsed?'ResumeFile ':'DownloadFile ')+job.source,{preflight:true})===false)throw Error('This feature is not authorized by this server.');
  const file=this.client.fileSystem.stat(job.source);if(!file)throw Error('The file no longer exists: '+job.source);
  const offset=Math.floor(job.size*job.elapsed/transferDuration(job.size));
  job.authorizedRequest=offset?'ResumeFile '+job.source+'?'+offset:'DownloadFile '+job.source;
  if(this.client.wireCommand(job.authorizedRequest)===false)throw Error('This feature is not authorized by this server.');
  this.client.wireReply('download started: '+job.source+' ('+job.size+' bytes)');
 }
 finishDownload(job){
  if(this.client.authorize?.(job.authorizedRequest||'DownloadFile '+job.source)===false)throw Error('This feature is not authorized by this server.');
  const fs=this.client.fileSystem,file=fs.stat(job.source);if(!file)throw Error('The file no longer exists: '+job.source);
  if(fs.stat(DOWNLOADS)?.kind!=='directory')throw Error('The download destination folder has been deleted.');
  ensureDirectory(fs,parentPath(job.destination),this.createdDirectories);
  if(job.directory)ensureDirectory(fs,job.destination,this.createdDirectories);else fs.copyFile(job.source,job.destination);
  this.client.wireReply('download complete: '+job.source+'\r\n'+(typeof file.content==='string'?file.content:'[simulated '+job.size+' byte file]'));
  this.client.log('download complete: '+job.destination,false);
 }
 enqueueDownload(files,{open=true}={}){
  if(!this.connected()){this.client.connect();return 0;}
  const fs=this.client.fileSystem,reserved=new Set([...this.queue.items,...(this.queue.active?[this.queue.active]:[])].map(job=>pathKey(job.destination))),entries=[];
  const collect=(file,destination)=>{
   if(entries.length>=512)return;
   if(file.kind==='directory'){
    const children=fs.list(file.path);if(!children.length)entries.push({source:file.path,destination,size:0,directory:true});
    else for(const child of children)collect(child,destination+'\\'+child.name);
   }else entries.push({source:file.path,destination,size:file.size||0});
  };
  try{
   if(fs.stat(DOCUMENTS_PATH)?.kind!=='directory')throw Error('My Documents does not exist.');
   for(const requested of files||[]){const source=typeof requested==='string'?requested:requested?.path;if(this.client.authorize?.('DownloadFile '+source)===false)return 0;const file=fs.stat(source);if(!file)continue;
    collect(file,availablePath(fs,DOWNLOADS+'\\'+(file.path==='C:\\'?'Local Disk (C)':file.name),reserved));}
   if(entries.some(entry=>this.client.authorize?.('DownloadFile '+entry.source)===false))return 0;
   if(!fs.stat(DOWNLOADS)){fs.createFolder(DOWNLOADS);this.createdDirectories.delete(pathKey(DOWNLOADS));}
   const count=this.queue.enqueue(entries);if(open)this.client.windows.open('Queue');
   if(entries.length===512)this.client.log('The first 512 items have been added to the queue.',false);return count;
  }catch(error){this.client.help('file manager',error.message,undefined,undefined,undefined,undefined,'client-window-FileM');return 0;}
 }
 attachQueue(w){
  w.node.classList.add('sub7-transfer-queue');w.queueSignature=null;
  gauge(w,'gag','Current file transfer');gauge(w,'tot','Total transfer');
  const checkbox=w.get('FlatCheckBox1').input;checkbox.checked=this.queue.autoTransfer;
  checkbox.addEventListener('change',()=>{if(checkbox.checked&&!this.connected()){checkbox.checked=false;return this.client.connect();}this.queue.setAuto(checkbox.checked);});
  const list=w.get('qFiles');list.setAttribute('aria-label','Queued files');
  list.addEventListener('keydown',event=>{
   if(event.key==='Delete'){event.preventDefault();this.queue.remove([...this.selected]);}
   if(event.key==='Enter'){event.preventDefault();this.start();}
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'){
    event.preventDefault();this.selected=new Set(this.queue.items.map(job=>job.id));this.paintSelection(w);
   }
  });
  w.sessionCapture=()=>({selected:[...this.selected]});
  w.sessionRestore=s=>{this.selected=new Set(Array.isArray(s?.selected)?s.selected.filter(id=>this.queue.items.some(job=>job.id===id)):[]);this.paintSelection(w);};
  this.paint();
 }
 attachUpload(w){
  w.node.classList.add('sub7-upload-progress');gauge(w,'uGag','Upload progress');w.uploadLabelWidth=w.get('Label1').style.width;
  const previous=w.onClose;w.onClose=()=>{if(this.uploadJob)this.cancelUpload(false);previous?.();};this.paint();
 }
 attachTransfer(w){
  w.node.classList.add('sub7-transfer-monitor');
  const old=w.get('Screen'),screen=el('div',{class:'sub7-transfer-screen','aria-label':'Current transfers'});
  surface(w.get('Panel1'),'results','page');surface(w.get('bps'),'status');
  screen.style.cssText=old.style.cssText;screen.dataset.control='Screen';surface(screen,'results','page');old.replaceWith(screen);w.refs.set('Screen',screen);
  w.transferRows=Array.from({length:7},(_,index)=>{
   const name=el('span',{class:'sub7-transfer-name',text:'n/a'}),bar=el('div',{class:'sub7-transfer-meter',role:'progressbar','aria-label':'No transfer','aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':0},el('span'));
   surface(bar,'progress','page');
   const row=surface(el('div',{class:'sub7-transfer-row'},name,bar),'results','page');row.style.top=(3+index*15)+'px';screen.append(row);return {row,name,bar};
  });
  this.paintTransfer();
 }
 // Other simulated transports publish progress here; this monitor never starts
 // another timer or performs a transfer of its own.
 setExternalTransfer(key,transfer){
  if(typeof key!=='string'||!key||key.length>128||this.disposed)return;
  if(!transfer){this.externalTransfers.delete(key);this.paintTransfer();return;}
  if(!this.externalTransfers.has(key)&&this.externalTransfers.size>=7)return;
  const bounded=value=>Number.isFinite(value)?Math.max(0,Math.min(1e12,value)):0;
  const size=bounded(transfer.size),received=Math.min(size,bounded(transfer.received));
  this.externalTransfers.set(key,{key:'external:'+key,name:String(transfer.name||'transfer').slice(0,2048),size,received,
   progress:size?Math.floor(received/size*100):0,bytesPerSecond:bounded(transfer.bytesPerSecond)});
  this.paintTransfer();
 }
 activeTransfers(){
  if(this.disposed||!this.connected())return [];
  const paused=this.suspended||this.client.wm.stage.inert,rows=[];
  const add=(job,key)=>{
   if(!job)return;const duration=transferDuration(job.size),fraction=Math.max(0,Math.min(1,job.elapsed/duration));
   rows.push({key,name:job.source,size:job.size,received:Math.floor(job.size*fraction),progress:Math.floor(fraction*100),
    bytesPerSecond:paused||!job.elapsed||job.kind==='plugin'&&job.phase==='install'?0:Math.floor(job.size/duration*1000)});
  };
  add(this.queue.active,'download');add(this.uploadJob,'upload');
  for(const transfer of this.externalTransfers.values())rows.push({...transfer,bytesPerSecond:paused?0:transfer.bytesPerSecond});
  return rows;
 }
 paintTransfer(){
  const active=this.activeTransfers(),byKey=new Map(active.map(transfer=>[transfer.key,transfer]));
  this.transferSlots=this.transferSlots.map(key=>byKey.has(key)?key:null);
  for(const transfer of active){
   if(this.transferSlots.includes(transfer.key))continue;
   const empty=this.transferSlots.indexOf(null);if(empty<0)break;this.transferSlots[empty]=transfer.key;
  }
  const w=this.client.wm.windows.get('client-window-TransferForm');if(!w?.transferRows)return;
  w.transferRows.forEach(({row,name,bar},index)=>{
   const transfer=byKey.get(this.transferSlots[index]),fullName=transfer?.name||'',shortName=fullName.split(/[\\/]/).pop()||fullName||'n/a';
   if(name.textContent!==shortName)name.textContent=shortName;
   if(fullName){if(row.dataset.hint!==fullName)setHint(row,fullName);}else delete row.dataset.hint;
   const progress=transfer?.progress||0;
   if(bar.getAttribute('aria-valuenow')!==String(progress)){bar.setAttribute('aria-valuenow',String(progress));bar.style.setProperty('--transfer-progress',progress+'%');}
   const label=fullName?'Transfer: '+fullName:'No transfer';if(bar.getAttribute('aria-label')!==label)bar.setAttribute('aria-label',label);
  });
  const bytesPerSecond=Math.floor(active.reduce((total,transfer)=>total+transfer.bytesPerSecond,0));
  const speed=active.length?'speed: '+(bytesPerSecond>=1024?Math.floor(bytesPerSecond/1024)+' kbps':bytesPerSecond+' bps'):'speed: n/a';
  if(w.get('bps').textContent!==speed)w.get('bps').textContent=speed;
 }
 action(name,w){
  if(w.form==='Upload'){if(name==='OutlookBtn1')this.cancelUpload();return;}
  if(name==='ToolbarButton971')this.start();
  if(name==='ToolbarButton972'){this.queue.stop();this.client.log('download stopped.',false);}
  if(name==='ToolbarButton978')this.queue.remove([...this.selected]);
  if(name==='ToolbarButton976')this.queue.move([...this.selected],-1);
  if(name==='ToolbarButton975')this.queue.move([...this.selected],1);
 }
 start(){if(!this.connected())return this.client.connect();return this.queue.start();}
 upload(sourcePath,destinationPath,parentId){
  if(!this.connected())return this.client.connect();
  if(this.uploadJob){this.client.wm.restore('client-window-Upload');return;}
  try{
   const fs=this.client.fileSystem,source=fs.stat(sourcePath),destination=normalizePath(destinationPath);
   if(!source||source.kind!=='file')throw Error('Choose a file to upload.');
   if(source.locked)throw Error('The selected file cannot be read.');
   if(fs.stat(parentPath(destination))?.kind!=='directory')throw Error('The destination folder does not exist.');
   if(fs.stat(destination))throw Error('A file or folder with that name already exists.');
   if(this.client.authorize?.('Upload '+destination+'?'+Math.max(0,source.size||0))===false)return false;
   this.uploadJob={source:source.path,destination,size:Math.max(0,source.size||0),elapsed:0,parentId};
   if(this.client.wireCommand('Upload '+destination+'?'+this.uploadJob.size)===false)return;
   this.client.log('uploading '+source.path+' ('+this.uploadJob.size+' bytes)...',false);
   this.client.windows.open('Upload');this.schedule();this.paint();return true;
  }catch(error){this.client.help('upload file',error.message,undefined,undefined,undefined,undefined,parentId||'client-window-FileM');return false;}
 }
 pluginSource(job){
  const plugin=normalizePlugins([job.source])[0],source=plugin&&this.client.fileSystem.stat(plugin.path);
  if(!plugin||job.source!==plugin.path||job.name!==plugin.name||job.size!==plugin.size||source?.kind!=='file'||source.locked||source.size!==plugin.size)throw Error('The selected plugin is no longer available in SubSeven 2.2\\plugins.');
  return plugin;
 }
 pluginServer(job,{restoring=false}={}){
  const records=this.client.servers.model?.records,connection=this.client.connection,server=restoring?(records?.get(job.serverId)||connection):connection;
  if(!server||server.id!==job.serverId||server.running!==true||server.firewall!=='allowed'||server.processGeneration!==job.generation||records&&records.get(job.serverId)!==server)throw Error('The plugin upload no longer belongs to the connected server process.');
  return server;
 }
 uploadPlugin(input,{serverId,generation,request=''}={}){
  if(this.disposed)return false;
  try{
   const plugin=normalizePlugins([input])[0];if(!plugin||!pluginRequest(request,plugin.name))throw Error('Choose a plugin from SubSeven 2.2\\plugins.');
   const job={kind:'plugin',name:plugin.name,source:plugin.path,size:plugin.size,serverId,generation,request,elapsed:0,phase:'upload',installElapsed:0,parentId:'client-window-Plugins'};
   this.pluginSource(job);this.pluginServer(job);
   if(this.uploadJob){
    const active=this.uploadJob;
    if(active.kind==='plugin'&&active.source===job.source&&active.serverId===serverId&&active.generation===generation&&request){
     this.pluginSource(active);this.pluginServer(active);active.request=request;this.client.wm.changed?.();
    }
    this.client.wm.restore('client-window-Upload');return false;
   }
   if(this.client.plugins?.beginUpload(job)!==true)return false;
   this.uploadJob=job;this.restoringPlugin=false;
   this.client.log('uploading '+job.source+' ('+job.size+' bytes)...',false);
   this.client.windows.open('Upload');this.schedule();this.paint();return true;
  }catch(error){this.client.help('install plugin',error.message,undefined,undefined,undefined,undefined,'client-window-Plugins');return false;}
 }
 cancelUpload(close=true){
  if(this.client.plugins)this.client.plugins.pending=null;
  if(this.uploadJob){
   let sameProcess=true;if(this.uploadJob.kind==='plugin')try{this.pluginServer(this.uploadJob);}catch{sameProcess=false;}
   if(sameProcess)this.client.wireCommand('CancelUpload',{silent:true});this.uploadJob=null;this.restoringPlugin=false;this.client.log('upload cancelled.',false);
  }
  if(close)this.client.wm.close('client-window-Upload');this.schedule();this.paint();
 }
 failPluginUpload(message){
  this.cancelUpload();this.client.log('plugin upload failed: '+message,false);
  this.client.help('install plugin',message,undefined,undefined,undefined,undefined,'client-window-Plugins');
 }
 advanceUpload(milliseconds){
  const job=this.uploadJob;if(!job)return;
  if(job.kind!=='plugin'){job.elapsed+=milliseconds;if(job.elapsed>=transferDuration(job.size))this.finishUpload();return;}
  try{this.pluginSource(job);this.pluginServer(job);}catch(error){this.failPluginUpload(error.message);return;}
  if(job.phase==='upload'){
   job.elapsed=Math.min(transferDuration(job.size),job.elapsed+milliseconds);
   if(job.elapsed>=transferDuration(job.size)){job.phase='install';job.installElapsed=0;}
  }else{
   job.installElapsed=Math.min(PLUGIN_INSTALL_DURATION,job.installElapsed+milliseconds);
   if(job.installElapsed>=PLUGIN_INSTALL_DURATION)this.finishUpload();
  }
 }
 finishUpload(){
  const job=this.uploadJob;if(!job)return;let failure=null;
  if(job.kind==='plugin'){
   if(job.phase!=='install'||job.elapsed<transferDuration(job.size)||job.installElapsed<PLUGIN_INSTALL_DURATION)return false;
   let completed=false;
   try{this.pluginSource(job);this.pluginServer(job);completed=this.client.plugins?.finishUpload(job)===true;}
   catch(error){failure=error.message;this.client.log('plugin upload failed: '+failure,false);}
   if(this.uploadJob!==job)return;
   this.uploadJob=null;this.restoringPlugin=false;this.client.wm.close('client-window-Upload');this.schedule();this.paint();
   if(failure)this.client.help('install plugin',failure,undefined,undefined,undefined,undefined,job.parentId);
   else if(completed)this.client.plugins?.uploadCompleted(job);
   if(!completed&&this.client.plugins)this.client.plugins.pending=null;
   return;
  }
  try{
   const source=this.client.fileSystem.stat(job.source);if(!source)throw Error('The file no longer exists.');
   if(this.client.authorize?.('Upload '+job.destination+'?'+job.size)===false){this.cancelUpload();return;}
   this.client.fileSystem.copyFile(job.source,job.destination);
   (this.client.wireData||this.client.wireCommand).call(this.client,typeof source.content==='string'?source.content:'[simulated '+job.size+' byte file]');
   this.client.wireReply('upload complete: '+job.destination);this.client.log('upload complete: '+job.destination,false);
  }catch(error){failure=error.message;this.client.log('upload failed: '+failure,false);}
  this.uploadJob=null;this.client.wm.close('client-window-Upload');
  if(failure)this.client.help('upload file',failure,undefined,undefined,undefined,undefined,job.parentId||'client-window-FileM');
 }
 schedule(){
  const needed=!this.disposed&&!this.suspended&&!this.client.wm.stage.inert&&this.connected()&&(this.queue.active||this.uploadJob);
  if(!needed){clearInterval(this.timer);this.timer=null;return;}if(this.timer)return;
  this.lastTick=performance.now();this.timer=setInterval(()=>{
   const now=performance.now(),elapsed=Math.min(1000,Math.max(0,now-this.lastTick));this.lastTick=now;
   if(this.suspended||this.client.wm.stage.inert||!this.connected())return;
   this.queue.advance(elapsed);
   if(this.uploadJob)this.advanceUpload(elapsed);
   this.paint();this.schedule();
  },100);
 }
 paintSelection(w){
  const list=w.get('qFiles');list.selection??=new Set();list.selection.clear();
  [...list.querySelectorAll('.list-row')].forEach((row,index)=>{const selected=this.selected.has(this.queue.items[index]?.id);row.classList.toggle('selected',selected);row.setAttribute('aria-selected',String(selected));if(selected)list.selection.add(index);});
 }
 paint(){
  const persistenceKey=JSON.stringify([this.queue.items.map(job=>job.id),this.queue.active?.id,this.queue.autoTransfer,this.queue.stopped,this.queue.message,this.uploadJob?.source,this.uploadJob?.destination,this.uploadJob?.phase,this.uploadJob?.request]);
  if(persistenceKey!==this.persistenceKey){this.persistenceKey=persistenceKey;this.client.wm.changed?.();}
  const w=this.client.wm.windows.get('client-window-Queue');
  if(w?.get&&w.node.classList.contains('sub7-transfer-queue')){
   const signature=this.queue.items.map(job=>job.id+':'+job.source+':'+job.size).join('|'),list=w.get('qFiles');
   if(signature!==w.queueSignature){
    const body=list.querySelector('.list-body'),top=body.scrollTop;
    this.selected=new Set([...this.selected].filter(id=>this.queue.items.some(job=>job.id===id)));
    fillList(list,this.queue.items.map(job=>[job.source,job.directory?'':fileSize(job)]),{columns:true,multi:true,
     onSelect:()=>{this.selected=new Set([...list.selection].map(index=>this.queue.items[index]?.id).filter(Boolean));}});
    w.queueSignature=signature;this.paintSelection(w);body.scrollTop=top;
   }
   const progress=this.queue.progress();setGauge(w.get('gag'),progress.current);setGauge(w.get('tot'),progress.total);
   const status=w.get('sLabel');if(status.textContent!==this.queue.message)status.textContent=this.queue.message;
   w.get('FlatCheckBox1').input.checked=this.queue.autoTransfer;
  }
  const upload=this.client.wm.windows.get('client-window-Upload');
  if(upload?.get&&upload.node.classList.contains('sub7-upload-progress')){
   setGauge(upload.get('uGag'),this.uploadJob?this.uploadJob.elapsed/transferDuration(this.uploadJob.size)*100:0);
   const label=upload.get('Label1'),plugin=this.uploadJob?.kind==='plugin';label.style.width=plugin?'209px':upload.uploadLabelWidth||'';
   label.textContent=plugin?(this.uploadJob.phase==='install'?'installing '+this.uploadJob.name+'...':'uploading '+this.uploadJob.name+'...'):'progress:';
  }
  this.paintTransfer();
 }
 connectionChanged(){
  if(this.uploadJob?.kind==='plugin'){
   const wait=this.restoringPlugin&&this.client.wm.stage.inert&&!this.client.connection;
   if(!wait){this.restoringPlugin=false;try{this.pluginSource(this.uploadJob);this.pluginServer(this.uploadJob);}catch{this.cancelUpload();}}
  }
  if(!this.connected()){
   this.externalTransfers.clear();
   if(this.queue.active)this.queue.stop();
   if(this.uploadJob&&!this.restoringPlugin)this.cancelUpload();
  }this.schedule();this.paint();
 }
 suspend(){this.suspended=true;this.schedule();this.paintTransfer();}
 resume(){this.suspended=false;if(this.uploadJob?.kind==='plugin')this.connectionChanged();else{this.schedule();this.paintTransfer();}}
 snapshot(){return {queue:this.queue.snapshot(),upload:this.uploadJob?{...this.uploadJob}:null,createdDirectories:[...this.createdDirectories]};}
 restore(saved,legacyPaths=[]){
  if(this.client.plugins)this.client.plugins.pending=null;
  this.externalTransfers.clear();this.transferSlots.fill(null);
  if(!saved&&Array.isArray(legacyPaths)&&legacyPaths.length){
   const items=[];for(const path of legacyPaths.slice(0,512))try{const file=this.client.fileSystem.stat(path);if(file?.kind==='file')items.push({source:file.path,destination:DOWNLOADS+'\\'+file.name,size:file.size||0});}catch{}
   saved={queue:{items,autoTransfer:true}};
  }
  this.createdDirectories=new Set();for(const path of Array.isArray(saved?.createdDirectories)?saved.createdDirectories.slice(0,2048):[])try{this.createdDirectories.add(pathKey(path));}catch{}
  this.queue.restore(saved?.queue);this.uploadJob=null;this.restoringPlugin=false;
  const job=saved?.upload;
  if(job?.kind==='plugin')try{
   if(typeof job.serverId!=='string'||!job.serverId||job.serverId.length>128||!Number.isSafeInteger(job.generation)||job.generation<1||!pluginRequest(job.request,job.name)||!['upload','install'].includes(job.phase)||!Number.isFinite(job.elapsed)||job.elapsed<0||!Number.isFinite(job.installElapsed)||job.installElapsed<0)throw Error('Invalid plugin upload.');
   this.pluginSource(job);this.pluginServer(job,{restoring:true});
   const duration=transferDuration(job.size);if(job.elapsed>duration||job.installElapsed>PLUGIN_INSTALL_DURATION||job.phase==='install'&&job.elapsed!==duration||job.phase==='upload'&&job.installElapsed!==0)throw Error('Invalid plugin progress.');
   this.uploadJob={kind:'plugin',name:job.name,source:job.source,size:job.size,serverId:job.serverId,generation:job.generation,request:job.request,elapsed:job.elapsed,phase:job.phase,installElapsed:job.installElapsed,parentId:'client-window-Plugins'};
   this.restoringPlugin=true;
  }catch{}
  else if(job&&!job.kind&&typeof job.source==='string'&&typeof job.destination==='string')try{
   const source=this.client.fileSystem.stat(job.source),destination=normalizePath(job.destination);
   if(source?.kind==='file'&&this.client.fileSystem.stat(parentPath(destination))?.kind==='directory'&&!this.client.fileSystem.stat(destination)){
    const size=Math.max(0,source.size||0);this.uploadJob={source:source.path,destination,size,elapsed:Math.max(0,Math.min(transferDuration(size),Number(job.elapsed)||0)),parentId:typeof job.parentId==='string'?job.parentId.slice(0,256):'client-window-FileM'};
   }
  }catch{}this.schedule();this.paint();
 }
 dispose(){this.disposed=true;if(this.client.plugins)this.client.plugins.pending=null;clearInterval(this.timer);this.timer=null;this.uploadJob=null;this.restoringPlugin=false;this.externalTransfers.clear();this.paintTransfer();this.unsubscribe?.();}
}
