import {createDesktop} from '/shared/desktop.js';
import {Notepad} from '/shared/notepad.js';
import {showMessageBox} from '/shared/message-box.js';
import {DESKTOP_PATH} from '/shared/filesystem/model.js';
import {NetBusClient,CLIENT_ID,CLIENT_ICON,frameSize,keepClientSize} from './client.js';
import {NetBusRuntime} from './runtime.js';
import {NetBusSetup} from './setup.js';
import {NetBusFeatures} from './features.js';

const base='/projects/netbus/1.70';
async function start(){
 const response=await fetch(base+'/data/manual.json');
 if(!response.ok)throw Error('The local NetBus manual could not be loaded.');
 const manual=await response.json();
 let patchConfig,patchFirewall='pending',patchInstalled=false;
 const programs=[
  {id:CLIENT_ID,name:'NetBus',file:'NetBus.exe',icon:CLIENT_ICON,desktopCell:{column:1,row:0},size:599552},
  {id:'netbus-patch',name:'Patch',file:'Patch.exe',icon:base+'/assets/cf/patch.png',desktopCell:{column:1,row:1},size:494592},
  {id:'netbus-manual',name:'NetBus',file:'NetBus.rtf',icon:'/shared/windows-xp/hires/rtf.png',desktopCell:{column:1,row:2},desktopPreviousCell:{column:2,row:0},desktopCellVersion:5,size:22729,content:manual.text,richText:manual.richText,startPinned:false,allPrograms:false}
 ].map(program=>({...program,desktopPath:DESKTOP_PATH+'\\'+program.file,immutable:true,readOnly:true}));
 const projectFiles=programs.map(program=>({path:program.desktopPath,kind:'file',source:'desktop',programId:program.id,
  icon:program.icon,size:program.size,content:program.content,richText:program.richText,executable:/\.exe$/.test(program.file),immutable:true,readOnly:true}));
 const desktop=createDesktop({root:document.querySelector('#app'),title:'NetBus 1.70',projectId:'netbus/1.70',projectIcon:CLIENT_ICON,programs,projectFiles,projectRendering:true,
  createSession(services){
   const {wm,fileSystem,desktopServices}=services;let client,runtime;
   runtime=new NetBusRuntime({...services,config:patchConfig,firewallRule:patchFirewall,installed:patchInstalled,onChange:()=>{if(runtime){patchConfig={...runtime.config};patchFirewall=runtime.firewallRule;patchInstalled=runtime.installed;}client?.refreshConnection();wm.changed();}});
   client=new NetBusClient(wm,{runtime});client.credits=manual.credits.join('\n');
   const ui={wm,runtime,frameSize,keepClientSize,clientId:CLIENT_ID,clientIcon:CLIENT_ICON};
   client.setup=new NetBusSetup({...ui,message:(id,message)=>showMessageBox(wm,{id:'netbus-'+id,title:'NetBus',parent:'netbus-server-setup',modalScope:'application',icon:CLIENT_ICON,contentTheme:'classic',message,kind:'warning'})});
   client.features=new NetBusFeatures({...ui,services});client.features.client=client;
   const guide={launch:()=>desktopServices.openFile(DESKTOP_PATH+'\\NetBus.rtf')};
   const patch={launch:()=>runtime.launch()};
   const apps={[CLIENT_ID]:client,'netbus-patch':patch,'netbus-manual':guide};
   return {apps,snapshot:()=>({client:client.snapshot(),runtime:runtime.snapshot(),setup:client.setup.snapshot(),features:client.features.snapshot()}),
    restore:data=>{runtime.restore(data.runtime);patchConfig={...runtime.config};patchFirewall=runtime.firewallRule;patchInstalled=runtime.installed;client.restore(data.client||data);client.setup.restore(data.setup);client.features.restore(data.features);},
    afterRestore:()=>client.features.afterRestore(),
    restoreWindow:saved=>runtime.restoreWindow?.(saved)||client.restoreWindow(saved),processes:()=>runtime.processes(),
    hasDisruptiveEffects:()=>client.features.hasDisruptiveEffects(),recoverEffects:()=>client.features.recoverEffects(),
    cancelRecordings(){client.features.waveRecording.cancel();},
    endCapture(){void client.features.waveRecording.stop();},
    reset(){runtime.reset();patchConfig={...runtime.config};patchFirewall=runtime.firewallRule;patchInstalled=runtime.installed;},
    suspend(){client.suspend();client.features.suspend();},resume(){client.resume();client.features.resume();},
    dispose(){client.dispose();client.features.dispose();runtime.dispose();},
    openFile(path){const file=fileSystem.stat(path);if(!file)return;const app=apps[file.programId];if(app)return app.launch();
     if(file.kind==='directory')return desktopServices.myComputer.openFile(file.path);
     if(typeof file.content==='string')return new Notepad(wm,{id:'netbus-file-'+encodeURIComponent(file.path),title:file.name+' - Notepad',content:file.content,readOnly:file.readOnly===true,icon:file.icon}).launch();
    },scenarios:[]};
  }
 });
 await desktop.ready;
}
try{await start();}catch(error){
 const message=document.createElement('p');message.className='loading';message.setAttribute('role','alert');
 message.textContent='NetBus 1.70 could not be loaded. '+(error?.message||'Please try again.');
 const retry=document.createElement('button');retry.type='button';retry.textContent='Reload desktop';retry.onclick=()=>location.reload();
 document.querySelector('#app').replaceChildren(message,retry);
}
