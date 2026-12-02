import {LIMIT,plainData} from './data.js';

export const sessionKey=project=>'trojan-simulator-session-v1:'+encodeURIComponent(project);
export function createSessionStore(project,{storage=()=>localStorage,onError=()=>{}}={}){
 const key=sessionKey(project);let failed=false,last=null,foreign=false;
 const problem=message=>{if(!failed){failed=true;onError(message);}};
 const conflict=()=>{foreign=true;problem('This project was changed in another tab. Reload this tab to continue from its latest saved session.');};
 return {key,
  read(){
   try{
    const raw=storage().getItem(key);last=raw;if(!raw)return null;
    if(raw.length>LIMIT)throw Error('oversized');
    const envelope=plainData(JSON.parse(raw));
    if(envelope.version!==1||envelope.project!==project||!envelope.state||typeof envelope.state!=='object'||Array.isArray(envelope.state))throw Error('incompatible');
    return envelope.state;
   }catch{problem('The saved session is invalid or unavailable. A fresh desktop has been opened.');return null;}
  },
  write(state){
   if(foreign)return false;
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
  get writable(){return !foreign;}
 };
}
