export const BLASTER_DELAY_MS=20_000;
export const BLASTER_COUNTDOWN_MS=60_000;

// Deadlines, rather than decrementing a counter, survive background-tab
// throttling. The injected clock keeps timing/cancellation independently testable.
export class BlasterTimeline {
 constructor({now=()=>Date.now(),schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),onWaitTick=()=>{},onDialog=()=>{},onTick=()=>{},onShutdown=()=>{}}={}) {
  Object.assign(this,{now,schedule,cancel,onWaitTick,onDialog,onTick,onShutdown});
  this.phase='idle';this.generation=0;this.timer=null;this.suspendedAt=null;
 }
 start({delay=BLASTER_DELAY_MS}={}) {
  if(this.phase!=='idle')return false;
  this.phase='waiting';this.dialogAt=this.now()+delay;
  this.shutdownAt=this.dialogAt+BLASTER_COUNTDOWN_MS;this.lastSecond=null;this.lastWaitSecond=null;
  this.update(++this.generation);return true;
 }
 update(generation) {
  if(generation!==this.generation||this.suspendedAt!==null||!['waiting','countdown'].includes(this.phase))return;
  this.timer=null;const now=this.now();
  if(this.phase==='waiting'){
   const remaining=Math.max(0,Math.ceil((this.dialogAt-now)/1000));
   if(remaining!==this.lastWaitSecond){this.lastWaitSecond=remaining;this.onWaitTick(remaining);}
   if(generation!==this.generation)return;
  }
  if(now>=this.dialogAt&&this.phase==='waiting'){
   this.phase='countdown';this.onDialog();
  }
  if(generation!==this.generation)return;
  if(this.phase==='countdown'){
   const remaining=Math.max(0,Math.ceil((this.shutdownAt-now)/1000));
   if(remaining!==this.lastSecond){this.lastSecond=remaining;this.onTick(remaining);}
   if(generation!==this.generation)return;
   if(remaining===0){this.phase='finished';this.onShutdown();return;}
  }
  const deadline=this.phase==='waiting'?this.dialogAt:this.shutdownAt;
  this.timer=this.schedule(()=>this.update(generation),Math.min(250,Math.max(1,deadline-this.now())));
 }
 reset() {
  ++this.generation;if(this.timer!==null)this.cancel(this.timer);
  this.timer=null;this.phase='idle';this.lastSecond=null;this.suspendedAt=null;
 }
 suspend(){
  if(this.suspendedAt!==null||!['waiting','countdown'].includes(this.phase))return false;
  this.suspendedAt=this.now();++this.generation;
  if(this.timer!==null)this.cancel(this.timer);this.timer=null;return true;
 }
 resume(){
  if(this.suspendedAt===null)return false;
  const elapsed=Math.max(0,this.now()-this.suspendedAt);
  this.dialogAt+=elapsed;this.shutdownAt+=elapsed;this.suspendedAt=null;
  this.update(++this.generation);return true;
 }
 snapshot(){const now=this.suspendedAt??this.now();return {phase:this.phase,dialogIn:Math.max(0,(this.dialogAt||0)-now),shutdownIn:Math.max(0,(this.shutdownAt||0)-now),suspended:this.suspendedAt!==null};}
 restore(data){
  if(!data||!['waiting','countdown'].includes(data.phase)||!Number.isFinite(data.shutdownIn)||data.shutdownIn<0||data.shutdownIn>80000)return;
  this.reset();const delay=data.phase==='waiting'&&Number.isFinite(data.dialogIn)?Math.min(20000,Math.max(0,data.dialogIn)):0;
  const now=this.now(),generation=++this.generation;
  this.phase='waiting';this.dialogAt=now+delay;this.shutdownAt=now+data.shutdownIn;this.lastWaitSecond=null;
  if(data.suspended===true){
   this.suspendedAt=now;
   if(data.phase==='countdown'){
    this.phase='countdown';this.onDialog();if(generation!==this.generation)return;
    this.lastSecond=Math.ceil(data.shutdownIn/1000);this.onTick(this.lastSecond);
   }else{this.lastWaitSecond=Math.ceil(delay/1000);this.onWaitTick(this.lastWaitSecond);}
  }else this.update(generation);
 }
}
