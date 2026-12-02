export const MIC_SAMPLE_RATE=11025;
export const MIC_MAX_SECONDS=100;
export function microphoneSettings({seconds=10,quality='low'}={}){
 const input=Number(seconds),length=Math.max(1,Math.min(MIC_MAX_SECONDS,Number.isFinite(input)?Math.trunc(input):10));
 return {seconds:length,quality:quality==='high'?'high':'low',bits:quality==='high'?16:8,sampleRate:MIC_SAMPLE_RATE,maxSamples:length*MIC_SAMPLE_RATE};
}
export function microphoneWavSize(settings){const value=microphoneSettings(settings);return 44+value.maxSamples*value.bits/8;}
export function encodeMicrophoneWav(chunks,sampleCount,bits=16){
 const count=Math.max(0,Math.min(MIC_MAX_SECONDS*MIC_SAMPLE_RATE,Math.trunc(sampleCount)||0)),bytes=bits===8?1:2;
 const buffer=new ArrayBuffer(44+count*bytes),view=new DataView(buffer);
 const ascii=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
 ascii(0,'RIFF');view.setUint32(4,36+count*bytes,true);ascii(8,'WAVE');ascii(12,'fmt ');view.setUint32(16,16,true);
 view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,MIC_SAMPLE_RATE,true);view.setUint32(28,MIC_SAMPLE_RATE*bytes,true);
 view.setUint16(32,bytes,true);view.setUint16(34,bytes*8,true);ascii(36,'data');view.setUint32(40,count*bytes,true);
 let index=0;for(const chunk of chunks){for(const raw of chunk){if(index>=count)return buffer;const sample=Number.isFinite(raw)?Math.max(-1,Math.min(1,raw)):0;
  if(bytes===1)view.setUint8(44+index,Math.round((sample+1)*127.5));else view.setInt16(44+index*2,Math.round(sample*(sample<0?32768:32767)),true);index++;
 }}return buffer;
}

function requestBrowserMicrophone(constraints){
 if(globalThis.isSecureContext===false)throw Object.assign(Error('Microphone access requires a secure browsing context.'),{name:'InsecureContextError'});
 const devices=globalThis.navigator?.mediaDevices;
 if(typeof devices?.getUserMedia!=='function')throw Object.assign(Error('This browser does not expose microphone access.'),{name:'MediaDevicesUnavailableError'});
 return devices.getUserMedia(constraints);
}

