export const simulatorResetKey='trojan-simulator-reset-generation-v1';

// Capture the generation when a document or session starts. Checking again at
// write time also covers a suspended tab whose storage event has not run yet.
export function createResetGuard(storage=()=>globalThis.localStorage){
 const generation=()=>{
  try{
   const value=storage()?.getItem(simulatorResetKey);
   return typeof value==='string'&&/^(pending|done):/.test(value)?value:null;
  }catch{return null;}
 };
 const initial=generation();
 return ()=>!initial?.startsWith('pending:')&&generation()===initial;
}
export const currentStorageGeneration=createResetGuard();
export function writePreference(key,value){
 if(currentStorageGeneration())globalThis.localStorage.setItem(key,value);
}

// Keep existing browser preferences when moving to the independent product
// namespace. Legacy values remain untouched; only the new key is written.
export function readPreference(key,legacySuffix,fallback=null){
 try{
  const current=localStorage.getItem(key);if(current!==null)return current;
  // An explicit reset also opts out of importing the former application's values.
  if(localStorage.getItem(simulatorResetKey)!==null)return fallback;
  const matches=Object.keys(localStorage).filter(name=>name.endsWith(legacySuffix));
  if(matches.length===1){const value=localStorage.getItem(matches[0]);writePreference(key,value);return value;}
 }catch{}
 return fallback;
}
