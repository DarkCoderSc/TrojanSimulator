import {el} from './dom.js';
import {createSystemSound} from './system-sound.js';
import {number} from './session/data.js';
import {DESKTOP_ACCOUNT} from './desktop-account.js';
import {createBiosScreen} from './desktop-bios.js';
import {focusSimulatedControl} from './desktop-menu.js';

const ACTIONS=['shutdown','poweroff','hibernate','reboot','logoff'];
const TRANSITION_MS=3000;
// The longest bundled transition sound is 3.24 s. Allow for decoding, but a
// lost audio device must never keep the entire simulated desktop locked.
const SOUND_DEADLINE_MS=6500;
const BIOS_MS=2400,LOADER_MS=3200;
const BOOT_IMAGE_TIMEOUT_MS=2500;
const prepareBootImage=(filename,alt)=>{
 const node=el('img',{src:'/shared/windows-xp/boot/'+filename,alt,draggable:false});
 const image={node,ready:typeof node.decode!=='function',failed:false,promise:null};
 if(image.ready)return image;
 image.promise=new Promise(resolve=>{
  let settled=false;
  const finish=loaded=>{
   if(settled)return;settled=true;clearTimeout(timeout);image.ready=true;image.failed=!loaded;resolve(loaded);
  };
  const timeout=setTimeout(()=>finish(false),BOOT_IMAGE_TIMEOUT_MS);
  // Insert this same decoded element later: a second <img> can briefly paint
  // progressive PNG rows even when its URL was already requested elsewhere.
  try{node.decode().then(()=>finish(true),()=>finish(false));}catch{finish(false);}
 });
 return image;
};
const brand=()=>el('div',{class:'power-brand','aria-label':'Microsoft Windows XP'},
 el('img',{src:'/shared/windows-xp/png/windows-flag.png',alt:'',draggable:false}),
 el('span',{class:'power-wordmark','aria-hidden':'true'},el('small',{text:'Microsoft'}),
  el('strong',{},'Windows',el('sup',{text:'xp'}))));

