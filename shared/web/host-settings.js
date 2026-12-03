import {el} from './dom.js';
import {DEFAULT_DESKTOP_SETTINGS, getDesktopSettings, saveDesktopSettings} from './desktop-account.js';
import {DESKTOP_THEME_OPTIONS} from './desktop-effects-model.js';

const openRequest='trojan-simulator:open-host-settings';
const closeNotice='trojan-simulator:host-settings-closed';

export function hostSelectGroup(control,icon,help){
 return el('label',{class:'desktop-control-group','data-help':help},
  el('span',{class:'desktop-control-addon','aria-hidden':'true'},
   el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/'+icon+'.svg',alt:'',width:16,height:16,draggable:false})),
  control);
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

function openSettings(host,onClose){
 const initial=getDesktopSettings();
 let avatar=initial.avatar,revision=0;
 const name=el('input',{type:'text',value:initial.name,maxLength:20});
 const machine=el('input',{type:'text',value:initial.machineName,maxLength:15});
 const watermark=el('input',{type:'checkbox',checked:initial.showWatermark});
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
 function setAvatar(value){
  avatar=value;preview.src=value;useDefault.disabled=value===DEFAULT_DESKTOP_SETTINGS.avatar;
 }
 function clearMessage(){message.hidden=true;message.textContent='';}
 function report(error){message.textContent=error.message||'The settings could not be saved.';message.hidden=false;}

 upload.addEventListener('change',async()=>{
  const file=upload.files[0];upload.value='';
  if(!file)return;
  const request=++revision;
  clearMessage();save.disabled=true;
  try{
   const picture=await readAvatar(file);
   if(request===revision)setAvatar(picture);
  }catch(error){if(request===revision)report(error);}
  finally{if(request===revision)save.disabled=false;}
 });

 const page=(id,title,...fields)=>{
  const panel=el('div',{role:'tabpanel',id:'host-settings-'+id,'aria-labelledby':'host-tab-'+id,class:'host-settings-panel'},...fields);
  const tab=el('button',{type:'button',role:'tab',id:'host-tab-'+id,'aria-controls':panel.id,text:title,onclick:()=>activate(id)});
  return {id,panel,tab};
 };
 const pages=[
  page('settings','Settings',
   el('div',{class:'host-settings-field'},
    el('label',{id:'host-settings-theme-label',htmlFor:defaultTheme.id,text:'Default Windows theme'}),
    hostSelectGroup(defaultTheme,'palette'),
    el('span',{id:'host-settings-theme-help',class:'host-settings-hint',text:'New desktops start with this theme. Existing sessions keep their selected theme.'})),
   el('label',{class:'host-settings-check'},watermark,'Show desktop watermark')),
  page('account','User Account',
   el('label',{class:'host-settings-field'},'Windows username',name),
   el('label',{class:'host-settings-field'},'Windows machine name',machine),
   el('div',{class:'host-settings-field'},el('span',{text:'User avatar'}),
    el('div',{class:'host-settings-picture'},preview,
     el('div',{class:'host-settings-picture-actions'},
      el('button',{type:'button',text:'Choose image…',onclick:()=>upload.click()}),useDefault)),
    upload))
 ];
 function activate(id){
  for(const {tab,panel,id:pageId} of pages){
   const selected=pageId===id;
   tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;panel.hidden=!selected;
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
 activate('settings');
 const form=el('form',{noValidate:true},tablist,...pages.map(p=>p.panel),message,
  el('div',{class:'desktop-host-dialog-actions'},
   el('button',{type:'button',text:'Cancel',onclick:()=>dialog.close()}),save));
 const dialog=el('dialog',{class:'desktop-host-dialog host-settings-dialog','aria-labelledby':'host-settings-title'},
  el('h2',{id:'host-settings-title',text:'Simulator settings'}),form);
 form.addEventListener('submit',event=>{
  event.preventDefault();if(save.disabled)return;
  const draft={name:name.value,machineName:machine.value,avatar,showWatermark:watermark.checked,defaultTheme:defaultTheme.value};
  const patch=Object.fromEntries(Object.entries(draft).filter(([key,value])=>value!==initial[key]));
  try{
   if(Object.keys(patch).length)saveDesktopSettings(patch);
   dialog.close();
  }catch(error){
   if('name' in patch||'machineName' in patch)activate('account');
   report(error);
  }
 });
 const close=()=>{if(dialog.open)dialog.close();};
 dialog.addEventListener('close',()=>{
  revision++;dialog.remove();window.removeEventListener('pagehide',close);onClose();
 },{once:true});
 window.addEventListener('pagehide',close);
 host.append(dialog);dialog.showModal();pages[0].tab.focus({preventScroll:true});
 return close;
}

// The launcher owns the modal on embedded routes. Direct project routes and a
// fullscreen desktop use the same dialog on the host shell above the machine.
export function installSettingsHost(frame){
 frame.dataset.settingsHost='true';
 let close=null;
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data!==openRequest||close)return;
  close=openSettings(frame.parentElement,()=>{
   close=null;frame.contentWindow?.postMessage(closeNotice,location.origin);
  });
 });
}

export function createSettingsButton(shell){
 const button=el('button',{type:'button',class:'desktop-icon-action','aria-label':'Simulator settings','aria-haspopup':'dialog',
  'aria-expanded':'false','data-help':'Configure the default Windows theme, desktop watermark and user account.'},
  el('img',{class:'desktop-control-icon',src:'/shared/assets/fontawesome-free/solid/gear.svg',alt:'',width:16,height:16,draggable:false}));
 let close=null,disposed=false;
 function finished(){
  close=null;button.setAttribute('aria-expanded','false');
  if(!disposed&&button.isConnected)button.focus({preventScroll:true});
 }
 function message(event){
  if(event.origin===location.origin&&event.source===window.parent&&event.data===closeNotice)finished();
 }
 button.addEventListener('click',()=>{
  if(button.getAttribute('aria-expanded')==='true')return;
  document.querySelector('.desktop-menu')?.dismiss();
  button.setAttribute('aria-expanded','true');
  if(!document.fullscreenElement&&window.frameElement?.dataset.settingsHost==='true')window.parent.postMessage(openRequest,location.origin);
  else close=openSettings(shell,finished);
 });
 window.addEventListener('message',message);
 return {button,dispose(){disposed=true;window.removeEventListener('message',message);close?.();}};
}
