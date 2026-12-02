import {retainDesktopInputs} from './dom.js';

// A history-cached document retains its desktop. Only an actual departure owns teardown.
export function watchDesktopPage({checkpoint, cache, restore, dispose, recoverAudio}, win=window, doc=document){
 let cached=false,closed=false,restoreInputs=null,inputTimer;
 const foreground=()=>{if(!cached&&!closed&&!doc.hidden)recoverAudio('foreground');};
 const visible=()=>{if(doc.hidden)checkpoint();else foreground();};
 const gesture=event=>{
  if(event.isTrusted&&!doc.hidden&&!cached&&!closed&&!event.repeat)recoverAudio('gesture');
 };
 // Mouse activation starts on press, touch activation on release. Click also
 // covers assistive technology and browsers that grant playback only on click.
 const press=event=>{if(event.pointerType==='mouse')gesture(event);};
 const release=event=>{if(event.pointerType!=='mouse')gesture(event);};
 const hide=event=>{
  if(closed)return;
  if(!cached)checkpoint();
  if(event.persisted){
   if(!cached){
    win.clearTimeout(inputTimer);
    restoreInputs=retainDesktopInputs(doc);
    cached=true;cache();
   }
   return;
  }
  closed=true;
  win.clearTimeout(inputTimer);restoreInputs=null;
  doc.removeEventListener('visibilitychange',visible);
  win.removeEventListener('pagehide',hide);win.removeEventListener('pageshow',show);
  win.removeEventListener('focus',foreground);
  win.removeEventListener('pointerdown',press,true);win.removeEventListener('pointerup',release,true);win.removeEventListener('click',gesture,true);
  win.removeEventListener('keydown',gesture,true);
  dispose();
 };
 const show=event=>{
  if(cached&&event.persisted){
   cached=false;restore();
   inputTimer=win.setTimeout(()=>{restoreInputs?.();restoreInputs=null;},0);
  }
  foreground();
 };
 doc.addEventListener('visibilitychange',visible);
 win.addEventListener('pagehide',hide);win.addEventListener('pageshow',show);
 win.addEventListener('focus',foreground);
 win.addEventListener('pointerdown',press,true);win.addEventListener('pointerup',release,true);win.addEventListener('click',gesture,true);
 win.addEventListener('keydown',gesture,true);
}
