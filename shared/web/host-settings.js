import {el} from './dom.js';
import {DEFAULT_DESKTOP_SETTINGS, getDesktopSettings, saveDesktopSettings} from './desktop-account.js';
import {DESKTOP_THEME_OPTIONS} from './desktop-effects-model.js';
import {confirmDesktopAction, openDesktopMenu} from './desktop-menu.js';
import {createListTypeAhead} from './list-typeahead.js';

const openRequest='trojan-simulator:open-host-settings';
const playerRequest='trojan-simulator:open-host-player-settings';
const closeRequest='trojan-simulator:close-host-settings';
const closeNotice='trojan-simulator:host-settings-closed';

function controlIcon(icon){
 return el('span',{class:'desktop-control-addon','aria-hidden':'true'},
  el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/'+icon+'.svg',alt:'',width:16,height:16,draggable:false}));
}

export function hostSelectGroup(control,icon,help){
 return el('label',{class:'desktop-control-group','data-help':help},controlIcon(icon),control);
}

// Keep the select as the source for saved settings, change events and intrinsic
// width. Only the button and the shared host menu participate in interaction.
export function createToolbarPicker(control,icon,help){
 const label=control.getAttribute('aria-label'),menuId='toolbar-menu-'+label.toLowerCase().replaceAll(' ','-');
 const caption=el('span',{class:'desktop-picker-caption'});
 const trigger=el('button',{type:'button',class:'desktop-control-group desktop-picker-trigger',
  'aria-haspopup':'menu','aria-expanded':'false'},controlIcon(icon),caption);
 control.inert=true;control.tabIndex=-1;control.setAttribute('aria-hidden','true');
 const node=el('div',{class:'desktop-toolbar-picker','data-help':help},control,trigger);
 let menu;
 function sync(){
  const text=control.selectedOptions[0]?.text||'';
  if(caption.textContent!==text){
   caption.textContent=text;trigger.setAttribute('aria-label',label+': '+text);
  }
  trigger.disabled=control.disabled;
 }
 function choose(value){
  menu?.dismiss();
  if(value!==control.value){
   control.value=value;
   control.dispatchEvent(new Event('change',{bubbles:true}));
  }
  trigger.focus({preventScroll:true});
 }
 function open(keyboard){
  const options=[...control.options],search=createListTypeAhead();
  const rows=options.map(option=>el('button',{type:'button',role:'menuitemradio',disabled:option.disabled,
   'data-value':option.value,'aria-checked':String(option.selected),onclick:()=>choose(option.value)},
   el('span',{class:'desktop-picker-name',text:option.text}),
   el('span',{class:'desktop-picker-current','aria-hidden':'true',text:option.selected?'✓':''})));
  menu=openDesktopMenu(trigger,rows,'simulator-menu desktop-picker-menu',{onDismiss:()=>{
   menu=null;trigger.removeAttribute('aria-controls');
  }});
  if(!menu)return;
  menu.id=menuId;menu.setAttribute('aria-label',label);trigger.setAttribute('aria-controls',menuId);
  menu.handleMenuKey=event=>{
   if(event.key==='Tab'){
    menu.dismiss();trigger.focus({preventScroll:true});return false;
   }
   if(event.key===' ')return false;
   const index=search.match(event,options.map(option=>option.text),rows.indexOf(document.activeElement));
   if(index===null)return false;
   menu.dataset.navigation='keyboard';
   if(index>=0)rows[index].focus();
   return true;
  };
  if(keyboard){
   menu.dataset.navigation='keyboard';
   rows[control.selectedIndex]?.focus();
  }
 }
 trigger.addEventListener('click',event=>open(event.detail===0));
 trigger.addEventListener('keydown',event=>{
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  event.preventDefault();open(true);
 });
 sync();
 return {node,sync,dispose:()=>menu?.dismiss()};
}

async function readAvatar(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)
  throw Error('Choose a PNG, JPEG or WebP image up to 8 MB.');
 const image=await createImageBitmap(file).catch(()=>{throw Error('This image could not be opened.');});
 try{
  const side=Math.min(image.width,image.height);
  const canvas=el('canvas',{width:256,height:256}),context=canvas.getContext('2d',{alpha:false});
  context.fillStyle='#242427';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.imageSmoothingQuality='high';
  context.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',0.9);
 }finally{image.close();}
}

