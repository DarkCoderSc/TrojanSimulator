import {BlasterTimeline} from './blaster-timeline.js';
import {createSystemSound} from '/shared/system-sound.js';
import {shutdownDialog} from '/shared/system-shutdown.js';

const dialogId='shared-bonus-blaster-shutdown';

export class BlasterSimulation {
 constructor({wm,tray,prepareSound,onShutdown,onChange}) {
  Object.assign(this,{wm,tray,prepareSound,onChange});
  this.errorSound=createSystemSound('/shared/assets/external/windows-xp/error.mp3');
  this.timeline=new BlasterTimeline({
   onWaitTick:seconds=>this.tray.update('bonus-blaster',{badge:seconds,label:`Blaster Worm — payload in ${seconds}s`}),
   onDialog:()=>this.showDialog(),
   onTick:seconds=>{if(this.time)this.time.textContent='00:'+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');},
   onShutdown
  });
 }
 get running(){return ['waiting','countdown'].includes(this.timeline.phase);}
 snapshot(){return this.timeline.snapshot();}
 restore(saved){if(['waiting','countdown'].includes(saved?.phase)){this.launch();this.timeline.restore(saved);if(saved.suspended===true)this.suspend();}}
 launch() {
  if(this.timeline.phase==='idle'){
   this.prepareSound();this.errorSound.prepare();
   this.removeTray=this.tray.add({id:'bonus-blaster',label:'Blaster Worm',icon:'/shared/bonus/assets/worm.svg',
    activate:()=>{if(this.wm.windows.has(dialogId))this.wm.restore(dialogId);}});
   this.timeline.start();
  }else if(this.wm.windows.has(dialogId))this.wm.restore(dialogId);
  this.onChange();
 }
 showDialog() {
  const {w,time}=shutdownDialog(this.wm,{id:dialogId,message:'Windows must now restart because the\nRemote Procedure Call (RPC) service\nterminated unexpectedly',onClose:()=>this.reset()});
  this.time=time;
  this.errorSound.play(state=>{w.node.dataset.soundState=state;});
  // Leave zero visible briefly at activation, then retain the cancelable worm.
  this.badgeTimer=setTimeout(()=>this.tray.update('bonus-blaster',{badge:null,label:'Blaster Worm — shutdown countdown active'}),1000);
  this.onChange();
 }
 suspend(){this.timeline.suspend();this.errorSound.stop();clearTimeout(this.badgeTimer);}
 resume(){this.timeline.resume();if(this.timeline.phase==='countdown')this.tray.update('bonus-blaster',{badge:null,label:'Blaster Worm — shutdown countdown active'});}
 reset(){
  this.timeline.reset();this.errorSound.stop();clearTimeout(this.badgeTimer);
  this.time=null;this.removeTray?.();this.removeTray=null;
  if(this.wm.windows.has(dialogId))this.wm.close(dialogId);
  this.onChange();
 }
}
