import {CaptureDesktop,CAPTURE_WIDTH,CAPTURE_HEIGHT} from './capture-desktop.js';
import {createScreenCaptureView} from './screen-capture-view.js';
import {ClientCaptureFullscreen} from './screen-capture-fullscreen.js';
import {capturePoint,makeCaptureFrame} from './capture-frame.js';

const bounded=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Math.round(Number(value)))):fallback;

export class ClientScreenCapture{
 constructor(client){
  this.client=client;this.desktop=new CaptureDesktop();this.enabled=false;this.settings=false;
  this.interval=60;this.fullQuality=45;this.previewQuality=8;this.mouseClicks=false;
  this.progress=0;this.generation=0;this.remainingMs=60000;this.suspended=false;this.hasFrame=false;
  this.fullscreen=new ClientCaptureFullscreen(client,{onClose:()=>{
   this.deadline=Date.now()+this.period();this.paint();this.arm();
  }});
 }
 period(){return this.interval===0?200:this.interval*1000;}
 attach(w){
  this.window=w;w.node.dataset.form='Capture';
  this.view=createScreenCaptureView(w,this.client.data,{
   toggle:()=>this.enabled?this.stop():this.start(),full:()=>this.capture('full'),
   settings:()=>{this.settings=!this.settings;this.paint();this.changed();},
   interval:value=>this.configure('interval',value),fullQuality:value=>this.configure('fullQuality',value),
   previewQuality:value=>this.configure('previewQuality',value),
   mouseClicks:value=>{this.mouseClicks=!!value;this.paint();this.changed();},
   click:(event,canvas)=>this.click(event,canvas),key:event=>this.key(event)
  });
  this.view.canvas.width=CAPTURE_WIDTH;this.view.canvas.height=CAPTURE_HEIGHT;
  w.sessionRestore=()=>this.paint();
  w.onClose=()=>{this.stop();this.fullscreen.close();this.view?.dispose();this.view=null;this.window=null;this.hasFrame=false;};
  this.paint();
  if(this.enabled&&!this.suspended&&!this.client.wm.stage.inert){this.capture('preview',null,false);this.arm();}
  return w;
 }
 changed(){this.client.wm.changed();}
 configure(key,value){
  const next=bounded(value,key==='interval'?0:1,key==='interval'?60:100,this[key]);
  if(this[key]===next)return;
  this[key]=next;
  if(key==='interval'){this.remainingMs=this.period();this.deadline=Date.now()+this.remainingMs;}
  this.paint();this.changed();
 }
 connected(){return !!this.client.connection;}
 start(){
  if(!this.connected())return this.client.connect();
  if((this.enabled||this.job)&&this.client.plugins?.canRun('ScreenCapture')===false)this.stop();
  const view=this.view,generation=this.generation;
  if(this.client.plugins?.require(`ScreenCapture ${CAPTURE_WIDTH} ${CAPTURE_HEIGHT} ${this.previewQuality}`,()=>{if(view===this.view&&generation===this.generation)this.start();},{owner:this.window})===false)return;
  if(this.client.authorize?.(`ScreenCapture ${CAPTURE_WIDTH} ${CAPTURE_HEIGHT} ${this.previewQuality}`)===false)return;
  this.capture('preview',null,false);if(!this.job)return;
  this.enabled=true;this.remainingMs=this.period();this.deadline=Date.now()+this.remainingMs;
  this.client.log('screen capture enabled',false);this.paint();this.changed();
 }
 cancelTransfer(){
  this.generation++;this.job=null;this.pendingFull=null;this.progress=0;this.progressUntil=0;
  clearInterval(this.timer);this.timer=null;
 }
 stop(){
  const wasEnabled=this.enabled;this.enabled=false;this.cancelTransfer();this.paint();
  if(wasEnabled)this.client.log('screen capture disabled',false);
  this.changed();
 }
 arm(){
  clearInterval(this.timer);this.timer=null;
  if(this.suspended||!this.view||(!this.job&&!this.progressUntil&&(!this.enabled||this.fullscreen.active)))return;
  const timer=setInterval(()=>{if(this.timer===timer)this.tick();},40);this.timer=timer;
 }
 tick(){
  if(!this.connected()||this.client.plugins?.canRun('ScreenCapture')===false||this.client.authorize?.('ScreenCapture',{silent:true,preflight:true})===false){this.stop();return;}
  if(this.suspended||this.client.wm.stage.inert||this.client.wm.stage.closest?.('[inert]'))return;
  const now=Date.now(),job=this.job;
  if(job){
   const elapsed=now-job.started;
   this.progress=Math.min(job.frame?99:90,Math.floor(elapsed/job.duration*100));
   if(job.frame&&elapsed>=job.duration){this.publish(job);return;}
  }else{
   if(this.progressUntil&&now>=this.progressUntil){this.progress=0;this.progressUntil=0;}
   if(this.enabled&&!this.fullscreen.active&&now>=this.deadline)this.capture('preview',null,false);
   if(!this.job&&!this.progressUntil&&(!this.enabled||this.fullscreen.active)){clearInterval(this.timer);this.timer=null;}
  }
  this.paint();
 }
 async capture(mode='preview',request=null,interactive=true){
  if(!this.connected())return this.client.connect();
  if(!this.view||this.suspended||this.client.wm.stage.inert)return;
  if(interactive&&(this.enabled||this.job)&&this.client.plugins?.canRun(mode==='full'?'FullScreenCapture':'ScreenCapture')===false)this.stop();
  const command=mode==='full'?`FullScreenCapture ${request?.quality??this.fullQuality}`:`ScreenCapture ${CAPTURE_WIDTH} ${CAPTURE_HEIGHT} ${request?.quality??this.previewQuality}`;
  if(interactive){
   const view=this.view,generation=this.generation;
   if(this.client.plugins?.require(command,()=>{if(view===this.view&&generation===this.generation)this.capture(mode,request);},{owner:this.window})===false)return;
  }else if(this.client.plugins?.canRun(command)===false){this.stop();return;}
  // Freeze the desktop at the time of the request, before image loading or the
  // visible transfer. Later clicks cannot change this capture, including a
  // queued full capture waiting behind the current preview.
  if(this.client.authorize?.(command)===false){if(mode==='preview')this.stop();return;}
  request??={desktop:this.desktop.snapshot(),quality:mode==='full'?this.fullQuality:this.previewQuality,capturedAt:Date.now()};
  if(this.job){if(mode==='full')this.pendingFull=request;return;}
  if(this.client.wireCommand(command)===false)return;
  const job={...request,mode,generation:++this.generation,view:this.view,started:Date.now(),duration:mode==='full'?1000:this.interval===0?160:700};
  this.job=job;this.progress=0;this.progressUntil=0;
  if(mode==='preview')this.deadline=job.started+this.period();
  this.paint();this.arm();
  try{
   const source=document.createElement('canvas');source.width=CAPTURE_WIDTH;source.height=CAPTURE_HEIGHT;
   await new CaptureDesktop(job.desktop).draw(source);
   if(this.job!==job)return;
   const frame=await makeCaptureFrame(source,job.quality);
   if(this.job===job)job.frame=frame;
  }catch(error){
   if(this.job!==job)return;
   this.job=null;this.pendingFull=null;this.progress=0;this.arm();this.paint();
   this.client.help('screen capture','Unable to render the simulated desktop. Please try again.');
  }
 }
 publish(job){
  if(this.job!==job||job.view!==this.view)return;
  if(this.client.plugins?.canRun(job.mode==='full'?'FullScreenCapture':'ScreenCapture')===false){this.stop();return;}
  const frame=job.frame;
  if(job.mode==='full'){
   this.fullscreen.show(frame.image,{width:CAPTURE_WIDTH,height:CAPTURE_HEIGHT,capturedAt:job.capturedAt});
  }else{
   const context=this.view.canvas.getContext('2d');context.imageSmoothingEnabled=false;
   context.clearRect(0,0,CAPTURE_WIDTH,CAPTURE_HEIGHT);context.drawImage(frame.image,0,0,CAPTURE_WIDTH,CAPTURE_HEIGHT);
   this.hasFrame=true;
  }
  this.job=null;this.progress=100;this.progressUntil=Date.now()+120;
  this.client.wireReply(`${job.mode==='full'?'DFC Full capture':'CSC Preview'}: ${CAPTURE_WIDTH}x${CAPTURE_HEIGHT}, quality=${job.quality}, ${frame.width}x${frame.height} sample, ${frame.bytes} bytes (generated desktop)`);
  const status=job.mode==='full'?'full screen capture received':'screen capture received';
  if(this.client.logs?.at(-1)!==status)this.client.log(status,false);
  this.changed();this.paint();
  if(this.pendingFull){const request=this.pendingFull;this.pendingFull=null;this.capture('full',request,false);}
  else this.arm();
 }
 acceptsInput(){return this.mouseClicks&&this.hasFrame&&this.connected()&&!this.suspended&&!this.fullscreen.active&&!this.client.wm.stage.inert;}
 click(event,canvas){
  if(!this.acceptsInput()||event.button!==0)return;
  const point=capturePoint(event.clientX,event.clientY,canvas.getBoundingClientRect(),CAPTURE_WIDTH,CAPTURE_HEIGHT);
  if(!point)return;
  const command=`MouseClick ${point.x} ${point.y} ${CAPTURE_WIDTH} ${CAPTURE_HEIGHT} 1`,view=this.view,generation=this.generation;
  if(this.client.plugins?.require(command,()=>{if(view===this.view&&generation===this.generation)this.click(event,canvas);},{owner:this.window})===false)return;
  if(this.client.wireCommand(command)===false)return;
  const changed=this.desktop.interact(point.x,point.y,{doubleClick:event.detail>=2});
  this.client.wireReply(`MouseClick: ${point.x},${point.y}${changed?'; desktop updated':''}`);
  if(changed)this.changed();
  // Never publish here: input changes the remote model; the next scheduled
  // snapshot (or live frame at interval 0) makes that change visible.
 }
 key(event){
  if(!this.acceptsInput())return;
  const command='TypeKeys '+event.key,view=this.view,generation=this.generation;
  if(this.client.plugins?.require(command,()=>{if(view===this.view&&generation===this.generation)this.key(event);},{owner:this.window})===false)return;
  if(this.client.wireCommand(command)===false)return;
  if(this.desktop.key?.(event.key,{ctrlKey:event.ctrlKey,metaKey:event.metaKey,altKey:event.altKey,shiftKey:event.shiftKey})){
   event.preventDefault();event.stopPropagation();this.changed();
  }
 }
 paint(){
  if(!this.view)return;
  const remaining=this.enabled?Math.max(0,Math.ceil((this.suspended?this.remainingMs:this.deadline-Date.now())/1000)):null;
  this.view.update({...this,remaining});
  const title='screen capture ('+(this.enabled?'enabled':'disabled')+')';
  if(this.window.title!==title)this.client.wm.setTitle(this.window.id,title);
 }
 suspend(){
  if(this.suspended)return;
  this.remainingMs=this.enabled?Math.max(0,this.deadline-Date.now()):this.period();
  this.suspended=true;this.cancelTransfer();this.paint();
 }
 resume(){
  this.suspended=false;this.deadline=Date.now()+this.remainingMs;
  if(this.enabled&&!this.connected()){this.stop();return;}
  if(this.enabled&&!this.hasFrame)this.capture('preview',null,false);this.arm();this.paint();
 }
 snapshot(){
  return {enabled:this.enabled,settings:this.settings,interval:this.interval,fullQuality:this.fullQuality,previewQuality:this.previewQuality,
   mouseClicks:this.mouseClicks,remainingMs:this.enabled&&!this.suspended?Math.max(0,this.deadline-Date.now()):this.remainingMs,desktop:this.desktop.snapshot()};
 }
 restore(saved){
  if(!saved||typeof saved!=='object')return;
  this.enabled=saved.enabled===true;this.settings=saved.settings===true;this.mouseClicks=saved.mouseClicks===true;
  this.interval=bounded(saved.interval,0,60,60);this.fullQuality=bounded(saved.fullQuality,1,100,45);this.previewQuality=bounded(saved.previewQuality,1,100,8);
  this.remainingMs=bounded(saved.remainingMs,0,this.period(),this.period());this.suspended=true;
  this.desktop=new CaptureDesktop(saved.desktop);
 }
 dispose(){this.stop();this.fullscreen.dispose();this.view?.dispose();this.view=null;this.window=null;}
}