function openSettings(host,onClose,onReset,initialTab){
 const initial=getDesktopSettings();
 let avatar=initial.avatar,revision=0,resetPending=false;
 const name=el('input',{type:'text',value:initial.name,maxLength:20});
 const machine=el('input',{type:'text',value:initial.machineName,maxLength:15});
 const watermark=el('input',{type:'checkbox',checked:initial.showWatermark});
 const skipFirstStartup=el('input',{type:'checkbox',checked:initial.skipFirstStartup});
 const defaultTheme=el('select',{id:'host-settings-default-theme','aria-labelledby':'host-settings-theme-label','aria-describedby':'host-settings-theme-help'},
  ...DESKTOP_THEME_OPTIONS.map(([value,text])=>el('option',{value,text})));
 defaultTheme.value=initial.defaultTheme;
 const preview=el('img',{class:'host-settings-avatar',src:avatar,alt:'Windows account picture',width:64,height:64});
 const upload=el('input',{type:'file',accept:'image/png,image/jpeg,image/webp',hidden:true});
 const useDefault=el('button',{type:'button',text:'Use default',disabled:avatar===DEFAULT_DESKTOP_SETTINGS.avatar,onclick:()=>{
  revision++;setAvatar(DEFAULT_DESKTOP_SETTINGS.avatar);clearMessage();save.disabled=false;
 }});
 const message=el('p',{class:'host-settings-message',role:'alert',hidden:true});
 const save=el('button',{type:'submit',class:'host-settings-save',text:'Save'});
 const reset=el('button',{type:'button',class:'host-settings-reset','aria-haspopup':'dialog',text:'Reset everything',onclick:resetEverything});
 function setAvatar(value){
  avatar=value;preview.src=value;useDefault.disabled=value===DEFAULT_DESKTOP_SETTINGS.avatar;
 }
 function clearMessage(){message.hidden=true;message.textContent='';}
 function report(error){message.textContent=error.message||'The settings could not be saved.';message.hidden=false;}

 async function resetEverything(){
  if(resetPending)return;
  resetPending=true;
  try{
   const accepted=await confirmDesktopAction(dialog,{title:'Reset everything?',confirmLabel:'Reset everything',returnFocus:reset,
    message:'This permanently deletes every saved simulation, including its virtual files, pictures and audio recordings. It also resets your simulator settings for this site in this browser. You will return to the simulation chooser.'});
   if(!accepted||!dialog.open)return;
   clearMessage();
   form.inert=true;form.setAttribute('aria-busy','true');reset.textContent='Resetting…';
   await onReset();
   if(dialog.open)dialog.close();
  }catch(error){
   if(dialog.open){
    form.inert=false;
    message.textContent=error?.message||'The simulator could not be reset. Try again.';
    message.hidden=false;reset.focus({preventScroll:true});
   }
  }finally{
   resetPending=false;form.inert=false;form.removeAttribute('aria-busy');reset.textContent='Reset everything';
  }
 }

 upload.addEventListener('change',async()=>{
  const file=upload.files[0];upload.value='';
  if(!file)return;
  const request=++revision;
  clearMessage();save.disabled=true;
  try{
   const picture=await readAvatar(file);
   if(request===revision)setAvatar(picture);
  }catch(error){if(request===revision)report(error);}
  finally{
   if(request===revision){
    save.disabled=false;
    if(!player.panel.hidden)updatePlayerAction();
   }
  }
 });

 const page=(id,title,...fields)=>{
  const panel=el('div',{role:'tabpanel',id:'host-settings-'+id,'aria-labelledby':'host-tab-'+id,class:'host-settings-panel'},...fields);
  const tab=el('button',{type:'button',role:'tab',id:'host-tab-'+id,'aria-controls':panel.id,text:title,onclick:()=>activate(id)});
  return {id,panel,tab};
 };
 const player=page('player','Player');
 const pages=[
  page('settings','General',
   el('div',{class:'host-settings-field'},
    el('label',{id:'host-settings-theme-label',htmlFor:defaultTheme.id,text:'Default Windows theme'}),
    hostSelectGroup(defaultTheme,'palette'),
    el('span',{id:'host-settings-theme-help',class:'host-settings-hint',text:'New desktops start with this theme. Existing sessions keep their selected theme.'})),
   el('label',{class:'host-settings-check'},skipFirstStartup,'Skip Windows startup for new projects'),
   el('label',{class:'host-settings-check'},watermark,'Show desktop watermark')),
  page('account','User Account',
   el('label',{class:'host-settings-field'},'Windows username',name),
   el('label',{class:'host-settings-field'},'Windows machine name',machine),
   el('div',{class:'host-settings-field'},el('span',{text:'User avatar'}),
    el('div',{class:'host-settings-picture'},preview,
     el('div',{class:'host-settings-picture-actions'},
      el('button',{type:'button',text:'Choose image…',onclick:()=>upload.click()}),useDefault)),
    upload)),
  player
 ];
 const generalActions=el('div',{},message,
  el('footer',{class:'desktop-host-dialog-actions'},onReset?reset:null,
   el('div',{class:'host-settings-form-actions'},
    el('button',{type:'button',text:'Cancel',onclick:()=>dialog.close()}),save)));
 const playerExit=el('button',{class:'host-player-exit',type:'button',onclick:finishPlayerSettings});
 function settingsPatch(){
  const draft={name:name.value,machineName:machine.value,avatar,showWatermark:watermark.checked,
   defaultTheme:defaultTheme.value,skipFirstStartup:skipFirstStartup.checked};
  return Object.fromEntries(Object.entries(draft).filter(([key,value])=>value!==initial[key]));
 }
 function hasDesktopEdits(){return save.disabled||Object.keys(settingsPatch()).length>0;}
 function updatePlayerAction(){
  const back=hasDesktopEdits();
  playerExit.textContent=back?'Back to General':'';
  playerExit.title=back?'Back to General':'Close settings';
  playerExit.setAttribute('aria-label',playerExit.title);
 }
 function finishPlayerSettings(){
  if(!hasDesktopEdits()){dialog.close();return;}
  activate('settings');pages[0].tab.focus();
 }
 function playerMessage(event){
  if(!dialog.open||player.panel.hidden||event.origin!==location.origin||
     event.source!==player.panel.firstElementChild.contentWindow||event.data?.type!=='winamp:settings-done')return;
  finishPlayerSettings();
 }
 function activate(id){
  for(const {tab,panel,id:pageId} of pages){
   const selected=pageId===id;
   tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;panel.hidden=!selected;
  }
  // The player owns playlist validation and saving. Keep both drafts intact on tab changes.
  const isPlayer=id===player.id;
  generalActions.hidden=isPlayer;
  playerExit.hidden=!isPlayer;
  if(!isPlayer)return;
  updatePlayerAction();
  if(!player.panel.firstElementChild){
   player.panel.append(el('iframe',{src:'/winamp/#settings',title:'Player playlist settings'}));
   window.addEventListener('message',playerMessage);
  }
 }
 const tablist=el('div',{class:'host-settings-tabs',role:'tablist','aria-label':'Simulator settings'},...pages.map(p=>p.tab));
 tablist.addEventListener('keydown',event=>{
  const current=pages.findIndex(p=>p.tab===event.target);
  if(current<0||!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?pages.length-1:
   (current+(event.key==='ArrowRight'?1:-1)+pages.length)%pages.length;
  activate(pages[next].id);pages[next].tab.focus();
 });
 const selected=initialTab==='player'?player:pages[0];
 activate(selected.id);
 const form=el('form',{noValidate:true},tablist,...pages.map(p=>p.panel),generalActions);
 const dialog=el('dialog',{class:'desktop-host-dialog host-settings-dialog','aria-labelledby':'host-settings-title'},
  el('div',{class:'host-settings-heading'},el('h2',{id:'host-settings-title',text:'Simulator settings'}),playerExit),form);
 // Keep Settings open while the confirmed reset is clearing storage.
 dialog.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!resetPending)return;
  event.preventDefault();event.stopPropagation();
 });
 dialog.addEventListener('cancel',event=>{
  if(resetPending)event.preventDefault();
  else if(!player.panel.hidden){event.preventDefault();finishPlayerSettings();}
 });
 form.addEventListener('submit',event=>{
  event.preventDefault();if(generalActions.hidden||save.disabled||resetPending)return;
  const patch=settingsPatch();
  try{
   if(Object.keys(patch).length)saveDesktopSettings(patch);
   dialog.close();
  }catch(error){
   if('name' in patch||'machineName' in patch)activate('account');
   report(error);
  }
 });
 const close=()=>{dialog.querySelector('dialog[open]')?.close();if(dialog.open)dialog.close();};
 dialog.addEventListener('close',()=>{
  window.removeEventListener('message',playerMessage);
  revision++;dialog.remove();window.removeEventListener('pagehide',close);onClose();
 },{once:true});
 window.addEventListener('pagehide',close);
 host.append(dialog);dialog.showModal();selected.tab.focus({preventScroll:true});
 return close;
}

