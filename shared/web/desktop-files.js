import {normalizePath,parentPath,DESKTOP_PATH} from './filesystem/model.js';

const key=path=>normalizePath(path).toLowerCase();
const under=(path,folder)=>key(path)===key(folder)||key(path).startsWith(key(folder)+'\\');

// Friendly program names remain available to Start and task menus. Desktop
// program icons show their declared filename, including shortcut targets.
export function desktopFileLabel(program){
 return !program.directory&&/\.[a-z0-9]{1,16}$/i.test(program.file||'')?program.file:program.name;
}

// Desktop selection uses stable icon IDs, but all filesystem actions resolve to
// canonical paths. Identical basenames in other directories are independent.
export function desktopFilePath(fileSystem,program){
 if(!program)return null;
 const entry=[...fileSystem.entries.values()].find(entry=>entry.programId===program.id&&entry.serverRole!=='installed');
 if(entry)return entry.path;
 if(program.id.startsWith('generated-server-'))return null;
 const path=program.desktopPath||DESKTOP_PATH+'\\'+(program.file?.toLowerCase().endsWith('.exe')?program.file:program.name);
 return fileSystem.stat(path)?.path||null;
}

export function generatedDesktopFiles(fileSystem){
 return fileSystem.list(DESKTOP_PATH).filter(entry=>entry.userGenerated===true);
}

export function desktopDeletionPlan(fileSystem,paths,servers){
 const unique=new Map();
 for(const path of paths){const canonical=fileSystem.resolvePath(path),entry=fileSystem.stat(canonical);if(!entry)throw Error('The file or folder no longer exists.');unique.set(key(entry.path),entry);}
 const entries=[...unique.values()].filter(entry=>![...unique.values()].some(other=>other!==entry&&other.kind==='directory'&&under(entry.path,other.path)));
 if(!entries.length)return [];
 for(const entry of entries){
  if(entry.userGenerated!==true||parentPath(entry.path)===null)throw Error('The original files supplied with this desktop cannot be deleted.');
  const children=[...fileSystem.entries.values()].filter(file=>under(file.path,entry.path));
  if(children.some(file=>file.userGenerated!==true))throw Error('This folder contains original simulation files and cannot be deleted.');
  const running=children.find(file=>servers?.isRunningFile?servers.isRunningFile(file.path):file.programId&&servers?.model.records.get(file.programId)?.running);
  if(running)throw Error('Cannot delete '+running.name+': Access is denied.\n\nMake sure the disk is not full or write-protected\nand that the file is not currently in use.');
 }
 return entries;
}

export function deleteDesktopFiles(fileSystem,paths,servers){
 const entries=desktopDeletionPlan(fileSystem,paths,servers);
 for(const entry of entries){
  const generated=[...fileSystem.entries.values()].filter(file=>under(file.path,entry.path)&&servers?.model.records.has(file.programId));
  fileSystem.remove(entry.path);for(const file of generated)if(servers.removeFile)servers.removeFile(file.path);else servers.remove(file.programId);
 }
 return entries;
}
