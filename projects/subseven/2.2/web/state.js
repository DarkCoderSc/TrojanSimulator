import {writePreference} from '../../../../shared/preferences.js';
import {CGI_URL} from './notification-data.js';
import {validatedState} from './state-validation.js';
import {defaultPlugins,normalizePlugins} from './project-package.js';
export {validatedState};
export const storageKey='trojan-simulator-subseven22-v1';
export function freshState(){return {version:1,editor:{fields:{FlatEdit1:'27374',FlatEdit2:'',FlatEdit3:'',FlatEdit4:'2.2.srv',FlatEdit5:'',FlatEdit6:'',FlatEdit7:'srv32.exe',FlatEdit8:'RunDLL32',FlatRadioButton1:true,FlatRadioButton2:false,FlatCheckBox4:true,FlatCheckBox9:true},notifications:[],bound:[],pluginCatalogVersion:1,plugins:defaultPlugins(),restrictions:[],downloads:[],selectedIcon:0,error:{title:'Error',message:'Out of system resources.',kind:'[none]',buttons:'OK'},saved:[]},sin:{port:'2801',listening:false,rows:[],sequence:0},cgiLog:[],exports:[]};}
export function loadState(read=(key)=>localStorage.getItem(key)){try{const raw=read(storageKey,'-trojan-emulator-subseven22-v1');if(typeof raw!=='string'||raw.length>1_000_000)return freshState();const data=JSON.parse(raw);if(data?.version===1)return validatedState(data,freshState);}catch{}return freshState();}
export function persist(state){try{writePreference(storageKey,JSON.stringify({version:1,editor:state.editor,exports:state.exports}));}catch{}}
export function notificationLabel({kind,fields:f}){
 const first=(...names)=>names.map(name=>f[name]).find(value=>value!==undefined&&value!=='')??'';
 let destination;
 if(kind==='IRC'){
  const host=first('server','FlatEdit1'),port=first('port','FlatEdit2');
  destination=[host+(port?':'+port:''),first('destination','FlatEdit3'),first('nickname','FlatEdit4'),first('interval','FlatSpinEditInteger1')].filter(value=>value!=='').join(' ');
 }else if(kind==='ICQ')destination=first('uin','FlatEdit1');
 else if(kind==='e-mail')destination=first('email','FlatEdit3');
 else if(kind==='SIN')destination=f.address??[first('ip','FlatEdit1'),first('port','FlatEdit3')].filter(Boolean).join(' ');
 else destination=CGI_URL;
 const prefix={ICQ:'icq','e-mail':'e-mail',IRC:'irc',SIN:'SIN',CGI:'cgi'}[kind]||kind;
 return prefix+' notification to: '+destination;
}
export function addNotification(state,kind,fields){const entry={id:state.editor.notifications.length+1,kind,fields:{...fields}};entry.label=notificationLabel(entry);state.editor.notifications.push(entry);return entry;}
export function validPort(value){return /^\d{1,5}$/.test(String(value))&&Number(value)>0&&Number(value)<=65535;}
export function estimatedSize(state){return 55881+state.editor.notifications.length*64+state.editor.bound.reduce((sum,file)=>sum+(file.payload?file.payload.reduce((bytes,entry)=>bytes+(entry.kind==='file'?Number(entry.size)||0:0),0):1024),0)+normalizePlugins(state.editor.plugins).reduce((sum,file)=>sum+file.size,0)+state.editor.downloads.length*96;}
export function summary(state,name='server.exe'){return {format:'trojan-simulator-session',version:1,displayName:name,note:'Inert fictional configuration; contains no executable code.',settings:structuredClone(state.editor)};}
