import {DESKTOP_PATH,normalizePath} from './filesystem/model.js';

// Recorded audio belongs only to its simulated desktop. Binary data stays in
// IndexedDB; filesystem/session records contain a bounded opaque identifier.
export const RECORDING_LIMITS=Object.freeze({count:20,fileBytes:16*1024*1024,totalBytes:64*1024*1024});
const storeName='recordings',layerName='audio-recordings';
const validId=value=>typeof value==='string'&&/^recording-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const validIntent=value=>typeof value==='string'&&/^take-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const storageError=()=>Error('Browser storage is full or unavailable. The recording could not be saved.');
const staleError=()=>Error('The desktop changed before the recording could be saved.');

export async function validateRecordedWave(blob){
 const invalid=()=>Error('The recording is not a supported PCM WAV file.');
 if(!(blob instanceof Blob)||blob.size<44||blob.size>RECORDING_LIMITS.fileBytes)throw invalid();
 const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer);
 const tag=offset=>String.fromCharCode(...bytes.subarray(offset,offset+4));
 if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||view.getUint32(4,true)+8!==bytes.length)throw invalid();
 let offset=12,format=null,dataBytes=null,chunks=0;
 while(offset<bytes.length){
  if(++chunks>128||offset+8>bytes.length)throw invalid();
  const type=tag(offset),size=view.getUint32(offset+4,true),start=offset+8,end=start+size;
  if(end>bytes.length)throw invalid();
  if(type==='fmt '){
   if(format||size<16||size>40||view.getUint16(start,true)!==1)throw invalid();
   const channels=view.getUint16(start+2,true),sampleRate=view.getUint32(start+4,true),byteRate=view.getUint32(start+8,true),blockAlign=view.getUint16(start+12,true),bits=view.getUint16(start+14,true);
   if(![1,2].includes(channels)||sampleRate<8000||sampleRate>192000||![8,16,24,32].includes(bits)||blockAlign!==channels*bits/8||byteRate!==sampleRate*blockAlign)throw invalid();
   format={channels,sampleRate,byteRate,blockAlign,bits};
  }else if(type==='data'){
   if(dataBytes!==null)throw invalid();dataBytes=size;
  }
  offset=end+(size&1);if(offset>bytes.length)throw invalid();
 }
 if(!format||dataBytes===null||dataBytes%format.blockAlign)throw invalid();
 return {...format,duration:dataBytes/format.byteRate,size:blob.size};
}

