// Only commands queued by the historical server participate in Function delay.
// Queries, transfer operations and live mouse/listen controls bypass this queue.
export const DELAYED_COMMANDS=new Set(['CD-ROM','Swap mouse','Message','Kill window','Focus window','KeyClick','DisableKeys','Start program','Show image','Remove image','Go to URL','Play sound','Send text','Send key','Logoff','Power off','Reboot','Shutdown','Record']);
const cleanPayload=value=>{
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 const out={};for(const [key,item]of Object.entries(value).slice(0,16)){
  if(!/^[A-Za-z][A-Za-z0-9]*$/.test(key)||['constructor','prototype'].includes(key))continue;
  if(typeof item==='string')out[key]=item.slice(0,4096);
  else if(typeof item==='boolean'||typeof item==='number'&&Number.isFinite(item))out[key]=item;
 }return out;
};
export class NetBusCommandTiming{
 constructor({runtime,execute,onChange=()=>{},now=()=>Date.now(),schedule=(callback,delay)=>globalThis.setTimeout(callback,delay),unschedule=id=>globalThis.clearTimeout(id)}){
  Object.assign(this,{runtime,execute,onChange,now,schedule,unschedule});this.jobs=[];this.timer=null;this.epoch=0;this.suspended=false;this.disposed=false;
 }
 remaining(job){return Math.max(0,job.remaining-(job.anchor===null?0:Math.max(0,this.now()-job.anchor)));}
 enqueue(name,payload){
  const seconds=Number(this.runtime.functionDelay)||0;
  if(this.disposed||!this.runtime.connected||!DELAYED_COMMANDS.has(name)||seconds<=0)return false;
  if(this.jobs.length>=128)throw Error('Too many delayed commands. Wait for pending actions to finish.');
  this.jobs.push({name,payload:cleanPayload(payload),remaining:Math.min(65535,seconds)*1000,anchor:this.suspended?null:this.now(),generation:this.runtime.connection?.generation,connection:this.runtime.connection});
  this.arm();this.onChange();return true;
 }
 arm(){
  const epoch=++this.epoch;if(this.timer!==null)this.unschedule(this.timer);this.timer=null;
  if(this.suspended||this.disposed||!this.jobs.length)return;
  this.timer=this.schedule(()=>{if(epoch!==this.epoch)return;this.timer=null;this.tick();},Math.max(1,Math.min(...this.jobs.map(job=>this.remaining(job)))));
 }
 tick(){
  if(this.suspended||this.disposed)return;
  const ready=this.jobs.filter(job=>this.remaining(job)<=0);this.jobs=this.jobs.filter(job=>this.remaining(job)>0);
  for(const job of ready)if(this.runtime.connected&&job.connection===this.runtime.connection&&job.generation===this.runtime.connection?.generation)this.execute(job.name,job.payload);
  this.arm();this.onChange();
 }
 snapshot(){return this.jobs.map(job=>({name:job.name,payload:job.payload,remaining:this.remaining(job),generation:job.generation}));}
 restore(saved){
  this.clear();this.suspended=true;
  this.jobs=(Array.isArray(saved)?saved:[]).slice(0,128).filter(job=>DELAYED_COMMANDS.has(job?.name)&&Number.isFinite(job.remaining)&&job.remaining>=0&&job.remaining<=65535000&&job.generation===this.runtime.connection?.generation&&this.runtime.connected).map(job=>({name:job.name,remaining:job.remaining,generation:job.generation,payload:cleanPayload(job.payload),anchor:null,connection:this.runtime.connection}));
 }
 suspend(){for(const job of this.jobs){job.remaining=this.remaining(job);job.anchor=null;}this.suspended=true;this.arm();}
 resume(){if(this.disposed)return;this.suspended=false;for(const job of this.jobs)if(job.anchor===null)job.anchor=this.now();this.arm();}
 clear(){this.epoch++;if(this.timer!==null)this.unschedule(this.timer);this.timer=null;this.jobs=[];}
 dispose(){this.disposed=true;this.clear();}
}
