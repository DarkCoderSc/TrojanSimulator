import {showMessageBox} from './message-box.js';
import {desktopFilePath} from './desktop-files.js';
import {desktopHostControl} from './desktop-menu.js';
const FORMAT='shared-bonus-format',key=value=>String(value||'').toLowerCase();
const shellIcons=new Set(['shared-documents','shared-my-computer','shared-network-places','shared-task-manager','shared-bonus']);

// One recoverable transaction per desktop. Only its original snapshot enters
// normal storage; destructive preview state never becomes a saved filesystem.
export function createFormatSession({host,icons,taskbar,wm,fileSystem,processes,programs,store,capture,suspend,restore,cancelLaunches=()=>{},onChange=()=>{}}){
 let backup=null,overlay=null,restoring=false,paths=new Map(),runtimes=new Map(),bonusPaths=new Map(),removed=new Set();
 const error=message=>showMessageBox(wm,{id:'format-recovery-error',title:'Format 1.0',message,kind:'error'});
 const missing=program=>!!(backup&&(removed.has(program.id)||program.shortcutTarget&&!fileSystem.stat(program.shortcutTarget)));
 const runtimePath=group=>group.path||runtimes.get(group.id)||runtimes.get(group.id.replace(/^window:/,''))||(group.windows||[]).map(id=>runtimes.get(id)).find(Boolean)||bonusPaths.get(key(group.name));
 const closeApplications=()=>{cancelLaunches();for(const w of [...wm.windows.values()])if(w.processId!==FORMAT)wm.close(w.id);};
 const clearPresentation=()=>{taskbar.hidden=false;host.classList.remove('format-wallpaper-gone');for(const node of icons.children)node.hidden=false;};
 return {host,get active(){return !!backup;},get recoverySnapshot(){return backup;},missing,
  begin(){
   if(backup||restoring)return false;
   if(!store.writable){error('Reload this tab before starting Format 1.0. Another tab has changed the saved desktop.');return false;}
   let saved;try{saved=structuredClone(capture());if(!store.write(saved))return false;}catch{error('There is not enough room to preserve a recovery snapshot. Close some windows, then try again.');return false;}
   paths=new Map(programs().map(p=>[p.id,desktopFilePath(fileSystem,p)]));
   runtimes=new Map(programs().filter(p=>!p.directory).map(p=>[p.id,p.shortcutTarget||paths.get(p.id)]));
   bonusPaths=new Map([...fileSystem.entries.values()].filter(e=>e.source==='bonus').map(e=>[key(e.name),e.path]));
   removed=new Set();backup=saved;
   try{overlay=fileSystem.beginFormatPreview();suspend();return true;}
   catch{overlay?.restore();overlay=null;backup=null;clearPresentation();error('The recovery snapshot was saved, but Format could not start. Reload to restore the desktop.');return false;}
  },
  entries:()=>[...fileSystem.entries.values()].map(entry=>({...entry})),
  iconIds:()=>programs().filter(p=>shellIcons.has(p.id)).map(p=>({id:p.id,name:p.name})),
  hideIcon:id=>!!backup&&removed.has(id),
  erase(entry){
   if(!backup||restoring)return;
   const path=key(entry.path);
   if(entry.kind==='file'){
    if([...runtimes.values()].some(runtime=>key(runtime)===path))cancelLaunches();
    // Resolve the runtime's original path. Copies with the same basename,
    // installers, and installed System32 images are separate files. A process
    // group may have its own ID, so its registered application window also
    // identifies the runtime without relying on the executable's basename.
    for(const group of processes.groups().values())if(group.id!==FORMAT&&key(runtimePath(group))===path){
     group.stop?.();for(const id of group.windows)wm.close(id);
    }
    for(const w of [...wm.windows.values()])if(w.processId!==FORMAT&&w.sessionRecipe?.path&&key(w.sessionRecipe.path)===path)wm.close(w.id);
    for(const p of programs())if(!shellIcons.has(p.id)&&(key(paths.get(p.id))===path||key(p.shortcutTarget)===path))removed.add(p.id);
   }
   overlay.remove(entry.path);onChange();
  },
  eraseFolders(entries){if(backup&&!restoring){
   const deleted=new Set(entries.map(entry=>key(entry.path)));
   for(const p of programs())if(!shellIcons.has(p.id)&&deleted.has(key(paths.get(p.id))))removed.add(p.id);
   overlay.removeMany(entries.map(entry=>entry.path));onChange();
  }},
  eraseIcon(id){removed.add(id);for(const node of icons.children)if(node.dataset.program===id)node.hidden=true;},
  closeApplications,
  removeTaskbar(){taskbar.hidden=true;const menu=document.querySelector('.desktop-menu');if(menu&&!desktopHostControl(menu,host.closest('.desktop-shell')))menu.dismiss();},
  removeWallpaper(){host.classList.add('format-wallpaper-gone');},
  async rollback(){
   if(!backup||restoring)return;restoring=true;const saved=backup;
   try{removed.clear();overlay?.restore();overlay=null;clearPresentation();onChange();await restore(saved);backup=null;onChange();return true;}
   catch(reason){console.error('Format recovery could not finish:',reason);if(store.write(saved))location.reload();else error('The recovery snapshot is still available in this tab. Try Stop Infection again.');}
   finally{restoring=false;}
  },
  dispose(){overlay?.restore();overlay=null;backup=null;clearPresentation();}
 };
}
