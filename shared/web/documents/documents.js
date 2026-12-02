import {focusSimulatedControl} from '/shared/desktop-menu.js';
import {el} from '/shared/dom.js';
import {Notepad} from '/shared/notepad.js';
import {WordPad} from '/shared/wordpad.js';
import {createDocumentLibrary} from './model.js';
import {fileIcon} from '/shared/windows-xp/file-icons.js';
import {createExplorerNavigation} from '/shared/explorer/navigation.js';
import {createExplorerSelection} from '/shared/explorer/selection.js';
import {createCaptureStore} from './capture-store.js';
import {DOCUMENTS_PATH,DESKTOP_PATH} from '../filesystem/model.js';

const base='/shared/windows-xp/hires/',id='shared-documents';
export function createDocuments({wm,onExplore=()=>{},captureScope='default',isWritable=()=>true,captureStore=createCaptureStore({scope:captureScope,isWritable}),openWave=null}){
 const model=createDocumentLibrary(),entry={id,name:'My Documents',file:'Personal documents',directory:true,desktopPath:'C:\\Documents and Settings\\Administrator\\My Documents',icon:base+'my-documents.png',desktopCell:{column:0,row:0}};
 const initialFiles=model.snapshot();
 let legacyFolder='root',onLocked=()=>{},fileSystem,nextWindow=1;
 const explorers=new Map();
 const explorerId=value=>typeof value==='string'&&/^shared-documents(?:-[2-9]\d*|-1\d+)?$/.test(value);
 const allocateId=()=>{let value;do{value=nextWindow===1?id:id+'-'+nextWindow;nextWindow++;}while(wm.windows.has(value));return value;};
 // The shell and SubSeven browse the same in-memory namespace. The original
 // document library remains the source for editable text and scenario effects.
 const library=()=>{
  if(!fileSystem)return model;
  const entries=[...fileSystem.entries.values()],root=entries.find(f=>f.kind==='directory'&&f.documentId==='root')||fileSystem.stat(DOCUMENTS_PATH),rootPath=root?.path||DOCUMENTS_PATH;
  const under=path=>path.toLowerCase().startsWith(rootPath.toLowerCase()+'\\');
  const recordId=f=>f.documentId||f.sessionId||'virtual-'+encodeURIComponent(f.path.toLowerCase());
  const directories=entries.filter(f=>f.kind==='directory'&&(f===root||under(f.path))),byPath=new Map(directories.map(f=>[f.path.toLowerCase(),f===root?'root':recordId(f)]));
  const folders=directories.map(f=>({id:f===root?'root':recordId(f),name:f.name,parent:f===root?null:byPath.get(f.parent?.toLowerCase()),path:f.path}));
  if(!folders.some(f=>f.id==='root'))folders.push({id:'root',name:'My Documents',parent:null,path:rootPath});
  const files=entries.filter(f=>f.kind==='file'&&under(f.path)).map(f=>({...f,id:recordId(f),folder:byPath.get(f.parent?.toLowerCase())||'root'}));
  return {folders,files,displayName:f=>f.name};
 };
 const captureImages=new Map();let captureGeneration=0,capturesReady=null;
 const addCapture=async(capture,check=()=>{})=>{
  const generation=captureGeneration;
  if(!captureImages.has(capture.id)){
   // PNG-only data URLs obey the existing image CSP; the binary remains in
   // IndexedDB, and this display-only string never enters session JSON.
   const bytes=new Uint8Array(await capture.blob.arrayBuffer());let binary='';
   for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
   if(generation!==captureGeneration)return null;
   captureImages.set(capture.id,'data:image/png;base64,'+btoa(binary));
  }
  check();return model.addCapture(capture,captureImages.get(capture.id));
 };
 const loadCaptures=()=>{
  if(!capturesReady){
   const generation=captureGeneration;
   capturesReady=captureStore.list().then(captures=>{
    if(generation===captureGeneration)return Promise.all(captures.map(capture=>addCapture(capture)));
   }).catch(error=>{if(generation===captureGeneration)capturesReady=null;throw error;});
  }
  return capturesReady;
 };
 const ready=loadCaptures().catch(()=>{});
 const icon=fileIcon;
 const openFile=file=>{
  if(file.locked){onLocked(file);return;}
  if(openWave&&file.path&&/\.wav$/i.test(file.name))return openWave(file.path);
  const windowId='shared-document-'+file.id;
  if(wm.windows.has(windowId))return wm.restore(windowId);
  let w;const richText=/\.rtf$/i.test(file.name);
  const save=value=>{
   if(file.readOnly)return;
   if(file.documentId&&model.files.some(f=>f.id===file.documentId)){
    model.edit(file.documentId,value);
    // C: editors can already have a newer filesystem overlay for this document.
    // Keep it in sync without creating an overlay for untouched model files.
    if(fileSystem&&file.path&&fileSystem.readText(file.path)!==value){try{fileSystem.writeText(file.path,value);}catch{}}
   }
   else if(fileSystem&&file.path){try{fileSystem.writeText(file.path,value);}catch{}}
   else model.edit(file.id,value);
  };
  if(file.image){
   w=wm.open({id:windowId,title:file.name+' - Windows Picture and Fax Viewer',width:Math.min(660,wm.stage.clientWidth-24),height:Math.min(470,wm.stage.clientHeight-24),minWidth:300,minHeight:200,className:'xp-dialog document-picture',processName:'rundll32.exe',icon:icon(file),resizable:true,maximize:true});
   w.content.append(el('div',{class:'document-picture-canvas'},el('img',{src:file.image,alt:file.name,draggable:false})),el('div',{class:'document-picture-caption',text:file.name}));
  }else{const Viewer=richText?WordPad:Notepad;w=new Viewer(wm,{id:windowId,title:file.name+(richText?' - WordPad':' - Notepad'),content:file.content,richText:file.richText,readOnly:file.readOnly===true,icon:base+(richText?'rtf.png':'notepad.png'),onChange:save}).launch();}
  w.ready?.then(()=>{const input=w.content.querySelector('textarea');input?.addEventListener('input',()=>{
   if(file.readOnly||input.readOnly)return;
   save(input.value);
  });});
  const unsubscribe=(fileSystem||model).subscribe(()=>{const latest=library().files.find(f=>f.id===file.id);if(!latest||latest.locked)wm.close(windowId);else{const renamed=latest.name!==file.name;file=latest;w.documentEditor?.setReadOnly(file.readOnly===true);const input=w.content.querySelector('textarea');if(input){input.readOnly=file.readOnly===true;input.setAttribute('aria-readonly',String(input.readOnly));}if(renamed)wm.setTitle(windowId,file.name+(file.image?' - Windows Picture and Fax Viewer':richText?' - WordPad':' - Notepad'));}});
  w.disposers??=[];w.disposers.push(unsubscribe);
 };
 const launch=({restoring=false,target='root',windowId}={})=>{
  onExplore();
  void loadCaptures().catch(()=>{});
  const instanceId=explorerId(windowId)?windowId:allocateId();
  if(wm.windows.has(instanceId)){wm.restore(instanceId);return wm.windows.get(instanceId);}
  const requested=restoring?legacyFolder:target;
  let folder='root';
  const destination=library().folders.some(f=>f.id===requested)?requested:'root';
  const w=wm.open({id:instanceId,title:'My Documents',processId:'explorer',processName:'explorer.exe',width:Math.min(690,wm.stage.clientWidth-20),height:Math.min(480,wm.stage.clientHeight-24),minWidth:380,minHeight:260,className:'xp-dialog document-explorer',icon:entry.icon,captionIcon:entry.icon,resizable:true,maximize:true});
  const list=el('div',{class:'document-files','aria-label':'Documents'}),address=el('span'),status=el('div',{class:'document-status',role:'status'});
  const selection=createExplorerSelection(list);
  const navigation=createExplorerNavigation({initialFolder:'root',getFolder:id=>library().folders.find(f=>f.id===id),onNavigate:next=>{folder=next;legacyFolder=next;render();wm.changed();}});
  const item=(name,image,detail,action,key)=>el('button',{class:'document-file','data-file':key,'aria-label':name,'data-help-style':'file','data-help':[name,detail].filter(Boolean).join('\n'),ondblclick:action,onkeydown:e=>{if(e.key==='Enter'&&!e.repeat){e.preventDefault();action();}}},el('img',{src:image,alt:'',draggable:false}),el('span',{},el('span',{class:'document-filename',text:name}),el('small',{text:detail})));
  const render=()=>{
   const focus=w.node.contains(document.activeElement)?document.activeElement.dataset.file:null;
   const data=library();if(!data.folders.some(f=>f.id===folder)){folder='root';navigation.reset(folder);return;}
   const current=data.folders.find(f=>f.id===folder),folders=data.folders.filter(f=>f.parent===folder),files=data.files.filter(f=>f.folder===folder);
   navigation.reconcile();
   wm.setTitle(w.id,current.name);
   address.textContent=current.path?.slice((data.folders.find(f=>f.id==='root')?.path||'').length)?'My Documents'+current.path.slice(data.folders.find(f=>f.id==='root').path.length):'My Documents'+(folder==='root'?'':'\\'+current.name);
   list.replaceChildren(...folders.map(f=>item(f.name,base+'folder.png','File Folder',()=>navigation.visit(f.id),f.id)),...files.map(f=>item(data.displayName(f),icon(f),f.locked?'WNCRY File':f.image?(/\.gif$/i.test(f.name)?'GIF image':/\.png$/i.test(f.name)?'PNG image':'JPEG image'):Math.max(1,Math.ceil(f.size/1024))+' KB',()=>openFile(f),f.id)));
   selection.reconcile(folder,focus);
   status.textContent=(folders.length+files.length)+' objects'+(model.lockedCount?' · '+model.lockedCount+' files renamed by WannaCry':'');
  };
  w.content.append(navigation.node,el('div',{class:'bonus-address'},el('span',{text:'Address'}),el('div',{},el('img',{src:base+'my-documents.png',alt:''}),address)),
   el('div',{class:'document-explorer-body'},list),status);
  w.node.addEventListener('keydown',event=>{
   if(event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key.toLowerCase()==='n'){event.preventDefault();event.stopPropagation();if(!event.repeat)launch({target:folder});return;}
   navigation.keydown(event);
  });
  w.sessionCapture=()=>({history:navigation.snapshot()});
  w.sessionRestore=saved=>navigation.restore(saved?.history);
  let unsubscribe=()=>{};
  const bind=()=>{unsubscribe();unsubscribe=(fileSystem||model).subscribe(render);render();};
  explorers.set(instanceId,{navigation,bind});
  w.disposers=[()=>unsubscribe(),navigation.dispose,selection.dispose,()=>explorers.delete(instanceId)];
  bind();if(destination!=='root')navigation.visit(destination);
  if(!restoring)focusSimulatedControl(list,wm.stage);return w;
 };
 return {entry,model,launch,ready,openPictures:()=>launch({target:'pictures'}),
  openDownloads:()=>{const target=library().folders.find(f=>f.parent==='root'&&f.name.toLowerCase()==='downloads');return target?launch({target:target.id}):launch();},
  bindFileSystem:fs=>{fileSystem=fs;for(const explorer of explorers.values())explorer.bind();},
  async saveCapture(input){
   const generation=captureGeneration;
   const isCurrent=()=>generation===captureGeneration&&!input.signal?.aborted;
   const check=()=>{if(!isWritable())throw Error('Reload this tab before saving a capture changed in another tab.');if(!isCurrent())throw Error('The capture was cancelled before it could be saved.');};
   check();await loadCaptures();check();
   const folder=input.destination==='desktop'?DESKTOP_PATH:DOCUMENTS_PATH+'\\My Pictures';
   if(fileSystem&&fileSystem.stat(folder)?.kind!=='directory')throw Error('The destination folder does not exist.');
   const capture=await captureStore.save({...input,existingNames:fileSystem?.list(folder).map(file=>file.name)||[]},{isCurrent:()=>isCurrent()&&isWritable()});
   try{
    const verifyDestination=()=>{check();const path=fileSystem?.destination(folder+'\\'+capture.name);if(path&&fileSystem.stat(path))throw Error('A file or folder with that name already exists.');};
    verifyDestination();
    if(!await addCapture(capture,verifyDestination))throw Error('The capture was cancelled before it could be saved.');
   }catch(error){captureImages.delete(capture.id);await captureStore.remove?.(capture.id);throw error;}
   wm.changed();return {id:capture.id,name:capture.name,path:(capture.destination==='desktop'?DESKTOP_PATH:'My Documents\\My Pictures')+'\\'+capture.name};
  },
  snapshot:()=>({files:model.snapshot(),folder:legacyFolder}),
  restore(saved={}){model.restore(saved.files);if(typeof saved.folder==='string')legacyFolder=saved.folder;},
  restoreWindow(saved){if(explorerId(saved.id)){const w=launch({restoring:true,windowId:saved.id});w.sessionRestore(saved.data);}else{const show=()=>{const f=library().files.find(f=>'shared-document-'+f.id===saved.id);if(f)openFile(f);};if(saved.id.startsWith('shared-document-capture-'))return loadCaptures().catch(()=>{}).then(show);show();}},
  setLockedHandler:handler=>{onLocked=handler;},reset:(fresh=false)=>{
   legacyFolder='root';for(const explorer of explorers.values())explorer.navigation.reset('root');
   if(fresh){
    const generation=++captureGeneration;
    capturesReady=captureStore.clear().catch(error=>{if(generation===captureGeneration)capturesReady=null;throw error;});
    capturesReady.catch(()=>{});captureImages.clear();model.clearCaptures();model.restore(initialFiles);
   }else model.reset();
  }};
}
