import {el} from '/shared/dom.js';
import {BlasterSimulation} from './blaster.js';
import {createBlaBonus,blaChooserId} from './bla/bonus.js';
import {BLA_ICON} from './bla/content.js';
import {TwitchBoosterSimulation} from './twitch-booster/twitch-booster.js';
import {WannaCrySimulation} from './wannacry/wannacry.js';
import {FormatSimulation} from './format/format.js';
import {createExplorerSelection} from '../explorer/selection.js';
import {createEffectControls} from './effect-stop.js';
import {openDesktopMenu} from '../desktop-menu.js';

// New shared simulations register here, never in a Trojan project's files.
const simulations=[{id:'format',name:'Format 1.0',file:'Format.exe',processName:'Format.exe',memory:4096,user:'NT AUTHORITY\\SYSTEM',protected:true,icon:'/shared/bonus/format/assets/format.svg',create:context=>new FormatSimulation(context)},
 {id:'blaster',name:'Blaster Worm',file:'msblast.exe',processName:'msblast.exe',memory:2048,
 icon:'/shared/bonus/assets/blaster.svg',create:context=>new BlasterSimulation(context)},
 {id:'wannacry',name:'WannaCry',file:'Wana Decrypt0r 2.0',processName:'WanaDecryptor.exe',memory:18600,icon:'/shared/bonus/assets/wannacry-exe.svg',create:context=>new WannaCrySimulation(context)},
 {id:'twitch-booster',name:'Twitch Booster',file:'Twitch Booster.exe',processName:'Twitch Booster.exe',memory:14560,icon:'/shared/bonus/assets/twitch-booster-exe.svg',create:context=>new TwitchBoosterSimulation(context)},
 {id:'bla',name:'bla.htm',file:'bla.htm',description:'Dancing hamster hoax',icon:BLA_ICON,create:createBlaBonus}];
const folderId='shared-bonus-folder';

