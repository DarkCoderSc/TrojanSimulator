import {registryWirePath} from './registry-model.js';

// Display-only command traces. Vocabulary and two-backslash field separators
// come from the original client handlers; nothing is sent to a remote host.
const separator='\\\\';
const keyPath=path=>{
 const value=registryWirePath(path);
 if(value===null)throw Error('Registry key not found.');
 return value.replace(/\\$/,'');
};
const treePath=path=>keyPath(path)+'\\';

export const listingRequest=path=>'GetRegistryValues '+treePath(path);
export function valueRequest(path,name){
 const key=keyPath(path);
 // Tree paths put the hive digit directly before the first child name.
 return 'GetRegistryKeyInfo '+key+(key.length===1?'':'\\')+name+'\\';
}
export const createKeyRequest=(path,name)=>'CreateRegistryKey '+keyPath(path)+separator+name+'\r\n'+listingRequest(path);
export const deleteKeyRequest=path=>'DeleteRegistryKey '+treePath(path);
export const deleteValueRequest=(path,name)=>'DeleteRegistryValue '+keyPath(path)+separator+name;
export function createValueRequest(path,value,oldName){
 const type=value.type==='integer'?'I':value.type==='string'?'S':null;
 if(!type)throw Error('Only string and integer values can be changed.');
 const command='CreateRegistryValue '+keyPath(path)+separator+value.name+separator+value.data+separator+type;
 if(oldName===undefined)return command+'\r\n'+listingRequest(path);
 return (oldName!==value.name?deleteValueRequest(path,oldName)+'\r\n':'')+command;
}
