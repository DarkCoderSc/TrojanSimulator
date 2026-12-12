import {normalizePath} from './filesystem/model.js';

// These paths describe JavaScript applications in the virtual C: drive only.
// No command line, native binary, URL or host path is ever executed.
const applications=[
 ['shared-sound-recorder','sndrec32.exe',['C:\\WINDOWS\\system32\\sndrec32.exe'],'/shared/windows-xp/png/volume-speaker.png'],
 ['shared-calculator','calc.exe',['C:\\WINDOWS\\system32\\calc.exe','C:\\WINDOWS\\calc.exe'],'calculator.png'],
 ['shared-notepad','notepad.exe',['C:\\WINDOWS\\notepad.exe','C:\\WINDOWS\\system32\\notepad.exe'],'notepad.png'],
 ['shared-wordpad','wordpad.exe',['C:\\Program Files\\Windows NT\\Accessories\\wordpad.exe'],'rtf.png'],
 ['shared-command-prompt','cmd.exe',['C:\\WINDOWS\\system32\\cmd.exe'],'command-prompt.png'],
 ['shared-task-manager','taskmgr.exe',['C:\\WINDOWS\\system32\\taskmgr.exe'],null],
 ['winamp','winamp.exe',['C:\\Program Files\\Winamp\\winamp.exe'],'/winamp/icon.ico'],
 ['shared-offline-browser','iexplore.exe',['C:\\Program Files\\Internet Explorer\\iexplore.exe'],'internet-explorer-6.png']
];
export const SHARED_APPLICATION_FILES=applications.flatMap(([programId,name,paths,icon])=>paths.map(path=>({
 path,kind:'file',programId,executable:true,source:'xp-simulation',readOnly:true,size:65536,
 ...(icon?{icon:icon.startsWith('/')?icon:'/shared/windows-xp/hires/'+icon}:{})
})));
export function resolveApplicationFile(fileSystem,input){
 let path=String(input||'').trim();
 if(path.startsWith('"')&&path.endsWith('"'))path=path.slice(1,-1);
 const known=applications.find(([,name])=>name===path.toLowerCase());
 if(known)path=known[2][0];
 path=normalizePath(path);
 const file=fileSystem.stat(path);
 if(!file||file.kind!=='file'||!file.programId||!file.executable||file.locked)throw Error('Windows cannot find the specified application. Check the path and try again.');
 const application=applications.find(([id])=>id===file.programId);
 if(application){
  const canonical=fileSystem.stat(application[2][0]);
  if(!canonical||canonical.locked||canonical.programId!==application[0])throw Error('Windows cannot find the specified application. Check the path and try again.');
  return canonical;
 }
 return file;
}