export function createBonus({wm,browser,tray,prepareSound,onShutdown,onRestart,onMusicStart,documents,onExplore=()=>{},addProgram,removeProgram,getFormatSession=()=>null,onProcessChange=()=>{},recovery={}}) {
 const entry={id:'shared-bonus',name:'Bonus',file:'Shared simulations',directory:true,icon:'/shared/windows-xp/hires/folder.png',desktopCell:{column:0,row:3}};
 const statuses=new Map();let nextWindow=1,controls=null,stopButton=null,stopping=false,stopPromise=null,optionsMenu=null,optionsSignature='';
 const host=wm.stage.closest('.desktop-shell')||wm.stage;
 const optionsBlocked=()=>stopping||getFormatSession()?.active||apps.get('format').restoring===true;
 const availableActions=()=>simulations.flatMap(item=>{
  const app=apps.get(item.id);return app.running?(app.hostActions?.()||[]).map(action=>({...action,owner:item.id,group:item.name})):[];
 });
 const actionSignature=rows=>JSON.stringify(rows.map(row=>[row.owner,row.id,row.label,row.disabled===true]));
 const closeOptions=()=>{optionsMenu?.dismiss();optionsMenu=null;optionsSignature='';};
 const optionContent=rows=>{
  let owner;const content=[];
  for(const row of rows){
   if(row.owner!==owner){content.push(el('div',{class:'effect-options-heading',text:row.group}));owner=row.owner;}
   content.push(el('button',{type:'button',role:'menuitem',text:row.label,disabled:row.disabled===true,onclick:()=>{
    if(optionsBlocked())return;
    const current=availableActions().find(action=>action.owner===row.owner&&action.id===row.id);
    if(current&&!current.disabled){current.run();onChange();}
   }}));
  }
  return content;
 };
 const openOptions=()=>{
  if(!controls||optionsBlocked())return;
  const rows=availableActions();if(!rows.length)return;
  optionsMenu=openDesktopMenu(controls.options,optionContent(rows),'simulator-menu effect-options-menu',{
   placement:'above',align:'end',positionAnchor:controls.node,onDismiss:()=>{optionsMenu=null;optionsSignature='';}
  });
  if(optionsMenu)optionsSignature=actionSignature(rows);
 };
 const syncOptions=()=>{
  if(!controls)return;
  const rows=availableActions();controls.options.hidden=!rows.length;controls.options.disabled=!!optionsBlocked();
  if(!rows.length||controls.options.disabled){closeOptions();return;}
  const signature=actionSignature(rows);
  if(optionsMenu&&signature!==optionsSignature){
   const focused=optionsMenu.contains(document.activeElement);optionsMenu.replaceChildren(...optionContent(rows));optionsSignature=signature;
   if(focused)optionsMenu.focus({preventScroll:true});
  }
 };
 const syncStop=()=>{
  const infected=[...apps.values()].some(app=>app.running)||getFormatSession()?.active;
  const active=infected||recovery.active?.();
  const explorerStopped=recovery.explorerStopped?.()===true;
  if(active||stopping||explorerStopped){
   if(!stopButton){controls=createEffectControls({onStop:stopAll,onOptions:openOptions,onLaunchExplorer:recovery.launchExplorer});stopButton=controls.stop;host.append(controls.node);}
   controls.explorer.hidden=!explorerStopped;controls.explorer.disabled=!!optionsBlocked();
   stopButton.hidden=!active&&!stopping;
   stopButton.setLabel(infected?'Stop Infection':'Revert Action');
   stopButton.setBusy(stopping||apps.get('format').restoring===true);
   syncOptions();
  }else{closeOptions();controls?.node.remove();controls=null;stopButton=null;}
 };
 const stopAll=()=>{
  if(stopping)return stopPromise;
  stopping=true;syncStop();
  stopPromise=(async()=>{
   let completed=false;
   try{
    // A Format snapshot can contain running infections. Recover it first,
    // then stop the restored controllers as well as the current ones.
    await apps.get('format').cancel();
    if(getFormatSession()?.active)return false;
    for(const app of apps.values())app.reset();
    // Resolve the current project's controller after Format rollback, which
    // can recreate it. Shared effects and project effects use one escape hatch.
    await recovery.reset?.();
    completed=!recovery.active?.();return completed;
   }catch(error){console.error('Infection recovery could not finish:',error);return false;}
   finally{stopping=false;stopPromise=null;syncStop();if(!completed&&stopButton)stopButton.setAttribute('data-help','Recovery did not finish. Click Stop Infection to try again.');}
  })();
  return stopPromise;
 };
 const explorerId=value=>typeof value==='string'&&/^shared-bonus-folder(?:-[2-9]\d*|-1\d+)?$/.test(value);
 const allocateId=()=>{let value;do{value=nextWindow===1?folderId:folderId+'-'+nextWindow;nextWindow++;}while(wm.windows.has(value));return value;};
 const onChange=()=>{
  for(const status of statuses.values())status.textContent=simulations.filter(item=>apps.get(item.id).running).map(item=>item.name+' is running.').join(' ')||simulations.length+' object'+(simulations.length===1?'':'s');
  syncStop();
  onProcessChange();
 };
 const apps=new Map(simulations.map(item=>[item.id,item.create({wm,browser,tray,prepareSound,onShutdown,onRestart,onMusicStart,onChange,documents,addProgram,removeProgram,getFormatSession})]));
 const launch=({windowId}={})=>{
  onExplore();
  const instanceId=explorerId(windowId)?windowId:allocateId();
  if(wm.windows.has(instanceId)){wm.restore(instanceId);return wm.windows.get(instanceId);}
  const w=wm.open({id:instanceId,title:'Bonus',width:420,height:270,minWidth:300,minHeight:180,
   className:'xp-dialog bonus-folder',processId:'explorer',processName:'explorer.exe',icon:entry.icon,captionIcon:'/shared/windows-xp/hires/folder.png',resizable:true,maximize:true,
   onClose:()=>statuses.delete(instanceId)});
  const items=el('div',{class:'bonus-items','aria-label':'Shared simulations'},...simulations.map(item=>el('button',{
   class:'bonus-item','data-file':item.id,'aria-label':(item.processName||item.file)+' ('+(item.description||item.name)+')',ondblclick:()=>apps.get(item.id).launch(),
   onkeydown:event=>{if(event.key==='Enter'&&!event.repeat){event.preventDefault();apps.get(item.id).launch();}}},
   el('img',{src:item.icon,alt:'',draggable:false}),el('span',{},el('strong',{text:item.processName||item.file}),el('small',{text:item.description||item.name})))));
  const selection=createExplorerSelection(items);selection.reconcile(folderId);
  const status=el('div',{class:'bonus-status',role:'status'});statuses.set(instanceId,status);
  (w.disposers??=[]).push(()=>statuses.delete(instanceId),selection.dispose);
  w.content.append(el('div',{class:'bonus-address'},el('span',{text:'Address'}),el('div',{},
   el('img',{src:'/shared/windows-xp/hires/folder.png',alt:'',draggable:false}),'Bonus')),items,status);
  w.node.addEventListener('keydown',event=>{if(event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key.toLowerCase()==='n'){event.preventDefault();event.stopPropagation();if(!event.repeat)launch();}});
  onChange();items.querySelector('button')?.focus();return w;
 };
 return {entry,launch,launchFile:id=>apps.get(id)?.launch(),menuItems:simulations.map(item=>({...item,launch:()=>apps.get(item.id).launch()})),files:simulations.map(item=>({name:item.processName||item.file,bonusId:item.id,executable:!!item.processName,icon:item.icon})),processes:()=>simulations.filter(item=>item.processName&&apps.get(item.id).running).map(item=>({id:'shared-bonus-'+item.id,
  name:item.processName,memory:item.memory,user:item.user,protected:item.protected,stop:()=>apps.get(item.id).reset()})),
  snapshot:()=>Object.fromEntries([...apps].filter(([,app])=>app.snapshot).map(([id,app])=>[id,app.snapshot()])),
  restore(saved={}){for(const [id,app]of apps)if(saved[id]&&typeof saved[id]==='object')app.restore?.(saved[id]);},
  restoreWindow(saved){if(explorerId(saved.id))launch({windowId:saved.id});else if(saved.id===blaChooserId)apps.get('bla').launch();else if(saved.id.startsWith('shared-bonus-twitch-booster-'))apps.get('twitch-booster').restoreWindow(saved);else apps.get('wannacry').restoreWindow(saved);},
  afterRestore(){for(const app of apps.values())app.afterRestore?.();syncStop();},
  recoverAudio(reason){apps.get('twitch-booster').recoverAudio(reason);},
  suspend(){for(const app of apps.values())app.suspend?.();},
  resume(){for(const app of apps.values())app.resume?.();},
  cancelFormat:()=>apps.get('format').cancel(),stopAll,refreshRecovery:syncStop,
  reset:()=>{for(const app of apps.values())app.reset();}};
}