// This controller owns only the simulated machine surface inside the page.
// Application teardown or preservation belongs to the shared desktop owner.
export function createDesktopPower({machine,viewport,taskbar,onRestart=()=>{},onResume=()=>{},onShutdown=()=>{},onChange=()=>{}}) {
 const sound=createSystemSound('/shared/assets/external/windows-xp/shutdown.mp3');
 const startupSound=createSystemSound('/shared/windows-xp/boot/windows-khr.mp3',{startupCue:true});
 const logoffSound=createSystemSound('/shared/assets/external/windows-xp/session-logoff.mp3');
 const logonSound=createSystemSound('/shared/assets/external/windows-xp/session-logon.mp3',{startupCue:true});
 const loaderImage=prepareBootImage('windows-xp-loader.png','Microsoft Windows XP');
 let overlay,timer,messageTimer,soundDeadline,action=null,phase=null,animationEnds=0,previousInert,pendingBootRemaining=0,bootGeneration=0;
 const reset=()=>{
  const wasActive=Boolean(overlay);
  clearTimeout(timer);clearTimeout(messageTimer);clearTimeout(soundDeadline);timer=messageTimer=soundDeadline=null;
  sound.stop();startupSound.stop();logoffSound.stop();logonSound.stop();delete machine.dataset.startupSoundState;overlay?.remove();overlay=null;action=phase=null;animationEnds=0;pendingBootRemaining=0;++bootGeneration;
  if(previousInert){viewport.inert=previousInert.viewport;taskbar.inert=previousInert.taskbar;previousInert=null;}
  if(wasActive)onChange();
 };
 const returnToDesktop=(preserved,user)=>{
  const completedAction=action;
  reset();
  if(preserved)onResume({action:completedAction,user});
  else onRestart();
  if(!preserved)(completedAction==='logoff'?logonSound:startupSound).play(state=>{machine.dataset.startupSoundState=state;});
 };
 const showBoot=(bootPhase='bios',remaining)=>{
  clearTimeout(timer);clearTimeout(messageTimer);timer=messageTimer=null;sound.stop();startupSound.prepare();
  phase=bootPhase;const bios=phase==='bios',duration=bios?BIOS_MS:LOADER_MS;
  remaining=number(remaining,0,duration,duration);
  overlay.className='desktop-power-overlay power-boot '+(bios?'power-bios':'power-loader');
  overlay.setAttribute('aria-label',bios?'Award BIOS startup':'Starting Windows XP');
  const screen=overlay,generation=++bootGeneration,image=loaderImage;
  animationEnds=0;pendingBootRemaining=remaining;overlay.replaceChildren();onChange();
  const display=loaded=>{
   if(overlay!==screen||generation!==bootGeneration)return;
   const art=bios?createBiosScreen():loaded?el('div',{class:'power-boot-art'},image.node):el('p',{class:'power-boot-fallback',role:'status',text:'Starting Windows XP…'});
   if(loaded&&!bios)art.append(el('div',{class:'power-loader-track','aria-hidden':'true'},
    el('span',{class:'power-loader-blocks'},el('i'),el('i'),el('i'))));
   overlay.replaceChildren(art);animationEnds=Date.now()+remaining;pendingBootRemaining=0;onChange();
   timer=setTimeout(()=>{
    if(overlay!==screen||generation!==bootGeneration)return;
    if(bios)showBoot('loader');else showWelcome();
   },remaining);
  };
  if(bios)display(true);else if(image.ready)display(!image.failed);else image.promise.then(display);
 };
 // Fresh simulations and a powered-off computer enter the same cold boot path.
 const boot=()=>{
  if(overlay)return false;
  startupSound.stop();startupSound.prepare();action='reboot';
  previousInert={viewport:viewport.inert,taskbar:taskbar.inert};viewport.inert=true;taskbar.inert=true;
  overlay=el('section',{class:'desktop-power-overlay power-boot',tabIndex:-1,role:'dialog','aria-modal':'true'});
  machine.append(overlay);focusSimulatedControl(overlay,machine);showBoot();return true;
 };
 const showOff=()=>{
  phase='off';animationEnds=0;
  const hibernating=action==='hibernate';
  overlay.className='desktop-power-overlay powered-off';
  overlay.setAttribute('aria-label',hibernating?'Computer hibernating':'Computer powered off');
  const startButton=el('button',{class:'power-start-button',text:hibernating?'Resume desktop':'Start computer',
   onclick:()=>{if(hibernating)returnToDesktop(true);else{startupSound.prepare();showBoot();}}});
  overlay.replaceChildren(el('p',{text:hibernating?'Computer hibernating.':'Computer turned off.'}),startButton);
  focusSimulatedControl(startButton,machine);onChange();
 };
 const showWelcome=()=>{
  clearTimeout(timer);clearTimeout(messageTimer);timer=messageTimer=null;
  phase='welcome';animationEnds=0;pendingBootRemaining=0;
  const screen=overlay,generation=++bootGeneration;
  const isCurrent=()=>overlay===screen&&phase==='welcome'&&generation===bootGeneration;
  overlay.className='desktop-power-overlay power-welcome';overlay.setAttribute('aria-label','Windows XP welcome screen');
  const user=el('button',{class:'power-account',onclick:()=>{
   if(!isCurrent())return;
   (action==='logoff'?logonSound:startupSound).prepare();returnToDesktop(false,DESKTOP_ACCOUNT.name);
  }},
   el('span',{class:'power-account-frame','aria-hidden':'true'},el('img',{class:'power-account-picture',src:DESKTOP_ACCOUNT.avatar,alt:'',draggable:false})),
   el('span',{class:'power-account-name',text:DESKTOP_ACCOUNT.name}));
  const shutdownButton=el('button',{class:'power-welcome-shutdown',onclick:()=>{if(!isCurrent())return;reset();onShutdown();}},
   el('img',{class:'power-shutdown-icon',src:'/shared/windows-xp/hires/power.png',alt:'',draggable:false}),el('span',{text:'Shutdown'}));
  overlay.replaceChildren(el('div',{class:'power-welcome-top','aria-hidden':'true'}),
   el('div',{class:'power-welcome-main'},
    el('div',{class:'power-welcome-intro'},brand(),el('p',{text:'To begin, click your user name'})),
    el('div',{class:'power-welcome-accounts'},user)),
   el('footer',{class:'power-welcome-footer'},shutdownButton,
    el('p',{text:'After you log on, you can add or change accounts. Just go to Control Panel and click User Accounts.'})));
  focusSimulatedControl(user,machine);onChange();
 };
 const transition=(requestedAction,{remaining=TRANSITION_MS,phase:requestedPhase='transition',restoring=false}={})=>{
  if(overlay||!ACTIONS.includes(requestedAction))return false;
  action=requestedAction;phase='transition';
  const phaseDuration=requestedPhase==='bios'?BIOS_MS:requestedPhase==='loader'?LOADER_MS:TRANSITION_MS;
  remaining=number(remaining,0,phaseDuration,phaseDuration);
  previousInert={viewport:viewport.inert,taskbar:taskbar.inert};viewport.inert=true;taskbar.inert=true;
  const label=action==='logoff'?'Logging off':action==='hibernate'?'Hibernating':'Computer shutting down';
  const initialMessage=action==='logoff'?(remaining>TRANSITION_MS/2?'Saving your settings…':'Logging off…'):
   action==='hibernate'?'Windows is preparing to hibernate…':'Windows is shutting down…';
  const message=el('p',{class:'power-message',role:'status',text:initialMessage});
  overlay=el('section',{class:'desktop-power-overlay power-transition',tabIndex:-1,role:'dialog','aria-modal':'true','aria-label':label},brand(),message);
  machine.append(overlay);focusSimulatedControl(overlay,machine);
  startupSound.stop();logoffSound.stop();logonSound.stop();
  if(['bios','loader'].includes(requestedPhase)){startupSound.prepare();showBoot(requestedPhase,remaining);return true;}
  if(requestedPhase==='welcome'&&action!=='hibernate'){showWelcome();return true;}
  if(requestedPhase==='off'&&action!=='logoff'&&action!=='reboot'){showOff();return true;}
  const screen=overlay;
  animationEnds=Date.now()+remaining;
  if(action==='logoff'&&remaining>TRANSITION_MS/2)messageTimer=setTimeout(()=>{
   if(overlay===screen)message.textContent='Logging off…';
  },remaining-TRANSITION_MS/2);
  const transitionSound=action==='logoff'?logoffSound:sound;
  if(!restoring){transitionSound.prepare();if(action==='reboot')startupSound.prepare();}
  const audioFinished=restoring?Promise.resolve():transitionSound.play(state=>{if(overlay===screen)screen.dataset.soundState=state;});
  const animationFinished=new Promise(resolve=>{timer=setTimeout(resolve,remaining);});
  onChange();
  const complete=()=>{
   if(overlay!==screen||phase!=='transition')return;
   clearTimeout(soundDeadline);soundDeadline=null;
   if(action==='reboot'){showBoot();return;}
   if(action==='logoff')showWelcome();else showOff();
  };
  if(!restoring)soundDeadline=setTimeout(()=>{transitionSound.stop();complete();},SOUND_DEADLINE_MS);
  Promise.all([audioFinished.catch(()=>{}),animationFinished]).then(complete);
  return true;
 };
 // Retain the original Blaster/Twitch Booster shutdown entry point.
 const shutdown=({restart=false,remaining=TRANSITION_MS,poweredOff=false}={})=>transition(restart?'reboot':'shutdown',{
  remaining,phase:poweredOff?'off':'transition'});
 const snapshot=()=>({active:Boolean(overlay),action,phase,restart:action==='reboot',poweredOff:phase==='off',
  remaining:animationEnds?Math.max(0,animationEnds-Date.now()):pendingBootRemaining});
 const restore=s=>{
  if(s?.active!==true)return;
  // Old saved sessions used restart/poweredOff without an explicit action.
  const savedAction=s.action==null?(s.restart===true?'reboot':'shutdown'):s.action;
  if(!ACTIONS.includes(savedAction))return;
  const savedPhase=s.phase==null?(s.poweredOff===true?'off':'transition'):s.phase;
  if(!['transition','off','welcome','bios','loader'].includes(savedPhase))return;
  if(['bios','loader'].includes(savedPhase)&&!['shutdown','poweroff','reboot'].includes(savedAction))return;
  if(savedPhase==='welcome'&&savedAction==='hibernate')return;
  if(savedPhase==='off'&&['logoff','reboot'].includes(savedAction))return;
  const phaseDuration=savedPhase==='bios'?BIOS_MS:savedPhase==='loader'?LOADER_MS:TRANSITION_MS;
  transition(savedAction,{phase:savedPhase,remaining:number(s.remaining,0,phaseDuration,phaseDuration),restoring:true});
 };
 const refreshAccount=()=>{
  if(phase!=='welcome')return;
  overlay.querySelector('.power-account-name').textContent=DESKTOP_ACCOUNT.name;
  overlay.querySelector('.power-account-picture').src=DESKTOP_ACCOUNT.avatar;
 };
 return {transition,shutdown,boot,reset,snapshot,restore,refreshAccount,prepareSound:(action='shutdown')=>{(action==='logoff'?logoffSound:sound).prepare();},get active(){return Boolean(overlay);}};
}