// The launcher owns the modal on embedded routes. Direct project routes and a
// fullscreen desktop use the same dialog on the host shell above the machine.
export function installSettingsHost(frame,{onReset}={}){
 frame.dataset.settingsHost='true';
 let close=null;
 function message(event){
  if(event.origin!==location.origin||!frame.contentWindow||event.source!==frame.contentWindow)return;
  if(event.data===closeRequest){close?.();return;}
  if(close||(event.data!==openRequest&&event.data!==playerRequest))return;
  close=openSettings(frame.parentElement,()=>{
   close=null;frame.contentWindow?.postMessage(closeNotice,location.origin);
  },onReset,event.data===playerRequest?'player':'settings');
 }
 function dispose(event){
  if(event?.persisted)return;
  window.removeEventListener('message',message);
  window.removeEventListener('pagehide',dispose);
  delete frame.dataset.settingsHost;
  close?.();
 }
 window.addEventListener('message',message);
 window.addEventListener('pagehide',dispose);
 return dispose;
}

export function createSettingsButton(shell,{onReset}={}){
 const button=el('button',{type:'button',class:'desktop-icon-action','aria-label':'Simulator settings','aria-haspopup':'dialog',
  'aria-expanded':'false','data-help':'Configure Windows startup, the default theme, the desktop watermark, your user account and the music playlist.'},
  el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/gear.svg',alt:'',width:16,height:16,draggable:false}));
 let close=null,disposed=false,hosted=false,returnFocus;
 function finished(){
  close=null;hosted=false;button.setAttribute('aria-expanded','false');
  const target=returnFocus?.isConnected?returnFocus:button;
  returnFocus=null;
  if(!disposed&&target.isConnected)target.focus({preventScroll:true});
 }
 function message(event){
  if(hosted&&event.origin===location.origin&&event.source===window.parent&&event.data===closeNotice)finished();
 }
 function open(tab,trigger=button){
  if(disposed||button.getAttribute('aria-expanded')==='true')return;
  document.querySelector('.desktop-menu')?.dismiss();
  returnFocus=trigger;
  button.setAttribute('aria-expanded','true');
  hosted=!document.fullscreenElement&&window.frameElement?.dataset.settingsHost==='true';
  if(hosted)window.parent.postMessage(tab==='player'?playerRequest:openRequest,location.origin);
  else close=openSettings(shell,finished,onReset,tab);
 }
 button.addEventListener('click',()=>open('settings'));
 window.addEventListener('message',message);
 return {button,openPlayer:trigger=>open('player',trigger),dispose(){
  if(disposed)return;
  disposed=true;
  window.removeEventListener('message',message);
  if(hosted)window.parent.postMessage(closeRequest,location.origin);
  else close?.();
 }};
}
