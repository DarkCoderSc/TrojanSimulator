import {DESKTOP_THEMES} from './desktop-effects-model.js';
import {currentStorageGeneration,readPreference} from './preferences.js';

// These preferences belong to the simulator host and are shared by all project desktops.
const storageKey='trojan-simulator-desktop-settings-v1';
export const DEFAULT_DESKTOP_SETTINGS=Object.freeze({
 name:'Administrator',machineName:'TrojanSim',avatar:'/shared/windows-xp/user-pictures/chess.webp',showWatermark:true,defaultTheme:'luna',
 skipFirstStartup:false
});

function accountName(value){
 if(typeof value!=='string')return null;
 const name=value.trim();
 if(!name||name.length>20||/["/\\[\]:;|=,+*?<>\x00-\x1f\x7f]/.test(name)||/^[. ]+$/.test(name))return null;
 return name;
}
function computerName(value){
 if(typeof value!=='string')return null;
 const name=value.trim();
 if(['localhost','livingroom'].includes(name.toLowerCase()))return null;
 return /^[a-z\d](?:[a-z\d-]{0,13}[a-z\d])?$/i.test(name)&&!/^[0-9]+$/.test(name)?name:null;
}
function accountAvatar(value){
 if(value===DEFAULT_DESKTOP_SETTINGS.avatar)return value;
 // User pictures are re-encoded locally as JPEG. Never load a URL from storage.
 return typeof value==='string'&&value.length<=160*1024&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null;
}
const booleanSetting=value=>typeof value==='boolean'?value:null;
const fields={
 name:[accountName,'Use a Windows user name of up to 20 characters without control characters or reserved punctuation.'],
 machineName:[computerName,'Use 1–15 letters, digits or hyphens for the machine name. Start and end with a letter or digit. All-numeric names, localhost and LIVINGROOM are reserved.'],
 avatar:[accountAvatar,'Choose a smaller account picture.'],
 showWatermark:[booleanSetting,'Choose whether to show the desktop watermark.'],
 skipFirstStartup:[booleanSetting,'Choose whether to skip Windows startup for new projects.'],
 defaultTheme:[value=>DESKTOP_THEMES.includes(value)?value:null,'Choose an available Windows theme.']
};
function readStoredSettings(){
 let stored;
 try{stored=JSON.parse(globalThis.localStorage.getItem(storageKey));}catch{}
 const settings={...DEFAULT_DESKTOP_SETTINGS};
 for(const [key,[validate]] of Object.entries(fields))settings[key]=validate(stored?.[key])??settings[key];
 // The toolbar used to store its last explicit choice as the default for all projects.
 if(stored?.defaultTheme===undefined){
  const previous=readPreference('trojan-simulator-desktop-theme-v1','-trojan-emulator-desktop-theme-v1');
  if(DESKTOP_THEMES.includes(previous))settings.defaultTheme=previous;
 }
 return Object.freeze(settings);
}
let current=readStoredSettings();
const listeners=new Set();
function update(next){
 if(Object.keys(fields).every(key=>current[key]===next[key]))return;
 current=next;
 for(const listener of listeners)listener(current);
}
globalThis.window?.addEventListener?.('storage',event=>{
 if(event.key===storageKey||event.key===null)update(readStoredSettings());
});
globalThis.window?.addEventListener?.('pageshow',event=>{if(event.persisted)update(readStoredSettings());});

export const getDesktopSettings=()=>current;
export function subscribeDesktopSettings(listener){
 listeners.add(listener);
 return ()=>listeners.delete(listener);
}
export function saveDesktopSettings(patch){
 if(!currentStorageGeneration())throw Error('The simulator was reset. Reopen Settings to save changes.');
 const next={...readStoredSettings()};
 for(const [key,[validate,message]] of Object.entries(fields)){
  if(!Object.prototype.hasOwnProperty.call(patch,key))continue;
  const value=validate(patch[key]);
  if(value===null)throw Error(message);
  next[key]=value;
 }
 try{globalThis.localStorage.setItem(storageKey,JSON.stringify(next));}
 catch{throw Error('The browser could not save these settings. Check the available site storage and try again.');}
 update(Object.freeze(next));
 return current;
}
export const DESKTOP_ACCOUNT=Object.freeze({
 get name(){return current.name;},get machineName(){return current.machineName;},get avatar(){return current.avatar;}
});
