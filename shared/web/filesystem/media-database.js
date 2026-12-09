import {currentStorageGeneration} from '../preferences.js';

export const PICTURE_DATABASE='trojan-simulator-pictures-v1';
export const RECORDING_DATABASE='trojan-simulator-audio-v1';
const mediaDatabaseName=(name,scope)=>scope===undefined?name:name+':'+encodeURIComponent(String(scope).slice(0,128));

export async function deleteSimulatorMedia(indexedDB,scopes,isPending){
 if(!indexedDB)return;
 const bases=[PICTURE_DATABASE,RECORDING_DATABASE];
 // Include the historical unscoped stores and all known projects on browsers
 // without enumeration. Enumeration also discovers media from retired projects.
 const names=new Set(bases);
 for(const name of bases)for(const scope of scopes)names.add(mediaDatabaseName(name,scope));
 if(typeof indexedDB.databases==='function'){
  for(const {name} of await indexedDB.databases()){
   if(typeof name==='string'&&bases.some(base=>name.startsWith(base+':')))names.add(name);
  }
 }
 await Promise.all([...names].map(name=>new Promise((resolve,reject)=>{
  if(!isPending()){resolve();return;}
  const request=indexedDB.deleteDatabase(name);
  request.onsuccess=()=>resolve();
  request.onerror=()=>reject(Error('The browser could not remove saved simulator media. Try the reset again.'));
  request.onblocked=()=>reject(Error('Close other Trojan Simulator tabs, then try the reset again to remove saved media.'));
 })));
}

// Pictures and recordings can be restored on a later attempt if the browser's
// storage process stops responding. A deadline must never abort a saved write.
const READ_TIMEOUT=3000;

export function nextNumberedMediaName(extension,isTaken){
 for(let number=1;;number++){
  const name='temp'+number+'.'+extension;
  if(!isTaken(name))return name;
 }
}

export function createMediaDatabase({indexedDB,name,scope,store,unavailable,blocked=unavailable,writeError=unavailable}){
 const databaseName=mediaDatabaseName(name,scope);
 let opening=null,database=null;
 const forget=db=>{if(database===db){database=null;opening=null;}};
 const release=db=>{forget(db);db.close();};
 const open=()=>{
  if(!currentStorageGeneration())return Promise.reject(unavailable());
  if(opening)return opening;
  if(!indexedDB)return Promise.reject(unavailable());
  const pending=new Promise((resolve,reject)=>{
   const request=indexedDB.open(databaseName,1);
   let abandoned=false;
   const fail=error=>{abandoned=true;clearTimeout(timer);reject(error);};
   const timer=setTimeout(()=>fail(unavailable()),READ_TIMEOUT);
   request.onupgradeneeded=()=>request.result.createObjectStore(store,{keyPath:'id'});
   request.onblocked=()=>fail(blocked());
   request.onerror=()=>fail(unavailable());
   request.onsuccess=()=>{
    clearTimeout(timer);
    const db=request.result;
    if(abandoned||opening!==pending||!currentStorageGeneration()){db.close();reject(unavailable());return;}
    database=db;db.onversionchange=()=>release(db);db.onclose=()=>forget(db);
    resolve(db);
   };
  });
  opening=pending;
  pending.catch(()=>{if(opening===pending)opening=null;});
  return pending;
 };
 const readAll=async transactions=>{
  const db=await open();
  return new Promise((resolve,reject)=>{
   let tx,request;
   try{tx=db.transaction(store,'readonly');request=tx.objectStore(store).getAll();}
   catch(error){release(db);reject(error);return;}
   transactions?.add(tx);
   let finished=false;
   const cleanup=()=>{finished=true;clearTimeout(timer);transactions?.delete(tx);};
   const timer=setTimeout(()=>{
    // Drop only this handle. A late close/completion cannot invalidate a retry.
    cleanup();
    try{tx.abort();}catch{}
    release(db);reject(unavailable());
   },READ_TIMEOUT);
   tx.oncomplete=()=>{if(!finished){cleanup();resolve(request.result);}};
   tx.onerror=tx.onabort=()=>{if(!finished){cleanup();reject(unavailable());}};
  });
 };
 const write=async(work,check,transactions)=>{
  const db=await open();
  if(!currentStorageGeneration())throw unavailable();
  check?.();
  return new Promise((resolve,reject)=>{
   let tx,result,reason;
   try{
    tx=db.transaction(store,'readwrite');
    transactions?.add(tx);
    tx.oncomplete=()=>{
     transactions?.delete(tx);
     resolve(result);
    };
    tx.onerror=tx.onabort=()=>{
     transactions?.delete(tx);
     reject(reason||writeError());
    };
    const fail=error=>{
     reason=error;
     try{tx.abort();}catch{reject(error);}
    };
    work(tx.objectStore(store),value=>{result=value;},fail);
   }catch(error){
    if(tx){
     transactions?.delete(tx);
     try{tx.abort();}catch{}
    }
    reject(error);
   }
  });
 };
 return {open,readAll,write,close(){opening=null;if(database)release(database);}};
}
