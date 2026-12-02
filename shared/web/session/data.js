import {upgradeFileIcon} from '../windows-xp/file-icons.js';

// Storage is untrusted input. Only bounded JSON data crosses this boundary.
export const LIMIT=1_000_000;
export const text=(value,max=4096,fallback='')=>typeof value==='string'?value.slice(0,max):fallback;
export const number=(value,min=0,max=1e9,fallback=min)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
export const choice=(value,allowed,fallback=allowed[0])=>allowed.includes(value)?value:fallback;
export const list=(value,max=256)=>Array.isArray(value)?value.slice(0,max):[];
export const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
export function plainData(value){
 let count=0;
 const visit=(value,depth)=>{
  if(++count>30000||depth>14)throw Error('Session data exceeds structural limits');
  if(value===null||typeof value==='boolean')return value;
  if(typeof value==='string'){if(value.length>65536)throw Error('Session text is too large');return value;}
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(Array.isArray(value)){if(value.length>2048)throw Error('Session array is too large');return value.map(v=>visit(v,depth+1));}
  if(value&&Object.getPrototypeOf(value)===Object.prototype){
   const out={};for(const [key,v]of Object.entries(value)){
    if(['__proto__','constructor','prototype'].includes(key)||key.length>256)throw Error('Invalid session key');
    if(v!==undefined)out[key]=visit(v,depth+1);
   }return out;
  }
  throw Error('Session contains non-JSON data');
 };
 return visit(value,0);
}
export function localIcon(value){
 if(typeof value!=='string'||value.length>400||value.includes('..'))return undefined;
 const icon=upgradeFileIcon(value);
 if(icon==='/shared/assets/trojan-simulator/trojan-horse.png')return icon;
 if(/^\/shared\/assets\/werewolf\/windows-xp-msgbox\/(?:Critical|Alert|Information|Question)\.png$/.test(icon))return icon;
 if(icon==='/shared/internet-explorer/assets/external/search.png')return icon;
 return /^\/(?:shared\/(?:windows-xp|bonus|documents)\/|projects\/[a-z0-9_-]+\/[a-z0-9_.-]+\/assets\/)[a-zA-Z0-9_/. -]+\.(?:png|svg|jpg|jpeg|gif|bmp)$/.test(icon)?icon:undefined;
}

// Caption overrides are separate from legacy file-icon migration. A null
// caption deliberately has no symbol; the supplied application artwork is
// an explicit option without changing the classic executable file icon.
export function localCaptionIcon(value){
 if(value===null)return null;
 if(value==='/shared/windows-xp/hires/application-window.png')return value;
 return localIcon(value);
}
