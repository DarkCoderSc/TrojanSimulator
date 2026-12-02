import {CGI_URL} from './notification-data.js';
import {validateNotificationLog} from './notification-log.js';
import {isLocalHost,localAddress} from '../../../../shared/network-identity.js';
import {defaultPlugins,normalizePlugins} from './project-package.js';
import {isPluginCommand,pluginFromCommand} from './plugin-selection.js';
const str=(v,f='',max=8192)=>typeof v==='string'?v.slice(0,max):f;
const arr=v=>Array.isArray(v)?v.slice(0,256):[];
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const strings=v=>(Array.isArray(v)?v.slice(0,2048):[]).filter(x=>typeof x==='string').map(x=>x.slice(0,8192));
export function editorState(value,defaults,depth=0){
 const data=obj(value),out=structuredClone(defaults);
 for(const [key,v]of Object.entries(obj(data.fields)))if(/^Flat(?:Edit|CheckBox|RadioButton)\d{1,3}$/.test(key)&&(typeof v==='boolean'||typeof v==='string'))out.fields[key]=typeof v==='string'?v.slice(0,8192):v;
 out.notifications=arr(data.notifications).filter(n=>['ICQ','e-mail','IRC','SIN','CGI'].includes(n?.kind)).map((n,i)=>({id:i+1,kind:n.kind,fields:Object.fromEntries(Object.entries(obj(n.fields)).filter(([k,v])=>/^(?:Flat(?:Edit|SpinEditInteger)\d{1,2}|Memo1|uin|email|address|url|server|port|destination|nickname|interval|ip|message)$/.test(k)&&typeof v==='string').map(([k,v])=>[k,v.slice(0,8192)]))}));
 for(const n of out.notifications)if(n.kind==='CGI')n.fields={url:CGI_URL};
 out.pluginCatalogVersion=1;
 out.plugins=data.pluginCatalogVersion===1?normalizePlugins(data.plugins):normalizePlugins(data.plugins).length?normalizePlugins(data.plugins):defaultPlugins();
 out.downloads=arr(data.downloads).filter(n=>n&&typeof n==='object').map(n=>({url:str(n.url),name:str(n.name)}));
 // Store bounded inert attachment data. The binder validates names, hierarchy
 // and destination paths again before materializing any restored attachment.
 out.bound=arr(data.bound).slice(0,64).filter(n=>n&&typeof n==='object').map(n=>{
  const entry=Object.fromEntries(['name','size','action','extract','sourcePath'].map(k=>[k,str(n[k])]));
  if(Array.isArray(n.payload)&&n.payload.length<=128){
   let total=0;
   const payload=n.payload.filter(e=>e&&['file','directory'].includes(e.kind)).map(e=>{
    const copy={relative:str(e.relative,'',2000),kind:e.kind,size:Number.isFinite(e.size)?Math.max(0,Math.min(1e12,e.size)):0};
    if(typeof e.content==='string'){copy.content=e.content.slice(0,65536);total+=copy.content.length;}
    for(const field of ['image','icon','sourceUrl'])if(typeof e[field]==='string'&&e[field].length<=512&&/^\/(?:shared|projects)\//.test(e[field])&&!e[field].includes('..')&&!/[\\\x00-\x1f]/.test(e[field]))copy[field]=e[field];
    if(typeof e.imageOriginId==='string'&&/^capture-[a-z0-9-]{1,100}$/.test(e.imageOriginId))copy.imageOriginId=e.imageOriginId;
    if(e.executable===true)copy.executable=true;return copy;
   });
   if(total<=524288)entry.payload=payload;
  }
  return entry;
 });
 for(const key of ['restrictions','commands','removedCommands','commandOrder'])out[key]=strings(data[key]);
 // Older expert-mode rows could contain free-form plugin commands. Fold valid
 // catalog entries into the same selection and discard external/unknown ones.
 for(const command of out.commands){const plugin=pluginFromCommand(command);if(plugin)out.plugins=normalizePlugins([...out.plugins,plugin]);}
 out.commands=out.commands.filter(command=>!isPluginCommand(command));
 out.removedCommands=out.removedCommands.filter(command=>!isPluginCommand(command));
 out.selectedIcon=Number.isInteger(data.selectedIcon)?Math.max(0,Math.min(64,data.selectedIcon)):0;
 const e=obj(data.error);out.error={title:str(e.title,defaults.error.title,200),message:str(e.message,defaults.error.message,12000),kind:['error','info','warning','question','[none]'].includes(e.kind)?e.kind:defaults.error.kind,buttons:['OK','Abort, Retry, Ignore','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'].includes(e.buttons)?e.buttons:'OK'};
 out.saved=depth<1?arr(data.saved).map(s=>({name:str(s?.name,'preset.s7p',200),settings:editorState(s?.settings,defaults,depth+1)})):[];
 return out;
}
export function validatedState(value,fresh){
 const data=obj(value),out=fresh();out.editor=editorState(data.editor,out.editor);
 const s=obj(data.sin),port=str(s.port,'2801',5);out.sin={port,listening:s.listening===true&&/^\d{1,5}$/.test(port)&&Number(port)>0&&Number(port)<=65535,rows:[],sequence:0};
 out.cgiLog=validateNotificationLog(data.cgiLog);
 out.sin.rows=out.sin.listening?arr(s.rows).slice(-128).filter(row=>/^generated-server-[1-9]\d{0,5}$|^scenario-server-subseven$/.test(row?.serverId)&&isLocalHost(row.ip)&&/^\d{1,5}$/.test(String(row.port))&&Number(row.port)>0&&Number(row.port)<65536).map(row=>({serverId:row.serverId,ip:localAddress(row.ip),port:String(Number(row.port)),info:str(row.info,'',8192),status:'online',ageMinutes:0})):[];
 out.exports=arr(data.exports).filter(e=>e?.format==='trojan-simulator-session').map(e=>({format:e.format,version:1,displayName:str(e.displayName,'server.exe',200),settings:editorState(e.settings,fresh().editor)}));
 return out;
}
