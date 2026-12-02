import {el,button,place,fillList,menu} from './controls.js';
import {normalizePath,parentPath,rootPath} from '/shared/filesystem/model.js';
import {fileIcon} from '/shared/windows-xp/file-icons.js';
import {Notepad} from '/shared/notepad.js';
import {sortFiles,fileSize} from './file-manager-model.js';
import {validFilePaths} from '/shared/filesystem/search.js';
import {filePayload} from './client-wire-data.js';
import {openUploadPicker} from './file-upload-picker.js';

export const isPictureFile=file=>file?.kind==='file'&&(Boolean(file.image)||/\.(bmp|dib|gif|jpe?g|png|ico|webp)$/i.test(file.name));
const availableFile=(client,file,retry)=>{
 if(!file)return null;
 try{const current=client.fileSystem.stat(file.path);if(current)return current;
  client.help('File manager','The file or folder no longer exists.');
 }catch(error){
  const noDisk=client.desktopServices?.myComputer?.showNoDisk;
  if(error.code==='NO_DISK'&&noDisk)noDisk(retry);else client.help('File manager',error.message);
 }return null;
};
export function showRemotePicture(client,file){
 if(client.authorize?.('ShowPicture '+file?.path)===false)return;
 const original=file;file=availableFile(client,file,()=>showRemotePicture(client,original));if(!file)return;
 if(!isPictureFile(file))return client.help('SubSeven','Only image files can be shown on the remote computer.',undefined,undefined,undefined,undefined,'client-window-FileM');
 const w=client.wm.open({id:'client-remote-picture',title:file.name+' - Windows Picture and Fax Viewer',width:540,height:380,minWidth:280,minHeight:180,resizable:true,maximize:true,className:'xp-dialog document-picture',icon:fileIcon(file)});
 client.wm.setTitle(w.id,file.name+' - Windows Picture and Fax Viewer');
 const image=el('img',{src:file.image||'/shared/documents/assets/picture-file.svg',alt:file.name,draggable:false});
 image.addEventListener('error',()=>{image.src='/shared/documents/assets/picture-file.svg';},{once:true});
 w.content.replaceChildren(el('div',{class:'document-picture-canvas'},image),el('div',{class:'document-picture-caption',text:file.image?file.name:'No preview available — '+file.name}));
 w.sessionRecipe={type:'remote-picture',path:file.path};return w;
}

export async function openVirtualFile(client,file){
 if(client.authorize?.('DownloadFile '+file?.path)===false)return;
 const {fileSystem:fs,wm}=client;
  const original=file;file=availableFile(client,file,()=>openVirtualFile(client,original));if(!file)return;
  if(file.kind==='directory')return;
  if(file.locked)return client.help('File manager','This file has been renamed by the WannaCry simulation. Reset that simulation to restore it.');
  if(file.image){
   const picture=wm.open({id:'client-file-picture',title:file.name,width:540,height:380,className:'xp-dialog document-picture',icon:fileIcon(file)});
   wm.setTitle(picture.id,file.name);
   picture.content.replaceChildren(el('div',{class:'document-picture-canvas'},el('img',{src:file.image,alt:file.name,draggable:false})));picture.sessionRecipe={type:'virtual-file',path:file.path};return;
  }
  let content=fs.readText(file.path);
  if(content===null&&file.sourceUrl?.startsWith('/')){const response=await fetch(file.sourceUrl);if(response.ok)content=await response.text();}
  if(content!==null){const w=new Notepad(wm,{id:'client-file-preview-'+encodeURIComponent(file.path),title:file.name+' - Notepad',content,readOnly:true,icon:fileIcon(file)}).launch();w.sessionRecipe={type:'virtual-file',path:file.path};return w;}
  client.help(file.name,file.name+'\n'+fileSize(file)+' bytes\n\nThis entry represents a file in the simulated Windows installation. No file contents are available.');
 }

