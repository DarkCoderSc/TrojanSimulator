import {OUTPUT_SAMPLE_RATE,OUTPUT_CHANNELS,encodeOutputWav,outputRecordingSeconds} from './audio-output-recorder.js';
import {acquireMicrophoneSession} from './audio-session.js';

function requestMicrophone(constraints){
 if(globalThis.isSecureContext===false)throw Error('Microphone access requires a secure browsing context.');
 const devices=globalThis.navigator?.mediaDevices;
 if(typeof devices?.getUserMedia!=='function')throw Error('Microphone input is unavailable.');
 return devices.getUserMedia(constraints);
}
const invoke=(callback,value)=>{try{callback?.(value);}catch{}};
const disconnect=node=>{try{node?.disconnect();}catch{}};

// Start this handle only from an explicit recording action. The requested
// microphone is never monitored through the speakers. Missing/denied input is
// represented by timed silence, including interrupted, partially elapsed takes.
export class MicrophoneRecording{
 constructor({seconds=10,onProgress=()=>{},onComplete=()=>{},onFallback=()=>{},getUserMedia=requestMicrophone,
  Context=globalThis.AudioContext||globalThis.webkitAudioContext,Node=globalThis.AudioWorkletNode,BlobClass=globalThis.Blob,
  now=()=>globalThis.performance?.now?.()??Date.now(),schedule=(callback,delay)=>setTimeout(callback,delay),unschedule=id=>clearTimeout(id)}={}){
  Object.assign(this,{onProgress,onComplete,onFallback,getUserMedia,Context,Node,BlobClass,now,schedule,unschedule});
  this.seconds=outputRecordingSeconds(seconds);this.maxFrames=this.seconds*OUTPUT_SAMPLE_RATE;
  this.state='requesting';this.mode='requesting';this.paused=false;this.finished=false;this.inputGeneration=0;this.elapsedBefore=0;this.startedAt=this.now();this.frames=0;this.chunks=[];
  this.done=new Promise(resolve=>{this.resolveDone=resolve;});
  this.ready=this.start();this.tick();
 }
 elapsed(){return Math.min(this.seconds,Math.max(0,this.elapsedBefore+(this.startedAt===null?0:(this.now()-this.startedAt)/1000)));}
 snapshot(){return {state:this.state,mode:this.mode,active:!this.finished,duration:this.finished?this.result?.duration||0:this.elapsed(),seconds:this.seconds,sampleRate:OUTPUT_SAMPLE_RATE,channels:OUTPUT_CHANNELS};}
 notify(){invoke(this.onProgress,this.snapshot());}
 tick(){
  if(this.finished||this.state==='stopping')return;
  this.notify();if(this.elapsed()>=this.seconds){void this.stop();return;}
  this.timer=this.schedule(()=>this.tick(),100);
 }
 async start(){
  const generation=++this.inputGeneration,live=()=>!this.finished&&generation===this.inputGeneration;
  try{
   if(!this.Context||!this.Node)throw Error('Microphone recording is unavailable in this browser.');
   this.releaseAudioSession=acquireMicrophoneSession();
   const context=this.context=new this.Context({sampleRate:OUTPUT_SAMPLE_RATE,latencyHint:'interactive'});
   if(!context.audioWorklet)throw Error('AudioWorklet is unavailable.');
   // Unlock audio and issue the permission request in the same explicit click.
   const resumed=Promise.resolve(context.resume()).then(()=>null,error=>error);
   const stream=await this.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   if(!stream?.getTracks)throw Error('Microphone input is unavailable.');
   if(!live()){for(const track of stream.getTracks())track.stop();return false;}
   this.stream=stream;for(const track of stream.getTracks())track.enabled=!this.paused;
   const resumeError=await resumed;if(!live())return false;if(resumeError)throw resumeError;
   await context.audioWorklet.addModule(new URL('./audio-output-worklet.js',import.meta.url));if(!live())return false;
   if(context.sampleRate!==OUTPUT_SAMPLE_RATE)throw Error('The requested microphone recording format is unavailable.');
   if(!this.paused&&context.state!=='running')throw Error('Microphone audio could not start.');
   // Permission/loading time counts as silence, without lengthening the take.
   this.frames=Math.min(this.maxFrames,Math.floor(this.elapsed()*OUTPUT_SAMPLE_RATE));
   if(this.frames)this.chunks.push(new Float32Array(this.frames*OUTPUT_CHANNELS));
   if(this.frames===this.maxFrames){this.finish();return false;}
   const node=this.node=new this.Node(context,'simulated-audio-output',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',processorOptions:{maxFrames:this.maxFrames-this.frames}});
   node.port.onmessage=event=>{
    if(!live())return;const data=event.data;
    if(data?.type==='chunk'&&data.samples instanceof Float32Array){
     const size=Math.min(data.samples.length-data.samples.length%2,(this.maxFrames-this.frames)*2);
     if(size>0){this.chunks.push(data.samples.slice(0,size));this.frames+=size/2;}
    }else if(data?.type==='complete')this.finish();
   };
   node.onprocessorerror=()=>this.fallback(Error('Microphone audio became unavailable.'));
   this.source=context.createMediaStreamSource(stream);this.source.connect(node);node.connect(context.destination);
   for(const track of stream.getTracks())track.onended=()=>{if(!this.finished)void this.stop();};
   this.mode='microphone';this.state=this.paused?'paused':'recording';
   if(this.paused)await context.suspend();if(this.finished)return false;
   this.notify();return true;
  }catch(error){if(live())this.fallback(error);return false;}
 }
 fallback(error){
  if(this.finished)return;
  if(this.state==='stopping'){this.finish();return;}
  this.inputGeneration++;
  this.releaseGraph();this.mode='silence';this.state=this.paused?'paused':'recording';
  invoke(this.onFallback,error);this.notify();
 }
 stop(){
  if(this.finished||this.state==='stopping')return this.done;
  this.stopDuration=this.elapsed();this.elapsedBefore=this.stopDuration;this.startedAt=null;
  this.state='stopping';this.unschedule(this.timer);this.timer=null;this.notify();
  this.stopTracks();
  if(!this.node){this.finish();return this.done;}
  try{
   this.node.port.postMessage({type:'stop'});
   if(this.context.state==='suspended')Promise.resolve(this.context.resume()).catch(()=>this.finish());
  }catch{this.finish();}
  if(!this.finished)this.stopTimer=this.schedule(()=>this.finish(),350);
  return this.done;
 }
 pause(){
  if(this.finished||this.paused||this.state==='stopping')return false;
  this.elapsedBefore=this.elapsed();this.startedAt=null;this.paused=true;this.state='paused';
  for(const track of this.stream?.getTracks()||[])track.enabled=false;
  if(this.context)Promise.resolve(this.context.suspend()).catch(error=>{if(!this.finished)this.fallback(error);});
  this.notify();return true;
 }
 resume(){
  if(this.finished||!this.paused||this.state==='stopping')return false;
  this.startedAt=this.now();this.paused=false;this.state=this.mode==='requesting'?'requesting':'recording';
  for(const track of this.stream?.getTracks()||[])track.enabled=true;
  if(this.context)Promise.resolve(this.context.resume()).catch(error=>{if(!this.finished)this.fallback(error);});
  this.notify();return true;
 }
 finish(){
  if(this.finished)return this.result;
  const duration=this.stopDuration??this.elapsed();
  this.frames=Math.min(this.maxFrames,Math.max(this.frames,Math.round(duration*OUTPUT_SAMPLE_RATE)));
  this.finished=true;this.state='complete';if(this.mode==='requesting')this.mode='silence';this.release();
  const buffer=encodeOutputWav(this.chunks,this.frames);this.chunks=[];
  this.result={blob:new this.BlobClass([buffer],{type:'audio/wav'}),bytes:buffer.byteLength,duration:this.frames/OUTPUT_SAMPLE_RATE,sampleRate:OUTPUT_SAMPLE_RATE,channels:OUTPUT_CHANNELS,bits:16,source:this.mode};
  this.notify();this.resolveDone(this.result);invoke(this.onComplete,this.result);return this.result;
 }
 cancel(){
  if(this.finished)return this.done;
  this.finished=true;this.state='cancelled';this.release();this.chunks=[];this.resolveDone(null);this.notify();return this.done;
 }
 stopTracks(){
  for(const track of this.stream?.getTracks()||[]){track.onended=null;track.stop();}this.stream=null;
  this.releaseAudioSession?.();this.releaseAudioSession=null;
 }
 releaseGraph(){
  this.stopTracks();if(this.node){this.node.port.onmessage=null;this.node.onprocessorerror=null;disconnect(this.node);this.node=null;}
  disconnect(this.source);this.source=null;const context=this.context;this.context=null;
  if(context&&context.state!=='closed')Promise.resolve(context.close()).catch(()=>{});
 }
 release(){this.unschedule(this.timer);this.unschedule(this.stopTimer);this.timer=this.stopTimer=null;this.releaseGraph();}
}
