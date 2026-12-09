import {el} from './dom.js';
import {createSystemSound} from './system-sound.js';
import {MESSAGE_BOX_ICONS} from './windows-xp/file-icons.js';

const SOUND='/shared/assets/external/windows-xp/balloon.mp3';
const TRAY_ID='system-notification';
const DISPLAY_MS=15000,TAIL_HEIGHT=22,MARGIN=8;
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));

// The balloon is outside the transformed desktop surface. Convert the tray's
// rendered coordinates back to its host so fake resolutions and fullscreen do
// not clip the notification inside the taskbar or move its pointer elsewhere.
export function positionTrayBalloon(node,host,anchor){
 const hostRect=host.getBoundingClientRect();
 const anchorRect=anchor.getBoundingClientRect(),width=host.clientWidth||hostRect.width,height=host.clientHeight||hostRect.height;
 const sx=hostRect.width/width||1,sy=hostRect.height/height||1;
 node.style.width=Math.max(1,Math.min(340,width-MARGIN*2))+'px';
 const size={width:node.offsetWidth,height:node.offsetHeight};
 const point=clamp((anchorRect.left+anchorRect.width/2-hostRect.left)/sx,MARGIN+28,width-MARGIN-12);
 const anchorTop=(anchorRect.top-hostRect.top)/sy;
 const left=clamp(point-size.width+28,MARGIN,width-size.width-MARGIN);
 const top=clamp(anchorTop-size.height-TAIL_HEIGHT-3,MARGIN,height-size.height-TAIL_HEIGHT-MARGIN);
 node.style.left=left+'px';node.style.top=top+'px';
 node.style.setProperty('--balloon-tail-right',clamp(size.width-(point-left),12,size.width-28)+'px');
}

// Windows notifications do not create windows, take keyboard focus, or block
// the startup loop. Several failures are announced sequentially, not stacked.
export function createTrayBalloon({host,tray,soundUrl=SOUND}){
 const sound=createSystemSound(soundUrl),queue=[];
 const doc=host.ownerDocument||document,win=doc.defaultView||window;
 let active=null,timer=null,disposed=false,removeTrayIcon=null;
 const position=()=>{const anchor=tray.get(TRAY_ID);if(active&&anchor)positionTrayBalloon(active.node,host,anchor);};
 const clearTray=()=>{removeTrayIcon?.();removeTrayIcon=null;};
 const dismiss=(advance=true)=>{
  clearTimeout(timer);timer=null;
  const previous=active;active=null;previous?.node.remove();sound.stop();
  if(advance)displayNext();else clearTray();
 };
 const displayNext=()=>{
  if(active||disposed)return;
  if(!queue.length){clearTray();return;}
  const entry=queue.shift();
  if(!removeTrayIcon)removeTrayIcon=tray.add({id:TRAY_ID,label:'System notification',
   icon:MESSAGE_BOX_ICONS.question,activate:()=>dismiss(),
   actions:[{label:'Close notification',run:()=>dismiss()}]});
  tray.update(TRAY_ID,{label:'System notification: '+entry.title});
  const close=el('button',{class:'xp-tray-balloon-close',type:'button','aria-label':'Close notification','data-hint':'Close',
   onclick:event=>{event.stopPropagation();if(active?.node===node)dismiss();}});
  const node=el('section',{class:'xp-tray-balloon',role:'status','aria-live':'polite','aria-atomic':'true',
   onpointerdown:event=>event.stopPropagation()},
   el('div',{class:'xp-tray-balloon-heading'},
    entry.kind==='none'?null:el('img',{class:'xp-tray-balloon-icon',src:MESSAGE_BOX_ICONS[entry.kind],alt:entry.kind==='info'?'Information':entry.kind[0].toUpperCase()+entry.kind.slice(1),draggable:false}),
    el('strong',{class:'xp-tray-balloon-title',text:entry.title}),close),
   el('div',{class:'xp-tray-balloon-message',text:entry.message}),
   el('span',{class:'xp-tray-balloon-tail','aria-hidden':'true'}));
  active={node};host.append(node);position();
  sound.prepare();
  void sound.play(state=>{if(active?.node===node&&!disposed)node.dataset.soundState=state;});
  timer=setTimeout(()=>{if(active?.node===node)dismiss();},DISPLAY_MS);
 };
 const resizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(position):null;
 resizeObserver?.observe(host);resizeObserver?.observe(tray.node);
 win.addEventListener('resize',position);doc.addEventListener('fullscreenchange',position);
 const reset=()=>{queue.length=0;dismiss(false);};
 return {
  show({title='',message='',kind='warning'}={}){
   if(disposed)return false;
   const symbol=kind==='none'||Object.hasOwn(MESSAGE_BOX_ICONS,kind)?kind:'warning';
   queue.push({title:String(title),message:String(message),kind:symbol});displayNext();return true;
  },
  prepareSound:()=>{if(!disposed)sound.prepare();},
  reset,
  dispose(){if(disposed)return;disposed=true;reset();resizeObserver?.disconnect();win.removeEventListener('resize',position);doc.removeEventListener('fullscreenchange',position);}
 };
}
