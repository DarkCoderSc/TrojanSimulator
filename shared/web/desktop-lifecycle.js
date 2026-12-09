import {retainDesktopInputs} from './dom.js';

// A foreground launcher can hold keyboard focus outside its desktop iframe.
export function watchDesktopFocus(onChange,win=window){
 const host=win.frameElement?.classList.contains('project-desktop')?win.parent:win;
 const doc=win.document;
 const sync=()=>onChange(!doc.hidden&&host.document.hasFocus());
 const listeners=new AbortController(),options={signal:listeners.signal};
 doc.addEventListener('visibilitychange',sync,options);
 win.addEventListener('pageshow',sync,options);
 for(const target of host===win?[win]:[win,host]){
  target.addEventListener('focus',sync,options);
  target.addEventListener('blur',sync,options);
 }
 sync();
 return ()=>listeners.abort();
}

export function showDesktopLoadError(root, projectName, error) {
 const doc = root.ownerDocument;
 const message = doc.createElement('p');
 message.className = 'loading';
 message.setAttribute('role', 'alert');
 message.textContent = projectName + ' could not be loaded. ' + (error?.message || 'Please try again.');

 const retry = doc.createElement('button');
 retry.type = 'button';
 retry.textContent = 'Reload desktop';
 retry.onclick = () => doc.defaultView.location.reload();
 root.replaceChildren(message, retry);
}

// A history-cached document retains its desktop. Only an actual departure owns teardown.
export function watchDesktopPage({checkpoint, cache, restore, dispose, recoverAudio}, win=window, doc=document){
 let cached=false,closed=false,restoreInputs=null,inputTimer;
 const devices=win.navigator?.mediaDevices, audioSession=win.navigator?.audioSession;
 let routeChanged=false,routeTimer,interrupted=false,hiddenAt=null;
 const foreground=()=>{
  if(cached||closed||doc.hidden)return;
  win.clearTimeout(routeTimer);
  // Safari can return from other media with a running graph and a silent
  // speaker route. A routine focus inside the visible desktop needs no reset.
  const longReturn=hiddenAt!==null&&Date.now()-hiddenAt>=15000&&win.navigator?.vendor==='Apple Computer, Inc.';
  const reason=routeChanged?'devicechange':longReturn?'tabreturn':'foreground';
  routeChanged=false;hiddenAt=null;
  recoverAudio(reason);
 };
 // Device notifications can arrive in a burst while a Bluetooth output switches.
 // Defer a background change until the desktop is visible again.
 const route=()=>{
  routeChanged=true;win.clearTimeout(routeTimer);
  if(!doc.hidden&&!cached&&!closed)routeTimer=win.setTimeout(foreground,250);
 };
 const sessionChanged=()=>{
  if(audioSession.state==='interrupted')interrupted=true;
  else if(interrupted&&audioSession.state==='active'){interrupted=false;route();}
 };
 const visible=()=>{if(doc.hidden){hiddenAt??=Date.now();checkpoint();}else foreground();};
 const gesture=event=>{
  if(event.isTrusted&&!doc.hidden&&!cached&&!closed&&!event.repeat&&win.navigator?.userActivation?.isActive!==false)recoverAudio('gesture');
 };
 // WebKit can grant audio on touchend even when the preceding pointer event
 // has no transient activation. Click also covers assistive technology.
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
  win.clearTimeout(routeTimer);win.clearTimeout(inputTimer);restoreInputs=null;
  devices?.removeEventListener('devicechange',route);
  audioSession?.removeEventListener('statechange',sessionChanged);
  doc.removeEventListener('visibilitychange',visible);
  win.removeEventListener('pagehide',hide);win.removeEventListener('pageshow',show);
  win.removeEventListener('focus',foreground);
  win.removeEventListener('pointerdown',press,true);win.removeEventListener('pointerup',release,true);win.removeEventListener('click',gesture,true);
  win.removeEventListener('touchend',gesture,true);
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
 devices?.addEventListener('devicechange',route);
 audioSession?.addEventListener('statechange',sessionChanged);
 win.addEventListener('pagehide',hide);win.addEventListener('pageshow',show);
 win.addEventListener('focus',foreground);
 win.addEventListener('pointerdown',press,true);win.addEventListener('pointerup',release,true);win.addEventListener('click',gesture,true);
 win.addEventListener('touchend',gesture,{capture:true,passive:true});
 win.addEventListener('keydown',gesture,true);
}