export function createAudioRecordings({fileSystem,scope='default',isWritable=()=>true,onChange=()=>{},onError=()=>{},indexedDB=globalThis.indexedDB}={}){
 let generation=0,disposed=false,opening=null,database=null,rowsReady=null,queue=Promise.resolve();
 const rows=new Map(),transactions=new Set();
 const name='trojan-simulator-audio-v1:'+encodeURIComponent(String(scope).slice(0,128));
 const current=epoch=>!disposed&&epoch===generation&&isWritable();
 const guard=epoch=>{if(!current(epoch))throw staleError();};
 const refresh=()=>{
  fileSystem.replaceLayer(layerName,[...rows.values()].filter(row=>!row.draft).sort((a,b)=>a.createdAt-b.createdAt).map(row=>({kind:'file',path:row.path||DESKTOP_PATH+'\\'+row.name,source:'audio-recording',userGenerated:true,
   sessionId:row.id,recordingId:row.id,size:row.size,modified:new Date(row.createdAt).toISOString()})));
 };
 const report=error=>{try{onError(error);}catch{}return error;};
 const open=()=>{
  if(disposed)return Promise.reject(staleError());
  if(!indexedDB)return Promise.reject(storageError());
  if(opening)return opening;
  const pending=new Promise((resolve,reject)=>{
   const request=indexedDB.open(name,1);let failed=false;
   request.onupgradeneeded=()=>request.result.createObjectStore(storeName,{keyPath:'id'});
   request.onerror=request.onblocked=()=>{failed=true;reject(storageError());};
   request.onsuccess=()=>{
    const db=request.result;if(disposed||failed){db.close();reject(staleError());return;}
    database=db;db.onversionchange=()=>{db.close();if(database===db){database=null;opening=null;}};resolve(db);
   };
  });
  opening=pending;
  pending.catch(()=>{if(opening===pending)opening=null;});
  return pending;
 };
 const transact=async(mode,work,epoch=null)=>{
  const db=await open();if(epoch!==null)guard(epoch);
  return new Promise((resolve,reject)=>{
   let tx,result,reason;
   try{tx=db.transaction(storeName,mode);transactions.add(tx);
    const fail=error=>{reason=error;try{tx.abort();}catch{}};
    tx.oncomplete=()=>{transactions.delete(tx);resolve(result);};
    tx.onerror=tx.onabort=()=>{transactions.delete(tx);reject(reason||storageError());};
    work(tx.objectStore(storeName),value=>{result=value;},fail);
   }catch(error){if(tx)transactions.delete(tx);reject(error);}
  });
 };
 const run=work=>{const next=queue.then(work);queue=next.catch(()=>{});return next;};
 const readRows=async epoch=>{
  const saved=await transact('readonly',(store,done)=>{const request=store.getAll();request.onsuccess=()=>done(request.result);});
  let total=0;const accepted=[];
  for(const row of saved.slice(0,RECORDING_LIMITS.count))try{
   if(!validId(row?.id)||!Number.isFinite(row.createdAt)||!Number.isFinite(new Date(row.createdAt).getTime()))continue;
   if(row.draft!==true){
    if(row.path){const path=normalizePath(row.path);if(path!==row.path||path.length>4096||!/^.+\\[^\\]{1,251}\.wav$/i.test(path))continue;}
    else if(!/^temp[1-9][0-9]{0,8}\.wav$/.test(row?.name))continue;
   }
   const info=await validateRecordedWave(row.blob);if(total+info.size>RECORDING_LIMITS.totalBytes)continue;
   if(!row.path&&!row.draft&&accepted.some(item=>!item.path&&!item.draft&&item.name===row.name))continue;
   total+=info.size;accepted.push({...row,...info});
  }catch{}
  if(disposed||epoch!==generation)return;
  for(const row of accepted)rows.set(row.id,row);refresh();
 };
 const loadRows=()=>{
  if(!rowsReady){
   const epoch=generation;
   rowsReady=readRows(epoch).catch(error=>{if(epoch===generation)rowsReady=null;throw error;});
  }
  return rowsReady;
 };
 // The desktop can boot without storage. Reads and writes share the next
 // hydration attempt so filename checks see existing recordings and drafts.
 const whenReady=()=>loadRows().catch(()=>{});
 void whenReady();
 const readable=async epoch=>{
  if(disposed||epoch!==generation)return false;
  try{await loadRows();return !disposed&&epoch===generation;}catch{return false;}
 };
 const save=input=>{
  const epoch=generation;
  return run(async()=>{
   guard(epoch);await loadRows();guard(epoch);
   const info=await validateRecordedWave(input?.blob);guard(epoch);
   const row={...info,blob:input.blob,id:'recording-'+crypto.randomUUID(),createdAt:Date.now()};
   await transact('readwrite',(store,done,fail)=>{
    const request=store.getAll();request.onsuccess=()=>{try{
     guard(epoch);const saved=request.result;
     const total=saved.reduce((sum,item)=>sum+(item.blob instanceof Blob?item.blob.size:RECORDING_LIMITS.fileBytes),0);
     if(saved.length>=RECORDING_LIMITS.count||total+row.size>RECORDING_LIMITS.totalBytes)throw Error('Recording storage is full. Up to 20 recordings (64 MB total) can be saved. Reset the environment to clear them.');
     const names=new Set(saved.map(item=>String(item.name).toLowerCase()));let number=1;
     while(names.has('temp'+number+'.wav')||fileSystem.stat(DESKTOP_PATH+'\\temp'+number+'.wav'))number++;
     row.name='temp'+number+'.wav';fileSystem.destination(DESKTOP_PATH+'\\'+row.name);
     const added=store.add(row);added.onsuccess=()=>{try{guard(epoch);done(row);}catch(error){fail(error);}};
    }catch(error){fail(error);}};
   },epoch);
   // A tab reset or another local action can happen while IndexedDB commits.
   // Never let that delayed completion overwrite a newly created file.
   try{
    guard(epoch);
    const destination=fileSystem.destination(DESKTOP_PATH+'\\'+row.name);
    if(fileSystem.stat(destination))throw staleError();
   }catch(error){
    if(!disposed)await transact('readwrite',(store,done)=>{store.delete(row.id);done();}).catch(()=>{});
    throw error;
   }
   rows.set(row.id,row);refresh();onChange();
   return {path:DESKTOP_PATH+'\\'+row.name,name:row.name,id:row.id};
  }).catch(error=>{throw report(error);});
 };
 const resolve=async path=>{
  const epoch=generation;if(!await readable(epoch))return null;
  let entry;try{entry=fileSystem.stat(normalizePath(path));}catch{return null;}
  if(!entry||entry.kind!=='file'||entry.locked||typeof entry.content==='string'||!/\.wav$/i.test(entry.name)||!validId(entry.recordingId))return null;
  const row=rows.get(entry.recordingId);if(!row)return null;
  return {blob:row.blob,path:entry.path};
 };
 const targetToken=entry=>entry?JSON.stringify([entry.path,entry.kind,entry.sessionId,entry.recordingId,entry.size,entry.modified,entry.content,entry.sourceUrl,entry.locked,entry.readOnly]):null;
 const saveAt=(input,path,{overwrite=false,draftId=null}={})=>write(input,{path,overwrite,replaceDraftId:draftId});
 const write=(input,{path=null,overwrite=false,draft=false,replaceDraftId=null,intent=null}={})=>{
  const epoch=generation;
  return run(async()=>{
   guard(epoch);await loadRows();guard(epoch);const info=await validateRecordedWave(input?.blob);guard(epoch);
   let destination=null,previous=null;
   const verifyTarget=()=>{
    if(draft)return;
    destination=fileSystem.destination(path);if(!/\.wav$/i.test(destination)||destination.length>4096)throw Error('Choose a WAV filename.');
    const target=fileSystem.stat(destination);
    if(target&&(target.kind!=='file'||target.locked||target.readOnly))throw Error('This file cannot be replaced.');
    if(target&&!overwrite)throw Error('A file with that name already exists.');
    fileSystem.assertNotInUse(destination);return target;
   };
   previous=targetToken(verifyTarget());
   const row={...info,blob:input.blob,id:'recording-'+crypto.randomUUID(),createdAt:Date.now(),
    ...(draft?{draft:true,name:'Sound.wav',...(validIntent(intent)?{intent}:{})}:{path:destination,name:destination.split('\\').pop()})};
   const replaced=validId(replaceDraftId)&&rows.get(replaceDraftId)?.draft===true?rows.get(replaceDraftId):null;
   await transact('readwrite',(store,done,fail)=>{
    const request=store.getAll();request.onsuccess=()=>{try{
     guard(epoch);const saved=request.result.filter(item=>item.id!==replaced?.id);
     const total=saved.reduce((sum,item)=>sum+(item.blob instanceof Blob?item.blob.size:RECORDING_LIMITS.fileBytes),0);
     if(saved.length>=RECORDING_LIMITS.count||total+row.size>RECORDING_LIMITS.totalBytes)throw Error('Recording storage is full. Up to 20 recordings (64 MB total) can be saved. Reset the environment to clear them.');
     if(replaced)store.delete(replaced.id);const added=store.add(row);
     added.onsuccess=()=>{try{guard(epoch);done();}catch(error){fail(error);}};
    }catch(error){fail(error);}};
   },epoch);
   try{
    guard(epoch);if(targetToken(verifyTarget())!==previous)throw staleError();
    if(replaced)rows.delete(replaced.id);rows.set(row.id,row);
    if(!draft)fileSystem.commit({type:'put',path:destination,entry:{kind:'file',source:'audio-recording',userGenerated:true,sessionId:row.id,recordingId:row.id,size:row.size,modified:new Date(row.createdAt).toISOString()}});
    refresh();
   }catch(error){
    const retain=current(epoch);rows.delete(row.id);if(retain&&replaced)rows.set(replaced.id,replaced);refresh();
    if(!disposed)await transact('readwrite',(store,done)=>{store.delete(row.id);if(retain&&replaced)store.add(replaced);done();}).catch(()=>{});
    throw error;
   }
   onChange();return {id:row.id,name:row.name,...(!draft?{path:destination}:{})};
  }).catch(error=>{throw report(error);});
 };
 const putDraft=(input,previousId=null,{intent=null}={})=>write(input,{draft:true,replaceDraftId:previousId,intent});
 const resolveDraft=async id=>{const epoch=generation;if(!validId(id)||!await readable(epoch))return null;const row=rows.get(id);return row?.draft===true?{blob:row.blob,id}:null;};
 const resolveDraftIntent=async intent=>{const epoch=generation;if(!validIntent(intent)||!await readable(epoch))return null;const row=[...rows.values()].filter(row=>row.draft===true&&row.intent===intent).sort((a,b)=>b.createdAt-a.createdAt)[0];return row?{blob:row.blob,id:row.id}:null;};
 const deleteDraft=id=>{
  const epoch=generation;return run(async()=>{guard(epoch);await loadRows();guard(epoch);if(!validId(id)||rows.get(id)?.draft!==true)return false;
   await transact('readwrite',(store,done,fail)=>{const deleted=store.delete(id);deleted.onsuccess=()=>{try{guard(epoch);done();}catch(error){fail(error);}};},epoch);guard(epoch);rows.delete(id);onChange();return true;
  });
 };
 const reset=()=>{
  if(disposed)return Promise.resolve();
  if(!isWritable())return Promise.reject(report(staleError()));
  generation++;for(const tx of transactions)try{tx.abort();}catch{}
  rows.clear();const epoch=generation;
  rowsReady=run(()=>transact('readwrite',(store,done,fail)=>{const cleared=store.clear();cleared.onsuccess=()=>{try{guard(epoch);done();}catch(error){fail(error);}};},epoch)).catch(error=>{if(epoch===generation)rowsReady=null;throw report(error);});
  refresh();
  return rowsReady;
 };
 return {get ready(){return whenReady();},save,saveAt,resolve,putDraft,resolveDraft,resolveDraftIntent,deleteDraft,reset,dispose(){
  disposed=true;generation++;rows.clear();for(const tx of transactions)try{tx.abort();}catch{}
  transactions.clear();database?.close();database=null;opening=null;
 }};
}
