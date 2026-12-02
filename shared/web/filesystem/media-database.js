// Pictures and recordings can be restored on a later attempt if the browser's
// storage process stops responding. A deadline must never abort a saved write.
const READ_TIMEOUT=3000;

export function createMediaDatabase({indexedDB,name,store,unavailable,blocked=unavailable}){
 let opening=null,database=null;
 const forget=db=>{if(database===db){database=null;opening=null;}};
 const release=db=>{forget(db);db.close();};
 const open=()=>{
  if(opening)return opening;
  if(!indexedDB)return Promise.reject(unavailable());
  const pending=new Promise((resolve,reject)=>{
   const request=indexedDB.open(name,1);
   let abandoned=false;
   const fail=error=>{abandoned=true;clearTimeout(timer);reject(error);};
   const timer=setTimeout(()=>fail(unavailable()),READ_TIMEOUT);
   request.onupgradeneeded=()=>request.result.createObjectStore(store,{keyPath:'id'});
   request.onblocked=()=>fail(blocked());
   request.onerror=()=>fail(unavailable());
   request.onsuccess=()=>{
    clearTimeout(timer);
    const db=request.result;
    if(abandoned||opening!==pending){db.close();reject(unavailable());return;}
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
 return {open,readAll,close(){opening=null;if(database)release(database);}};
}
