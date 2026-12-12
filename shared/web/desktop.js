import {VirtualSocks} from './virtual-socks.js';
import {VirtualHTTP} from './virtual-http.js';
import {el} from './dom.js';
import {WindowManager} from './window-manager.js';
import {createSystemTray} from './system-tray.js';
import {createTrayBalloon} from './tray-balloon.js';
import {installDesktopSelection} from './desktop-selection.js';
import {installSelectionTint} from './explorer/selection-tint.js';
import {DESKTOP_ICON_LAYOUT_VERSION,migrateDesktopIconPositions} from './desktop-icon-layout.js';
import {simulatorMenu,startMenu,openDesktopMenu,getAccountPicture,setAccountPicture,desktopHostControl,confirmDesktopAction,SOURCE_CODE_URL} from './desktop-menu.js';
import {createBonus} from './bonus/index.js';
import {createAbout} from './about/about.js';
import {createCrystalClearAbout} from './windows-xp/crystal-clear/about.js';
import {createCrystalClearDock} from './windows-xp/crystal-clear/rocket-dock.js';
import {dockCatalog,dockItems,dockShortcut,readDockOrder,sameDockItems,MAX_DOCK_ITEMS} from './windows-xp/crystal-clear/rocket-dock-layout.js';
import {createDocuments} from './documents/documents.js';
import {createAudioRecordings} from './audio-recordings.js';
import {createMyComputer} from './my-computer/my-computer.js';
import {createLicense} from './license.js';
import {createChangelog} from './changelog.js';
import {createDesktopPower} from './desktop-power.js';
import {createServerDesktop} from './server-desktop.js';
import {readPreference,writePreference} from './preferences.js';
import {connectFileSystem,DESKTOP_PATH,resolveCommandPath} from './filesystem/model.js';
import {ProcessModel} from './task-manager/model.js';
import {createTaskManager} from './task-manager/task-manager.js';
import {createCriticalShutdown} from './system-shutdown.js';
import {createSessionStore,rememberFocusedProject} from './session/store.js';
import {captureWindows,restoreWindows} from './session/windows.js';
import {record,text,list,choice,localIcon,localCaptionIcon} from './session/data.js';
import {showMessageBox} from './message-box.js';
import {Notepad} from './notepad.js';
import {WordPad} from './wordpad.js';
import {createCalculator} from './calculator/calculator.js';
import {createComponentTester} from './component-tester.js';
import {createSoundRecorder} from './sound-recorder/sound-recorder.js';
import {SHARED_APPLICATION_FILES,resolveApplicationFile} from './application-paths.js';
import {VirtualFTP} from './virtual-ftp.js';
import {VirtualTelnet} from './virtual-telnet.js';
import {createCommandPrompt} from './command-prompt/command-prompt.js';
import {createNetcat} from './command-prompt/netcat.js';
import {NETWORK_IDENTITY} from './network-identity.js';
import {createDesktopEffects} from './desktop-effects.js';
import {DESKTOP_THEME_OPTIONS,DESKTOP_THEMES} from './desktop-effects-model.js';
import {createModPlugPlayer} from './modplug-player/player.js';
import {desktopAudio} from './desktop-audio.js';
import {recoverSystemAudio} from './system-sound.js';
import {createDesktopVolume} from './desktop-volume.js';
import {desktopClock} from './desktop-clock.js';
import {createDesktopDisplay} from './desktop-display.js';
import {createOfflineBrowser} from './internet-explorer/offline-window.js';
import {BUILD} from './build-info.js';
import {getDesktopSettings,subscribeDesktopSettings} from './desktop-account.js';
import {createDesktopResolution} from './desktop-resolution.js';
import {desktopFilePath,desktopFileLabel,generatedDesktopFiles,desktopDeletionPlan,deleteDesktopFiles} from './desktop-files.js';
import {fileIcon} from './windows-xp/file-icons.js';
import {shellIcon} from './windows-xp/shell-icon.js';
import {SimulatedListeners} from './simulated-listeners.js';
import {materializeBoundFiles} from './server-binder.js';
import {StartupModel} from './startup-model.js';
import {launchStartupFiles} from './startup-launch.js';
import {createDesktopNotifications} from './notifications/desktop.js';
import {createFormatSession} from './format-session.js';
import {createProjectSwitcher,installSimulatorReset} from './project-switcher.js';
import {installHostHelp} from './host-help.js';
import {installFullscreenToolbar} from './fullscreen-toolbar.js';
import {createSettingsButton,createToolbarPicker} from './host-settings.js';
import {watchDesktopPage,watchDesktopFocus} from './desktop-lifecycle.js';

const renderKey='trojan-simulator-render-mode-v1';
const saved=(key,fallback)=>readPreference(key,'-trojan-emulator-'+key.replace('trojan-simulator-',''),fallback);
const save=(key,value)=>{try{writePreference(key,value);}catch{}};
const select=(label,options,value)=>{const n=el('select',{'aria-label':label},...options.map(([value,text])=>el('option',{value,text})));n.value=options.some(o=>o[0]===value)?value:options[0][0];return n;};

function createWinamp(wm,openPlayerSettings){
 const entry={id:'winamp',name:'Winamp',file:'Winamp',icon:'/winamp/icon.ico',shortcutOverlay:true};
 // The main frame owns the process and taskbar entry, even with a detached playlist.
 const width=344,height=333;
 let frame;
 const send=(type,data)=>frame?.contentWindow?.postMessage({type,...data},location.origin);
 function launch(){
  const existing=wm.windows.get(entry.id);
  if(existing){wm.restore(entry.id);return existing;}
  const w=wm.open({id:entry.id,title:entry.name,icon:entry.icon,captionIcon:null,
   className:'xp-dialog winamp-window',width,height,processName:'winamp.exe'});
  frame=el('iframe',{title:entry.name,src:'/winamp/',allow:'autoplay; encrypted-media',referrerPolicy:'no-referrer'});
  w.content.append(frame);
  // A fixed desktop coordinate space keeps captured pointer positions stable.
  // Clip the frame to the actual panels so the space between them stays usable.
  let x=w.x,y=w.y;
  function available(){
   const width=wm.stage.clientWidth,height=wm.stage.clientHeight;
   if(!width||!height)return;
   Object.assign(frame.style,{width:width+'px',height:height+'px'});
   send('winamp:available',{width,height,x:w.x,y:w.y,active:wm.active===entry.id});
  }
  const activation=new MutationObserver(changes=>{
   if(w.x!==x||w.y!==y)available();
   if(changes.some(change=>change.attributeName==='class'))send('winamp:active',{active:wm.active===entry.id});
  });
  activation.observe(w.node,{attributes:true,attributeFilter:['class','style']});
  frame.addEventListener('load',available);
  const observer=new ResizeObserver(available);
  observer.observe(wm.stage);
  function layout({rects,shaded}){
   // Player, playlist, About and the login privacy notice.
   if(!Array.isArray(rects)||rects.length<1||rects.length>4)return;
   const path=[];
   for(const rect of rects){
    if(!rect||![rect.x,rect.y,rect.width,rect.height].every(Number.isFinite)||
       rect.width<=0||rect.width>420||rect.height<=0||rect.height>600||
       rect.x<0||rect.y<0||rect.x+rect.width>wm.stage.clientWidth+1||rect.y+rect.height>wm.stage.clientHeight+1)return;
    path.push(`M${rect.x} ${rect.y}h${rect.width}v${rect.height}h-${rect.width}Z`);
   }
   wm.setBounds(w,rects[0]);
   x=w.x;y=w.y;
   w.chrome.setAttribute('aria-expanded',String(!shaded));
   Object.assign(frame.style,{left:-x+'px',top:-y+'px',clipPath:'path("'+path.join(' ')+'")'});
  }
  const receive=event=>{
   if(event.origin!==location.origin||!frame?.contentWindow||event.source!==frame.contentWindow)return;
   const type=event.data?.type;
   if(type==='winamp:layout'){layout(event.data);return;}
   if(frame.closest('[hidden],[inert]'))return;
   if(type==='winamp:settings')openPlayerSettings(frame);
   else if(type==='winamp:close'&&!w.closeDisabled)wm.requestClose(entry.id);
   else if(type==='winamp:minimize')wm.minimize(entry.id);
   else if(type==='winamp:focus'){
    document.querySelector('.desktop-menu')?.dismiss();
    if(wm.active!==entry.id)wm.focus(entry.id);
   }
  };
  window.addEventListener('message',receive);
  (w.disposers??=[]).push(()=>{
   activation.disconnect();
   observer.disconnect();
   frame.removeEventListener('load',available);
   window.removeEventListener('message',receive);
   send('winamp:dispose');
   frame=null;
  });
  return w;
 }
 return {entry,launch,suspend:()=>send('winamp:suspend')};
}

