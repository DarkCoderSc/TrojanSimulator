import {XP_DIRECTORIES} from './xp-directories.js';
import {XP_FILES,XP_FOLDERS} from './xp-files.js';
import {fileIcon} from '../windows-xp/file-icons.js';
import {NETWORK_FILES,NETWORK_SHARES,storedSharePath,displayedSharePath} from './network-shares.js';
import {bitmapBytes,bitmapSize} from './bitmap.js';

// Renaming this existing XP account keeps its installed profile directory.
export const PROFILE_PATH='C:\\Documents and Settings\\Administrator';
export const DESKTOP_PATH=PROFILE_PATH+'\\Desktop';
export const DOCUMENTS_PATH=PROFILE_PATH+'\\My Documents';
export const OPTICAL_PATH='D:\\';
function normalizeStoredPath(path){
 const input=String(path).replaceAll('/','\\');let root,rest;
 if(input.startsWith('\\\\')){
  const match=/^\\\\([^\\]+)\\([^\\]+)(?:\\(.*))?$/.exec(input);
  if(!match||[match[1],match[2]].some(part=>part==='.'||part==='..'||/[<>:"|?*\x00-\x1f]/.test(part)))throw new Error('Enter a valid simulated network share path.');
  root=storedSharePath('\\\\'+match[1]+'\\'+match[2]);rest=match[3]||'';
  if(root.toLowerCase()==='\\\\trojan-pc\\shareddocs')rest=rest.replace(/^Archive(?=\\|$)/i,'History');
 }else{
  const match=/^([a-z]):(.*)$/i.exec(input);if(!match)throw new Error('Only simulated drive and network paths are available.');
  root=match[1].toUpperCase()+':\\';rest=match[2];
 }
 const clean=[];
 for(const part of rest.split('\\')){if(!part||part==='.')continue;if(part==='..'){clean.pop();continue;}
  if(/[<>:"|?*\x00-\x1f]/.test(part))throw new Error('Invalid simulated path.');clean.push(part);}
 return root+(clean.length?(root.endsWith('\\')?'':'\\')+clean.join('\\'):'');
}
export const normalizePath=path=>displayedSharePath(normalizeStoredPath(path));
export const rootPath=path=>{path=normalizePath(path);return path.startsWith('\\\\')?path.split('\\').slice(0,4).join('\\'):path.slice(0,3);};
export function resolveCommandPath(path,cwd=PROFILE_PATH){
 path=path.trim().replace(/^"|"$/g,'');
 if(!path)return cwd;
 if(/^[a-z]:$/i.test(path))return cwd.slice(0,2).toLowerCase()===path.toLowerCase()?cwd:path+'\\';
 if(/^[a-z]:/i.test(path))return normalizePath(path.slice(0,2)+'\\'+path.slice(2));
 if(path.startsWith('\\\\'))return normalizePath(path);
 return normalizePath((path.startsWith('\\')||path.startsWith('/')?rootPath(cwd):cwd)+'\\'+path);
}
const key=path=>normalizeStoredPath(path).toLowerCase();
export const parentPath=path=>{path=normalizePath(path);const root=rootPath(path);if(path===root)return null;const index=path.lastIndexOf('\\');return index<root.length?root:path.slice(0,index);};
const record=entry=>{const path=normalizeStoredPath(entry.path);return {...entry,path,name:path==='C:\\'?'Local Disk (C:)':path.slice(path.lastIndexOf('\\')+1)||path.slice(0,2),parent:storedSharePath(parentPath(path))};};
const beneath=(path,folder)=>key(path)===key(folder)||key(path).startsWith(key(folder)+'\\');
const validName=name=>typeof name==='string'&&name.length>0&&name.length<=255&&!/[\\/<>:"|?*\x00-\x1f]/.test(name)&&!/[. ]$/.test(name)&&!/^\s*$/.test(name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
export {validName as validFileName};
const localAsset=value=>typeof value==='string'&&value.length<=512&&/^\/(?:shared|projects)\//.test(value)&&!value.includes('..')&&!/[\x00-\x1f\\]/.test(value)?value:undefined;
const identity=entry=>entry.sessionId||entry.documentId||entry.programId||null;
const MAX_CHANGES=1024;
const MAX_BACKUP_ENTRIES=512;
const MAX_FILE_BYTES=65536;
// This identity is minted only when the standalone Notepad creates a file.
// Copies receive their own ordinary file IDs. Renames keep the original ID.
const notepadId=id=>typeof id==='string'&&/^notepad-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const desktopNotePath=path=>parentPath(path)?.toLowerCase()===DESKTOP_PATH.toLowerCase()&&/\.txt$/i.test(path);
export const isNotepadTextFile=entry=>notepadId(entry?.sessionId)&&entry.kind==='file'&&/\.txt$/i.test(entry.name)&&
 typeof entry.content==='string'&&!entry.content.includes('\0')&&!entry.byteString&&!entry.readOnly&&!entry.locked&&!entry.immutable&&
 !entry.executable&&!entry.programId&&!entry.documentId&&!entry.shortcutTarget&&!entry.image&&!entry.bitmap&&!entry.recordingId&&!entry.sourceUrl;
// Win32 ANSI text is exposed to editors as Unicode, while byte readers see
// the original single-byte code page (including punctuation in 80h–9Fh).
const ansiDecoder=new TextDecoder('windows-1252');
const ansiAlphabet=ansiDecoder.decode(Uint8Array.from({length:256},(_,byte)=>byte));
const ansiBytes=new Map(Array.from(ansiAlphabet,(char,byte)=>[char,byte]));
const encodeAnsi=value=>Uint8Array.from(value,char=>ansiBytes.get(char)??0x3f);
function ansiFields(bytes){return {content:ansiDecoder.decode(bytes),encoding:'windows-1252',size:bytes.length};}
const fileLimit=()=>Object.assign(Error('The file exceeds the virtual 64 KiB file limit.'),{code:'DISK_FULL'});
// Store only the dimensions of the simulated camera's deterministic test card.
function bitmapFields(format){
 const size=bitmapSize(format);
 if(!size)return null;
 const {width,height,bits}=format;
 return {bitmap:{width,height,bits},size};
}
const validByteString=entry=>entry.byteString===true&&typeof entry.content==='string'&&
 entry.content.length<=MAX_FILE_BYTES&&!/[^\u0000-\u00ff]/.test(entry.content);
const fileNames=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
const directoryOrder=(a,b)=>(a.kind==='directory'?0:1)-(b.kind==='directory'?0:1)||fileNames.compare(a.name,b.name);
const opticalError=(code,message)=>Object.assign(new Error(message),{code,drive:OPTICAL_PATH});
const noDisk=()=>opticalError('NO_DISK','There is no disk in the drive. Please insert a disk into drive D:.');
const writeProtected=()=>opticalError('WRITE_PROTECTED','The disk is write-protected. Remove the write-protection or use another disk.');
const immutableError=()=>Object.assign(new Error('Access is denied. These files are part of the simulation and cannot be changed.'),{code:'IMMUTABLE'});
// A bundled application may explicitly allow user configuration files beside
// its immutable binaries. This never grants writes to the directory itself,
// its ancestors, or nested package directories.
const intersectsImmutable=(path,protectedEntries)=>protectedEntries.some(entry=>{
 if(beneath(entry.path,path))return true;
 if(!beneath(path,entry.path))return false;
 return !(entry.kind==='directory'&&key(parentPath(path)||'')===key(entry.path)&&
  entry.userFileExtensions?.some(extension=>path.toLowerCase().endsWith(extension)));
});
const discRoot=()=>record({path:OPTICAL_PATH,kind:'directory',source:'optical',readOnly:true,volumeLabel:'Backup'});
// The disc stores detached, bounded display metadata: never executable identities
// or a live alias to My Documents. Only already bundled image URLs are retained.
const backupEntry=(entry,path)=>{
 const copy={path,kind:entry.kind,source:'optical',readOnly:true,size:Number.isFinite(entry.size)?Math.max(0,Math.min(1e12,entry.size)):0,locked:entry.locked===true};
 if(typeof entry.content==='string')copy.content=entry.content.slice(0,65536);
 if(entry.encoding==='windows-1252')copy.encoding=entry.encoding;
 if(validByteString(entry))copy.byteString=true;
 if(entry.kind==='file'&&entry.bitmap)Object.assign(copy,bitmapFields(entry.bitmap));
 for(const field of ['image','icon','sourceUrl'])if(localAsset(entry[field]))copy[field]=entry[field];
 const modified=entry.modified instanceof Date?entry.modified.toISOString():entry.modified;
 if(typeof modified==='string'&&Number.isFinite(Date.parse(modified)))copy.modified=modified;
 return record(copy);
};

// A search can hold a read-only view of one revision while yielding to the UI.
class DirectoryReader{
 #childrenByParent=null;
 #entries;
 get entries(){return this.#entries;}
 set entries(entries){this.#entries=entries;this.#childrenByParent=null;}
 directorySnapshot(){
  const view=new DirectoryReader();
  view.entries=this.entries;
  view.mounts=new Map(this.mounts);
  view.discInserted=this.discInserted;
  view.#childrenByParent=this.#childrenByParent;
  return view;
 }
 resolvePath(path){
  path=normalizeStoredPath(path);const root=rootPath(path);
  if(root===OPTICAL_PATH){if(!this.discInserted)throw noDisk();return path;}
  if(root.startsWith('\\\\')||root==='C:\\')return path;
  const share=this.mounts.get(root.slice(0,2));if(!share)throw Error('The specified drive is not mapped.');
  return share+(path.length>3?'\\'+path.slice(3):'');
 }
 displayEntry(entry,path){
  if(!entry)return null;const normalized=normalizePath(path),root=rootPath(normalized);
  if(!root.startsWith('\\\\')&&root!=='C:\\'&&root!==OPTICAL_PATH){
   const mapped=this.mounts.get(root.slice(0,2)),relative=entry.path.slice(mapped.length).replace(/^\\/,'');
   return record({...entry,path:root+relative});
  }
  if(root.startsWith('\\\\')){
   return {...entry,path:displayedSharePath(entry.path),parent:displayedSharePath(entry.parent)};
  }
  return entry;
 }
 stat(path){return this.displayEntry(this.entries.get(key(this.resolvePath(path)))||null,path);}
 drives(){return [{path:'C:\\',label:'C:\\ (fixed)',kind:'fixed'},
  {path:OPTICAL_PATH,label:'D:\\ (CD-ROM)',kind:'optical',name:'CD-RW Drive (D:)',volumeLabel:this.discInserted?'Backup':'',inserted:this.discInserted},
  ...this.mappings().map(m=>({path:m.drive+'\\',label:m.drive+'\\ (network)',kind:'network',share:m.path}))];}
 mappings(){return [...this.mounts].sort(([a],[b])=>a.localeCompare(b)).map(([drive,path])=>({drive,path:displayedSharePath(path)}));}
 list(path='C:\\'){
  const resolved=this.resolvePath(path),folderKey=resolved.toLowerCase();
  if(this.entries.get(folderKey)?.kind!=='directory')return [];
  // Records already have normalized paths. Build the child lists once per
  // filesystem revision so walking a tree visits each directory only once.
  if(!this.#childrenByParent){
   this.#childrenByParent=new Map();
   for(const entry of this.entries.values()){
    if(!entry.parent)continue;
    const parent=entry.parent.toLowerCase();
    let children=this.#childrenByParent.get(parent);
    if(!children)this.#childrenByParent.set(parent,children=[]);
    children.push(entry);
   }
   for(const children of this.#childrenByParent.values())children.sort(directoryOrder);
  }
  const children=this.#childrenByParent.get(folderKey)||[];
  return /^[CD]:/i.test(path)?children.slice():children.map(entry=>this.displayEntry(entry,path));
 }
}

// Directory evidence plus replaceable session overlays, never real files or bytes
// from executable programs. All project file managers share this one model.
export class VirtualFileSystem extends DirectoryReader{
 #formatOverlay=null;
 beginFormatPreview(){
  if(this.#formatOverlay)throw Error('A disk operation is already running.');
  const removed=new Set();this.#formatOverlay=removed;let active=true;
  const removeMany=paths=>{
   if(!active)return false;let changed=false;
   for(let path of paths){path=normalizePath(path);if(!path.startsWith('C:\\')||path==='C:\\')continue;removed.add(key(path));changed=true;}
   if(changed)this.rebuild();return changed;
  };
  return {remove:path=>removeMany([path]),removeMany,restore:()=>{if(!active)return;active=false;this.#formatOverlay=null;this.rebuild();}};
 }
 constructor(directories=XP_DIRECTORIES,files=XP_FILES){
  super();
  this.networkShares=NETWORK_SHARES;
  this.base=new Map(directories.map(path=>[key(path),record({path,kind:'directory',source:'filetree'})]));
  for(const entry of [...XP_FOLDERS,...files,...NETWORK_FILES])this.base.set(key(entry.path),record(entry));
  this.mounts=new Map();this.layers=new Map();this.listeners=new Set();this.entries=new Map(this.base);this.changes=[];
  this.discInserted=true;this.discInitialized=false;this.disc=new Map([[key(OPTICAL_PATH),discRoot()]]);this.entries.set(key(OPTICAL_PATH),discRoot());
 }
 get opticalInserted(){return this.discInserted;}
 setOpticalInserted(inserted){
  inserted=inserted===true;if(inserted===this.discInserted)return false;
  this.discInserted=inserted;this.rebuild();return true;
 }
 createOpticalBackup(){
  if(this.discInitialized)return false;
  this.disc=new Map([[key(OPTICAL_PATH),discRoot()]]);
  const documents=[...this.entries.values()].filter(entry=>beneath(entry.path,DOCUMENTS_PATH)&&key(entry.path)!==key(DOCUMENTS_PATH))
   .sort((a,b)=>a.path.length-b.path.length);
  for(const entry of documents.slice(0,MAX_BACKUP_ENTRIES)){
   const path=OPTICAL_PATH+entry.path.slice(DOCUMENTS_PATH.length+1),copy=backupEntry(entry,path);
   this.disc.set(key(path),copy);
  }
  this.discInitialized=true;this.rebuild();return true;
 }
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 setNetworkShares(shares){
  this.networkShares=shares;
  for(const [drive,id] of this.mounts){
   if(!shares.some(share=>share.id===id&&share.kind==='disk'))this.mounts.delete(drive);
  }
  for(const fn of this.listeners)fn();
 }
 replaceLayer(name,entries){
  this.layers.set(name,entries.map(record));this.rebuild();
 }
 immutableEntries(){
  const protectedByPath=new Map();
  for(const entry of [...this.base.values(),...[...this.layers.values()].flat()])if(entry.immutable===true&&entry.userGenerated!==true)
   protectedByPath.set(key(entry.path),{...protectedByPath.get(key(entry.path)),...entry});
  return [...protectedByPath.values()];
 }
 rebuild(){
  this.entries=new Map(this.base);
  const protectedPaths=this.immutableEntries();
  for(const layer of this.layers.values())for(const entry of layer){
   // Restored generated-server records arrive as a layer rather than a file
   // edit. They cannot replace a bundled file or add children to its package.
   if(entry.userGenerated===true&&intersectsImmutable(entry.path,protectedPaths))continue;
   for(let p=entry.parent;p;p=parentPath(p))if(!this.entries.has(key(p)))this.entries.set(key(p),record({path:p,kind:'directory',source:'session'}));
   const previous=this.entries.get(key(entry.path));this.entries.set(key(entry.path),entry.kind==='directory'&&previous?.kind==='directory'?{...previous,...entry}:entry);
  }
  // Reapply session edits after every source refresh. In particular, a server
  // refresh or a saved capture arriving must not resurrect a deleted file.
  const original=new Map(this.entries),notepadGenerations=new Set();
  for(const change of this.changes){
   const source=change.id?[...this.entries.values()].find(entry=>identity(entry)===change.id):this.entries.get(key(change.path));
   // Older saves can predate a newly bundled package. Never replay a saved
   // edit over it, inside it, or over an ancestor that would remove its tree.
   if([change.path,source?.path,change.to].filter(Boolean).some(path=>intersectsImmutable(path,protectedPaths)))continue;
   if(change.type==='put'&&change.entry?.kind==='directory'&&this.entries.get(key(parentPath(change.path)))?.immutable)continue;
   if(change.type==='remove'){
    // An identity-bound deletion belongs to that file generation, not to a
    // newly generated file that happens to reuse the same Windows path.
    if(change.id&&!source)continue;
    // Map keys already contain the normalized, case-insensitive paths. A
    // long edit history should not reparse the whole XP tree for each edit.
    const root=key(source?.path||change.path),prefix=root+'\\';
    for(const candidate of this.entries.keys())if(candidate===root||candidate.startsWith(prefix))this.entries.delete(candidate);
   }else if(change.type==='rename'){
    if(!source)continue;
    const root=key(source.path),prefix=root+'\\',moved=[];
    for(const [candidate,entry] of this.entries)if(candidate===root||candidate.startsWith(prefix)){
     moved.push(entry);
     this.entries.delete(candidate);
    }
    for(const entry of moved){const next=record({...entry,originPath:entry.originPath||entry.path,path:change.to+entry.path.slice(source.path.length)});this.entries.set(key(next.path),next);}
   }else if(change.type==='put'){
    // Editing a library document changes its text, not its identity or current
    // location/lock state. Follow the live record after document renames and
    // WannaCry transitions instead of replaying a stale unlocked pathname.
    if(change.entry.documentId&&change.entry.kind==='file'){
     const document=[...this.entries.values()].find(entry=>entry.documentId===change.entry.documentId&&entry.kind==='file');
     if(!document)continue;
     if(intersectsImmutable(document.path,protectedPaths))continue;
     const entry=record({...document,content:change.entry.content,byteString:change.entry.byteString,encoding:change.entry.encoding,bitmap:change.entry.bitmap,size:change.entry.size,modified:change.entry.modified});
     this.entries.set(key(entry.path),entry);continue;
    }
    if(this.entries.get(key(parentPath(change.path)))?.kind!=='directory')continue;
    const current=this.entries.get(key(change.path));
    // A restored note may create its original desktop entry or update that
    // same file generation. It cannot confer ownership on an existing file.
    if(notepadId(change.entry.sessionId)){
     const generation=change.entry.sessionId;
     if(current?current.sessionId!==generation:!desktopNotePath(change.path)||notepadGenerations.has(generation))continue;
     notepadGenerations.add(generation);
    }
    // Saving a newly generated server over an old user-created file replaces
    // that generation. Historical copied-file payloads must not cover it again.
    if(current?.programId?.startsWith('generated-server-')&&change.entry.programId!==current.programId)continue;
    const sourceEntry=change.originId?[...original.values()].find(entry=>identity(entry)===change.originId):original.get(key(change.origin||change.path));
    const entry=record({...change.entry,path:change.path,
     ...(change.imageFromOrigin&&sourceEntry?.image?{image:sourceEntry.image}:{}),
     ...(change.contentFromOrigin&&typeof sourceEntry?.content==='string'?{content:sourceEntry.content}:{})});
    this.entries.set(key(entry.path),entry);
   }
  }
  // Overlay the immutable disc last, so C: edits cannot bind to its file IDs.
  if(this.discInserted)for(const [path,entry]of this.disc)this.entries.set(path,{...entry});
  // A trusted, transient Format transaction changes the active disk view.
  // Its removals are never serializable and never weaken ordinary mutations.
  if(this.#formatOverlay)for(const path of this.entries.keys()){
   if(!path.startsWith('c:\\'))continue;
   // The overlay also stores canonical map keys and cannot contain a root.
   for(let p=path;p.length>3;p=p.slice(0,p.lastIndexOf('\\')))if(this.#formatOverlay.has(p)){
    this.entries.delete(path);break;
   }
  }
  for(const fn of this.listeners)fn();
 }
 mapDrive(letter,path){
  const drive=String(letter).toUpperCase().replace(/\\$/,'');
  if(!/^[D-Z]:$/.test(drive))throw Error('Choose an available drive from D: to Z:.');
  if(drive==='D:'||this.mounts.has(drive))throw Error('That drive letter is already in use.');
  path=normalizePath(path);const share=this.networkShares.find(s=>!s.folder&&s.kind==='disk'&&key(s.path)===key(path));
  if(!share)throw Error('The specified network share is unavailable.');
  this.mounts.set(drive,share.id);for(const fn of this.listeners)fn();return {drive,path:share.path};
 }
 unmapDrive(letter){const drive=String(letter).toUpperCase().replace(/\\$/,'');if(!this.mounts.delete(drive))throw Error('The selected drive is not mapped.');for(const fn of this.listeners)fn();return true;}
 readText(path){const entry=this.stat(path);return entry&&!entry.locked&&typeof entry.content==='string'?entry.content:null;}
 readBytes(path){
  const entry=this.stat(path);
  if(entry?.kind!=='file'||entry.locked||entry.executable)throw Error('The selected file cannot be read.');
  if(entry.bitmap){
   if(bitmapSize(entry.bitmap)>MAX_FILE_BYTES)throw Error('The file exceeds the 64 KiB transfer limit.');
   return bitmapBytes(entry.bitmap);
  }
  if(typeof entry.content!=='string')throw Error('The selected file cannot be read.');
  if(entry.content.length>MAX_FILE_BYTES)throw Error('The file exceeds the 64 KiB transfer limit.');
  const bytes=entry.byteString?Uint8Array.from(entry.content,ch=>ch.charCodeAt(0)):entry.encoding==='windows-1252'?encodeAnsi(entry.content):new TextEncoder().encode(entry.content);
  if(bytes.length>MAX_FILE_BYTES)throw Error('The file exceeds the 64 KiB transfer limit.');
  return bytes;
 }
 assertMutable(path){
  // Format can hide protected entries from the live view, but cannot grant
  // write permission to their original paths or parents.
  if(intersectsImmutable(path,this.immutableEntries()))throw immutableError();
 }
 assertNotInUse(path){
  if(this.isFileInUse&&[...this.entries.values()].some(entry=>beneath(entry.path,path)&&this.isFileInUse(entry.path)))
   throw Object.assign(Error('The file is being used by another person or program. Close any programs that might be using the file and try again.'),{code:'FILE_IN_USE'});
 }
 destination(path){
  path=this.resolvePath(path);if(rootPath(path)===OPTICAL_PATH)throw writeProtected();if(parentPath(path)===null)throw Error('The drive root cannot be changed.');
  this.assertMutable(path);
  if(!validName(path.slice(path.lastIndexOf('\\')+1)))throw Error('The file or folder name is not valid.');
  if(this.stat(parentPath(path))?.kind!=='directory')throw Error('The destination folder does not exist.');
  return path;
 }
 commit(change){if(rootPath(change.path)===OPTICAL_PATH){this.resolvePath(change.path);throw writeProtected();}if(this.changes.length>=MAX_CHANGES)throw Object.assign(Error('This session has too many file changes. Reset the desktop to start again.'),{code:'DISK_FULL'});
  change={...change,path:storedSharePath(change.path)};
  if(change.to)change.to=storedSharePath(change.to);
  if(change.origin)change.origin=storedSharePath(change.origin);
  if(change.entry?.originPath)change.entry={...change.entry,originPath:storedSharePath(change.entry.originPath)};
  this.assertMutable(change.path);if(change.to)this.assertMutable(change.to);
  this.assertNotInUse(change.path);if(change.to)this.assertNotInUse(change.to);
  if(change.type==='put'&&change.entry?.kind==='directory'&&this.stat(parentPath(change.path))?.immutable)throw immutableError();
  if(change.type==='put'&&change.entry&&change.entry.userGenerated===undefined)change={...change,entry:{...change.entry,userGenerated:this.stat(change.path)?.userGenerated===true||!this.stat(change.path)}};
  this.changes.push(change);this.rebuild();return this.stat(change.to||change.path);}
 createFolder(path){const requested=path;path=this.destination(path);if(this.stat(path))throw Error('A file or folder with that name already exists.');this.commit({type:'put',path,entry:{kind:'directory',source:'session',sessionId:'session-file-'+this.changes.length,modified:new Date().toISOString()}});return this.stat(requested);}
 remove(path){
  const entry=this.stat(this.resolvePath(path));if(!entry)throw Error('The file or folder no longer exists.');if(rootPath(entry.path)===OPTICAL_PATH)throw writeProtected();if(parentPath(entry.path)===null)throw Error('The drive root cannot be deleted.');
  this.commit({type:'remove',path:entry.path,id:identity(entry)});return entry;
 }
 rename(path,newName){
  const entry=this.stat(this.resolvePath(path));if(!entry)throw Error('The file or folder no longer exists.');if(rootPath(entry.path)===OPTICAL_PATH)throw writeProtected();if(parentPath(entry.path)===null)throw Error('The drive root cannot be renamed.');
  if(!validName(newName))throw Error('The file or folder name is not valid.');
  const to=this.destination(entry.parent+'\\'+newName),existing=this.stat(to);
  if(existing&&key(existing.path)!==key(entry.path))throw Error('A file or folder with that name already exists.');
  this.commit({type:'rename',path:entry.path,to,id:identity(entry)});return this.stat(parentPath(path)+'\\'+newName);
 }
 copyFile(sourcePath,destinationPath){
  const source=this.stat(this.resolvePath(sourcePath));if(source?.kind!=='file')throw Error('Select a file to transfer.');if(source.locked)throw Error('The selected file cannot be read.');
  const path=this.destination(destinationPath);if(this.stat(path))throw Error('A file or folder with that name already exists.');
  const entry={kind:'file',source:'session',sessionId:'session-file-'+this.changes.length,originPath:source.originPath||source.path,originId:source.documentId||source.originId||null,size:source.size||0,locked:false,modified:new Date().toISOString(),
   ...(typeof source.content==='string'&&source.content.length<=65536?{content:source.content}:{}),
   ...(source.byteString?{byteString:true}:{}),
   ...(source.encoding==='windows-1252'?{encoding:source.encoding}:{}),
   ...(source.bitmap?bitmapFields(source.bitmap):{}),
   ...(localAsset(source.image)?{image:source.image}:{}),...(localAsset(source.sourceUrl)?{sourceUrl:source.sourceUrl}:{}),
   ...(typeof source.recordingId==='string'&&/^recording-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(source.recordingId)?{recordingId:source.recordingId}:{}),
   ...(localAsset(source.icon)?{icon:source.icon}:{}),...(source.executable?{executable:true}:{})};
  return this.commit({type:'put',path,entry,origin:source.originPath||source.path,originId:source.documentId||source.originId||null,
   imageFromOrigin:!!source.image&&!localAsset(source.image),contentFromOrigin:typeof source.content==='string'&&source.content.length>65536});
 }
 writeText(path,value){
  const entry=this.stat(this.resolvePath(path));if(entry?.kind!=='file'||entry.image||entry.recordingId||entry.locked||entry.readOnly)throw Error('This file cannot be edited.');
  const content=String(value).slice(0,65536);
  if(entry.encoding==='windows-1252')return this.#storeContent(entry,ansiFields(encodeAnsi(content)));
  return this.#storeContent(entry,{content,size:new TextEncoder().encode(content).length});
 }
 writeNotepadText(path,value,expectedId=null){
  path=this.destination(path);
  const existing=this.stat(path);
  if(!/\.txt$/i.test(path))throw Error('Notepad can only save .txt files.');
  if(expectedId===null){
   if(!desktopNotePath(path))throw Error('Save the new text file on the Desktop.');
   if(existing)throw Error('A file with that name already exists.');
  }else if(!isNotepadTextFile(existing)||existing.sessionId!==expectedId){
   throw Error('This file cannot be saved because it is no longer the same Notepad document.');
  }
  if(typeof value!=='string'||value.includes('\0'))throw Error('This file cannot be saved as text.');
  if(value.length>MAX_FILE_BYTES)throw fileLimit();
  const content=value.replace(/\r?\n/g,'\r\n'),size=new TextEncoder().encode(content).length;
  if(size>MAX_FILE_BYTES)throw fileLimit();
  const entry=existing||{path,kind:'file',source:'session',sessionId:'notepad-'+crypto.randomUUID()};
  return this.#storeContent(entry,{content,size});
 }
 appendAnsiText(path,text){
  if(typeof text!=='string'||text.length>2*MAX_FILE_BYTES)throw fileLimit();
  const entry=this.#writableFile(path),existing=this.stat(entry.path);
  if(existing?.size>MAX_FILE_BYTES)throw fileLimit();
  const old=existing?this.readBytes(entry.path):new Uint8Array();
  const addition=encodeAnsi(text);
  if(old.length+addition.length>MAX_FILE_BYTES)throw fileLimit();
  const bytes=new Uint8Array(old.length+addition.length);
  bytes.set(old);bytes.set(addition,old.length);
  if(bytes.includes(0))return this.writeBytes(path,bytes);
  // An ASCII append to a legacy UTF-8 document leaves that encoding intact.
  // On a mixed-encoding result, ANSI can display every byte reversibly.
  if(existing&&!existing.byteString&&existing.encoding!=='windows-1252'&&/[^\x00-\x7f]/.test(existing.content)){
   let content;
   try{content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{}
   if(content!==undefined)return this.#storeContent(entry,{content,size:bytes.length},true);
  }
  return this.#storeContent(entry,ansiFields(bytes),true);
 }
 writeBytes(path,bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length>MAX_FILE_BYTES)throw Error('Expected up to 64 KiB of simulated file data.');
  const entry=this.#writableFile(path);
  // Keep native text readable by the shared editors. Other byte sequences have
  // a reversible single-code-unit representation in the existing JSON store.
  let content,byteString=false;
  try{content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}
  catch{content=Array.from(bytes,byte=>String.fromCharCode(byte)).join('');byteString=true;}
  return this.#storeContent(entry,{content,size:bytes.length,...(byteString?{byteString:true}:{})});
 }
 writeBitmap(path,format){
  const fields=bitmapFields(format);
  if(!fields)throw Error('Invalid virtual bitmap format.');
  return this.#storeContent(this.#writableFile(path),fields);
 }
 #writableFile(path){
  path=this.destination(path);
  const existing=this.stat(path);
  if(existing&&(existing.kind!=='file'||existing.executable||existing.programId||existing.shortcutTarget||
   existing.readOnly||existing.locked||existing.image||existing.recordingId||existing.sourceUrl))throw Error('This file cannot be edited.');
  return existing||{path,kind:'file',source:'session',sessionId:'session-file-'+this.changes.length};
 }
 #storeContent(entry,fields,coalesceAppends=false){
  this.assertMutable(entry.path);
  this.assertNotInUse(entry.path);
  const data={...entry,modified:new Date().toISOString()};
  delete data.content;delete data.byteString;delete data.encoding;delete data.bitmap;
  Object.assign(data,fields);
  const change={type:'put',path:storedSharePath(entry.path),entry:data};
  const fileId=identity(entry);
  for(let i=this.changes.length-1;i>=0;i--){
   const previous=this.changes[i];
   if(previous.type==='put'&&key(previous.path)===key(entry.path)){
    this.changes[i]=change;this.rebuild();return this.stat(entry.path);
   }
   // Appending can update the earlier edit in place across independent
   // operations. Preserve ordering across moves, copies and parent edits.
   if(!coalesceAppends||fileId&&(previous.id===fileId||previous.originId===fileId||previous.entry&&identity(previous.entry)===fileId)||
    [previous.path,previous.to,previous.origin,previous.entry?.originPath]
    .some(path=>path&&beneath(entry.path,path)))break;
  }
  return this.commit(change);
 }
 snapshot(){return [...this.changes.map(change=>({...change,...(change.entry?{entry:{...change.entry}}:{})})),...(this.mounts.size?[{type:'network-mounts',mounts:[...this.mounts].map(([drive,path])=>({drive,path}))}]:[]),
  {type:'optical-disc',inserted:this.discInserted,initialized:this.discInitialized,entries:[...this.disc.values()].filter(entry=>entry.path!==OPTICAL_PATH).map(entry=>({...entry}))}];}
 restore(saved){
  const changes=[];this.mounts.clear();
  this.discInserted=true;this.discInitialized=false;this.disc=new Map([[key(OPTICAL_PATH),discRoot()]]);
  for(const raw of Array.isArray(saved)?saved:[])if(raw?.type==='optical-disc'){
   this.discInserted=raw.inserted!==false;this.discInitialized=raw.initialized===true;
   const entries=Array.isArray(raw.entries)?raw.entries.slice(0,MAX_BACKUP_ENTRIES):[];
   for(const entry of entries.sort((a,b)=>String(a?.path).length-String(b?.path).length)){try{
    if(!entry||!['file','directory'].includes(entry.kind)||typeof entry.path!=='string'||entry.path.length>4096)continue;
    const path=normalizePath(entry.path);if(rootPath(path)!==OPTICAL_PATH||path===OPTICAL_PATH||!this.disc.has(key(parentPath(path))))continue;
    if(this.disc.get(key(parentPath(path))).kind!=='directory')continue;
    this.disc.set(key(path),backupEntry(entry,path));
   }catch{}}
   break;
  }
  for(const raw of Array.isArray(saved)?saved:[])if(raw?.type==='network-mounts'&&Array.isArray(raw.mounts)){for(const mount of raw.mounts.slice(0,23)){try{const drive=String(mount.drive),path=normalizePath(mount.path),share=NETWORK_SHARES.find(s=>s.kind==='disk'&&key(s.path)===key(path));if(/^[E-Z]:$/.test(drive)&&share&&!this.mounts.has(drive))this.mounts.set(drive,share.id);}catch{}}break;}
  for(const raw of Array.isArray(saved)?saved.slice(0,MAX_CHANGES):[]){try{
   if(!raw||typeof raw!=='object'||typeof raw.path!=='string'||raw.path.length>4096)continue;
   const path=normalizeStoredPath(raw.path);if(parentPath(path)===null)continue;
   const root=rootPath(path);if(root!=='C:\\'&&!NETWORK_SHARES.some(s=>s.kind==='disk'&&key(s.path)===key(root)))continue;
   // The retired TREE placeholder may be present in older session copies.
   // Keep the directory seed, but do not bring its generated text file back.
   if([path,raw.origin,raw.entry?.originPath].some(p=>typeof p==='string'&&key(p)==='c:\\filetree.txt'))continue;
   const id=typeof raw.id==='string'?raw.id.slice(0,200):null;
   if(raw.type==='remove')changes.push({type:'remove',path,id});
   else if(raw.type==='rename'&&typeof raw.to==='string'&&raw.to.length<=4096){const to=normalizeStoredPath(raw.to);if(parentPath(to)!==parentPath(path)||!validName(to.slice(to.lastIndexOf('\\')+1)))continue;changes.push({type:'rename',path,to,id});}
   else if(raw.type==='put'&&['file','directory'].includes(raw.entry?.kind)){
    const e=raw.entry,entry={kind:e.kind,source:'session',userGenerated:e.userGenerated===true||(e.userGenerated!==false&&typeof e.sessionId==='string'&&!this.base.has(key(path))),...(typeof e.sessionId==='string'?{sessionId:e.sessionId.slice(0,200)}:typeof e.documentId==='string'?{}:{sessionId:'session-file-'+changes.length}),
     size:typeof e.size==='number'&&Number.isFinite(e.size)?Math.max(0,Math.min(1e12,e.size)):0,locked:e.locked===true,readOnly:e.readOnly===true};
    for(const field of ['image','icon','sourceUrl'])if(localAsset(e[field]))entry[field]=e[field];
    if(typeof e.recordingId==='string'&&/^recording-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(e.recordingId))entry.recordingId=e.recordingId;
    if(typeof e.originId==='string')entry.originId=e.originId.slice(0,200);
    if(typeof e.documentId==='string')entry.documentId=e.documentId.slice(0,200);
    if(typeof e.originPath==='string'&&e.originPath.length<=4096)entry.originPath=normalizeStoredPath(e.originPath);
    if(typeof e.content==='string')entry.content=e.content.slice(0,65536);if(e.executable===true)entry.executable=true;
    if(validByteString(e)){entry.byteString=true;entry.size=entry.content.length;}
    else if(e.encoding==='windows-1252'&&typeof entry.content==='string')Object.assign(entry,ansiFields(encodeAnsi(entry.content)));
    if(e.bitmap!==undefined){
     const fields=bitmapFields(e.bitmap);
     if(!fields||e.kind!=='file'||e.content!==undefined)continue;
     Object.assign(entry,fields);
    }
    if(typeof e.modified==='string'&&Number.isFinite(Date.parse(e.modified)))entry.modified=e.modified;
    const origin=typeof raw.origin==='string'&&raw.origin.length<=4096?normalizeStoredPath(raw.origin):path;
    changes.push({type:'put',path,entry,origin,originId:typeof raw.originId==='string'?raw.originId.slice(0,200):null,imageFromOrigin:raw.imageFromOrigin===true,contentFromOrigin:raw.contentFromOrigin===true});
   }
  }catch{}}
  this.changes=changes;this.rebuild();if(!this.discInitialized)this.createOpticalBackup();
 }
 reset(){this.changes=[];this.mounts.clear();this.networkShares=NETWORK_SHARES;this.discInserted=true;this.discInitialized=false;this.disc=new Map([[key(OPTICAL_PATH),discRoot()]]);this.rebuild();this.createOpticalBackup();}
}

export function connectFileSystem({documents,programs,servers,extraFiles=()=>[]}){
 const fs=new VirtualFileSystem();
 fs.isFileInUse=path=>servers.isRunningFile?.(path)===true;
 const documentPath=id=>{const folder=documents.folders.find(f=>f.id===id);return !folder||!folder.parent?DOCUMENTS_PATH:documentPath(folder.parent)+'\\'+folder.name;};
 const refreshDocuments=()=>fs.replaceLayer('documents',[
  ...documents.folders.map(f=>({path:documentPath(f.id),kind:'directory',source:'documents',documentId:f.id})),
  ...documents.files.map(f=>({path:(f.capture&&f.folder==='desktop'?DESKTOP_PATH:documentPath(f.folder))+'\\'+documents.displayName(f),kind:'file',source:'documents',documentId:f.id,userGenerated:f.id.startsWith('capture-'),
   size:f.size,content:f.content,image:f.image,icon:fileIcon(f),locked:f.locked,modified:f.modified}))]);
 const refreshDesktop=()=>fs.replaceLayer('desktop',[...programs().map(p=>({
  path:p.desktopPath||DESKTOP_PATH+'\\'+(p.shortcutTarget?p.name+'.lnk':p.file?.toLowerCase().endsWith('.exe')?p.file:p.name),
  kind:p.directory?'directory':'file',source:'desktop',programId:p.id,sessionId:p.sessionId,serverRole:p.serverRole,userGenerated:p.userGenerated===true||p.id.startsWith('generated-server-'),icon:p.icon,
  immutable:p.immutable===true,readOnly:p.readOnly===true||p.immutable===true||p.id==='shared-license',content:p.content,sourceUrl:p.sourceUrl,
  ...(p.shortcutTarget?{shortcutTarget:normalizePath(p.shortcutTarget)}:{}),
  executable:!p.shortcutTarget&&/\.exe$/i.test(p.file||''),size:p.shortcutTarget?0:p.file?.endsWith('.exe')?56065:0
 })),...extraFiles()]);
 refreshDocuments();refreshDesktop();fs.createOpticalBackup();
 const disposers=[documents.subscribe(refreshDocuments),servers.subscribe(refreshDesktop)];
 return Object.assign(fs,{refreshDesktop,dispose:()=>disposers.forEach(fn=>fn())});
}
