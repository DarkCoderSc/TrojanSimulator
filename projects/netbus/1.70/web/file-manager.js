import {el} from '/shared/dom.js';
import {DESKTOP_PATH,DOCUMENTS_PATH,normalizePath,parentPath} from '/shared/filesystem/model.js';
import {virtualFilePicker} from '/shared/virtual-file-picker.js';
import {showMessageBox} from '/shared/message-box.js';

const ROOT='C:\\',WINDOW='netbus-files',PICKER='netbus-upload-picker',DELETE='netbus-delete-file',MAX_ROWS=4096,MAX_FOLDERS=512,COLLECT_TIME=150;
const key=path=>path.toLowerCase();
const pathOf=value=>{try{return typeof value==='string'&&value.length<=4096&&!/[\x00-\x1f]/.test(value)?normalizePath(value):null;}catch{return null;}};
const localPath=value=>{const path=pathOf(value);return path?.startsWith(ROOT)?path:null;};
const beneath=(path,folder)=>key(path)===key(folder)||key(path).startsWith(key(folder)+'\\');
const sizeOf=value=>Number.isFinite(value)?Math.max(0,Math.min(1e12,value)):0;
const summary=file=>({path:file.path,name:file.path===ROOT?'C:':file.name,kind:file.kind,size:sizeOf(file.size)});
const duration=size=>Math.min(6000,600+sizeOf(size)/131072*1000);
const place=(node,x,y,width,height)=>{Object.assign(node.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'});return node;};
function fingerprint(file){
 const value=JSON.stringify([file.path,file.kind,file.size,file.modified,file.sessionId,file.documentId,file.originId,file.recordingId,file.programId,file.image,file.sourceUrl,file.content]);
 let hash=2166136261;for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);
 return (hash>>>0).toString(16);
}

// The tree contains explicit remote snapshots. Only navigation, Show files and
// this feature's own operations request fresh directory contents.
export class NetBusFileManager{
 constructor(features,{now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id)}={}){
  Object.assign(this,{features,wm:features.wm,runtime:features.runtime,fs:features.services.fileSystem,now,schedule,unschedule});
  this.loaded=false;this.folders=new Map();this.expanded=new Set();this.selected='';this.remote='';this.status='Idle';
  this.job=null;this.timer=null;this.collecting=null;this.collectTimer=null;this.epoch=0;this.suspended=false;this.disposed=false;this.connection=this.runtime.connection;
  this.unsubscribe=this.runtime.subscribe?.(()=>this.syncConnection())||(()=>{});
 }
 get window(){return this.wm.windows.get(WINDOW);}
 get available(){return !this.disposed&&!this.suspended&&this.runtime.connected&&!this.features.restoring;}
 get busy(){return !!(this.job||this.collecting);}
 changed(){this.paintStatus();this.features.changed();}
 open(){
  const existed=this.window,w=this.features.form('files','Remote file manager',329,331,window=>this.build(window));
  if(!existed){
   (w.disposers??=[]).push(()=>{this.cancel();this.wm.close(PICKER);});
   if(this.job){this.job.window=w;if(!this.suspended)this.run();}
   if(this.collecting){this.collecting.window=w;if(!this.suspended)this.runCollection();}
  }
  this.paint();return w;
 }
 build(w){
  const f=this.features,tree=place(el('div',{class:'netbus-file-tree',role:'tree','aria-label':'Remote files'}),8,8,313,217);
  w.refs.set('TreeView1',tree);w.body.append(tree);
  f.button(w,'ShowFilesBtn','Show files',8,235,73,25,()=>this.refresh());
  f.button(w,'DownloadBtn','Download',88,235,81,25,()=>this.download());
  f.button(w,'UploadBtn','Upload',176,235,73,25,()=>this.upload());
  f.button(w,'DeleteBtn','Delete',256,235,65,25,()=>this.remove());
  f.label(w,'Remote file:',8,275,66);
  const field=f.field(w,'FileEdit','Remote file',80,271,240,22,this.remote);
  field.addEventListener('input',()=>{this.remote=field.value.slice(0,4096);this.features.changed();});
  f.label(w,'Progress:',8,310,55);w.refs.set('ProgressLabel',f.label(w,this.status,68,310,175));f.close(w,251,301,70,23);
 }
 paintStatus(){
  const w=this.window;if(!w)return;
  w.refs.get('ProgressLabel').textContent=this.status;
  for(const name of ['ShowFilesBtn','DownloadBtn','UploadBtn','DeleteBtn'])w.refs.get(name).disabled=this.busy;
 }
 syncConnection(){
  if(this.connection===this.runtime.connection&&this.runtime.connected)return;
  this.connection=this.runtime.connection;this.cancel();this.loaded=false;this.folders.clear();this.expanded.clear();this.selected='';this.remote='';this.status='Idle';
  this.wm.close(PICKER);this.wm.close(DELETE);this.paint();this.features.changed();
 }
 refresh(){
  if(this.features.restoring){this.paint();return;}
  if(!this.available||this.busy||!this.window)return false;
  return this.features.command('GetDisks',{},()=>{
   this.status='Collecting...';this.loaded=false;this.folders.clear();this.expanded.clear();this.selected='';this.remote='';
   this.collecting={remaining:COLLECT_TIME,anchor:null,connection:this.runtime.connection,window:this.window};this.paint();this.runCollection();
  });
 }
 runCollection(){
  const pending=this.collecting,epoch=this.epoch;if(!pending||this.suspended||this.disposed||this.features.restoringWindows||this.collectTimer!==null||!this.window)return;
  pending.anchor=this.now();this.collectTimer=this.schedule(()=>{
   if(this.collecting!==pending||this.suspended||this.disposed||epoch!==this.epoch)return;this.collectTimer=null;
   if(!this.runtime.connected||this.runtime.connection!==pending.connection||this.window!==pending.window){this.cancel();return;}
   this.collecting=null;this.loaded=!!this.fs.stat(ROOT);this.status='Idle';
   this.runtime.reply?.('DisksDone',{drives:this.loaded?['C:']:[]},pending.connection);this.paint();this.changed();
  },this.remaining(pending));
 }
 rows(path){return this.folders.get(key(path))?.rows||[];}
 collect(path){
  const directory=this.fs.stat(path);if(directory?.kind!=='directory')throw Error('The folder no longer exists.');
  const current=this.folders.get(key(path)),used=[...this.folders.values()].reduce((count,item)=>count+item.rows.length,0)-(current?.rows.length||0);
  if(!current&&this.folders.size>=MAX_FOLDERS)throw Error('The remote directory snapshot is full. Click Show files to refresh it.');
  const rows=this.fs.list(path).filter(file=>localPath(file.path)).sort((left,right)=>left.name.localeCompare(right.name,'en',{sensitivity:'base'})).slice(0,Math.max(0,MAX_ROWS-used)).map(summary);
  this.folders.set(key(path),{path,rows});return rows;
 }
 toggle(path){
  if(!this.available||!this.loaded||this.busy)return false;
  const normalized=localPath(path);if(!normalized)return false;
  if(this.expanded.has(key(normalized))){this.expanded.delete(key(normalized));this.paint();this.features.changed();return true;}
  return this.features.command('GetFiles',{path:normalized},()=>{const rows=this.collect(normalized);this.expanded.add(key(normalized));this.runtime.reply?.('Files',{path:normalized,count:rows.length},this.runtime.connection);this.paint();});
 }
 select(path){
  this.selected=path;this.remote=path;const field=this.window?.refs.get('FileEdit');if(field)field.value=path;
  for(const node of this.window?.refs.get('TreeView1').children||[]){const active=key(node.dataset.path)===key(path);node.setAttribute('aria-selected',String(active));node.tabIndex=active?0:-1;}
  this.features.changed();
 }
 visibleRows(){
  if(!this.loaded)return [];
  const result=[],visit=(row,depth,guides,last)=>{
   if(result.length>=MAX_ROWS+MAX_FOLDERS||depth>64)return;
   result.push({row,depth,guides,last});
   if(row.kind==='directory'&&this.expanded.has(key(row.path)))this.rows(row.path).forEach((child,index,all)=>visit(child,depth+1,[...guides,!last],index===all.length-1));
  };
  visit({path:ROOT,name:'C:',kind:'directory'},0,[],true);return result;
 }
 keyboard(event,path){
  const visible=this.visibleRows(),index=visible.findIndex(item=>key(item.row.path)===key(path)),row=visible[index]?.row;
  if(!row)return;
  let target;
  if(event.key==='ArrowDown')target=visible[Math.min(visible.length-1,index+1)]?.row.path;
  else if(event.key==='ArrowUp')target=visible[Math.max(0,index-1)]?.row.path;
  else if(event.key==='Home')target=ROOT;
  else if(event.key==='End')target=visible.at(-1)?.row.path;
  else if(event.key==='ArrowRight'&&row.kind==='directory'){if(!this.expanded.has(key(path)))this.toggle(path);else target=visible[index+1]?.row.path;}
  else if(event.key==='ArrowLeft'){if(this.expanded.has(key(path)))this.toggle(path);else target=parentPath(path);}
  else if(event.key==='Enter'||event.key===' '){this.select(path);if(row.kind==='directory')this.toggle(path);}
  else return;
  event.preventDefault();if(target)this.select(target);
  const selected=this.selected||path;for(const node of this.window?.refs.get('TreeView1').children||[])if(node.dataset.path===selected)node.focus?.();
 }
 paint(){
  const w=this.window;if(!w)return;
  const tree=w.refs.get('TreeView1'),nodes=this.visibleRows().map(({row,depth,guides,last},index)=>{
   const selected=key(row.path)===key(this.selected),directory=row.kind==='directory',expanded=directory&&this.expanded.has(key(row.path));
   const toggle=el('span',{class:'netbus-tree-toggle'+(directory?' has-children':''),'aria-hidden':'true',text:directory?(expanded?'−':'+'):''});
   const node=el('button',{type:'button',role:'treeitem','aria-level':depth+1,'aria-selected':String(selected),...(directory?{'aria-expanded':String(expanded)}:{}),
    class:'netbus-file-row','data-path':row.path,tabIndex:selected||!this.selected&&index===0?0:-1,
    onclick:event=>{this.select(row.path);if(event.target===toggle&&directory)this.toggle(row.path);},
    ondblclick:event=>{if(directory&&event.target!==toggle)this.toggle(row.path);},onkeydown:event=>this.keyboard(event,row.path)},
    ...guides.slice(1).map(line=>el('span',{class:'netbus-tree-indent'+(line?' has-line':''),'aria-hidden':'true'})),
    ...(depth?[el('span',{class:'netbus-tree-branch'+(last?' last':''),'aria-hidden':'true'})]:[]),toggle,
    el('span',{class:'netbus-tree-label',text:row.name+(row.deleted?' (Deleted)':directory?'':' ('+Math.floor(sizeOf(row.size)/1024)+'k)')}));
   return node;
  });
  tree.replaceChildren(...nodes);w.refs.get('FileEdit').value=this.remote;this.paintStatus();
 }
 remotePath(){this.remote=(this.window?.refs.get('FileEdit').value||this.remote).slice(0,4096);return localPath(this.remote);}
 download(){return this.transfer(false);}
 upload(restoring=false){
  if((!restoring&&!this.available)||this.disposed||!this.runtime.connected||this.busy)return false;
  const connection=this.runtime.connection,w=this.window;if(!w)return false;
  return virtualFilePicker(this.wm,{id:PICKER,parent:WINDOW,fileSystem:this.fs,folder:DOCUMENTS_PATH,folderLabel:'My Documents',allowNavigation:true,
   acceptFile:file=>!file.locked,onAccept:path=>{
    if(!this.available||this.runtime.connection!==connection||this.window!==w)throw Error('The connection is no longer available.');
    return this.transfer(true,path);
   }});
 }
 destination(upload,source,remote){
  if(!upload)return DESKTOP_PATH+'\\'+source.name;
  const selected=this.fs.stat(remote);if(selected?.kind==='directory')return normalizePath(selected.path+'\\'+source.name);
  // A typed complete remote filename is accepted; a selected file denotes its directory.
  if(selected?.kind==='file'&&key(remote)===key(this.selected))return normalizePath(parentPath(remote)+'\\'+source.name);
  return remote;
 }
 validateJob(job){
  if(!this.runtime.connected||this.runtime.connection!==job.connection||this.window!==job.window)throw Error('The connection is no longer available.');
  const source=this.fs.stat(job.source);if(source?.kind!=='file'||source.locked||fingerprint(source)!==job.fingerprint)throw Error('The source file changed or is no longer available.');
  if(job.upload&&!beneath(source.path,DOCUMENTS_PATH))throw Error('Select a file from My Documents.');
  if(!job.upload&&parentPath(job.destination)?.toLowerCase()!==DESKTOP_PATH.toLowerCase())throw Error('Downloads are saved beside NetBus on the Desktop.');
  const destination=this.fs.destination(job.destination);this.fs.assertNotInUse(destination);
  if(this.fs.stat(destination))throw Error('A file or folder with that name already exists.');
  return source;
 }
 transfer(upload,path){
  if(!this.available||this.busy||!this.window)return false;
  try{
   const remote=this.remotePath();if(!remote)throw Error('Select or enter a remote file or folder.');
   const sourcePath=upload?localPath(path):remote,source=sourcePath&&this.fs.stat(sourcePath);
   if(source?.kind!=='file'||source.locked)throw Error('Select a file to transfer.');
   const destination=this.destination(upload,source,remote),job={upload:!!upload,source:source.path,destination,size:sizeOf(source.size),fingerprint:fingerprint(source),duration:duration(source.size),remaining:duration(source.size),connection:this.runtime.connection,window:this.window,anchor:null};
   this.validateJob(job);
   return this.features.command(upload?'UploadFile':'DownloadFile',{source:job.source,destination},()=>{this.job=job;this.status='0% done';this.changed();this.run();});
  }catch(error){this.status='Error';this.changed();this.features.error(error);return false;}
 }
 remaining(job=this.job){return job?Math.max(0,job.remaining-(job.anchor===null?0:Math.max(0,this.now()-job.anchor))):0;}
 run(){
  if(!this.job||this.suspended||this.disposed||this.features.restoringWindows||this.timer!==null||!this.window)return;
  const job=this.job,epoch=this.epoch;if(job.window!==this.window){this.cancel();return;}
  try{this.validateJob(job);}catch(error){this.cancel('Error');this.features.error(error);return;}
  job.anchor=this.now();
  const tick=()=>{
   if(this.job!==job||this.suspended||this.disposed||epoch!==this.epoch)return;this.timer=null;
   try{
    this.validateJob(job);const left=this.remaining(job);
    if(left<=0){
     this.fs.copyFile(job.source,job.destination);this.job=null;this.status='100% done';
     this.runtime.reply?.('FileTransferComplete',{path:job.destination},job.connection);
     const folder=parentPath(job.destination);if(this.folders.has(key(folder)))this.collect(folder);
     this.paint();this.changed();return;
    }
    this.status=Math.min(99,Math.floor((1-left/job.duration)*100))+'% done';this.changed();this.timer=this.schedule(tick,80);
   }catch(error){this.cancel('Error');this.features.error(error);}
  };
  this.timer=this.schedule(tick,Math.min(80,this.remaining(job)));
 }
 cancel(status='Idle'){
  this.epoch++;
  if(this.timer!==null)this.unschedule(this.timer);this.timer=null;
  if(this.collectTimer!==null)this.unschedule(this.collectTimer);this.collectTimer=null;
  if(this.busy){this.job=null;this.collecting=null;this.status=status;this.changed();}
 }
 remove(){
  if(!this.available||this.busy)return false;
  const path=this.remotePath();if(!path)return false;
  return this.confirmDelete(path);
 }
 confirmDelete(path){
  const context=this.runtime.connection,w=this.window;
  // Keep all mutation guards in the shared filesystem, including protected parents.
  try{this.fs.assertMutable(path);this.fs.assertNotInUse(path);}catch(error){this.features.error(error);return false;}
  const dialog=showMessageBox(this.wm,{id:DELETE,parent:WINDOW,modalScope:'application',title:'Question',captionIcon:null,contentTheme:'classic',kind:'question',buttons:['Yes','No'],message:'Are you sure (please do not abuse)?',onChoice:choice=>{
   if(choice!=='Yes'||!this.available||this.runtime.connection!==context||this.window!==w)return;
   this.features.command('DelFile',{path},()=>{this.fs.remove(path);for(const folder of this.folders.values())for(const row of folder.rows)if(key(row.path)===key(path))row.deleted=true;this.expanded.delete(key(path));this.paint();});
  }});
  dialog.sessionCapture=()=>({path,generation:context.generation,host:context.host,port:context.port});return dialog;
 }
 snapshot(){
  const job=this.job;
  return {loaded:this.loaded,folders:[...this.folders.values()].map(folder=>({path:folder.path,rows:folder.rows.map(row=>({...row}))})),expanded:[...this.expanded],selected:this.selected,remote:this.window?.refs.get('FileEdit').value.slice(0,4096)||this.remote,status:this.status,
   collecting:this.collecting?{remaining:this.remaining(this.collecting),generation:this.collecting.connection.generation,host:this.collecting.connection.host,port:this.collecting.connection.port}:null,
   transfer:job?{upload:job.upload,source:job.source,destination:job.destination,size:job.size,fingerprint:job.fingerprint,duration:job.duration,remaining:this.remaining(job),generation:job.connection.generation,host:job.connection.host,port:job.connection.port}:null};
 }
 restore(value){
  this.cancel();this.folders.clear();this.expanded.clear();this.loaded=this.runtime.connected&&value?.loaded===true;this.connection=this.runtime.connection;
  let count=0;
  for(const item of (Array.isArray(value?.folders)?value.folders:[]).slice(0,MAX_FOLDERS)){
   const path=localPath(item?.path);if(!path||!Array.isArray(item.rows)||count>=MAX_ROWS)continue;
   const seen=new Set(),rows=[];
   for(const raw of item.rows.slice(0,MAX_ROWS-count)){
    const child=localPath(raw?.path);if(!child||parentPath(child)?.toLowerCase()!==key(path)||seen.has(key(child))||!['file','directory'].includes(raw.kind))continue;
    seen.add(key(child));rows.push({path:child,name:child.slice(child.lastIndexOf('\\')+1),kind:raw.kind,size:sizeOf(raw.size),deleted:raw.deleted===true});count++;
   }
   this.folders.set(key(path),{path,rows});
  }
  for(const path of (Array.isArray(value?.expanded)?value.expanded:[]).slice(0,MAX_FOLDERS)){const normalized=localPath(path);if(normalized&&this.folders.has(key(normalized)))this.expanded.add(key(normalized));}
  this.selected=localPath(value?.selected)||'';this.remote=typeof value?.remote==='string'?value.remote.slice(0,4096):'';
  this.status=value?.status==='100% done'?'100% done':'Idle';
  const saved=value?.transfer,connection=this.runtime.connection,source=localPath(saved?.source),destination=localPath(saved?.destination);
  if(this.runtime.connected&&saved&&source&&destination&&typeof saved.upload==='boolean'&&/^[a-f0-9]{1,8}$/.test(saved.fingerprint||'')&&saved.generation===connection.generation&&saved.host===connection.host&&saved.port===connection.port&&Number.isFinite(saved.remaining)&&saved.remaining>=0){
   const total=duration(saved.size);this.job={upload:saved.upload,source,destination,size:sizeOf(saved.size),fingerprint:saved.fingerprint,duration:total,remaining:Math.min(total,saved.remaining),connection,window:this.window,anchor:null};
   this.status=Math.min(99,Math.floor((1-this.job.remaining/total)*100))+'% done';
   if(this.window&&!this.suspended)this.run();
  }
  const collection=value?.collecting;
  if(!this.job&&this.runtime.connected&&collection&&collection.generation===connection.generation&&collection.host===connection.host&&collection.port===connection.port&&Number.isFinite(collection.remaining)&&collection.remaining>=0){
   this.loaded=false;this.collecting={remaining:Math.min(COLLECT_TIME,collection.remaining),anchor:null,connection,window:this.window};this.status='Collecting...';if(this.window&&!this.suspended)this.runCollection();
  }
  if(!this.loaded){this.folders.clear();this.expanded.clear();this.selected='';this.remote='';}
  this.paint();
 }
 restoreWindow(saved){
  if(saved.id===PICKER){if(this.runtime.connected&&this.window)this.upload(true);return true;}
  if(saved.id!==DELETE)return false;
  const data=saved.data,path=localPath(data?.path),connection=this.runtime.connection;
  if(this.runtime.connected&&this.window&&!this.busy&&path&&data.generation===connection.generation&&data.host===connection.host&&data.port===connection.port)this.confirmDelete(path);
  return true;
 }
 suspend(){this.suspended=true;this.epoch++;for(const job of [this.job,this.collecting])if(job){job.remaining=this.remaining(job);job.anchor=null;}if(this.timer!==null)this.unschedule(this.timer);this.timer=null;if(this.collectTimer!==null)this.unschedule(this.collectTimer);this.collectTimer=null;}
 resume(){if(this.disposed)return;this.suspended=false;this.run();this.runCollection();}
 dispose(){this.disposed=true;this.cancel();this.unsubscribe();this.wm.close(PICKER);this.wm.close(DELETE);}
}
