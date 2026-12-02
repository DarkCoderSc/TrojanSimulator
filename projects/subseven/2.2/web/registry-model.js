import {REGISTRY_ROOTS,REGISTRY_SEED} from './registry-seed.js';

export {REGISTRY_ROOTS};
const MAX_KEYS=1024,MAX_VALUES=4096,MAX_NAME=255,MAX_PATH=2048,MAX_DATA=8192;
const aliases=['HKCR','HKCU','HKLM','HKU','HKCC','HKDD'];
const folded=value=>value.toLowerCase();
const copyValue=value=>({...value});
const nameOf=path=>path.slice(path.lastIndexOf('\\')+1);
const parentOf=path=>path.includes('\\')?path.slice(0,path.lastIndexOf('\\')):null;
const keyView=key=>({path:key.path,name:nameOf(key.path)});

// Original Sub7 wire paths prefix the hive number directly to the subkey;
// root-only paths carry a backslash, e.g. "1\\" and "1Software\\Microsoft".
export function normalizeRegistryPath(input){
 if(typeof input!=='string'||input.length>MAX_PATH||/[\x00-\x1f/]/.test(input))return null;
 let path=input;
 if(/^[0-5]/.test(path))path=REGISTRY_ROOTS[Number(path[0])].path+'\\'+path.slice(1).replace(/^\\/,'');
 path=path.replace(/\\$/,'');
 const parts=path.split('\\'),index=REGISTRY_ROOTS.findIndex((root,i)=>folded(root.path)===folded(parts[0])||folded(aliases[i])===folded(parts[0]));
 if(index<0||parts.slice(1).some(part=>!part||part.length>MAX_NAME))return null;
 parts[0]=REGISTRY_ROOTS[index].path;
 return parts.join('\\');
}
export function registryWirePath(input){
 const path=normalizeRegistryPath(input);if(!path)return null;
 const [root,...parts]=path.split('\\'),index=REGISTRY_ROOTS.findIndex(item=>item.path===root);
 return String(index)+(parts.length?parts.join('\\'):'\\');
}

function validateName(name,{key=false}={}){
 if(typeof name!=='string'||name.length>MAX_NAME||/[\x00-\x1f]/.test(name)||(key&&(!name.trim()||/[\\/]/.test(name))))throw Error(key?'Enter a valid registry key name.':'Enter a valid registry value name.');
 return name;
}
function validateValue(value,{allowOther=false}={}){
 if(!value||typeof value!=='object')throw Error('Enter a registry value.');
 const name=validateName(value.name),type=value.type;
 if(!['string','integer',...(allowOther?['other']:[])].includes(type))throw Error('Only string and integer values can be changed.');
 let data=value.data;
 if(type==='integer'){
  if(typeof data==='string'&&/^-?\d+$/.test(data.trim()))data=Number(data.trim());
  if(!Number.isInteger(data)||data< -2147483648||data>4294967295)throw Error('Enter a 32-bit integer value.');
 }else if(typeof data!=='string'||data.length>MAX_DATA||data.includes('\0'))throw Error('Registry value data is too long or invalid.');
 return {name,type,data:type==='other'?'':data};
}