export function attachFileManager(client,w){
 const {fileSystem:fs,wm}=client,list=w.get('Files'),drive=w.get('FlatComboBox1');
 const help=message=>client.help('SubSeven',message,undefined,undefined,undefined,undefined,wm.windows.has('editor-prompt')?'editor-prompt':w.id);
 w.node.classList.add('sub7-file-manager');w.path='C:\\';
 let driveSignature='';
 let items=[],sortBy='name',descending=false,selectedPaths=new Set(),foundPaths=null,signature='';
 const selected=()=>[...list.selection].map(index=>items[index]).filter(file=>file&&!file.parentEntry);
 const visit=path=>{
  if(client.authorize?.('RefreshFiles '+path)===false)return false;
  let folder;try{folder=fs.stat(normalizePath(path));}catch(error){if(error.code==='NO_DISK'){client.desktopServices.myComputer.showNoDisk(()=>visit(path));return false;}}
  if(folder?.kind!=='directory'){help('The specified folder does not exist in this session.');return false;}
  w.path=folder.path;foundPaths=null;selectedPaths.clear();signature='';refresh();capture();list.scrollTop=0;wm.changed();return true;
 };
 const open=file=>file?.kind==='directory'?visit(file.path):openVirtualFile(client,file);
 const refresh=(readCurrent=true)=>{
  if(readCurrent&&client.connection&&client.authorize?.('RefreshFiles '+w.path,{silent:true})===false){items=[];signature='';fillList(list,[],{columns:true});return;}
  const connected=Boolean(client.connection);
  if(readCurrent){try{if(fs.stat(w.path)?.kind!=='directory')w.path='C:\\';}catch{w.path='C:\\';}
  const drives=fs.drives(),nextDrives=JSON.stringify(drives);
  if(nextDrives!==driveSignature){driveSignature=nextDrives;drive.replaceChildren(...drives.map(d=>el('option',{value:d.path,text:d.label})));}
  const currentRoot=rootPath(w.path);if(drives.some(d=>d.path===currentRoot))drive.value=currentRoot;}
  const parent=parentPath(w.path);
  w.get('Path').textContent=foundPaths!==null?'':w.path==='C:\\'?'C:':w.path;
  items=!readCurrent?[...items.filter(f=>f.parentEntry),...sortFiles(items.filter(f=>!f.parentEntry),sortBy,descending)]:!connected?[]:foundPaths!==null?sortFiles(validFilePaths(fs,foundPaths).map(path=>fs.stat(path)),sortBy,descending):[...(parent?[{name:'..',kind:'directory',path:parent,parentEntry:true}]:[]),...sortFiles(fs.list(w.path),sortBy,descending)];
  const next=JSON.stringify(items.map(f=>[f.path,f.name,f.kind,f.size,f.locked,f.icon]));
  if(next===signature)return;signature=next;
  fillList(list,items.map(file=>[foundPaths!==null?file.path:file.name,foundPaths!==null?'':fileSize(file)]),{columns:true,multi:true,icon:(_,index)=>fileIcon(items[index],16),
   onSelect:()=>{selectedPaths=new Set(selected().map(file=>file.path));wm.changed();},onDouble:index=>open(items[index])});
  items.forEach((file,index)=>{if(selectedPaths.has(file.path)){list.selection.add(index);const row=list.querySelectorAll('.list-row')[index];row.classList.add('selected');row.setAttribute('aria-selected','true');}});
 };
 const capture=()=>{if(client.connection){if(client.wireCommand('RefreshFiles '+w.path)===false)return;client.wireReply(filePayload(w.path,items));}};
 w.captureFiles=capture;
 const queue=()=>client.transfers.enqueueDownload(selected());
 const fail=error=>{help(error.message||String(error));return false;};
 const one=()=>{const files=selected();if(files.length!==1){help('Select one file or folder first.');return null;}return files[0];};
 const prompt=(operation,label,initial,done,target=null)=>{
  const dialog=client.editor.prompt(label,initial,value=>{
   if(!client.connection)return fail(Error('The server is disconnected.'));
   try{return done(value);}catch(error){return fail(error);}
  },w.id,{width:241});
  dialog.sessionRecipe={type:'file-manager-prompt',operation,path:w.path,target};return dialog;
 };
 const mutation=(command,action,status)=>{
  if(client.wireCommand(command)===false)return;
  try{const value=action();client.log(status);signature='';refresh();capture();wm.changed();return value;}
  catch(error){client.wireReply('Error: '+error.message);return fail(error);}
 };
 const removeFile=path=>{
  const canonical=fs.resolvePath(path).toLowerCase(),prefix=canonical.replace(/\\$/,'')+'\\';
  // Resolve identities before removing the filesystem entry: deleting a folder
  // also retires each generated executable beneath it, including renamed ones.
  const generated=[...fs.entries.values()].filter(file=>(file.path.toLowerCase()===canonical||file.path.toLowerCase().startsWith(prefix))&&client.servers?.model?.records.has(file.programId));
  const running=generated.find(file=>client.servers.isRunningFile?.(file.path)??client.servers.model.records.get(file.programId).running);
  if(running)throw Error('Cannot delete '+running.name+': Access is denied.\n\nMake sure the disk is not full or write-protected\nand that the file is not currently in use.');
  const removed=fs.remove(path);
  for(const file of generated){if(client.servers.removeFile)client.servers.removeFile(file.path);else client.servers.remove(file.programId);}
  return removed;
 };
 w.filePrompt=(operation,target)=>{
  if(operation==='path')return prompt('path','new folder:',w.path==='C:\\'?'C:':w.path,visit);
  if(operation==='create')return prompt('create','create folder:','newfolder',value=>{
   if(!value||value==='.'||value==='..'||/[\\/]/.test(value))throw Error('Enter a folder name without a path.');
   const path=w.path.replace(/\\$/,'')+'\\'+value;
   return mutation('MkDir '+path,()=>fs.createFolder(path),'folder created.');
  });
  if(operation==='rename'){
   let file;try{file=target?fs.stat(target):one();}catch{return;}if(!file)return;
   return prompt('rename','rename '+file.name+':',file.name,value=>mutation('Rename '+file.path+'?'+file.parent.replace(/\\$/,'')+'\\'+value,()=>{
    const renamed=fs.rename(file.path,value);selectedPaths=new Set([renamed.path]);if(foundPaths)foundPaths=foundPaths.map(p=>p===file.path?renamed.path:p);return renamed;
   },'file renamed.'),file.path);
  }
 };
 w.confirmDelete=(paths=selected().map(file=>file.path))=>{
  paths=paths.filter(path=>{try{return fs.stat(path)!==null;}catch{return false;}});
  if(!paths.length)return help('Select a file or folder first.');
  const dialog=wm.open({id:'client-file-delete',title:'SubSeven',width:241,height:102,parent:w.id,minimize:false,className:'client-file-delete',sound:'question'});
  dialog.content.append(place(el('span',{text:'are you sure?'}),8,30,225,20),
   place(button('yes',()=>{
    wm.close(dialog.id);if(!client.connection)return;
    for(const path of paths){const file=fs.stat(path);if(file)mutation((file.kind==='directory'?'DeleteFolder ':'DeleteFile ')+path,()=>removeFile(path),'file deleted.');}
    capture();
   },{class:'retro-button vcl-outlook'}),116,68,57,25),place(button('no',()=>wm.close(dialog.id),{class:'retro-button vcl-outlook'}),176,68,57,25));
  dialog.sessionRecipe={type:'file-manager-delete',paths};return dialog;
 };
 const popup=(event)=>{
  event.preventDefault();
  menu([{label:'download',disabled:!selected().length,action:queue},'-',
   ...[['name','sort by name'],['size','sort by file size'],['extension','sort by extension']].map(([value,label])=>({label,checked:sortBy===value,action:()=>{sortBy=value;refresh(false);}})),'-',
   {label:'ascending',checked:!descending,action:()=>{descending=false;refresh(false);}},
   {label:'descending',checked:descending,action:()=>{descending=true;refresh(false);}}],list,{point:{x:event.clientX,y:event.clientY}});
 };
 list.addEventListener('contextmenu',popup);
 list.addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();open(items[[...list.selection][0]]);}
  else if(event.key==='Backspace'||(event.altKey&&event.key==='ArrowUp')){event.preventDefault();const path=parentPath(w.path);if(path)visit(path);}
  else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
   event.preventDefault();const old=[...list.selection].at(-1)??-1;
   const next=event.key==='Home'?0:event.key==='End'?items.length-1:Math.max(0,Math.min(items.length-1,old+(event.key==='ArrowDown'?1:-1)));
   const row=list.querySelectorAll('.list-row')[next];row?.click();row?.scrollIntoView({block:'nearest'});
  }
 });
 drive.addEventListener('change',()=>visit(drive.value));
 w.visitPath=visit;
 w.showFoundFiles=paths=>{foundPaths=validFilePaths(fs,paths);selectedPaths.clear();signature='';refresh();list.scrollTop=0;wm.changed();};
 w.fileActions={};
 const bind=(name,action)=>{w.fileActions[name]=()=>{if(!client.connection)return client.connect();return action();};};
 // Refresh must also recover an unavailable folder or an unmapped drive;
 // explicit navigation still validates the requested destination in visit().
 const refreshFolder=()=>{if(client.authorize?.('RefreshFiles '+w.path)===false)return false;foundPaths=null;selectedPaths.clear();signature='';refresh();capture();list.scrollTop=0;wm.changed();return true;};
 bind('ToolbarButton971',refreshFolder);bind('ToolbarButton973',refreshFolder);bind('ToolbarButton974',()=>visit(rootPath(w.path)));
 bind('ToolbarButton972',()=>{const q=wm.windows.get('client-window-Queue');q?wm.close(q.id):client.windows.open('Queue');});
 bind('ToolbarButton975',queue);
 bind('ToolbarButton976',()=>openUploadPicker(client,w.path,w.id));
 bind('ToolbarButton977',()=>w.filePrompt('path'));
 bind('ToolbarButton978',()=>w.confirmDelete());
 bind('ToolbarButton979',()=>w.filePrompt('create'));
 bind('ToolbarButton9710',()=>help('Only .wav files can be played.'));
 bind('ToolbarButton9711',()=>help('Selecting a file as wallpaper is not yet available.'));
 bind('ToolbarButton9712',()=>w.filePrompt('rename'));
 bind('ToolbarButton9713',()=>{const file=one();if(!file)return;if(file.kind==='directory')return help('Select a file to run.');if(client.wireCommand('Run '+file.path)===false)return;client.log('file executed.');help(`File "${file.name}" has been run.`);});
 bind('ToolbarButton9714',()=>client.windows.open('FindFiles'));
 bind('ToolbarButton9715',()=>{const file=one();if(file){if(isPictureFile(file)){if(client.wireCommand('ShowPicture '+file.path)===false)return;client.log('image shown.');}return showRemotePicture(client,file);}});
 const resize=w.onResize;
 w.onResize=(width,height)=>{
  resize?.(width,height);const delta=width-client.data.forms.FileM.p.ClientWidth;
  drive.style.width=125+delta+'px';w.get('ToolbarButton971').style.left=160+delta+'px';
  w.get('Path').style.width=209+delta+'px';
 };
 w.refreshMachine=refresh;refresh();if(!wm.stage.inert)capture();
 w.sessionCapture=()=>({path:w.path,sortBy,descending,selectedPaths:[...selectedPaths],foundPaths});
 w.sessionRestore=saved=>{sortBy=['name','size','extension'].includes(saved.sortBy)?saved.sortBy:'name';descending=saved.descending===true;try{if(typeof saved.path==='string'&&fs.stat(saved.path)?.kind==='directory')w.path=saved.path;}catch{}foundPaths=Array.isArray(saved.foundPaths)?validFilePaths(fs,saved.foundPaths):null;selectedPaths=new Set(Array.isArray(saved.selectedPaths)?saved.selectedPaths.filter(p=>typeof p==='string').slice(0,512):[]);signature='';refresh();};
}