// App factories and scenarios are injected by each project. No project imports.
export function createDesktop({root,title,projectId,projectIcon,programs,createSession,projectFiles=[],desktopCells={},projectRendering=false,WindowManagerClass=WindowManager,netcatOptions={}}){
 if(!projectId||!/^[-a-z0-9_/\.]{1,100}$/.test(projectId))throw Error('A stable project ID is required for session storage');
 const simulatorReset=installSimulatorReset();
 if(simulatorReset.recovery)return {ready:simulatorReset.recovery};
 document.title=title+' · Trojan Simulator';let scale=1,session,fileSystem,servers,processes,ftp,telnet,socks,http,formatSession;
 let refreshScenarios=()=>{};
 const shell=el('section',{class:'desktop-shell',translate:false,'aria-busy':'true'});
 const projectRenderKey=renderKey+':'+projectId;
 const render=select('Project rendering',[['enhanced','Enhanced'],['original','Original']],saved(projectRenderKey,saved(renderKey,'enhanced')));
 render.hidden=!projectRendering;
 const zoom=select('Desktop scale',[['1','100 %'],['1.25','125 %'],['1.5','150 %'],['2','200 %']],'1');
 const theme=select('Desktop theme',DESKTOP_THEME_OPTIONS,getDesktopSettings().defaultTheme);
 const renderControl=createToolbarPicker(render,'wand-magic-sparkles','Choose Enhanced rendering for clearer interfaces or Original rendering for their historical appearance.');
 renderControl.node.hidden=!projectRendering;
 const zoomControl=createToolbarPicker(zoom,'magnifying-glass','Change the scale of the simulated desktop and its windows.');
 const themeControl=createToolbarPicker(theme,'palette','Choose the Windows theme used by the simulated desktop.');
 const settingsControl=createSettingsButton(shell,simulatorReset);
 const actions=el('div',{class:'desktop-actions'},renderControl.node,zoomControl.node,themeControl.node,settingsControl.button);
 const projectSwitcher=createProjectSwitcher({projectId,title,icon:projectIcon||programs[0]?.icon,beforeNavigate:async()=>{
  await ready;if(!await recoverForHostAction())return false;return flush();
 }});
 const header=el('header',{class:'desktop-header'},el('div',{class:'desktop-breadcrumb'},
  el('button',{type:'button',class:'desktop-home','aria-label':'Trojan Simulator — choose a simulation',
   'data-help':'Return to the simulation chooser.',onclick:projectSwitcher.openChooser},
   el('img',{class:'desktop-brand-icon',src:'/shared/assets/trojan-simulator/trojan-horse.png',alt:'',width:28,height:28,draggable:false}),el('span',{text:'Trojan Simulator'})),
  el('span',{class:'desktop-breadcrumb-separator','aria-hidden':'true',text:'/'}),projectSwitcher.node),actions);
 shell.append(header);
 const viewport=el('div',{class:'desktop-viewport'}),stage=el('div',{class:'workspace'}),icons=el('div',{class:'desktop-icons'});
 const mark=el('div',{class:'desktop-watermark',hidden:!getDesktopSettings().showWatermark},el('strong',{text:title}),
  el('span',{class:'watermark-product',text:'Trojan Simulator'}),el('span',{text:BUILD.version}),
  el('span',{text:BUILD.date+' · Build '+BUILD.number}));
 stage.append(icons,mark);viewport.append(stage);
 const tasks=el('div',{class:'task-buttons'}),start=el('button',{class:'start-button','aria-label':'Start','aria-haspopup':'menu'},el('span',{class:'start-flag','aria-hidden':'true'}),el('span',{class:'start-word',text:'start'}));
 const tray=createSystemTray();
 const taskbar=el('footer',{class:'taskbar'},start,tasks,tray.node);
 const surface=el('div',{class:'desktop-flip-surface'},viewport,taskbar);
 const resolutionSurface=el('div',{class:'desktop-resolution-surface'},surface);
 const machine=el('div',{class:'desktop-machine'},resolutionSurface);shell.append(machine);root.replaceChildren(shell);
 installSelectionTint(root.ownerDocument||document);
 const hostHelp=installHostHelp(shell);
 const balloons=createTrayBalloon({host:machine,tray});
 const wm=new WindowManagerClass(stage,tasks,()=>scale);let toastTimer;
 const notifications=createDesktopNotifications({wm,tray,host:machine});
 const startup=new StartupModel({servers:()=>servers?.model.records.values()||[],
  pathFor:record=>servers?.runtimePathFor(record)||null,fileAt:path=>fileSystem?.stat(path)||null});
 const notify=text=>{shell.querySelector('.simulation-toast')?.remove();const toast=el('div',{class:'simulation-toast',role:'status',text});shell.append(toast);clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.remove(),5500);};
 let refreshRecovery=()=>{};
 const effects=createDesktopEffects({shell,getTheme:()=>theme.value,setTheme:value=>{theme.value=value;applyTheme();},onChange:()=>refreshRecovery()});
 const store=createSessionStore(projectId,{onError:notify}),savedSession=store.read();
 let saving=false,disposed=false,historyCached=false,saveTimer,soundRecorder,dock;
 const power=createDesktopPower({machine,viewport,taskbar,
  onRestart:()=>{notifications.resume();bonus.resume();criticalShutdown.resume();session.resume?.();soundRecorder?.resume();balloons.prepareSound();launchStartupFiles(startup,{fileSystem,servers});session.desktopEntered?.();flush();},
  onResume:()=>{notifications.resume();bonus.resume();criticalShutdown.resume();session.resume?.();soundRecorder?.resume();bonus.afterRestore();session.desktopEntered?.();flush();},
  onShutdown:()=>performPower('shutdown'),onChange:()=>{syncMachine();syncTesterClock();refreshRecovery();if(saving&&!disposed)flush();}});
 const unsubscribeSettings=subscribeDesktopSettings(settings=>{
  mark.hidden=!settings.showWatermark;
  power.refreshAccount();
 });
 const environment=createDesktopDisplay({machine,surface,icons,start,taskbar,clock:tray.node.querySelector('time'),sharedRecovery:true,onChange:state=>{
  if(!state.taskManagerEnabled)for(const id of ['shared-task-manager-run','shared-task-manager-confirm','shared-task-manager'])wm.close(id);
  syncMachine();resize();schedule();refreshRecovery();
 }});
 const offlineBrowser=createOfflineBrowser({wm,socks:()=>socks,http:()=>http,ftp:()=>ftp,serviceLabel:title,notify});
 const resolution=createDesktopResolution({machine,surface:resolutionSurface,wm,zoom,onChange:()=>{resize();schedule();}});
 const desktopServices={audio:desktopAudio,clock:desktopClock,display:environment,browser:offlineBrowser,resolution,startup,notifications,recovery:{refresh:()=>refreshRecovery()}};
 const syncMachine=()=>{const blocked=power.active||!environment.snapshot().monitorOn;viewport.inert=blocked;taskbar.inert=blocked;if(blocked)dock?.reset();};
 const volumeControl=createDesktopVolume({wm,tray,onReconnect:()=>recoverAudio('reconnect')});
 const launchExplorer=()=>processes?.launchExplorer();
 const documents=createDocuments({wm,onExplore:launchExplorer,captureScope:projectId,isWritable:()=>store.writable&&!disposed,openWave:path=>soundRecorder.openFile(path)});
 desktopServices.documents=documents;
 const myComputer=createMyComputer({wm,onExplore:launchExplorer,explorerRunning:()=>processes.explorerRunning,getFileSystem:()=>fileSystem,openWave:path=>soundRecorder.openFile(path),openProgram:path=>{
  const file=fileSystem.stat(path);
  if(file?.bonusId)return bonus.launchFile(file.bonusId);
  try{return sharedApps.has(file?.programId)?desktopServices.launchApplication(path):session?.openFile?.(path);}
  catch(error){return showMessageBox(wm,{id:'shared-application-error',title:'Windows',message:error.message,kind:'error'});}
 }});
 desktopServices.myComputer=myComputer;
 desktopServices.networkPlaces=myComputer.networkPlaces;
 desktopServices.setCDTrayOpen=open=>myComputer.setTrayOpen(open);
 const performPower=action=>{
  if(formatSession?.active)return;
  if(power.active)return;
  power.prepareSound(action);balloons.reset();notifications.suspend();const menu=document.querySelector('.desktop-menu');if(menu&&!desktopHostControl(menu,shell))menu.dismiss();volumeControl.closePopup();
  about.pauseMusic();modplug.pausePlayback();
  // Only hibernation preserves live applications. Logoff ends the user session;
  // selecting the account starts enabled startup files in a fresh session.
  if(action==='hibernate'){
   winamp.suspend();bonus.suspend();criticalShutdown.suspend();session.suspend?.();soundRecorder?.suspend();
  }else{
   effects.reset();environment.reset();resolution.reset();bonus.reset();criticalShutdown.reset();servers.stopAll();
   soundRecorder?.reset();wm.reset();ftp.reset();telnet.reset();socks.reset();processes.reset();session.dispose?.();desktopServices.netcat.reset();
   session=createSession({wm,notify,reset,servers,fileSystem,processes,ftp,effects,powerActions,desktopServices});refreshScenarios();
  }
  power.transition(action);flush();
 };
 const powerActions=Object.fromEntries(['shutdown','poweroff','hibernate','reboot','logoff'].map(action=>[action,()=>performPower(action)]));
 const shutdown=(restart=false)=>performPower(restart?'reboot':'shutdown');
 const bonus=createBonus({wm,browser:offlineBrowser,tray,documents,onExplore:launchExplorer,getFormatSession:()=>formatSession,addProgram:p=>addProgram(p),removeProgram:id=>removeProgram(id),prepareSound:power.prepareSound,onShutdown:()=>shutdown(),onRestart:()=>shutdown(true),onMusicStart:()=>{about.pauseMusic();modplug.pausePlayback();},onProcessChange:()=>processes?.sync(),
  recovery:{explorerStopped:()=>processes?.explorerRunning===false&&!power.active,launchExplorer,active:()=>{
   const state=environment.snapshot();
   return effects.active()||state.flipHorizontal||state.flipVertical||['icons','start','clock','taskbar','monitorOn','taskManagerEnabled'].some(key=>state[key]===false)||session?.hasDisruptiveEffects?.()===true;
  },reset:async()=>{try{await session?.recoverEffects?.();}finally{effects.reset();environment.reset();wm.changed();}}}
 });
 refreshRecovery=()=>bonus.refreshRecovery();
 const unsubscribeRecovery=wm.subscribe(refreshRecovery);
 const criticalShutdown=createCriticalShutdown({wm,prepareSound:power.prepareSound,onShutdown:()=>shutdown(true)});
 processes=new ProcessModel({windows:()=>wm.windows.values(),backgrounds:()=>[...bonus.processes(),...(servers?.processes()||[]),...(desktopServices.netcat?.processes()||[]),...(session?.processes?.()||[])],closeWindow:id=>wm.close(id),requestClose:id=>wm.requestClose(id),onCriticalExit:criticalShutdown.start,
  onExplorerChange:running=>{
   machine.classList.toggle('explorer-stopped',!running);
   start.disabled=!running;
   syncDock();
   if(!running){
    const menu=document.querySelector('.desktop-menu');
    if(menu?.menuAnchor&&(taskbar.contains(menu.menuAnchor)||icons.contains(menu.menuAnchor)||!menu.menuAnchor.isConnected))menu.dismiss();
    volumeControl.closePopup();balloons.reset();selection?.restore([]);
   }
   resize();refreshRecovery();schedule();
  }});
 wm.availablePhysicalMemoryKB=()=>processes.stats.available;
 const about=createAbout({wm});
 const crystalClearAbout=createCrystalClearAbout(wm);
 const themeShortcuts=()=>theme.value==='crystal-clear'?[crystalClearAbout.entry]:[];
 const license=createLicense({wm});
 const fixedStartPrograms=[license.entry,about.entry];
 const changelog=createChangelog({wm});
 const notepad=new Notepad(wm,{id:'shared-notepad',title:'Untitled - Notepad',content:'',icon:'/shared/windows-xp/hires/notepad.png',getFileSystem:()=>fileSystem});
 notepad.entry={id:'shared-notepad',name:'Notepad',file:'notepad.exe',icon:'/shared/windows-xp/hires/notepad.png',desktop:false};
 const wordpad=new WordPad(wm,{id:'shared-wordpad',title:'Document - WordPad',content:''});
 wordpad.entry={id:'shared-wordpad',name:'WordPad',file:'wordpad.exe',icon:'/shared/windows-xp/hires/rtf.png',desktop:false};
 const calculator=createCalculator({wm});
 const componentTester=createComponentTester({wm,balloons});
 // A restored run advances only while its project desktop is live.
 function syncTesterClock(){
  if(!saving||disposed||historyCached||power.active||formatSession?.active)componentTester.suspend();
  else componentTester.resume();
 }
 soundRecorder=createSoundRecorder({wm,fileSystem:()=>fileSystem,recordings:()=>desktopServices.recordings,audio:desktopAudio,notify});
 const commandPrompt=createCommandPrompt({wm,openDebug:id=>processes.launchFrom('window:'+id,()=>componentTester.launch(id)),
  processCommands:processes,fileSystem:()=>fileSystem,ftp:()=>ftp,telnet:()=>telnet,netcat:()=>desktopServices.netcat,networkStatus:()=>({ports:ports.snapshot(),servers:servers.model.records,ftp:ftp.configs,telnet:telnet?.configs,socks:socks?.config,flows:ftp.network.flows,sin:wm.windows.has('sin')?session?.apps?.sin?.state?.sin:null})});
 desktopServices.launchNotepad=()=>notepad.launch();
 desktopServices.launchWordPad=()=>wordpad.launch();
 desktopServices.launchCalculator=()=>launch(calculator.entry.id);
 desktopServices.launchSoundRecorder=()=>launch(soundRecorder.entry.id);
 desktopServices.launchCommandPrompt=()=>commandPrompt.launch();
 desktopServices.launchTelnetClient=()=>{const w=commandPrompt.launch();w.submitCommand('telnet');return w;};
 desktopServices.launchTelnet=(host,port)=>commandPrompt.launchTelnet(host,port);
 const modplug=createModPlugPlayer({wm,tray});
 const winamp=createWinamp(wm,settingsControl.openPlayer);
 const taskManager=createTaskManager({wm,processes,startup,programs:()=>[...desktopPrograms,...fixedStartPrograms,notepad.entry,wordpad.entry,calculator.entry,soundRecorder.entry,commandPrompt.entry,offlineBrowser.entry],launchProgram:id=>launch(id),
  canOpen:()=>environment.snapshot().taskManagerEnabled,
  onBlocked:()=>showMessageBox(wm,{id:'shared-task-manager-disabled',title:'Task Manager',message:'Task Manager has been disabled on this computer. Enable CtrlAltDel in SubSeven to open it again.',kind:'error',buttons:['OK']})});
 const sharedApps=new Map([documents,myComputer,myComputer.networkPlaces,bonus,taskManager,about,crystalClearAbout,changelog,license,notepad,wordpad,calculator,soundRecorder,commandPrompt,modplug,winamp,offlineBrowser].map(app=>[app.entry.id,app]));
 for(const app of sharedApps.values())if(app.entry.desktop===false||app.entry.shortcutOverlay){
  const file=SHARED_APPLICATION_FILES.find(file=>file.programId===app.entry.id);
  if(file)app.entry.shortcutTarget=file.path;
 }
 // The shell owns the default order; application icons in the next column keep
 // their project-defined cells. Saved custom positions are migrated separately.
 [myComputer,myComputer.networkPlaces,documents,modplug,taskManager,bonus,winamp].forEach((app,row)=>{
  app.entry.desktopPreviousCell={column:0,row};
  app.entry.desktopCell=desktopCells[app.entry.id]||app.entry.desktopPreviousCell;
 });
 const desktopPrograms=[...programs,...[...sharedApps.values()].map(app=>app.entry).filter(p=>p.desktop!==false)];
 const allPrograms=()=>[
  ...desktopPrograms.filter(p=>p.allPrograms!==false&&p!==documents.entry&&p!==changelog.entry).map(p=>p===bonus.entry?{...p,children:bonus.menuItems}:p),
  notepad.entry,wordpad.entry,calculator.entry,soundRecorder.entry,commandPrompt.entry,offlineBrowser.entry
 ];
 const visiblePrograms=new Map();
 const virtualDesktopPrograms=new Map();
 const launch=id=>{if(power.active||!environment.snapshot().monitorOn)return;const app=sharedApps.get(id)||session.apps[id]||desktopPrograms.find(p=>p.id===id)||virtualDesktopPrograms.get(id);if(app&&formatSession?.missing(app.entry||app))return showMessageBox(wm,{id:'format-file-missing',title:'Windows',message:'Windows cannot find the specified file.',kind:'error'});if(app?.launch)return app.launch();if(app?.directory){const path=desktopFilePath(fileSystem,app);if(path)return myComputer.openFile(path);}};
 desktopServices.openFile=path=>myComputer.openFile(path);
 desktopServices.launchApplication=path=>{
  const file=resolveApplicationFile(fileSystem,path);
  return sharedApps.has(file.programId)?launch(file.programId):session.openFile?.(file.path);
 };
 const launchFromExplorer=id=>processes.launchFrom('explorer',()=>launch(id));
 const projectDockPrograms=programs.filter(p=>p.startPinned!==false&&!p.directory);
 const dockTemplate=[myComputer.entry.id,documents.entry.id,bonus.entry.id,null,modplug.entry.id,winamp.entry.id,commandPrompt.entry.id,
  ...(projectDockPrograms.length?[null,...projectDockPrograms.map(p=>p.id)]:[])];
 let dockOrder,dockEntries,renderedDockItems=[];
 function refreshDockItems(){
  dockEntries=dockCatalog(visiblePrograms,allPrograms());
  if(dockOrder&&saving&&!formatSession?.active)dockOrder=dockOrder.filter(id=>id===null||dockEntries.entries.has(id));
  if(!dock)return;
  const items=dockItems(dockOrder??dockTemplate,dockEntries);
  if(!sameDockItems(items,renderedDockItems)){
   renderedDockItems=items;
   dock.setItems(items);
  }
 }
 function syncDock(){
  if(disposed||theme.value!=='crystal-clear'||!processes.explorerRunning||formatSession?.active){
   dock?.dispose();
   dock=undefined;
   return;
  }
  if(dock)return;
  renderedDockItems=dockItems(dockOrder??dockTemplate,dockEntries);
  dock=createCrystalClearDock({
   items:renderedDockItems,
   getOtherPrograms:()=>dockEntries.otherPrograms.map(dockShortcut),
   onChange(items){
    renderedDockItems=items;
    const ids=items.map(item=>item?.id??null);
    dockOrder=ids.length===dockTemplate.length&&ids.every((id,i)=>id===dockTemplate[i])?undefined:ids;
    schedule();
   },
   onReset:()=>dockItems(dockTemplate,dockEntries),
   onLimit:()=>notify('RocketDock can hold up to '+MAX_DOCK_ITEMS+' items, including separators.'),
   onLaunch(id){
    const entry=dockEntries.entries.get(id);
    if(!entry||power.active||!environment.snapshot().monitorOn||!processes.explorerRunning||formatSession?.active)return;
    if(!visiblePrograms.has(id)&&entry.launch)return processes.launchFrom('explorer',entry.launch);
    return launchFromExplorer(id);
   }
  });
  stage.append(dock.node);
 }
 let selection;
 const iconFor=p=>{
  const icon=el('button',{class:'desktop-icon','data-program':p.id,'data-position':p.desktopPosition,
   'data-default-column':p.desktopCell?.column,'data-default-row':p.desktopCell?.row,'data-locked':p.desktopLocked?'true':undefined,
   'aria-label':p.name+' — '+p.file,'data-help-style':'file','data-help':p.shortcutTarget?'Shortcut to '+p.shortcutTarget:p.file,ondblclick:()=>launchFromExplorer(p.id)},shellIcon(p.icon,!!p.shortcutTarget||p.shortcutOverlay),el('span',{text:desktopFileLabel(p)}));
  if(p.desktopPosition)icon.style.setProperty('--desktop-slot',String(p.desktopSlot??0));
  return icon;
 };
 const addProgram=input=>{const p={userGenerated:true,...input};desktopPrograms.push(p);icons.append(iconFor(p));selection?.refresh();fileSystem?.refreshDesktop();};
 const removeProgram=id=>{const index=desktopPrograms.findIndex(p=>p.id===id);if(index>=0)desktopPrograms.splice(index,1);[...icons.children].find(n=>n.dataset.program===id)?.remove();selection?.refresh();fileSystem?.refreshDesktop();};
 const ports=new SimulatedListeners();
 for(const port of [135,139,445])ports.claim('windows-tcp-'+port,{port,name:'Windows system service'});
 for(const port of [137,138,1900])ports.claim('windows-udp-'+port,{port,protocol:'UDP',name:'Windows system service'});
 desktopServices.ports=ports;
 const serverPath=id=>[...fileSystem?.entries.values()||[]].find(entry=>entry.programId===id&&entry.serverRole!=='installed')?.path;
 servers=createServerDesktop({wm,notify,addProgram,removeProgram,ports,getPath:serverPath,getFileSystem:()=>fileSystem,onStartupConflict:({record,error,conflict})=>{
  const fileName=servers.runtimePathFor(record)?.split('\\').pop()||record.name;
  const owner=conflict?.owner?.startsWith('sub7:')?servers.model.records.get(conflict.owner.slice(5)):null;
  const ownerName=(owner&&servers.runtimePathFor(owner)?.split('\\').pop())||owner?.name||conflict?.name||'another program';
  balloons.show({title:'Startup program could not be started',
   message:fileName+' could not be started automatically because '+ownerName+' is already listening on port '+error.port+'.\n\nClose the other program or choose a different port, then try again.'});
 },onLaunch:(record,path)=>{
  try{const result=materializeBoundFiles({fileSystem,serverPath:path,bound:record.settings.bound,openFile:desktopServices.openFile});if(result.errors.length)throw Error(result.errors.join('\n'));}
  catch(error){showMessageBox(wm,{id:'server-binder-error',title:record.name,message:error.message,kind:'error',buttons:['OK']});}
 }});
 fileSystem=connectFileSystem({documents:documents.model,programs:()=>desktopPrograms,servers,extraFiles:()=>[...SHARED_APPLICATION_FILES,...projectFiles,...bonus.files.map(file=>({...file,path:DESKTOP_PATH+'\\Bonus\\'+file.name,kind:'file',source:'bonus'}))]});
 documents.bindFileSystem(fileSystem);
 const recordings=createAudioRecordings({fileSystem,scope:projectId,isWritable:()=>store.writable,onChange:()=>wm.changed()});
 desktopServices.recordings=recordings;
 ftp=new VirtualFTP(fileSystem,id=>servers.model.records.get(id)?.running===true,{ports,firewallAllows:id=>servers.model.records.get(id)?.firewall==='allowed'});
 desktopServices.transferFiles={
  read:(path,cwd)=>fileSystem.readBytes(resolveCommandPath(path,cwd)),
  write:(path,cwd,bytes)=>fileSystem.writeBytes(resolveCommandPath(path,cwd),bytes)
 };
 desktopServices.netcat=createNetcat({...netcatOptions,files:desktopServices.transferFiles,ports,network:ftp.network,identity:NETWORK_IDENTITY});
 socks=new VirtualSocks({network:ftp.network,ports});
 http=new VirtualHTTP({network:ftp.network});
 telnet=new VirtualTelnet(fileSystem,id=>{const r=servers.model.records.get(id);return r?.running===true&&r.firewall==='allowed';},{network:ftp.network,ports,ftp,socks,http,servers:servers.model});
 desktopServices.socks=socks;desktopServices.telnet=telnet;desktopServices.http=http;
 const unsubscribeProcesses=wm.subscribe(()=>queueMicrotask(()=>processes.sync()));
 const unsubscribeServers=servers.subscribe(()=>{processes.sync();ftp.prune();ftp.changed();telnet.prune();telnet.changed();startup.sync();});
 const resetSession=clearProject=>{
  soundRecorder.reset();
  if(clearProject){session.cancelRecordings?.();void recordings.reset().catch(error=>notify(error.message));}
  effects.reset();resolution.reset();balloons.reset();notifications.reset();
  document.querySelector('.desktop-menu')?.dismiss();volumeControl.closePopup();bonus.reset();criticalShutdown.reset();documents.reset(clearProject);power.reset();environment.reset();desktopAudio.reset();desktopClock.reset();wm.reset();ftp.reset();telnet.reset();socks.reset();modplug.reset();
  if(clearProject){dockOrder=undefined;offlineBrowser.reset();fileSystem.reset();servers.reset();startup.reset();session.reset?.();refreshDockItems();}else servers.stopAll();
  processes.reset();session.dispose?.();desktopServices.netcat.reset();session=createSession({wm,notify,reset,servers,fileSystem,processes,ftp,effects,powerActions,desktopServices});refreshScenarios();
 };
 const reset=()=>{if(formatSession?.active){void formatSession.rollback();return;}if(!store.writable)return notify('Reload this tab before resetting the environment changed in another tab.');saving=false;resetSession(true);selection?.restore([]);selection?.resetLayout();saving=true;syncTesterClock();session.desktopEntered?.();flush();notify('Environment reset.');};
 session=createSession({wm,notify,reset,servers,fileSystem,processes,ftp,effects,powerActions,desktopServices});
 const refreshDesktopIcons=()=>{
  visiblePrograms.clear();virtualDesktopPrograms.clear();
  for(const p of desktopPrograms){
   if(formatSession?.hideIcon(p.id))continue;
   const path=desktopFilePath(fileSystem,p),file=path&&fileSystem.stat(path);
   if((p.userGenerated||p.id.startsWith('generated-server-'))&&(!file||servers.model.records.get(p.id)?.sourcePresent===false))continue;
   visiblePrograms.set(p.id,file?.userGenerated?{...p,name:file.name,file:file.name,desktopPath:file.path}:{...p,desktopPath:path});
  }
  for(const file of generatedDesktopFiles(fileSystem)){
   if(file.programId&&visiblePrograms.has(file.programId))continue;
   const id='virtual-desktop-'+(file.sessionId||file.documentId||file.path.toLowerCase());
   const p={id,name:file.name,file:file.name,desktopPath:file.path,userGenerated:true,directory:file.kind==='directory',icon:fileIcon(file),launch:()=>desktopServices.openFile(file.path)};
   virtualDesktopPrograms.set(id,p);visiblePrograms.set(id,p);
  }
  for(const node of [...icons.children])if(!visiblePrograms.has(node.dataset.program))node.remove();
  for(const p of visiblePrograms.values()){
   let node=[...icons.children].find(node=>node.dataset.program===p.id);
   if(!node){node=iconFor(p);icons.append(node);}
   node.dataset.filePath=p.desktopPath||'';node.dataset.help=p.shortcutTarget?'Shortcut to '+p.shortcutTarget:p.file;node.setAttribute('aria-label',p.name+' — '+p.file);
   node.querySelector('span').textContent=desktopFileLabel(p);node.querySelector('img').src=p.icon;
  }
  selection?.refresh();
  refreshDockItems();
 };
 const deleteSelected=ids=>{
  const paths=ids.map(id=>visiblePrograms.get(id)?.desktopPath).filter(Boolean);
  let entries;try{entries=desktopDeletionPlan(fileSystem,paths,servers);}catch(error){showMessageBox(wm,{id:'desktop-delete-error',processId:'explorer',title:'Error Deleting File or Folder',message:error.message,kind:'error',buttons:['OK']});return;}
  if(!entries.length)return;
  showMessageBox(wm,{id:'desktop-delete-confirm',processId:'explorer',title:'Confirm File Delete',kind:'question',buttons:['Yes','No'],
   message:entries.length===1?'Are you sure you want to delete "'+entries[0].name+'"?':'Are you sure you want to delete these '+entries.length+' items?',
   onChoice:choice=>{if(choice!=='Yes')return;try{const removed=deleteDesktopFiles(fileSystem,paths,servers);for(const file of removed)if(file.programId&&!servers.model.records.has(file.programId))removeProgram(file.programId);}catch(error){showMessageBox(wm,{id:'desktop-delete-error',processId:'explorer',title:'Error Deleting File or Folder',message:error.message,kind:'error',buttons:['OK']});}}
  });
 };
 refreshDesktopIcons();
 const unsubscribeDesktopFiles=fileSystem.subscribe(()=>{refreshDesktopIcons();startup.sync();});
 const draggedShortcuts=ids=>ids.filter(id=>visiblePrograms.has(id)).map(id=>dockShortcut(visiblePrograms.get(id)));
 const dockDropTarget={
  externalDrag:(point,ids)=>dock?.externalDrag(point,draggedShortcuts(ids)),
  externalDrop:(point,ids)=>dock?.externalDrop(point,draggedShortcuts(ids)),
  cancelExternalDrag:()=>dock?.cancelExternalDrag()
 };
 selection=installDesktopSelection(stage,icons,launchFromExplorer,{enabled:()=>processes.explorerRunning,
  getDropTarget:()=>dock&&!dock.node.closest('[inert]')?dockDropTarget:null,
  onLayoutChange:()=>schedule(),onDelete:deleteSelected,onContextMenu:({item,ids,event})=>{
  document.querySelector('.desktop-menu')?.dismiss();
  const paths=ids.map(id=>visiblePrograms.get(id)?.desktopPath);
  if(paths.some(path=>!path))return;
  try{if(!desktopDeletionPlan(fileSystem,paths,servers).length)return;}catch{return;}
  openDesktopMenu(item,[el('button',{role:'menuitem',text:'Delete',onclick:()=>deleteSelected(ids)})],'tray-menu',{point:{x:event.clientX,y:event.clientY}});
 }});
 const iconAreaObserver=new ResizeObserver(()=>selection.layout());iconAreaObserver.observe(mark);iconAreaObserver.observe(icons);
 // Availability belongs to the injected project. Stable IDs re-resolve an
 // action after recovery; legacy adapters without IDs retain their array slot.
 const scenarioAvailable=item=>{try{return !!item&&item!=='-'&&typeof item.action==='function'&&(item.available===undefined||(typeof item.available==='function'?item.available():item.available===true));}catch{return false;}};
 const scenarioEntries=()=>{
  const entries=[];for(const [index,item]of (Array.isArray(session?.scenarios)?session.scenarios:[]).entries()){
   if(item==='-'){if(entries.length&&entries.at(-1)!=='-')entries.push('-');}
   else if(scenarioAvailable(item))entries.push({item,index,key:typeof item.id==='string'?'id:'+item.id:'index:'+index});
  }
  if(entries.at(-1)==='-')entries.pop();return entries;
 };
 let scenarioMenu,scenarioSession,scenarioSignature='',unsubscribeScenarios=()=>{};
 const scenarioButton=el('button',{class:'desktop-control-group desktop-scenario-control','aria-label':'Scenario','aria-haspopup':'menu',hidden:true,'data-help':'Open the available scenarios for this simulation.',onclick:e=>{
  refreshScenarios();const entries=scenarioEntries();if(!entries.length)return;
  scenarioMenu=simulatorMenu(e.currentTarget,entries.map(entry=>entry==='-'?entry:{...entry.item,action:async()=>{
   const resolve=()=>scenarioEntries().find(current=>current!=='-'&&current.key===entry.key)?.item;
   if(!resolve()||!await recoverForHostAction())return;
   if(power.active){power.reset();notifications.resume();bonus.resume();criticalShutdown.resume();session.resume?.();bonus.afterRestore();}
   const current=resolve();if(current)await current.action();refreshScenarios();
  }}));
 }},el('span',{class:'desktop-control-addon','aria-hidden':'true'},el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/circle-radiation.svg',alt:'',width:16,height:16,draggable:false})),el('span',{class:'desktop-control-label',text:'Scenario'}));
 refreshScenarios=()=>{
  const changed=scenarioSession!==session;
  if(changed){unsubscribeScenarios();scenarioSession=session;unsubscribeScenarios=session?.subscribeScenarios?.(refreshScenarios)||(()=>{});}
  const entries=scenarioEntries(),signature=entries.map(entry=>entry==='-'?'-':entry.key+'\n'+entry.item.label).join('\n');
  scenarioButton.hidden=!entries.length;
  if(changed||signature!==scenarioSignature){scenarioMenu?.dismiss();scenarioMenu=null;scenarioSignature=signature;}
 };
 refreshScenarios();
 const recoverForHostAction=async()=>{if(formatSession?.active)await bonus.cancelFormat();return !formatSession?.active;};
 let hostActionPending=false;
 const requestReset=async()=>{
  if(hostActionPending||disposed)return;hostActionPending=true;
  const returnFocus=document.querySelector('.desktop-menu')?.menuAnchor||document.activeElement;
  try{
   await ready;if(disposed)return;
   if(!await confirmDesktopAction(shell,{title:'Reset Environment',
    message:'Are you sure you want to reset the environment? All changes to the simulated environment will be permanently lost. This cannot be undone.',confirmLabel:'Reset Environment',returnFocus}))return;
   if(disposed)return;
   if(!store.writable)return notify('Reload this tab before resetting the environment changed in another tab.');
   if(!await recoverForHostAction()||disposed)return;
   reset();
  }finally{hostActionPending=false;}
 };
 const requestPower=async action=>{
  if(hostActionPending||disposed)return;hostActionPending=true;
  try{
   await ready;if(disposed||!await recoverForHostAction()||disposed)return;
   if(power.active)power.reset();performPower(action);
  }finally{hostActionPending=false;}
 };
 const confirmStartPower=action=>{
  const logoff=action==='logoff',id='start-power-'+action;
  if(wm.windows.has(id)){wm.restore(id);return;}
  const accept=logoff?'Log Off':'Turn Off';
  return showMessageBox(wm,{id,title:logoff?'Log Off Windows':'Turn Off Computer',processId:'explorer',kind:'question',
   message:logoff?'Do you want to log off Windows?':'What do you want the computer to do?',
   buttons:logoff?[accept,'Cancel']:[accept,'Restart','Cancel'],
   onChoice:choice=>{if(choice===accept)performPower(action);else if(choice==='Restart')performPower('reboot');}});
 };
 actions.append(scenarioButton,
  el('button',{class:'desktop-icon-action','aria-label':'Power','aria-haspopup':'menu','aria-expanded':'false','data-help':'Shut down, reboot, or reset the simulated environment.',onclick:event=>simulatorMenu(event.currentTarget,[
   {label:'Shutdown',action:()=>requestPower('shutdown')},{label:'Reboot',action:()=>requestPower('reboot')},'-',
   {label:'Reset Environment',action:requestReset}])},
   el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/power-off.svg',alt:'','aria-hidden':'true',width:16,height:16,draggable:false})),
  el('button',{class:'desktop-icon-action optional','aria-label':'Full screen','data-help':'Enter or leave full screen for the simulated desktop.',onclick:()=>{if(document.fullscreenElement)document.exitFullscreen();else shell.requestFullscreen?.().catch(()=>notify('Full screen is unavailable in this browser.'));}},
   el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/maximize.svg',alt:'','aria-hidden':'true',width:16,height:16,draggable:false})));
 start.onclick=()=>startMenu(start,{
  programs:allPrograms(),
  pinnedPrograms:[...programs.filter(p=>p.startPinned!==false),...desktopPrograms.filter(p=>p.startPinned),documents.entry,bonus.entry,...themeShortcuts()],
  fixedPrograms:fixedStartPrograms.map(p=>({id:p.id,name:desktopFileLabel(p),icon:p.icon})),
  launch:launchFromExplorer,reset:requestReset,confirmPower:confirmStartPower,
  closeAll:()=>{session.cancelLaunches?.();for(const w of [...wm.windows.values()])if(w.closable!==false&&!wm.ownerOf(w)?.blockUserClose)wm.requestClose(w.id);},
  switchProject:projectSwitcher.openChooser,
  openSource:()=>window.open(SOURCE_CODE_URL,'_blank','noopener,noreferrer')
 });
 taskbar.addEventListener('contextmenu',event=>{event.preventDefault();if(!event.target.closest('.tray-icon'))openDesktopMenu(taskbar,[el('button',{role:'menuitem',text:'Task Manager',onclick:()=>launchFromExplorer(taskManager.entry.id)})],'tray-menu',{point:{x:event.clientX,y:event.clientY}});});
 const taskShortcut=event=>{if(!desktopHostControl(event.target,shell)&&event.ctrlKey&&(event.shiftKey&&event.key==='Escape'||event.altKey&&event.key==='Delete')&&!power.active&&environment.snapshot().monitorOn){event.preventDefault();event.stopImmediatePropagation();taskManager.launch();}};
 document.addEventListener('keydown',taskShortcut,true);
 const resize=()=>{
  zoomControl.sync();
  const fit=resolution.layout(),desktopScale=resolution.current()?1:Math.min(Number(zoom.value),viewport.clientWidth/640);
  scale=fit*desktopScale;
  stage.style.width=(viewport.clientWidth/desktopScale)+'px';
  stage.style.height=(viewport.clientHeight/desktopScale)+'px';stage.style.transform=`scale(${desktopScale})`;
  selection?.layout();
  for(const w of wm.windows.values())if(w.maximized)wm.setBounds(w,{x:0,y:0,width:stage.clientWidth,height:stage.clientHeight});else wm.position(w,Math.min(w.x,Math.max(0,stage.clientWidth-w.width)),Math.min(w.y,Math.max(0,stage.clientHeight-wm.visibleHeight(w))));
 };
 const pinKey='trojan-simulator-fullscreen-toolbar-pinned-v1';
 const fullscreenToolbar=installFullscreenToolbar({shell,header,actions,pinned:saved(pinKey,'true')!=='false',
  savePinned:value=>save(pinKey,String(value)),onLayout:resize});
 // Rendering is a project capability, independent of desktop zoom and layout.
 const display=()=>{renderControl.sync();document.documentElement.dataset.renderMode=projectRendering?render.value:'enhanced';};
 render.onchange=()=>{save(projectRenderKey,render.value);display();};zoom.onchange=resize;
 const applyTheme=()=>{
  themeControl.sync();
  const desktopRoot=document.documentElement;
  if(desktopRoot.dataset.desktopTheme!==theme.value){
   desktopRoot.dataset.desktopTheme=theme.value;
   // Recreate the native scroll surface with the new palette. Browsers can
   // retain painted scrollbar parts when merely hiding and showing the control.
   for(const viewport of stage.querySelectorAll('[data-scrollbar-viewport][data-scrollbar-theme="desktop"]')){
    if(!viewport.getClientRects().length)continue; // Minimized windows have no painted bar and retain their offset.
    const replacement=viewport.cloneNode(false),top=viewport.scrollTop,left=viewport.scrollLeft;
    const focused=viewport.contains(document.activeElement)?document.activeElement:null;
    viewport.before(replacement);
    for(const child of [...viewport.childNodes]){
     if(replacement.moveBefore)replacement.moveBefore(child,null);
     else replacement.append(child);
    }
    viewport.remove();
    if(focused===viewport)replacement.focus({preventScroll:true});
    else if(focused&&document.activeElement!==focused)focused.focus({preventScroll:true});
    replacement.scrollTo(left,top);
   }
  }
  syncDock();
  document.querySelector('.desktop-menu')?.dismiss();
  refreshDesktopIcons();resize();
 };
 theme.onchange=()=>{effects.colors.clear(false);applyTheme();};window.addEventListener('resize',resize);applyTheme();display();
 const capture=options=>({desktop:{render:render.value,zoom:zoom.value,theme:theme.value,effects:effects.snapshot(),resolution:resolution.snapshot(),accountPicture:getAccountPicture(),selected:selection.snapshot(),iconPositions:selection.layoutSnapshot(),iconLayoutVersion:DESKTOP_ICON_LAYOUT_VERSION,rocketDock:dockOrder},startup:startup.snapshot(),
  project:session.snapshot?.(),browser:offlineBrowser.snapshot(),soundRecorder:soundRecorder.snapshot(),notifications:notifications.snapshot(),windows:captureWindows(wm,options),active:wm.active,documents:documents.snapshot(),fileSystem:fileSystem.snapshot(),servers:servers.snapshot(),serverSequence:servers.model.sequence,ftp:ftp.snapshot(),telnet:telnet.snapshot(),socks:socks.snapshot(),network:ftp.network.snapshot(),bonus:bonus.snapshot(),critical:criticalShutdown.snapshot(),power:power.snapshot(),processes:processes.snapshot?.(),modplug:modplug.snapshot(),audio:desktopAudio.snapshot(),clock:desktopClock.snapshot(),display:environment.snapshot()});
 let captureFailed=false;
 const hostPreferences=()=>({render:render.value,zoom:zoom.value,theme:theme.value});
 const flush=options=>{clearTimeout(saveTimer);if(!saving||disposed||historyCached||!store.writable)return false;try{const recovery=formatSession?.recoverySnapshot,result=store.write(recovery?{...recovery,desktop:{...recovery.desktop,...hostPreferences()}}:capture(options));captureFailed=false;return result===true;}catch{if(!captureFailed)notify('This desktop is too large to save. Close some windows before refreshing. The previous save is still available.');captureFailed=true;return false;}};
 const schedule=()=>{if(saving&&!disposed&&!historyCached){clearTimeout(saveTimer);saveTimer=setTimeout(flush,200);}};
 const open=async saved=>{
  let projectHandled=false;
  if(saved.id.startsWith('shared-task-manager')&&!environment.snapshot().taskManagerEnabled)return;
  if(saved.id==='start-power-logoff'||saved.id==='start-power-shutdown')return confirmStartPower(saved.id.slice('start-power-'.length));
  if(saved.recipe?.type==='notepad-about'&&saved.id===saved.parent+'-about')wm.windows.get(saved.parent)?.notepadAbout?.();
  else if(saved.id==='shared-notepad-save-as'&&saved.parent===notepad.id)wm.windows.get(notepad.id)?.notepadEditor?.saveAs(saved.recipe?.closeAfterSave===true);
  else if(saved.id==='shared-notepad-replace'&&saved.parent==='shared-notepad-save-as')wm.windows.get(notepad.id)?.notepadEditor?.replace(saved.recipe?.name,saved.recipe?.fileId);
  else if(saved.id==='shared-notepad-save-changes'&&saved.parent===notepad.id)wm.windows.get(notepad.id)?.notepadEditor?.confirmClose();
  else if(saved.id==='shared-volume-control')volumeControl.restoreWindow(saved);
  else if(saved.id==='shared-component-tester'||saved.id==='shared-component-tester-message')return componentTester.restoreWindow(saved);
  else if(saved.id.startsWith('shared-mail-'))notifications.mail.restoreWindow(saved);
  else if(saved.id.startsWith('shared-sound-recorder'))await soundRecorder.restoreWindow(saved);
  else if(saved.id==='shared-offline-browser')offlineBrowser.restoreWindow(saved);
  else if(/^shared-documents(?:-\d+)?$/.test(saved.id)||saved.id.startsWith('shared-document-'))await documents.restoreWindow(saved);
  else if(saved.id.startsWith('shared-my-computer')||saved.id.startsWith('shared-network-places'))myComputer.restoreWindow(saved);
  else if(saved.id.startsWith('shared-task-manager-'))taskManager.restoreWindow(saved);
  else if(saved.id.startsWith('shared-command-prompt-'))commandPrompt.restoreWindow(saved);
  else if(['modplug-player','modplug-playlist','modplug-about','modplug-setup'].includes(saved.id))modplug.restoreWindow(saved);
  else if(sharedApps.has(saved.id))sharedApps.get(saved.id).launch();
  else if(saved.id.startsWith('server-wait-generated-server-'))projectHandled=servers.restoreWindow(saved.id)===true;
  else if(saved.id.startsWith('firewall-generated-server-')||saved.id.startsWith('startup-message-generated-server-'))servers.restoreWindow(saved.id);
  else if(saved.id.startsWith('shared-bonus-'))bonus.restoreWindow(saved);
  else projectHandled=await session.restoreWindow?.(saved)===true;
  if(!projectHandled&&!wm.windows.has(saved.id)&&saved.recipe?.type==='message'){
   const r=record(saved.recipe);showMessageBox(wm,{id:saved.id,processId:r.processId==='explorer'?'explorer':false,parent:wm.windows.has(saved.parent)?saved.parent:null,title:text(r.title,200),message:text(r.message,12000),literalText:r.literalText===true,kind:choice(r.kind,['info','error','warning','question','[none]','application']),buttons:list(r.buttons,3).map(v=>text(v,32)),footer:text(r.footer,2000),icon:localIcon(r.icon),captionIcon:localCaptionIcon(r.captionIcon),contentTheme:r.contentTheme==='classic'?'classic':undefined,modalScope:r.modalScope==='application'?'application':undefined});
  }
 };
 const applySnapshot=async input=>{
   componentTester.suspend();
   const saved=record(input),prefs=record(saved.desktop);
   render.value=choice(prefs.render,['enhanced','original']);zoom.value=choice(prefs.zoom,['1','1.25','1.5','2']);theme.value=choice(prefs.theme,DESKTOP_THEMES,getDesktopSettings().defaultTheme);setAccountPicture(prefs.accountPicture);applyTheme();display();
   resolution.restore(prefs.resolution);
   desktopAudio.restore(saved.audio);desktopClock.restore(saved.clock);notifications.restore(saved.notifications);environment.restore(saved.display);
   effects.restore(prefs.effects);documents.restore(record(saved.documents));servers.restore(saved.servers);
   const sequence=Number.isInteger(saved.serverSequence)&&saved.serverSequence>=0&&saved.serverSequence<=999999?saved.serverSequence:0;
   const editedIds=list(saved.fileSystem,1024).map(change=>/^generated-server-([1-9]\d{0,5})$/.exec(change?.id||change?.entry?.sessionId||'')).filter(Boolean).map(match=>Number(match[1]));
   servers.model.sequence=Math.max(servers.model.sequence,sequence,...editedIds);
   fileSystem.restore(saved.fileSystem);await soundRecorder.restore(saved.soundRecorder);startup.restore(saved.startup);ftp.restore(saved.ftp);telnet.restore(saved.telnet);socks.restore(saved.socks);ftp.network.restore(saved.network);offlineBrowser.restore(saved.browser);session.restore?.(record(saved.project));bonus.restore(record(saved.bonus));criticalShutdown.restore(saved.critical);modplug.restore(saved.modplug);
   if(saved.power?.active===true){notifications.suspend();bonus.suspend();criticalShutdown.suspend();session.suspend?.();soundRecorder.suspend();}
   // Restored files and generated shortcuts must exist before resolving dock IDs.
   dockOrder=readDockOrder(prefs.rocketDock)?.filter(id=>id===null||dockEntries.entries.has(id));
   refreshDockItems();
   await restoreWindows(wm,commandPrompt.restoreOrder(saved.windows),open,saved.active);session.afterRestore?.();processes.restore?.(saved.processes);selection.restore(prefs.selected);selection.restoreLayout(migrateDesktopIconPositions(prefs.iconPositions,desktopPrograms,prefs.iconLayoutVersion));
   if(saved.power?.active===true){about.pauseMusic();modplug.pausePlayback();}power.restore(saved.power);
 };
 let formatPlayback;
 const restoreFormat=async saved=>{
  const preferences=hostPreferences();
  saving=false;
  session.suspend?.();soundRecorder.suspend();notifications.reset();criticalShutdown.reset();bonus.reset();about.reset();modplug.reset();
  wm.reset();session.dispose?.();desktopServices.netcat.reset();ftp.reset();telnet.reset();socks.reset();servers.reset();processes.reset();effects.reset();
  session=createSession({wm,notify,reset,servers,fileSystem,processes,ftp,effects,powerActions,desktopServices});refreshScenarios();
  await applySnapshot({...saved,desktop:{...saved.desktop,...preferences}});
  if(formatPlayback==='playing')await modplug.resumePlayback();else if(formatPlayback==='paused')modplug.pausePlayback();
  notifications.resume();bonus.resume();criticalShutdown.resume();session.resume?.();soundRecorder.resume();bonus.afterRestore();
  syncMachine();resize();saving=true;schedule();
 };
 formatSession=createFormatSession({host:machine,icons,taskbar,wm,fileSystem,processes,programs:()=>[...desktopPrograms,...[...sharedApps.values()].filter(app=>app.entry.desktop===false&&app.entry.shortcutTarget).map(app=>app.entry)],store,capture:()=>{formatPlayback=modplug.state.status;return capture();},
  suspend:()=>{syncDock();bonus.suspend();criticalShutdown.suspend();session.suspend?.();soundRecorder.suspend();notifications.suspend();about.pauseMusic();modplug.pausePlayback();winamp.suspend();componentTester.suspend();},cancelLaunches:()=>session.cancelLaunches?.(),restore:restoreFormat,onChange:()=>{syncDock();syncTesterClock();refreshDesktopIcons();schedule();}});
 let stopWatchingFocus;
 const ready=(async()=>{
  stage.inert=true;
  try{await Promise.all([recordings.ready,documents.ready]);if(savedSession)await applySnapshot(savedSession);
  }catch{notify('Some saved state could not be restored. The desktop is still available.');}
  finally{
   stage.inert=false;syncMachine();
   if(!power.active){notifications.resume();bonus.resume();criticalShutdown.resume();session.resume?.();soundRecorder.resume();bonus.afterRestore();}
   saving=true;syncTesterClock();shell.setAttribute('aria-busy','false');
   if(!savedSession){
    if(getDesktopSettings().skipFirstStartup)launchStartupFiles(startup,{fileSystem,servers});
    else power.boot();
   }
   if(!disposed&&!power.active)session.desktopEntered?.();
   const saved=flush();
   if(!disposed&&(saved||savedSession))stopWatchingFocus=watchDesktopFocus(focused=>{if(focused&&store.writable)rememberFocusedProject(projectId);});
  }
 })();
 wm.subscribe(schedule);const unsubscribeStartup=startup.subscribe(schedule);for(const type of ['input','change','click','pointerup','keyup'])shell.addEventListener(type,schedule);
 const checkpoint=setInterval(()=>flush({periodic:true}),1000),foreign=e=>store.changedElsewhere(e);
 window.addEventListener('storage',foreign);
 function recoverAudio(reason){
  if(disposed||historyCached)return;
  recoverSystemAudio(reason);
  if(!saving||power.active||formatSession.active)return;
  desktopAudio.recoverAudio(reason);about.recoverAudio();modplug.recoverAudio(reason);bonus.recoverAudio(reason);
 }
 watchDesktopPage({
  checkpoint:flush,
  cache(){
   historyCached=true;dock?.reset();syncTesterClock();
   session.endCapture?.();if(soundRecorder.recording)void soundRecorder.stop();
   if(!power.active&&!formatSession.active){bonus.suspend();criticalShutdown.suspend();notifications.suspend();}
  },
  restore(){
   historyCached=false;store.checkCurrent();syncTesterClock();
   if(!power.active&&!formatSession.active){notifications.resume();criticalShutdown.resume();bonus.resume();}
   resize();
  },
  recoverAudio,
  dispose(){
   disposed=true;dock?.dispose();componentTester.suspend();stopWatchingFocus?.();clearInterval(checkpoint);clearTimeout(saveTimer);iconAreaObserver.disconnect();unsubscribeSettings();
   renderControl.dispose();zoomControl.dispose();themeControl.dispose();settingsControl.dispose();fullscreenToolbar.dispose();hostHelp.dispose();projectSwitcher.dispose();scenarioMenu?.dismiss();unsubscribeScenarios();
   balloons.dispose();notifications.dispose();formatSession.dispose();volumeControl.dispose();bonus.reset();criticalShutdown.reset();
   wm.close(winamp.entry.id);about.reset();modplug.dispose();power.reset();effects.dispose();soundRecorder.dispose();session.dispose?.();desktopServices.netcat.dispose();
   unsubscribeRecovery();refreshRecovery=()=>{};unsubscribeProcesses();unsubscribeServers();unsubscribeDesktopFiles();
   unsubscribeStartup();selection.dispose();fileSystem.dispose();document.removeEventListener('keydown',taskShortcut,true);window.removeEventListener('storage',foreign);
  }
 });
 return {wm,launch,reset,fileSystem,processes,ready};
}
