import {el} from './dom.js';
import {desktopAudio} from './desktop-audio.js';
import {desktopMenuGeometry,desktopMenuPosition,desktopPopupHost} from './desktop-menu.js';

const icon='/shared/windows-xp/png/volume-speaker.png',id='shared-volume-control';

export function positionVolumePopup(node,anchor,geometry=desktopMenuGeometry(anchor),recoveryRects){
 const rect=anchor.getBoundingClientRect();
 if(geometry.scale!==1){node.style.transformOrigin='0 0';node.style.transform=`scale(${geometry.scale})`;}
 const position=desktopMenuPosition(geometry,rect,node.offsetWidth,node.offsetHeight,{point:{
  x:rect.right-node.offsetWidth*geometry.scale,y:rect.top-node.offsetHeight*geometry.scale-3
 }});
 recoveryRects??=[...(anchor.closest?.('.desktop-machine')?.querySelectorAll('.desktop-resolution-revert,.desktop-flip-revert')||[])]
  .filter(control=>control.getClientRects().length).map(control=>control.getBoundingClientRect());
 const width=node.offsetWidth*geometry.scale,height=node.offsetHeight*geometry.scale;
 for(const recovery of [...recoveryRects].sort((a,b)=>b.top-a.top)){
  if(position.left<recovery.right&&position.left+width>recovery.left&&position.top<recovery.bottom&&position.top+height>recovery.top)
   position.top=Math.max(geometry.bounds.top+4,recovery.top-height-4);
 }
 node.style.left=position.left+'px';node.style.top=position.top+'px';
}

export function createDesktopVolume({wm,tray,onReconnect}){
 let popup=null,windowFields=null,disposed=false;
 const slider=(channel,label)=>el('input',{class:'xp-volume-slider',type:'range',min:0,max:channel==='master'?100:255,step:1,
  'aria-label':label,'aria-orientation':'vertical',oninput:event=>desktopAudio.set({[channel]:Number(event.target.value)/(channel==='master'?100:1)})});
 const mute=()=>el('label',{class:'xp-volume-mute'},el('input',{type:'checkbox','aria-label':'Mute all sound',
  onchange:event=>desktopAudio.set({muted:event.target.checked})}),el('span',{text:'Mute'}));
 const synchronize=()=>{
  const state=desktopAudio.snapshot();
  tray.update('desktop-volume',{label:state.muted?'Volume (muted)':`Volume: ${Math.round(state.master*100)}%`});
  if(anchor){anchor.classList.toggle('volume-muted',state.muted);anchor.setAttribute('aria-pressed',String(state.muted));}
  const update=fields=>{
   if(!fields)return;
   for(const channel of ['master','wave','synth','cd'])if(fields[channel])fields[channel].value=String(channel==='master'?Math.round(state.master*100):state[channel]);
   fields.mute.checked=state.muted;
  };
  update(popup?.fields);update(windowFields);
 };
 const closePopup=()=>popup?.dismiss();
 const openPopup=()=>{
  if(popup){closePopup();return;}
  document.querySelector('.desktop-menu')?.dismiss();
  const master=slider('master','Master volume'),muting=mute();
  const node=el('div',{class:'desktop-menu xp-volume-popup',role:'dialog','aria-label':'Volume',tabIndex:-1},
   el('div',{class:'xp-volume-title',text:'Volume'}),master,muting);
  node.fields={master,mute:muting.querySelector('input')};node.menuAnchor=anchor;popup=node;
  const dismiss=()=>{if(popup!==node)return;popup=null;node.remove();anchor.setAttribute('aria-expanded','false');
   document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);document.removeEventListener('fullscreenchange',dismiss);window.removeEventListener('resize',dismiss);};
  const outside=event=>{if(!node.contains(event.target)&&!anchor.contains(event.target))dismiss();};
  const escape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();dismiss();anchor.focus();}};
  node.dismiss=dismiss;desktopPopupHost(anchor).append(node);synchronize();
  positionVolumePopup(node,anchor);anchor.setAttribute('aria-expanded','true');
  document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);document.addEventListener('fullscreenchange',dismiss);window.addEventListener('resize',dismiss);master.focus();
 };
 const launch=()=>{
  closePopup();if(wm.windows.has(id)){wm.restore(id);return;}
  const w=wm.open({id,title:'Volume Control',width:390,height:255,minimize:false,maximize:false,
   icon,captionIcon:icon,className:'xp-dialog xp-volume-window',processName:'sndvol32.exe',onClose:()=>{windowFields=null;}});
  windowFields={};
  const controls=el('div',{class:'xp-volume-channels'});
  for(const [channel,label]of [['master','Volume Control'],['wave','Wave'],['synth','SW Synth'],['cd','CD Player']]){
   const input=slider(channel,label+' volume');windowFields[channel]=input;
   controls.append(el('div',{class:'xp-volume-channel'},el('strong',{text:label}),el('span',{text:'Volume'}),input));
  }
  const muting=mute();windowFields.mute=muting.querySelector('input');
  w.content.append(el('div',{class:'xp-volume-window-body'},controls,muting,
   el('div',{class:'xp-volume-status',text:'Windows XP Sound'})));
  synchronize();return w;
 };
 const removeTray=tray.add({id:'desktop-volume',label:'Volume',icon,activate:openPopup,
  actions:[{label:'Open Volume Control',run:launch},{label:'Mute / Unmute',run:()=>desktopAudio.set({muted:!desktopAudio.snapshot().muted})},
   {label:'Reconnect audio',run:onReconnect}]});
 const anchor=tray.node.querySelector('[aria-label="Volume"]');
 anchor?.setAttribute('data-volume-control','true');
 anchor?.addEventListener('dblclick',launch);
 const unsubscribe=desktopAudio.subscribe(synchronize);synchronize();
 return {launch,closePopup,restoreWindow:saved=>{if(saved?.id===id)return launch();},dispose(){if(disposed)return;disposed=true;closePopup();unsubscribe();removeTray();wm.close(id);}};
}
