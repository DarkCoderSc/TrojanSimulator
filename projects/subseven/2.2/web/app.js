import {createSubSevenNotifications} from './notifications.js';
import {readPreference} from '/shared/preferences.js';
import {createDesktop} from '/shared/desktop.js';
import {WindowManager} from './window-manager.js';
import {loadState,freshState,persist} from './state.js';
import {Editor} from './editor.js';
import {Sin} from './sin.js';
import {Client} from './client.js';
import {RegistryModel} from './registry-model.js';
import {installOriginalTypography} from './original-typography.js';
import {installHints} from './hints.js';
import {projectSession} from './session.js';
import {openVirtualFile} from './file-manager.js';
import {SUBSEVEN_FOLDER_PATH,packageEntries} from './project-package.js';

async function start(){
const base='/projects/subseven/2.2';
const loadData=async(file,label)=>{
 try{
  const response=await fetch(base+'/data/'+file);
  if(!response.ok)throw new Error('Request failed');
  return await response.json();
 }catch{throw new Error(label+' unavailable.');}
};
const [data,clientData]=await Promise.all([
 loadData('subseven-2.2.json','UI data'),loadData('client.json','Client UI data')
]);
let state=loadState(readPreference);
// The fake disk/registry outlive application windows and simulated power cycles.
// Only an explicit environment reset returns the registry to its XP seed.
const registryModel=new RegistryModel();
installOriginalTypography();
const projectPrograms=[
 {id:'editor',name:'Edit Server',file:'EditServer.exe',icon:data.apps.editor.icons['32'],desktopCell:{column:1,row:4},desktopPreviousCell:{column:1,row:2}},
 {id:'sin',name:'S.I.N.',file:'sin.exe',icon:data.apps.sin.icons['32'],desktopCell:{column:1,row:3},desktopPreviousCell:{column:1,row:1}},
 {id:'client',name:'SubSeven',file:'sub7.exe',icon:clientData.icons['32'],desktopCell:{column:1,row:2},desktopPreviousCell:{column:1,row:0}}
].map(program=>({...program,shortcutTarget:SUBSEVEN_FOLDER_PATH+'\\'+program.file,immutable:true,readOnly:true}));
const desktop=createDesktop({root:document.querySelector('#app'),title:'SubSeven 2.2',projectId:'subseven/2.2',projectIcon:clientData.icons['32'],projectRendering:true,WindowManagerClass:WindowManager,
 desktopCells:{'shared-bonus':{column:1,row:1}},
 programs:[...projectPrograms,{id:'subseven-package',name:'SubSeven 2.2',file:'SubSeven 2.2',directory:true,
  desktopPath:SUBSEVEN_FOLDER_PATH,icon:'/shared/windows-xp/hires/folder.png',desktopCell:{column:1,row:0},desktopPreviousCell:{column:1,row:3},
  immutable:true,readOnly:true,startPinned:false,allPrograms:false}],projectFiles:packageEntries(projectPrograms),
 createSession({wm,notify,reset,servers,fileSystem,processes,ftp,effects,powerActions,desktopServices}){
  const editor=new Editor(wm,data.apps.editor,state,notify,servers,{fileSystem}),sin=new Sin(wm,data.apps.sin,state,notify,{servers,onConnect:(record,host)=>client.connectToServer(record,host)});
  const client=new Client({wm,data:clientData,servers,editor,sin,fileSystem,processes,ftp,effects,powerActions,desktopServices,registryModel});
  const notificationDelivery=createSubSevenNotifications({state,servers,desktopServices,wm});
  const saved=projectSession({wm,editor,sin,client,state});
  return {apps:{editor,sin,client},snapshot:saved.snapshot,restore:saved.restore,restoreWindow:saved.open,
   hasDisruptiveEffects:()=>client.keyboard.hasDisruptiveEffects(),recoverEffects:()=>client.keyboard.recoverEffects(),
   openFile(path){
    let file=fileSystem.stat(path);if(file?.shortcutTarget)file=fileSystem.stat(file.shortcutTarget);if(!file)return;
    if(file.launchProgramId)return ({editor,sin,client})[file.launchProgramId]?.launch();
    if(file.programId&&servers.model.records.has(file.programId))return servers.launch(file.programId,{path:file.path});
    if(file.kind==='directory')return client.windows.open('FileM')?.visitPath(file.path);
    return openVirtualFile(client,file);
   },cancelLaunches(){client.splash.cancel();},
   suspend(){client.pcInfo.cancelHome();client.fileSearch.cancel();client.scanners.suspend();client.web.stop();client.ipTool.cancel();client.splash.cancel();client.speech.stop();client.microphone.suspend();client.screenCapture.suspend();client.webcam.suspend();client.sendKeys.suspend();client.sniffer.suspend();client.realisticMatrix.suspend();client.transfers.suspend();client.registry.suspend();},
   resume(){client.sendKeys.resume();client.sniffer.resume();client.screenCapture.resume();client.realisticMatrix.resume();client.transfers.resume();client.registry.resume();},
   dispose(){notificationDelivery.dispose();client.pcInfo.cancelHome();client.fileSearch.cancel();client.scanners.dispose();client.web.dispose();client.ipTool.dispose();client.splash.dispose();sin.dispose();client.unsubscribeRedirects();client.registry.dispose();client.transfers.dispose();client.sniffer.dispose();client.microphone.dispose();client.screenCapture.dispose();client.webcam.dispose();client.keyboard.dispose();client.speech.stop();client.sendKeys.dispose();client.matrix.dispose();client.realisticMatrix.dispose();client.tictactoe.dispose();},reset(){registryModel.reset();state=freshState();persist(state);},scenarios:[
   {id:'receive-sin',label:'Receive a S.I.N notification',available:()=>sin.notifications.listening,action:()=>sin.receive()}
  ],subscribeScenarios:listener=>sin.notifications.subscribe(listener)};
 }
});
await desktop.ready;
installHints(document.querySelector('.workspace'));
}

try{await start();}catch(error){
 const message=document.createElement('p');message.className='loading';message.setAttribute('role','alert');
 message.textContent='SubSeven 2.2 could not be loaded. '+(error?.message||'Please try again.');
 const retry=document.createElement('button');retry.type='button';retry.textContent='Reload desktop';retry.onclick=()=>location.reload();
 document.querySelector('#app').replaceChildren(message,retry);
}
