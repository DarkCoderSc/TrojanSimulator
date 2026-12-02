// PNG captures belong to the fictional Documents library. Keep binary data in
// IndexedDB rather than expanding the bounded desktop-session JSON envelope.
export const CAPTURE_LIMITS={count:20,fileBytes:4*1024*1024,totalBytes:32*1024*1024};
const databaseName='trojan-simulator-pictures-v1',storeName='captures';
const cleanName=value=>{
 const name=String(value||'capture.png').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().slice(0,100).replace(/\.+$/,'');
 return (/\.png$/i.test(name)?name:name+'.png')||'capture.png';
};
export async function prepareCapture({blob,name,capturedAt=Date.now(),destination},id){
 if(!blob||blob.type!=='image/png'||!Number.isFinite(blob.size)||blob.size<24||blob.size>CAPTURE_LIMITS.fileBytes)throw Error('The capture is not a supported PNG image.');
 const bytes=new Uint8Array(await blob.slice(0,24).arrayBuffer()),signature=[137,80,78,71,13,10,26,10];
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=view.getUint32(16),height=view.getUint32(20);
 if(!signature.every((n,i)=>bytes[i]===n)||String.fromCharCode(...bytes.slice(12,16))!=='IHDR'||width<1||height<1||width>1920||height>1200)throw Error('The capture is not a supported PNG image.');
 const stamp=new Date(capturedAt).getTime();
 return {id,name:cleanName(name),destination:destination==='desktop'?'desktop':'pictures',blob,capturedAt:Number.isFinite(stamp)?stamp:Date.now(),size:blob.size,width,height};
}
export function createCaptureStore({indexedDB=globalThis.indexedDB,scope='default',isWritable=()=>true}={}){
 let opening,generation=0;
 const scopedDatabase=databaseName+':'+encodeURIComponent(String(scope).slice(0,128));
 const open=()=>{
  if(!indexedDB)return Promise.reject(Error('Browser storage is unavailable. The capture could not be saved.'));
  if(opening)return opening;
  const pending=new Promise((resolve,reject)=>{
   const request=indexedDB.open(scopedDatabase,1);
   let blocked=false;
   request.onupgradeneeded=()=>request.result.createObjectStore(storeName,{keyPath:'id'});
   request.onblocked=()=>{blocked=true;reject(Error('Capture storage is in use in another tab.'));};
   request.onsuccess=()=>{
    const db=request.result;
    if(blocked){db.close();return;}
    db.onversionchange=()=>{db.close();if(opening===pending)opening=null;};resolve(db);
   };
   request.onerror=()=>reject(Error('Browser storage is unavailable. The capture could not be saved.'));
  });
  opening=pending;
  pending.catch(()=>{if(opening===pending)opening=null;});
  return pending;
 };
 const transact=async(mode,work,check=()=>{})=>{
  const db=await open();check();return new Promise((resolve,reject)=>{
   const tx=db.transaction(storeName,mode),store=tx.objectStore(storeName);let result,error;
   tx.oncomplete=()=>resolve(result);
   tx.onerror=tx.onabort=()=>reject(error||Error('Browser storage is full or unavailable. The capture could not be saved.'));
   work(store,value=>{result=value;},reason=>{error=reason;tx.abort();});
  });
 };
 return {
  async list(){
   const rows=await transact('readonly',(store,done)=>{const request=store.getAll();request.onsuccess=()=>done(request.result);});
   const result=[];let total=0;
   for(const row of rows.slice(0,CAPTURE_LIMITS.count))try{
    if(typeof row.id!=='string'||!/^capture-[a-z0-9-]{1,100}$/.test(row.id))continue;
    const capture=await prepareCapture(row,row.id);total+=capture.size;if(total>CAPTURE_LIMITS.totalBytes)break;result.push(capture);
   }catch{}
   return result.sort((a,b)=>a.capturedAt-b.capturedAt);
  },
  async save(input,{isCurrent=()=>true}={}){
   const epoch=generation;
   const check=()=>{if(!isWritable())throw Error('Reload this tab before saving a capture changed in another tab.');if(epoch!==generation||!isCurrent())throw Error('The capture was cancelled before it could be saved.');};
   check();
   const capture=await prepareCapture(input,'capture-'+crypto.randomUUID());
   check();
   return transact('readwrite',(store,done,fail)=>{
    const request=store.getAll();request.onsuccess=()=>{
     try{check();}catch(error){fail(error);return;}
     const rows=request.result;
     if(rows.length>=CAPTURE_LIMITS.count||rows.reduce((sum,r)=>sum+(Number(r.size)||0),0)+capture.size>CAPTURE_LIMITS.totalBytes){fail(Error('My Pictures is full. Up to 20 captures (32 MB total) can be saved.'));return;}
     const names=new Set([...rows.filter(r=>(r.destination||'pictures')===capture.destination).map(r=>String(r.name).toLowerCase()),...(Array.isArray(input.existingNames)?input.existingNames.slice(0,10000).map(n=>String(n).toLowerCase()):[])]),stem=capture.name.replace(/\.png$/i,'');let suffix=2;
     if(input.numbered===true){suffix=1;while(names.has('temp'+suffix+'.png'))suffix++;capture.name='temp'+suffix+'.png';}
     else while(names.has(capture.name.toLowerCase()))capture.name=stem+' ('+(suffix++)+').png';
     const added=store.add(capture);added.onsuccess=()=>{try{check();done(capture);}catch(error){fail(error);}};
    };
   },check);
  },
  remove(id){return transact('readwrite',(store,done)=>{store.delete(id);done();});},
  clear(){
   const check=()=>{if(!isWritable())throw Error('Reload this tab before resetting captures changed in another tab.');};
   try{check();}catch(error){return Promise.reject(error);}generation++;
   return transact('readwrite',(store,done,fail)=>{const cleared=store.clear();cleared.onsuccess=()=>{try{check();done();}catch(error){fail(error);}};},check);
  }
 };
}
