// The transport is deliberately synthetic: timings represent a slow link, and
// completion copies only records in the desktop's virtual file system.
export const transferDuration=size=>Math.min(300000,1200+Math.max(0,Number(size)||0)/98304*1000);
const weight=job=>Math.max(1,job.size);
const validPath=value=>typeof value==='string'&&value.length<=2048&&/^c:[\\/]/i.test(value)&&!/[\x00-\x1f]/.test(value);
const cleanJob=(job,id)=>{
 if(!job||!validPath(job.source)||!validPath(job.destination))return null;
 const size=Number.isFinite(job.size)?Math.max(0,Math.min(1e12,job.size)):0;
 return {id,source:job.source,destination:job.destination,size,directory:job.directory===true,
  elapsed:Math.max(0,Math.min(transferDuration(size),Number(job.elapsed)||0))};
};

export class FileTransferQueue{
 constructor({onStart=()=>{},onComplete=()=>{},onChange=()=>{}}={}){
  Object.assign(this,{onStart,onComplete,onChange,items:[],active:null,running:false,autoTransfer:true,sequence:0,completedWeight:0,batchWeight:0,message:'',stopped:false});
 }
 enqueue(entries){
  const occupied=new Set([...this.items,...(this.active?[this.active]:[])].map(job=>job.source.toLowerCase()));let count=0;
  if(!this.items.length&&!this.active){this.completedWeight=0;this.batchWeight=0;}
  for(const entry of entries){
   if(this.items.length>=512||occupied.has(String(entry.source).toLowerCase()))continue;
   const job=cleanJob(entry,++this.sequence);if(!job)continue;
   this.items.push(job);occupied.add(job.source.toLowerCase());this.batchWeight+=weight(job);count++;
  }
  if(count){this.stopped=false;if(this.autoTransfer&&!this.active)this.start();else this.onChange();}return count;
 }
 start(){
  if(this.active)return false;
  if(!this.items.length){this.running=false;this.stopped=false;this.message='';this.completedWeight=0;this.batchWeight=0;this.onChange();return false;}
  this.active=this.items.shift();this.running=true;this.stopped=false;this.message=(this.active.elapsed?'resuming ':'downloading ')+this.active.source+'...';
  try{this.onStart(this.active);}catch(error){this.fail(error);return false;}
  this.onChange();return true;
 }
 advance(milliseconds){
  if(!this.active)return;
  const job=this.active;job.elapsed=Math.min(transferDuration(job.size),job.elapsed+Math.max(0,Math.min(1000,Number(milliseconds)||0)));
  if(job.elapsed>=transferDuration(job.size)){
   try{this.onComplete(job);}catch(error){this.fail(error);return;}
   this.completedWeight+=weight(job);this.active=null;
   if(this.running&&this.items.length){this.start();return;}
   // The original dispatcher clears the queue status and both gauges after
   // the last item. Completion remains in the client's separate status/log.
   this.running=false;this.message='';this.completedWeight=0;this.batchWeight=0;
  }
  this.onChange();
 }
 fail(error){
  if(this.active){this.items.unshift(this.active);this.active=null;}
  this.running=false;this.autoTransfer=false;this.stopped=true;this.message=String(error?.message||error||'Unable to transfer file.');this.onChange();
 }
 stop(){
  if(this.active){this.items.unshift(this.active);this.active=null;}
  this.running=false;this.autoTransfer=false;this.stopped=true;this.completedWeight=0;this.batchWeight=this.items.reduce((sum,job)=>sum+weight(job),0);
  this.message='download stopped.';this.onChange();
 }
 setAuto(value){this.autoTransfer=Boolean(value);if(this.autoTransfer&&!this.active&&this.items.length)this.start();else this.onChange();}
 remove(ids){
  const selected=new Set(ids);this.items=this.items.filter(job=>!selected.has(job.id));
  this.batchWeight=this.completedWeight+this.items.reduce((sum,job)=>sum+weight(job),this.active?weight(this.active):0);
  if(!this.items.length&&!this.active){this.message='';this.completedWeight=0;this.batchWeight=0;}this.onChange();
 }
 move(ids,direction){
  if(ids.length!==1)return false;const index=this.items.findIndex(job=>job.id===ids[0]),next=index+(direction<0?-1:1);
  if(index<0||next<0||next>=this.items.length)return false;
  [this.items[index],this.items[next]]=[this.items[next],this.items[index]];this.onChange();return true;
 }
 progress(){
  if(this.stopped)return {current:0,total:0};
  const fraction=this.active?Math.min(1,this.active.elapsed/transferDuration(this.active.size)):0;
  return {current:this.active?Math.floor(fraction*100):this.completedWeight?100:0,
   total:this.batchWeight?Math.min(100,Math.floor((this.completedWeight+(this.active?weight(this.active)*fraction:0))/this.batchWeight*100)):0};
 }
 snapshot(){return {items:this.items.map(job=>({...job})),active:this.active?{...this.active}:null,autoTransfer:this.autoTransfer,
  completedWeight:this.completedWeight,batchWeight:this.batchWeight,stopped:this.stopped,message:this.message};}
 restore(saved){
  this.sequence=0;this.items=[];this.active=null;const used=new Set(),ids=new Set();
  const parse=entry=>{
   const id=Number.isInteger(entry?.id)&&entry.id>0&&entry.id<1e9&&!ids.has(entry.id)?entry.id:this.sequence+1,job=cleanJob(entry,id);
   if(!job||used.has(job.source.toLowerCase()))return null;this.sequence=Math.max(this.sequence,id);ids.add(id);used.add(job.source.toLowerCase());return job;
  };
  if(saved?.active)this.active=parse(saved.active);
  for(const entry of Array.isArray(saved?.items)?saved.items.slice(0,512):[]){const job=parse(entry);if(job)this.items.push(job);}
  this.running=Boolean(this.active);this.autoTransfer=saved?.autoTransfer!==false;this.stopped=saved?.stopped===true&&!this.active;
  this.completedWeight=Number.isFinite(saved?.completedWeight)?Math.max(0,Math.min(1e12,saved.completedWeight)):0;
  this.batchWeight=this.completedWeight+this.items.reduce((sum,job)=>sum+weight(job),this.active?weight(this.active):0);
  this.message=typeof saved?.message==='string'?saved.message.slice(0,4096):'';
  if(!this.active&&!this.items.length&&!this.stopped){this.message='';this.completedWeight=0;this.batchWeight=0;}
  this.onChange();
 }
}
