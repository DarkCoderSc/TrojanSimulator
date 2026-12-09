import {el} from '../dom.js';
import {showMessageBox} from '../message-box.js';
import {Notepad} from '../notepad.js';
import {WordPad} from '../wordpad.js';
import {fileIcon} from '../windows-xp/file-icons.js';
import {frameChanged,openPicture,pictureType} from '../documents/picture-viewer.js';
import {isDesktopVideo,openDesktopVideo} from '../documents/video-viewer.js';
import {shellIcon,shellIconImage} from '../windows-xp/shell-icon.js';
import {isNotepadTextFile,normalizePath,parentPath,rootPath} from '../filesystem/model.js';
import {DESKTOP_ACCOUNT,subscribeDesktopSettings} from '../desktop-account.js';
import {storedSharePath,displayedSharePath} from '../filesystem/network-shares.js';
import {createExplorerWindowIds,createExplorerNavigation,explorerFileItem,explorerAddressBar,explorerWindowKeydown} from '../explorer/navigation.js';
import {createExplorerSelection} from '../explorer/selection.js';
import {focusSimulatedControl} from '../desktop-menu.js';

const id='shared-my-computer',home='computer',icons='/shared/windows-xp/hires/';
const noDiskId=id+'-no-disk',autoplayId=id+'-autoplay',networkId='shared-network-places',networkHome='network';
export function createMyComputer({wm,getFileSystem,onExplore=()=>{},explorerRunning=()=>true,openProgram=()=>{},openWave=null}){
 const entry={id,name:'My Computer',file:'Local and removable drives',directory:true,startPinned:true,icon:icons+'my-computer.png',desktopCell:{column:0,row:0}};
 const networkEntry={id:networkId,name:'My Network Places',file:'Shared network folders',directory:true,startPinned:true,icon:icons+'network-places.png',desktopCell:{column:0,row:1}};
 const computerIds=createExplorerWindowIds(wm,id);
 const networkIds=createExplorerWindowIds(wm,networkId);
 const isNetwork=path=>path===networkHome||path.startsWith('\\\\');
 const fs=()=>getFileSystem();
 const describe=path=>{
  if(path===home)return {name:'My Computer',parent:null};
  if(path===networkHome)return {name:'My Network Places',parent:null};
  try{const file=fs().stat(path);if(file?.kind!=='directory')return null;
   return {...file,name:path==='C:\\'?'Local Disk (C:)':path==='D:\\'?'Backup (D:)':file.name,parent:storedSharePath(parentPath(path))||(isNetwork(path)?networkHome:home)};
  }catch{return null;}
 };
 const error=message=>showMessageBox(wm,{id:id+'-error',processId:'explorer',title:'Windows Explorer',kind:'error',message});
 const noDisk=retry=>showMessageBox(wm,{id:noDiskId,processId:'explorer',title:'Windows - No Disk',kind:'error',width:410,
  message:'There is no disk in the drive. Please insert a disk into drive D:.',buttons:['Cancel','Try Again','Continue'],
  onChoice:answer=>{if(answer==='Try Again')retry();}});
 const openFile=path=>{
  let file;try{
   file=fs().stat(path);const visited=new Set();
   while(file?.shortcutTarget){
    if(visited.has(file.path.toLowerCase()))return error('The shortcut target is not available.');
    visited.add(file.path.toLowerCase());file=fs().stat(file.shortcutTarget);
   }
  }catch(e){if(e.code==='NO_DISK')return noDisk(()=>openFile(path));return error(e.message);}
  if(!file)return error('Windows cannot find the specified file.');
  if(file.kind==='directory')return launch({path:file.path});
  if(file.locked)return error('The file cannot be opened because it has been renamed by the WannaCry simulation.');
  if(openWave&&/\.wav$/i.test(file.name))return openWave(file.path);
  if(file.bonusId||file.executable||file.programId&&/\.exe$/i.test(file.name))return openProgram(file.path);
  const filePath=storedSharePath(file.path),windowId=id+'-file-'+encodeURIComponent(filePath.toLowerCase());
  if(wm.windows.has(windowId)){wm.restore(windowId);return wm.windows.get(windowId);}
  let w;
  const video=isDesktopVideo(file);
  if(video){
   w=openDesktopVideo(wm,windowId,file);
  }else if(pictureType(file)){
   w=openPicture(wm,windowId,file);
  }else if(typeof file.content==='string'||file.sourceUrl){
   const richText=/\.rtf$/i.test(file.name),Viewer=richText?WordPad:Notepad;
   const readOnly=file.readOnly===true||rootPath(file.path)==='D:\\'||typeof file.content!=='string'||(!richText&&!isNotepadTextFile(file));
   const save=value=>{
    if(readOnly)return;
    try{
     if(richText)fs().writeText(filePath,value);
     else fs().writeNotepadText(filePath,value,file.sessionId);
    }catch(e){
     const text=w.content.querySelector('textarea');
     if(text)text.value=fs().readText(filePath)??'';
     error(e.message);
    }
   };
   w=new Viewer(wm,{id:windowId,title:file.name+(richText?' - WordPad':' - Notepad'),content:file.content,richText:file.richText,source:file.sourceUrl,readOnly,icon:icons+(richText?'rtf.png':'notepad.png'),onChange:save}).launch();
   if(!richText&&!readOnly)w.ready.then(()=>{
    const text=w.content.querySelector('textarea');
    text.dataset.sessionExclude='true';
    text.addEventListener('input',()=>save(text.value));
   });
  }else return error('Windows cannot open this file:\n\n'+file.name+'\n\nNo preview is available for this simulated file.');
  w.sessionRecipe={type:'computer-file',path:filePath};
  const unsubscribe=fs().subscribe(()=>{
   try{
    const latest=fs().stat(filePath);
    if(!latest||latest.sessionId!==file.sessionId||isNotepadTextFile(latest)!==isNotepadTextFile(file)||
     frameChanged(file,latest)||(video&&file.content!==latest.content))wm.close(windowId);
   }catch{wm.close(windowId);}
  });
  (w.disposers??=[]).push(unsubscribe);return w;
 };
 const launch=({path=home,windowId,restoring=false}={})=>{
  onExplore();
  if(![home,networkHome].includes(path)){try{path=normalizePath(path);if(fs().stat(path)?.kind!=='directory')return error('The specified folder does not exist.');}
   catch(e){if(e.code==='NO_DISK')return noDisk(()=>launch({path}));return error(e.message);}}
  const network=windowId?.startsWith(networkId)??isNetwork(path),origin=network?networkHome:home,appEntry=network?networkEntry:entry;
  const ids=network?networkIds:computerIds;
  windowId=restoring&&ids.matches(windowId)?windowId:ids.next();
  if(wm.windows.has(windowId))return wm.windows.get(windowId);
  let folder=origin,render=()=>{};
  const w=wm.open({id:windowId,title:appEntry.name,processId:'explorer',processName:'explorer.exe',width:Math.min(700,wm.stage.clientWidth-20),height:Math.min(480,wm.stage.clientHeight-24),minWidth:380,minHeight:260,className:'xp-dialog document-explorer computer-explorer',icon:appEntry.icon,resizable:true,maximize:true});
  const list=el('div',{class:'document-files computer-files','aria-label':network?'Network files and folders':'Files and drives'}),address=el('span'),addressIcon=shellIconImage(appEntry.icon),status=el('div',{class:'document-status',role:'status'});
  const selection=createExplorerSelection(list);
  const navigation=createExplorerNavigation({initialFolder:origin,getFolder:describe,onNavigate:path=>{folder=path;render();wm.changed();}});
  const visit=path=>{if([home,networkHome].includes(path))return navigation.visit(path);try{if(fs().stat(path)?.kind!=='directory')return error('The specified folder does not exist.');navigation.visit(storedSharePath(path));}
   catch(e){if(e.code==='NO_DISK')noDisk(()=>visit(path));else error(e.message);}};
  const item=(name,icon,detail,open,key,shortcut=false)=>explorerFileItem(name,shellIcon(icon,shortcut),detail,open,key);
  render=()=>{
   if(!describe(folder)){folder=origin;navigation.reset(origin);return;}
   const focus=w.node.contains(document.activeElement)?document.activeElement.dataset.file:null;
   const current=describe(folder);wm.setTitle(windowId,current.name);address.textContent=folder===home?'My Computer':folder===networkHome?'My Network Places':displayedSharePath(folder);
   addressIcon.src=folder===home?entry.icon:folder===networkHome?networkEntry.icon:folder==='C:\\'?icons+'local-disk.png':folder==='D:\\'?icons+'cd-r.png':fileIcon(current);
   navigation.reconcile();
   list.classList.toggle('computer-drives',folder===home||folder===networkHome);
   if(folder===home){
    list.replaceChildren(item('Local Disk (C:)',icons+'local-disk.png','Local Disk',()=>visit('C:\\'),'C:\\'),
     item('CD-RW Drive (D:)',icons+(fs().opticalInserted?'cd-r.png':'optical-drive.png'),fs().opticalInserted?'Backup':'CD-RW Drive',()=>visit('D:\\'),'D:\\'));
    status.textContent='2 objects';
   }else if(folder===networkHome){
    const shares=fs().networkShares.filter(share=>{
     if(share.kind!=='disk')return false;
     try{return fs().stat(share.folder||share.path)?.kind==='directory';}catch{return false;}
    });
    list.replaceChildren(...shares.map(share=>item(share.name+' on '+share.host,icons+'network-folder.png',share.path,()=>visit(share.folder||share.path),share.path)));
    status.textContent=shares.length+' shared folders';
   }else{
    const files=fs().list(folder);
    list.replaceChildren(...files.map(file=>item(file.name,fileIcon(file),file.kind==='directory'?'File Folder':file.shortcutTarget?'Shortcut':isDesktopVideo(file)?'Video clip':pictureType(file)||Math.max(1,Math.ceil((file.size||0)/1024))+' KB',()=>file.kind==='directory'?visit(file.path):openFile(file.path),file.path,!!file.shortcutTarget)));
    status.textContent=files.length+' objects'+(rootPath(folder)==='D:\\'?' · Backup — Read-only':'');
   }
   selection.reconcile(folder,focus);
  };
  // The shell follows filesystem events; only projects expose CD tray controls.
  list.addEventListener('contextmenu',event=>event.preventDefault());
  w.content.append(navigation.node,explorerAddressBar(addressIcon,address),el('div',{class:'document-explorer-body'},list),status);
  w.node.addEventListener('keydown',explorerWindowKeydown(()=>launch({path:folder}),navigation.keydown));
  w.sessionCapture=()=>({history:navigation.snapshot()});w.sessionRestore=saved=>navigation.restore(saved.history);
  let machineName=DESKTOP_ACCOUNT.machineName;
  const accountSubscription=subscribeDesktopSettings(settings=>{
   if(settings.machineName===machineName)return;
   machineName=settings.machineName;
   if(isNetwork(folder))render();
  });
  w.disposers=[fs().subscribe(render),accountSubscription,navigation.dispose,selection.dispose];
  render();if(!restoring)focusSimulatedControl(list,wm.stage);
  if(path!==origin)visit(path);return w;
 };
 const autoplay=()=>{
  if(!fs().opticalInserted||!explorerRunning())return;
  const w=wm.open({id:autoplayId,processId:'explorer',title:'Backup (D:)',width:350,height:350,className:'xp-dialog computer-autoplay',icon:icons+'cd-r.png',minimize:false,taskbar:false});
  let selected='open';
  const actions=el('div',{class:'autoplay-actions',role:'listbox','aria-label':'Choose an action'});
  const choose=value=>{selected=value;for(const row of actions.children){const active=row.dataset.action===value;row.classList.toggle('selected',active);row.setAttribute('aria-selected',String(active));}};
  const commit=()=>{wm.close(autoplayId);if(selected==='open')launch({path:'D:\\'});};
  const option=(value,icon,title,subtitle='')=>el('button',{class:'autoplay-option','data-action':value,role:'option','aria-selected':String(value===selected),onclick:()=>choose(value),ondblclick:commit},
   typeof icon==='string'?el('img',{src:icon,alt:'',draggable:false}):icon,el('span',{},el('span',{text:title}),subtitle?el('small',{text:subtitle}):null));
  actions.append(option('open',icons+'folder.png','Open folder to view files','using Windows Explorer'),option('none',el('span',{class:'autoplay-no-action','aria-hidden':'true'}),'Take no action'));
  actions.addEventListener('keydown',event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();choose(selected==='open'?'none':'open');actions.querySelector('[data-action="'+selected+'"]').focus();}});
  const ok=el('button',{class:'xp-button',text:'OK',onclick:commit}),cancel=el('button',{class:'xp-button',text:'Cancel',onclick:()=>wm.close(autoplayId)});
  w.content.append(el('p',{text:'Windows can perform the same action each time you insert a disk or connect a device with this kind of file:'}),
   el('div',{class:'autoplay-kind'},el('img',{src:icons+'folder.png',alt:''}),el('span',{text:'Mixed content'})),el('p',{text:'What do you want Windows to do?'}),actions,
   el('label',{class:'autoplay-always'},el('input',{type:'checkbox',disabled:true}),'Always do the selected action.'),el('div',{class:'autoplay-buttons'},ok,cancel));
  w.node.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();wm.close(autoplayId);}else if(event.key==='Enter'){event.preventDefault();commit();}});
  choose('open');focusSimulatedControl(ok,wm.stage);
  w.sessionCapture=()=>({selected});w.sessionRestore=saved=>choose(saved.selected==='none'?'none':'open');
  return w;
 };
 const setTrayOpen=open=>{
  const changed=fs().setOpticalInserted(!open);
  if(open)wm.close(autoplayId);else if(changed){wm.close(noDiskId);autoplay();}
  wm.changed();return changed;
 };
 const networkPlaces={entry:networkEntry,launch:()=>launch({path:networkHome})};
 return {entry,networkPlaces,launch,openFile,setTrayOpen,showNoDisk:noDisk,
  restoreWindow(saved){if(computerIds.matches(saved.id)||networkIds.matches(saved.id))launch({path:saved.id.startsWith(networkId)?networkHome:home,windowId:saved.id,restoring:true});else if(saved.id===noDiskId&&!fs().opticalInserted)noDisk(()=>launch({path:'D:\\'}));else if(saved.id===autoplayId)autoplay();else if(saved.recipe?.type==='computer-file'&&typeof saved.recipe.path==='string')openFile(saved.recipe.path);}};
}
