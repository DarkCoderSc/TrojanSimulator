import {LIMIT,plainData} from './data.js';
import {createResetGuard,currentStorageGeneration,simulatorResetKey} from '../preferences.js';
import {deleteSimulatorMedia} from '../filesystem/media-database.js';

export {simulatorResetKey};
const sessionPrefix='trojan-simulator-session-v1:';
export const sessionKey=project=>sessionPrefix+encodeURIComponent(project);
const lastProjectKey='trojan-simulator-last-project-v1';
const browserStorage=()=>globalThis.localStorage;

function ownedStorageKeys(target){
 const result=[];
 for(let i=0;i<target.length;i++){
  const key=target.key(i);
  if(key!==simulatorResetKey&&(key?.startsWith('trojan-simulator-')||key==='trojan-emulator:subseven/2.2:colors'))result.push(key);
 }
 return result;
}

function mediaScopes(projectIds,keys){
 const scopes=new Set(['default',...projectIds]);
 for(const key of keys)if(key.startsWith(sessionPrefix)){
  try{scopes.add(decodeURIComponent(key.slice(sessionPrefix.length)));}catch{}
 }
 return scopes;
}

async function completeReset(target,pending,scopes,{indexedDB=globalThis.indexedDB,locks=globalThis.navigator?.locks}){
 const isPending=()=>target.getItem(simulatorResetKey)===pending;
 const clear=async()=>{
  if(!isPending())return;
  await deleteSimulatorMedia(indexedDB,scopes,isPending);
  for(const key of ownedStorageKeys(target)){
   if(!isPending())return;
   target.removeItem(key);
  }
  if(isPending())target.setItem(simulatorResetKey,'done:'+pending.slice('pending:'.length));
 };
 // A reopened page can finish a confirmed, interrupted reset. Concurrent
 // helpers observe the completed generation before touching newly saved data.
 if(locks)await locks.request(simulatorResetKey,clear);
 else await clear();
 return true;
}

export async function finishPendingSimulatorReset(projectIds,{storage=()=>localStorage,...options}={}){
 const target=storage(),pending=target.getItem(simulatorResetKey);
 if(!pending?.startsWith('pending:'))return false;
 return completeReset(target,pending,mediaScopes(projectIds,ownedStorageKeys(target)),options);
}

export async function resetAllSimulatorData(projectIds,{storage=()=>localStorage,...options}={}){
 const target=storage(),keys=ownedStorageKeys(target),scopes=mediaScopes(projectIds,keys);
 let pending=target.getItem(simulatorResetKey);
 if(!pending?.startsWith('pending:')){
  pending='pending:'+crypto.getRandomValues(new Uint32Array(4)).join('-');
  // A full origin can still reset. Free only a simulator-owned record, only
  // after confirmation, and retain its project scope for media cleanup.
  for(;;){
   try{target.setItem(simulatorResetKey,pending);break;}
   catch(error){
    if(error.name!=='QuotaExceededError'||!keys.length)throw error;
    target.removeItem(keys.pop());
   }
  }
 }
 return completeReset(target,pending,scopes,options);
}

function decodeSession(raw,project){
 if(!raw)return null;
 if(raw.length>LIMIT)throw Error('oversized');
 const envelope=plainData(JSON.parse(raw));
 if(envelope.version!==1||envelope.project!==project||!envelope.state||typeof envelope.state!=='object'||Array.isArray(envelope.state))throw Error('incompatible');
 return envelope.state;
}

export function hasProjectSession(project,storage=()=>localStorage){
 try{
  const target=storage();
  return !target.getItem(simulatorResetKey)?.startsWith('pending:')&&decodeSession(target.getItem(sessionKey(project)),project)!==null;
 }
 catch{return false;}
}

export function rememberFocusedProject(project,storage=()=>localStorage){
 try{
  const target=storage();
  if(target.getItem(lastProjectKey)!==project)target.setItem(lastProjectKey,project);
 }catch{/* The desktop also works when preference storage is unavailable. */}
}

export function projectToResume(projects,storage=()=>localStorage){
 let last;
 try{last=storage().getItem(lastProjectKey);}catch{return null;}
 const remembered=projects.find(project=>project.id===last);
 if(remembered&&hasProjectSession(remembered.id,storage))return remembered;
 // Older installations have checkpoints but no history of which tab had focus.
 const saved=projects.filter(project=>project!==remembered&&hasProjectSession(project.id,storage));
 return saved.length===1?saved[0]:null;
}

export function createSessionStore(project,{storage=browserStorage,onError=()=>{}}={}){
 const key=sessionKey(project);let failed=false,last=null,foreign=false;
 const generationCurrent=storage===browserStorage?currentStorageGeneration:createResetGuard(storage);
 const problem=message=>{if(!failed){failed=true;onError(message);}};
 const conflict=()=>{foreign=true;problem('This project was changed in another tab. Reload this tab to continue from its latest saved session.');};
 return {key,
  read(){
   try{
    if(!generationCurrent())return null;
    const raw=storage().getItem(key);last=raw;return decodeSession(raw,project);
   }catch{problem('The saved session is invalid or unavailable. A fresh desktop has been opened.');return null;}
  },
  write(state){
   if(foreign||!generationCurrent())return false;
   try{
    const raw=JSON.stringify({version:1,project,state:plainData(state)});
    if(raw.length>LIMIT)throw Error('oversized');
    // Compare immediately before committing too: the storage event may still
    // be queued when a stale tab receives an input or pagehide event.
    const target=storage();if(target.getItem(key)!==last){conflict();return false;}
    if(raw!==last){target.setItem(key,raw);last=raw;}
    failed=false;return true;
   }catch{problem('The browser could not save this session. Your current desktop is still available; free some site storage before refreshing.');return false;}
  },
  checkCurrent(){try{if(!foreign&&storage().getItem(key)!==last)conflict();}catch{}},
  changedElsewhere(event){if(event.key===null||(event.key===key&&event.newValue!==last))conflict();},
  get writable(){return !foreign&&generationCurrent();}
 };
}