// The only real input is explicitly permissioned browser microphone audio.
// Samples and the WAV remain in memory; no upload, file write, or persistence.
export class MicrophoneRecorder{
 constructor({getUserMedia=requestBrowserMicrophone,acquireMicrophoneSession,Context=globalThis.AudioContext||globalThis.webkitAudioContext,Node=globalThis.AudioWorkletNode,
  BlobClass=globalThis.Blob,onState=()=>{},onRecording=()=>{},onError=()=>{},schedule=(callback,delay)=>setTimeout(callback,delay),cancel=id=>clearTimeout(id)}={}){
  Object.assign(this,{getUserMedia,acquireMicrophoneSession,Context,Node,BlobClass,onState,onRecording,onError,schedule,cancel});
  this.generation=0;this.state='idle';this.chunks=[];this.samples=0;this.disposed=false;this.recording=null;
 }
 emit(state){this.state=state;if(!this.disposed)this.onState(state);}
 async start(options){
  if(this.disposed||['requesting','recording','stopping'].includes(this.state))return false;
  const generation=++this.generation;this.settings=microphoneSettings(options);this.chunks=[];this.samples=0;this.emit('requesting');
  const live=()=>!this.disposed&&generation===this.generation;
  try{
   if(!live())return false;
   if(!this.Context||!this.Node||typeof this.getUserMedia!=='function')throw Object.assign(Error('Microphone recording is unavailable in this browser.'),{name:'NotSupportedError'});
   // Unlock the empty audio context during the same click as the permission
   // request. Creating/resuming it after the user answers the prompt can leave
   // it suspended indefinitely in browsers that require transient activation.
   this.releaseAudioSession=this.acquireMicrophoneSession?.();
   const context=this.context=new this.Context({latencyHint:'interactive'});
   if(!context.audioWorklet)throw Object.assign(Error('AudioWorklet is unavailable in this browser.'),{name:'NotSupportedError'});
   const resumed=Promise.resolve(context.resume()).then(()=>null,error=>error);
   const stream=await this.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   if(!stream?.getTracks)throw Object.assign(Error('Microphone access requires HTTPS or localhost.'),{name:'NotSupportedError'});
   if(!live()){for(const track of stream.getTracks())track.stop();return false;}this.stream=stream;
   const resumeError=await resumed;if(!live())return false;if(resumeError)throw resumeError;
   await context.audioWorklet.addModule(new URL('./microphone-worklet.js',import.meta.url));if(!live())return false;
   const node=this.node=new this.Node(context,'sub7-local-microphone',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit',processorOptions:{sampleRate:MIC_SAMPLE_RATE,maxSamples:this.settings.maxSamples}});
   node.port.onmessage=event=>{
    if(!live())return;const data=event.data;
    if(data?.type==='chunk'&&data.samples instanceof Float32Array){
     const chunk=data.samples.subarray(0,Math.max(0,this.settings.maxSamples-this.samples));if(chunk.length){this.chunks.push(chunk);this.samples+=chunk.length;}
    }else if(data?.type==='complete')this.finish(generation);
   };
   node.onprocessorerror=()=>this.fail(Object.assign(Error('The microphone recorder stopped unexpectedly.'),{name:'NotReadableError'}),generation);
   this.source=context.createMediaStreamSource(stream);this.source.connect(node);node.connect(context.destination); // Worklet output is always silence.
   for(const track of stream.getTracks())track.onended=()=>{if(live()&&this.state==='recording')void this.stop();};
   this.emit('recording');
   this.timer=this.schedule(()=>{if(live())void this.stop();},this.settings.seconds*1000+250);return true;
  }catch(error){if(live())this.fail(error,generation);return false;}
 }
 stop({discard=false}={}){
  if(this.disposed)return Promise.resolve();
  if(this.state==='requesting'){++this.generation;this.release();this.emit(this.recording?'ready':'idle');return Promise.resolve();}
  if(!['recording','stopping'].includes(this.state))return Promise.resolve(this.recording);
  if(discard){++this.generation;this.release();this.chunks=[];this.samples=0;this.resolveStop?.();this.resolveStop=null;this.stopping=null;this.emit(this.recording?'ready':'idle');return Promise.resolve();}
  if(this.stopping)return this.stopping;
  this.emit('stopping');this.cancel(this.timer);this.timer=null;
  this.stopping=new Promise(resolve=>{this.resolveStop=resolve;});const result=this.stopping,generation=this.generation;
  this.stopTracks();
  this.node?.port.postMessage({type:'stop'});
  if(this.state==='stopping')this.stopTimer=this.schedule(()=>this.finish(generation),250);return result;
 }
 finish(generation){
  if(this.disposed||generation!==this.generation||!['recording','stopping'].includes(this.state))return;
  const settings=this.settings,samples=this.samples,chunks=this.chunks;this.release();this.chunks=[];this.samples=0;
  if(samples){const buffer=encodeMicrophoneWav(chunks,samples,settings.bits);this.recording={blob:new this.BlobClass([buffer],{type:'audio/wav'}),bytes:buffer.byteLength,duration:samples/MIC_SAMPLE_RATE,...settings};this.onRecording(this.recording);}
  this.emit(this.recording?'ready':'idle');this.resolveStop?.(this.recording);this.resolveStop=null;this.stopping=null;
 }
 fail(error,generation){if(generation!==this.generation)return;++this.generation;this.release();this.chunks=[];this.samples=0;this.resolveStop?.();this.resolveStop=null;this.stopping=null;this.emit(this.recording?'ready':'idle');this.onError(error);}
 stopTracks(){
  for(const track of this.stream?.getTracks()||[]){track.onended=null;track.stop();}this.stream=null;
  this.releaseAudioSession?.();this.releaseAudioSession=null;
 }
 release(){
  this.cancel(this.timer);this.cancel(this.stopTimer);this.timer=this.stopTimer=null;
  this.stopTracks();
  if(this.node){this.node.port.onmessage=null;this.node.onprocessorerror=null;this.node.disconnect();this.node=null;}
  this.source?.disconnect();this.source=null;const context=this.context;this.context=null;if(context&&context.state!=='closed')void context.close().catch(()=>{});
 }
 dispose(){if(this.disposed)return;this.disposed=true;++this.generation;this.release();this.chunks=[];this.samples=0;this.recording=null;this.resolveStop?.();this.resolveStop=null;this.stopping=null;}
}