export class RegistryModel {
 constructor(){this.roots=REGISTRY_ROOTS.map(root=>({...root}));this.listeners=new Set();this.reset(false);}
 subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 notify(){for(const listener of this.listeners)listener();}
 find(path){const normalized=normalizeRegistryPath(path);return normalized?this.keys.get(folded(normalized))||null:null;}
 require(path){const key=this.find(path);if(!key)throw Error('Registry key not found.');return key;}
 getKey(path){const key=this.find(path);return key?keyView(key):null;}
 getValue(path,name){if(typeof name!=='string')return null;const key=this.find(path),value=key?.values.get(folded(name));return value?copyValue(value):null;}
 list(path){
  const key=this.find(path);if(!key)return {keys:[],values:[]};
  const parent=folded(key.path),keys=[];
  for(const child of this.keys.values())if(folded(parentOf(child.path)||'')===parent)keys.push(keyView(child));
  const compare=(a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'});
  return {keys:keys.sort(compare),values:[...key.values.values()].map(copyValue).sort(compare)};
 }
 createKey(parent,name){
  const key=this.require(parent);validateName(name,{key:true});
  const path=key.path+'\\'+name;if(path.length>MAX_PATH)throw Error('Registry path is too long.');
  if(this.find(path))throw Error('A registry key with this name already exists.');
  if(this.keys.size>=MAX_KEYS)throw Error('The demonstration registry is full.');
  const created={path,values:new Map()};this.keys.set(folded(path),created);this.notify();return keyView(created);
 }
 deleteKey(path){
  const key=this.require(path);if(!parentOf(key.path))throw Error('Root registry keys cannot be deleted.');
  const id=folded(key.path);for(const child of [...this.keys.keys()])if(child===id||child.startsWith(id+'\\'))this.keys.delete(child);
  this.notify();return true;
 }
 checkValueCapacity(value,previous=null){
  let count=previous?0:1,length=String(value.data).length-(previous?String(previous.data).length:0);
  for(const key of this.keys.values())for(const item of key.values.values()){count++;length+=String(item.data).length;}
  if(count>MAX_VALUES||length>1048576)throw Error('The demonstration registry is full.');
 }
 createValue(path,value){
  const key=this.require(path),created=validateValue(value),id=folded(created.name);
  if(key.values.has(id))throw Error('A registry value with this name already exists.');
  this.checkValueCapacity(created);
  key.values.set(id,created);this.notify();return copyValue(created);
 }
 modifyValue(path,oldName,value){
  const key=this.require(path),previous=typeof oldName==='string'&&key.values.get(folded(oldName));
  if(!previous)throw Error('Registry value not found.');
  if(previous.type==='other')throw Error('This registry value type is read-only.');
  const updated=validateValue(value),id=folded(updated.name);
  if(id!==folded(oldName)&&key.values.has(id))throw Error('A registry value with this name already exists.');
  this.checkValueCapacity(updated,previous);
  key.values.delete(folded(oldName));key.values.set(id,updated);this.notify();return copyValue(updated);
 }
 deleteValue(path,name){
  const key=this.require(path);if(typeof name!=='string'||!key.values.delete(folded(name)))throw Error('Registry value not found.');
  this.notify();return true;
 }
 snapshot(){return {version:1,keys:[...this.keys.values()].map(key=>({path:key.path,values:[...key.values.values()].map(copyValue)}))};}
 restore(saved){
  // Validate a bounded candidate completely before changing the current model.
  // Corrupt or obsolete browser session data leaves the existing registry intact.
  try{
   if(!saved||saved.version!==1||!Array.isArray(saved.keys)||saved.keys.length<REGISTRY_ROOTS.length||saved.keys.length>MAX_KEYS)return false;
   const candidate=new Map();let valuesCount=0,dataLength=0;
   for(const record of saved.keys){
    const path=normalizeRegistryPath(record?.path);if(!path||!Array.isArray(record.values))return false;
    const id=folded(path);if(candidate.has(id))return false;
    const values=new Map();
    for(const source of record.values){
     if(++valuesCount>MAX_VALUES)return false;
     const value=validateValue(source,{allowOther:true}),valueId=folded(value.name);if(values.has(valueId))return false;
     dataLength+=String(value.data).length;if(dataLength>1048576)return false;
     values.set(valueId,value);
    }
    candidate.set(id,{path,values});
   }
   for(const root of REGISTRY_ROOTS)if(!candidate.has(folded(root.path)))return false;
   for(const key of candidate.values()){const parent=parentOf(key.path);if(parent&&!candidate.has(folded(parent)))return false;}
   this.keys=candidate;this.notify();return true;
  }catch{return false;}
 }
 reset(notify=true){
  this.keys=new Map(REGISTRY_SEED.map(key=>[folded(key.path),{path:key.path,values:new Map(key.values.map(value=>[folded(value.name),copyValue(value)]))}]));
  if(notify)this.notify();
 }
}
