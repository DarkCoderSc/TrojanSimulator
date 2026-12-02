// Keep the catalog dependency-free: project modules and the shared shell have
// different URL roots, while these same records also run in model-only tests.
export const SUBSEVEN_FOLDER_PATH='C:\\Documents and Settings\\Administrator\\Desktop\\SubSeven 2.2';
export const PLUGINS_PATH=SUBSEVEN_FOLDER_PATH+'\\plugins';
const dllIcon='/shared/windows-xp/hires/dll.png';
const folderIcon='/shared/windows-xp/hires/folder.png';

// Inert directory metadata from the already archived SubSeven 2.2 ZIP:
// megasecurity/assets/original/5b9b0fe5c289c98c40bc44bf.zip
// SHA-256 78196d19ae7ca742ec5a649383ba4fd73128d569de61c54336f4086ac96f24bc.
// No executable or DLL payload is loaded, copied or executed by this module.
export const PLUGIN_CATALOG=Object.freeze([
 ['icqpwsteal.dll',145920,'2001-03-03T09:51:28'],
 ['matrix.dll',142848,'2001-03-03T09:50:40'],
 ['recmic.dll',11776,'2001-03-04T17:00:58'],
 ['s7advanced.dll',174592,'2001-03-08T19:08:10'],
 ['s7capture.dll',90624,'2001-02-19T04:51:46'],
 ['s7fun1.dll',166912,'2001-03-06T01:57:56'],
 ['s7fun2.dll',36352,'2001-02-06T22:46:26'],
 ['s7keys.dll',53248,'2001-03-06T06:07:58'],
 ['s7moreinfo.dll',146944,'2000-03-21T00:48:18'],
 ['s7passwords.dll',49664,'2001-03-09T20:15:20'],
 ['s7scanner.dll',142336,'2001-03-01T06:31:52'],
 ['s7sniffer.dll',129200,'2001-02-01T00:12:08'],
 ['s7takeover.dll',59392,'2001-01-30T06:16:10'],
].map(([name,size,modified])=>Object.freeze({name,size,modified,path:PLUGINS_PATH+'\\'+name})));
const byName=new Map(PLUGIN_CATALOG.map(plugin=>[plugin.name.toLowerCase(),plugin]));
const selected=plugin=>({name:plugin.name,size:plugin.size,path:plugin.path});
export const defaultPlugins=()=>PLUGIN_CATALOG.map(selected);

// Selection and preset imports resolve against this one bundled directory.
// A matching basename at another location is not the bundled plugin.
export function normalizePlugins(value){
 const result=[],seen=new Set();
 for(const raw of Array.isArray(value)?value.slice(0,256):[]){
  if(raw?.size==='web')continue;
  const names=typeof raw==='string'?[raw]:raw&&typeof raw==='object'?[raw.path,raw.sourcePath,raw.name].filter(value=>value!==undefined):[];
  if(!names.length||names.some(name=>typeof name!=='string'||!name.length))continue;
  let match=null,valid=true;
  for(const name of names){
   let plugin;
   if(/[\\/:]/.test(name)){
    const path=name.replaceAll('/','\\').toLowerCase();plugin=PLUGIN_CATALOG.find(entry=>entry.path.toLowerCase()===path);
   }else plugin=byName.get(name.toLowerCase());
   if(!plugin||(match&&plugin!==match)){valid=false;break;}match=plugin;
  }
  if(valid&&match&&!seen.has(match.name)){seen.add(match.name);result.push(selected(match));}
 }
 return result;
}

export function packageEntries(programs=[]){
 const immutable={source:'project-package',immutable:true,readOnly:true,userGenerated:false};
 const executable=(id,name,size,modified)=>({
  ...immutable,path:SUBSEVEN_FOLDER_PATH+'\\'+name,kind:'file',size,modified,executable:true,launchProgramId:id,
  icon:programs.find(program=>program.id===id)?.icon||'/shared/windows-xp/png/executable-32.png'
 });
 return [
  {...immutable,path:SUBSEVEN_FOLDER_PATH,kind:'directory',icon:folderIcon,userFileExtensions:['.s7p']},
  {...immutable,path:PLUGINS_PATH,kind:'directory',icon:folderIcon},
  executable('client','sub7.exe',2254848,'2001-03-09T21:14:44'),
  executable('sin','sin.exe',250880,'2001-03-09T10:34:34'),
  executable('editor','EditServer.exe',389632,'2001-03-09T22:19:40'),
  ...[['ICQMAPI.DLL',58880,'1999-06-28T16:31:58'],['PACKET32.DLL',5632,'1998-06-20T19:01:22'],['ZPACKET.VXD',11380,'1999-02-19T21:03:02']].map(([name,size,modified])=>({...immutable,path:SUBSEVEN_FOLDER_PATH+'\\'+name,kind:'file',size,modified,icon:dllIcon})),
  ...PLUGIN_CATALOG.map(plugin=>({...immutable,...plugin,kind:'file',icon:dllIcon})),
 ];
}
