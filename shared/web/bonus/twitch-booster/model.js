export const INSTALLED_MS=5000,VOICE_MS=INSTALLED_MS,PAYLOAD_MS=VOICE_MS+15760;
export const BANNER_DELAY_MS=10000,REBOOT_DELAY_MS=300000;

// Wall-clock choreography; tick reports each transition once, even after sleep.
export class TwitchBoosterModel{
 constructor(){this.reset();}
 reset(){this.phase='idle';this.startedAt=null;this.pausedAt=null;this.payloadAt=PAYLOAD_MS;this.emitted=new Set();}
 get warningAt(){return this.payloadAt+BANNER_DELAY_MS;}
 get rebootAt(){return this.warningAt+REBOOT_DELAY_MS;}
 elapsed(now){return this.startedAt===null?null:Math.max(0,(this.pausedAt??now)-this.startedAt);}
 pause(now){if(this.startedAt!==null&&this.pausedAt===null)this.pausedAt=now;}
 resume(now){if(this.pausedAt!==null){this.startedAt+=Math.max(0,now-this.pausedAt);this.pausedAt=null;}}
 start(now,{voiceDurationMs=13760}={}){if(this.phase!=='idle')return false;this.payloadAt=VOICE_MS+voiceDurationMs+2000;this.startedAt=now;this.phase='installing';return true;}
 restore(elapsed,now,options){
  this.reset();if(typeof elapsed!=='number'||!Number.isFinite(elapsed))return;
  this.start(now,options);
  this.startedAt=now-Math.max(0,Math.min(this.rebootAt-1,elapsed));
  // Mark past transitions without replaying their dialogs or adding popups.
  this.tick(now);
 }
 tick(now){
  if(this.startedAt===null||this.phase==='finished')return [];
  const elapsed=this.elapsed(now),events=[];
  for(const [at,name]of [[INSTALLED_MS,'installed'],[VOICE_MS,'voice'],[this.payloadAt,'payload'],[this.warningAt,'warning'],[this.rebootAt,'reboot']]){
   if(elapsed>=at&&!this.emitted.has(name)){this.emitted.add(name);events.push(name);}
  }
  this.phase=elapsed>=this.rebootAt?'finished':elapsed>=this.payloadAt?'payload':elapsed>=VOICE_MS?'voice':'installing';
  return events;
 }
 remaining(now){return this.phase==='finished'?0:Math.max(0,Math.ceil((this.rebootAt-this.elapsed(now))/1000));}
}
