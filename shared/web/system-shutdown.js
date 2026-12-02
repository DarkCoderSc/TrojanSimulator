import {el} from './dom.js';
import {BlasterTimeline} from './bonus/blaster-timeline.js';
import {createSystemSound} from './system-sound.js';

export function shutdownDialog(wm,{id,message,onClose}){
 const w=wm.open({id,title:'System Shutdown',width:282,height:258,
  className:'xp-dialog blaster-shutdown',minimize:false,closable:false,taskbar:false,processId:false,
  centerOnDesktop:true,onClose});
 const time=el('span',{class:'blaster-countdown',role:'timer','aria-label':'Time before shutdown',text:'00:01:00'});
 w.content.append(el('img',{class:'blaster-error-symbol',src:'/shared/assets/werewolf/windows-xp-msgbox/Critical.png',alt:'Error',draggable:false}),
  el('p',{class:'blaster-intro',text:'This system is shutting down. Please save all\nwork in progress and log off. Any unsaved\nchanges will be lost. This shutdown was\ninitiated by NT AUTHORITY\\SYSTEM'}),
  el('div',{class:'blaster-time'},el('span',{text:'Time before shutdown:'}),time),
  el('fieldset',{class:'blaster-message'},el('legend',{text:'Message'}),el('div',{text:message})));
 w.node.setAttribute('role','alertdialog');return {w,time};
}

export function createCriticalShutdown({wm,prepareSound,onShutdown}){
 const id='shared-lsass-shutdown',sound=createSystemSound('/shared/assets/external/windows-xp/error.mp3');let time;
 const timeline=new BlasterTimeline({onDialog:()=>{
  const dialog=shutdownDialog(wm,{id,message:"The system process\n'C:\\WINDOWS\\system32\\lsass.exe'\nterminated unexpectedly with status code\n0. The system will now shut down and\nrestart.",onClose:()=>timeline.reset()});
  time=dialog.time;sound.play(state=>{dialog.w.node.dataset.soundState=state;});
 },onTick:seconds=>{if(time)time.textContent='00:'+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');},onShutdown});
 return {snapshot:()=>timeline.snapshot(),restore(saved){timeline.restore(saved);if(saved?.suspended===true)sound.stop();},start(){prepareSound();sound.prepare();timeline.start({delay:0});},
  suspend(){timeline.suspend();sound.stop();},resume:()=>timeline.resume(),
  reset(){timeline.reset();sound.stop();wm.close(id);time=null;},get running(){return timeline.phase==='countdown';}};
}
