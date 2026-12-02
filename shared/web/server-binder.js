import {DOCUMENTS_PATH,normalizePath,parentPath} from './filesystem/model.js';

const MAX_ENTRIES=128,MAX_TEXT=65536,MAX_TOTAL_TEXT=524288;
const nameOK=name=>typeof name==='string'&&name.length>0&&name.length<=200&&!/[\\/<>:"|?*\x00-\x1f]/.test(name)&&!/[. ]$/.test(name)&&!/^\s*$/.test(name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
const relativeOK=path=>typeof path==='string'&&path.length<=2000&&(path===''||path.split('\\').every(nameOK));
const localAsset=value=>typeof value==='string'&&value.length<=512&&/^\/(?:shared|projects)\//.test(value)&&!value.includes('..')&&!/[\x00-\x1f\\]/.test(value)?value:undefined;
export function boundName(value){if(!nameOK(value))throw Error('The file or folder name is not valid.');return value;}
const inDocuments=path=>path.toLowerCase().startsWith(DOCUMENTS_PATH.toLowerCase()+'\\');

// Attach inert copies of simulated documents, never host files or executable bytes.
export function captureBoundEntry(fileSystem,path,action='extracted'){
 path=normalizePath(path);if(!inDocuments(path))throw Error('Choose a file or folder inside My Documents.');
 const root=fileSystem.stat(path);if(!root)throw Error('The selected file or folder no longer exists.');
 const payload=[];let textSize=0;
 const visit=entry=>{
  if(payload.length>=MAX_ENTRIES)throw Error('Choose a smaller folder (at most 128 files and folders per attachment).');
  if(entry.locked)throw Error('The selected file cannot be read: '+entry.name);
  const relative=entry.path.slice(path.length).replace(/^\\/,'');if(!relativeOK(relative))throw Error('The selected path cannot be attached.');
  const copy={relative,kind:entry.kind,size:Number.isFinite(entry.size)?Math.max(0,entry.size):0};
  if(entry.kind==='file'){
   if(typeof entry.content==='string'){
    if(entry.content.length>MAX_TEXT||(textSize+=entry.content.length)>MAX_TOTAL_TEXT)throw Error('Choose smaller documents for this attachment.');
    copy.content=entry.content;
   }
   for(const field of ['image','icon','sourceUrl'])if(localAsset(entry[field]))copy[field]=entry[field];
   if(entry.image&&!copy.image){
    const origin=entry.documentId||entry.originId;
    if(!/^capture-[a-z0-9-]{1,100}$/.test(origin||''))throw Error('The selected image cannot be read.');
    // Saved captures are immutable IndexedDB assets. Retain their identity,
    // never expand their PNG bytes into the bounded session JSON.
    copy.imageOriginId=origin;
   }
   if(entry.executable)copy.executable=true;
  }
  payload.push(copy);
  if(entry.kind==='directory')for(const child of fileSystem.list(entry.path))visit(child);
 };
 visit(root);
 const size=payload.reduce((sum,e)=>sum+(e.kind==='file'?e.size:0),0);
 return {name:root.name,size:size.toLocaleString('en-GB').replaceAll(',',' '),action:action==='executed'?'executed':'extracted',extract:root.name,sourcePath:path,payload};
}

export function normalizeBoundEntry(value){
 if(!value||typeof value!=='object'||!nameOK(value.name)||!nameOK(value.extract||value.name))return null;
 const result={name:value.name,extract:value.extract||value.name,action:value.action==='executed'?'executed':'extracted',size:typeof value.size==='string'?value.size.slice(0,40):'0'};
 if(typeof value.sourcePath==='string'){try{const path=normalizePath(value.sourcePath);if(inDocuments(path))result.sourcePath=path;}catch{}}
 // Keep old display-only attachment rows readable, but never invent their data.
 if(!Array.isArray(value.payload))return result;
 if(!value.payload.length||value.payload.length>MAX_ENTRIES)return null;
 const payload=[],seen=new Set();let textSize=0;
 for(const entry of value.payload){
  if(!entry||!relativeOK(entry.relative)||!['file','directory'].includes(entry.kind)||seen.has(entry.relative.toLowerCase()))return null;
  if(!payload.length&&entry.relative!=='')return null;
  if(payload.length&&payload[0].kind!=='directory')return null;
  const parts=entry.relative.split('\\');parts.pop();const parent=parts.join('\\');
  if(entry.relative&&!payload.some(e=>e.kind==='directory'&&e.relative.toLowerCase()===parent.toLowerCase()))return null;
  const copy={relative:entry.relative,kind:entry.kind,size:Number.isFinite(entry.size)?Math.max(0,Math.min(1e12,entry.size)):0};
  if(entry.kind==='file'){
   if(typeof entry.content==='string'){
    if(entry.content.length>MAX_TEXT||(textSize+=entry.content.length)>MAX_TOTAL_TEXT)return null;
    copy.content=entry.content;
   }
   for(const field of ['image','icon','sourceUrl'])if(localAsset(entry[field]))copy[field]=entry[field];
   if(typeof entry.imageOriginId==='string'&&/^capture-[a-z0-9-]{1,100}$/.test(entry.imageOriginId))copy.imageOriginId=entry.imageOriginId;
   if(entry.executable===true)copy.executable=true;
  }
  seen.add(entry.relative.toLowerCase());payload.push(copy);
 }
 result.payload=payload;return result;
}

// Launched attachments are virtual filesystem entries. The injected opener is
// the desktop's text/image/folder viewer, not eval, OS execution or networking.
export function materializeBoundFiles({fileSystem,serverPath,bound,openFile=()=>{}}){
 const folder=parentPath(serverPath),created=[],opened=[],errors=[];
 for(const raw of Array.isArray(bound)?bound.slice(0,64):[]){
  const binding=normalizeBoundEntry(raw);
  if(!binding?.payload){errors.push((raw?.name||'Attachment')+': the attached file data is unavailable.');continue;}
  try{
   const root=normalizePath(folder+'\\'+binding.extract);
   for(const item of binding.payload){
    const path=normalizePath(root+(item.relative?'\\'+item.relative:'')),existing=fileSystem.stat(path);
    if(path.toLowerCase()===normalizePath(serverPath).toLowerCase())throw Error('The attachment cannot replace the running server.');
    if(existing&&existing.kind!==item.kind)throw Error('A file or folder with that name already exists: '+path);
    if(item.kind==='directory'){
     if(!existing){const entry=fileSystem.createFolder(path);created.push(entry.path);}continue;
    }
    if(existing&&(existing.programId||existing.readOnly||existing.locked||!existing.userGenerated))throw Error('The file cannot be replaced: '+path);
    const entry={...item,kind:'file',source:'session',userGenerated:true,sessionId:existing?.sessionId||'bound-file-'+fileSystem.changes.length,modified:new Date().toISOString()};
    delete entry.relative;
    if(item.imageOriginId&&!Array.from(fileSystem.layers?.values()||[]).flat().some(e=>e.documentId===item.imageOriginId&&e.image))throw Error('The saved capture is no longer available: '+path);
    fileSystem.commit({type:'put',path:fileSystem.destination(path),entry,...(item.imageOriginId?{originId:item.imageOriginId,imageFromOrigin:true}:{})});created.push(path);
   }
   if(binding.action==='executed'){
    for(const item of binding.payload.filter(e=>e.kind==='file')){
     const path=normalizePath(root+(item.relative?'\\'+item.relative:''));openFile(path);opened.push(path);
    }
   }
  }catch(error){errors.push(binding.name+': '+error.message);}
 }
 return {created,opened,errors};
}
