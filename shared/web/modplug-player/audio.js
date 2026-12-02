import {desktopAudio,isRefreshingAudioRoute,refreshAudioRoute} from '../desktop-audio.js';

const MAX_BYTES=2*1024*1024;
const OUTPUT_CHECK_MS=4000;
const TRACK_PATH=/^\/shared\/modplug-player\/tracks\/[a-f0-9]{64}\.(xm|mod)$/;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number(value)||0));
const cancelled=()=>new DOMException('Playback request was replaced.','AbortError');

// Callers may select only an ID from the supplied bundled catalogue. A supplied
// track object is used solely for its ID; its URL/size/hash are never trusted.
export function catalogueEntries(tracks,origin){
 const entries=new Map();
 for(const track of (Array.isArray(tracks)?tracks:[]).slice(0,5000)){
  if(typeof track?.id!=='string'||!/^[a-z0-9-]{1,80}$/.test(track.id))throw Error('Invalid music catalogue ID.');
  const url=new URL(track.url,origin);
  if(url.origin!==origin||!TRACK_PATH.test(url.pathname)||url.search||url.hash||url.username||url.password)throw Error('Only bundled music files can be played.');
  if(!Number.isSafeInteger(track.bytes)||track.bytes<32||track.bytes>MAX_BYTES||!/^[a-f0-9]{64}$/.test(track.sha256)||!url.pathname.includes('/'+track.sha256+'.'))throw Error('Invalid music catalogue entry.');
  if(entries.has(track.id))throw Error('Duplicate music catalogue ID.');
  entries.set(track.id,Object.freeze({...track,url:url.href}));
 }
 return entries;
}
export async function readTrack(response,expectedBytes,signal){
 if(!Number.isSafeInteger(expectedBytes)||expectedBytes<32||expectedBytes>MAX_BYTES)throw Error('Invalid music catalogue size.');
 if(!response.ok)throw Error('The bundled music file could not be loaded.');
 // A CDN can compress tracker modules. Content-Length describes the encoded
 // response, while fetch streams the decoded bytes that the catalogue hashes.
 const encoding=response.headers.get('content-encoding')?.toLowerCase();
 const declared=response.headers.get('content-length');
 if((!encoding||encoding==='identity')&&declared!==null&&Number(declared)!==expectedBytes)throw Error('Music file size does not match its catalogue.');
 const reader=response.body?.getReader();
 if(!reader)throw Error('This browser cannot stream the bundled music file.');
 const output=new Uint8Array(expectedBytes);let length=0;
 try{
  while(true){
   if(signal?.aborted)throw cancelled();
   const {done,value}=await reader.read();if(done)break;
   if(length+value.byteLength>expectedBytes)throw Error('Music file exceeds its catalogue size.');
   output.set(value,length);length+=value.byteLength;
  }
  if(length!==expectedBytes)throw Error('Music file is incomplete.');return output.buffer;
 }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
}

export function createPlayer(options={}){return new ModPlugAudio(options);}
export function createModPlugAudio(options={}){return createPlayer(options);}
export class ModPlugAudio {
 constructor({tracks=[],onstate,onState,onEnded,onError}={}){
  this.setCatalogue(tracks);this.notify=onstate||onState;this.onEnded=onEnded;this.onError=onError;
  this.current={status:'idle',trackId:null,position:0,duration:0,title:'',format:'',channels:0,order:0,pattern:0,row:0,bpm:0,error:null,volume:1,sampleRate:0,outputBits:32,renderCPU:0,activeChannels:0,infoText:'',audioStarted:false};
  this.pending=new Map();this.serial=0;this.generation=0;this.loaded=false;this.disposed=false;this.wantPlaying=false;
  this.buffers=new Map();this.prefetchJob=null;this.prefetchId=null;this.prepareSerial=0;this.preparing=null;this.preparedId=null;this.startTimer=null;
  this.spectrumBuffers={left:new Uint8Array(64),right:new Uint8Array(64)};
 }
 get state(){return {...this.current};}
 setCatalogue(tracks){this.catalogue=catalogueEntries(tracks,location.origin);}
 emit(update){
  if(this.disposed)return;const previous=this.current.status;Object.assign(this.current,update);const state=this.state;
  this.notify?.(state);if(state.status==='ended'&&previous!=='ended')this.onEnded?.(state);if(state.status==='error'&&previous!=='error')this.onError?.(state.error);
 }
 fail(error){if(error?.name==='AbortError'||this.disposed)return;this.wantPlaying=false;this.outputPrimed=false;this.clearOutputCheck();this.clearStart();this.node?.port.postMessage({type:'pause'});this.emit({status:'error',audioStarted:false,renderCPU:0,error:String(error?.message||error).slice(0,300)});}
 clearStart(){clearTimeout(this.startTimer);this.startTimer=null;this.current.audioStarted=false;}
 clearOutputCheck(){clearTimeout(this.outputCheck);this.outputCheck=null;this.restartOnGesture=false;}
 suspendOutput(){
  const context=this.context;
  if(context&&!this.outputPrimed&&context.state!=='closed')void context.suspend().catch(()=>{});
 }
 primeOutput(){
  if(this.disposed||globalThis.document?.hidden||globalThis.navigator?.userActivation?.isActive===false)return;
  // The worklet can load later. iOS needs resume() on its actual output
  // context during the transport gesture, before any catalogue/restore await.
  if(this.context?.state==='closed'){
   const bookmarked=this.loaded;
   this.replace();this.releaseAudio();this.wantPlaying=false;
   if(bookmarked)this.emit({status:'paused',audioStarted:false});
  }
  this.outputPrimed=!this.wantPlaying;
  this.outputContext();
  this.wakeOutput(true);
 }
 outputContext(){
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio||!globalThis.Worker||!globalThis.AudioWorkletNode)throw Error('This browser does not support local tracker playback.');
  return this.context??=new Audio({latencyHint:'interactive'});
 }
 wakeOutput(gesture=false){
  const context=this.context;
  if(!context||context.state==='running'||context.state==='closed')return;
  // An autoplay-blocked resume can remain pending indefinitely. A real user
  // activation gets its own attempt, even if a foreground attempt is pending.
  if(this.wakeRequest&&(!gesture||this.wakeRequest.gesture))return;
  const request={gesture};this.wakeRequest=request;
  context.resume().then(()=>{
   if(context===this.context&&!this.wantPlaying)this.suspendOutput();
  },()=>{}).finally(()=>{if(this.wakeRequest===request)this.wakeRequest=null;});
 }
 restartOutput(keepContext=false){
  const {trackId,position}=this.current;
  this.rebuildAttempts=Math.min(2,(this.rebuildAttempts||0)+1);
  this.releaseAudio(keepContext);
  // Reuse verified module bytes and seek before publishing any PCM.
  return this.loadTrack(trackId,true,position);
 }
 recoverAudio(reason){
  if(this.disposed||globalThis.document?.hidden)return;
  if(['foreground','devicechange','tabreturn'].includes(reason)){
   for(const [request,pending] of this.pending)this.armDecoderTimeout(request,pending);
  }
  const context=this.context;
  if(!context||!this.wantPlaying)return;
  const gesture=reason==='gesture';
  if(reason==='reconnect'||
     (context.state==='closed'&&!this.rebuildAttempts)||(gesture&&this.restartOnGesture&&this.rebuildAttempts<2)){
   void this.restartOutput().catch(()=>{});return;
  }
  if((reason==='devicechange'||reason==='tabreturn')&&this.loaded&&context.state==='running')
   refreshAudioRoute(context,()=>this.context===context&&this.wantPlaying&&!this.disposed);
  else this.wakeOutput(gesture);
  if(!gesture)this.monitorOutput(1200);
 }
 monitorOutput(delay=OUTPUT_CHECK_MS){
  const context=this.context;
  if(!context||!this.wantPlaying||!this.loaded||globalThis.document?.hidden)return;
  if(this.outputCheck!=null){
   if(this.checkDelay<=delay)return;
   clearTimeout(this.outputCheck);
  }
  this.checkDelay=delay;
  const position=this.current.position,clock=context.currentTime,output=context.getOutputTimestamp?.().contextTime;
  const generation=this.generation,deadline=performance.now()+delay;
  this.outputCheck=setTimeout(()=>{
   this.outputCheck=null;
   if(context!==this.context||generation!==this.generation||!this.wantPlaying||globalThis.document?.hidden)return;
   // A delayed timer after Mac sleep is not evidence that the audio graph failed.
   if(performance.now()-deadline>1000){this.monitorOutput(1200);return;}
   let keepContext=false;
   if(context.state!=='running'){
    this.wakeOutput();
    if(!this.renderedPCM||this.rebuildAttempts){this.restartOnGesture=true;return;}
   }else{
    const outputNow=context.getOutputTimestamp?.().contextTime;
    const outputStuck=output>0&&outputNow===output;
    if(context.currentTime>clock&&this.current.position!==position&&!outputStuck){
     this.rebuildAttempts=0;this.restartOnGesture=false;this.monitorOutput();return;
    }
    // Safari can keep its unlocked device clock running after the PCM queue
    // stalls. Replace the decoder and renderer on that same audio context.
    keepContext=context.currentTime>clock&&this.current.position===position;
   }
   // One automatic rebuild per stall, then at most one more with a genuine
   // activation. A persistent OS interruption must not churn workers/contexts.
   if(!this.rebuildAttempts)void this.restartOutput(keepContext).catch(()=>{});
   else this.restartOnGesture=true;
  },delay);
 }
 freshAnalysers(){
  this.analysers?.forEach(analyser=>{this.splitter.disconnect(analyser);analyser.disconnect();});
  this.analysers=[0,1].map(channel=>{const analyser=this.context.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.7;analyser.minDecibels=-90;analyser.maxDecibels=-15;this.splitter.connect(analyser,channel);return analyser;});
 }
 confirmAudioStart(renderTime,generation){
  if(!this.wantPlaying||!this.loaded||generation!==this.generation)return;
  this.renderedPCM=true;
  this.clearStart();this.freshAnalysers();
  const context=this.context,started=Number.isFinite(renderTime)?renderTime:context.currentTime;
  const confirm=()=>{
   if(context!==this.context||generation!==this.generation||!this.wantPlaying||!this.loaded)return;
   const stamp=context.getOutputTimestamp?.();
   const outputTime=stamp?.performanceTime>0?Math.min(context.currentTime,stamp.contextTime+Math.max(0,performance.now()-stamp.performanceTime)/1000):context.currentTime-(context.baseLatency||0)-(context.outputLatency||0);
   const wait=started-outputTime;
   if(wait>.001){this.startTimer=setTimeout(confirm,Math.max(4,Math.min(100,wait*1000)));return;}
   this.startTimer=null;this.emit({audioStarted:true});void this.prepareNext();
  };
  confirm();
 }
 async initialize(resume=false){
  if(this.disposed)throw Error('The music player is closed.');
  if(!this.initializing){
   const context=this.outputContext();
   context.onstatechange=()=>{
    if(context!==this.context||!this.wantPlaying||isRefreshingAudioRoute(context))return;
    if(context.state!=='running'){
     this.clearStart();this.outputInterrupted=true;
     this.recoverAudio('interruption');
    }else if(this.outputInterrupted){
     this.outputInterrupted=false;
     if(this.loaded){this.node.port.postMessage({type:'resume'});this.monitorOutput(1200);}
    }
   };
   this.initializing=(async()=>{
    if(!context.audioWorklet)throw Error('AudioWorklet requires a secure local or HTTPS page.');
    if(!this.workletReady)await context.audioWorklet.addModule(new URL('./audio-worklet.js',import.meta.url));
    if(this.disposed||this.context!==context)throw cancelled();
    this.workletReady=true;
    this.node=new AudioWorkletNode(context,'modplug-pcm',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});
    this.gain=context.createGain();this.mixer=desktopAudio.bindGain(this.gain,{context,volume:this.current.volume});this.node.connect(this.gain);this.gain.connect(context.destination);
    this.splitter=context.createChannelSplitter(2);this.gain.connect(this.splitter);
    this.freshAnalysers();
    this.frequencyData=[new Uint8Array(1024),new Uint8Array(1024)];this.waveformData=[new Float32Array(2048),new Float32Array(2048)];
    this.worker=new Worker(new URL('./audio-decoder-worker.js',import.meta.url),{type:'module',name:'ModPlug tracker decoder'});
    const worker=this.worker,node=this.node;
    this.worker.onmessage=({data})=>{if(this.worker===worker)this.workerMessage(data);};
    const outputFailure=message=>{
     if(this.worker!==worker||this.node!==node)return;
     if(this.loaded&&this.wantPlaying&&!this.rebuildAttempts){
      if(globalThis.document?.hidden)this.restartOnGesture=true;
      else void this.restartOutput(context.state==='running').catch(()=>{});
      return;
     }
     this.fail(Error(message));this.releaseAudio();
    };
    this.worker.onerror=event=>{event.preventDefault();outputFailure('The tracker decoder stopped unexpectedly.');};
    this.node.onprocessorerror=()=>outputFailure('The audio renderer stopped unexpectedly.');
    this.node.port.onmessage=({data})=>{
     if(this.node!==node)return;
     if(data.generation===this.generation&&data.type==='started'){this.confirmAudioStart(data.renderTime,data.generation);return;}
     if(data.generation!==this.generation||!this.loaded||!['progress','ended'].includes(data.type))return;
     const update={position:clamp(data.position,0,this.current.duration),order:data.order||0,pattern:data.pattern||0,row:data.row||0,bpm:data.bpm||0,activeChannels:clamp(data.activeChannels,0,4096),renderCPU:this.wantPlaying?clamp(data.renderCPU,0,100):0};
     if(data.type==='ended'){this.wantPlaying=false;this.clearOutputCheck();this.clearStart();update.status='ended';update.audioStarted=false;update.renderCPU=0;}
     this.emit(update);
    };
    const channel=new MessageChannel();this.node.port.postMessage({type:'attach',port:channel.port1},[channel.port1]);
    await this.request('init',{sampleRate:context.sampleRate,port:channel.port2},[channel.port2],false);
   })().catch(error=>{if(this.context===context){this.fail(error);this.releaseAudio();}throw error;});
  }
  // Prime the worker and queue independently of hardware permission. Safari
  // may leave resume() pending until the next trusted interaction.
  if(resume)this.wakeOutput();
  await this.initializing;
 }
 request(type,data={},transfer=[],tagged=true){
  const request=++this.serial,generation=tagged?this.generation:undefined;
  return new Promise((resolve,reject)=>{
   const pending={resolve,reject,generation,timer:null};
   this.pending.set(request,pending);this.armDecoderTimeout(request,pending);
   this.worker.postMessage({type,request,generation,...data},transfer);
  });
 }
 armDecoderTimeout(request,pending){
  clearTimeout(pending.timer);
  const deadline=performance.now()+15000;
  pending.timer=setTimeout(()=>{
   // The page and its worker can both be frozen. Allow the worker its normal
   // response interval after wake, even if this timer runs before pageshow.
   if(globalThis.document?.hidden){pending.timer=null;return;}
   if(performance.now()-deadline>1000){this.armDecoderTimeout(request,pending);return;}
   this.pending.delete(request);pending.reject(Error('The tracker decoder did not respond.'));
  },15000);
 }
 workerMessage(data){
  const pending=this.pending.get(data.request);
  if(pending){clearTimeout(pending.timer);this.pending.delete(data.request);data.type==='error'?pending.reject(Error(data.error)):pending.resolve(data);}
  else if(data.type==='error'&&data.generation===this.generation){this.fail(Error(data.error));this.releaseAudio();}
 }
 rejectRequests(all=true){for(const [id,pending]of this.pending){if(!all&&pending.generation===undefined)continue;clearTimeout(pending.timer);pending.reject(cancelled());this.pending.delete(id);}}
 replace(keepAudio=false){this.generation++;this.clearStart();this.clearOutputCheck();this.abort?.abort();this.rejectRequests(false);if(!keepAudio)this.node?.port.postMessage({type:'reset',generation:this.generation,position:0,playing:false});return this.generation;}
 track(value){const id=typeof value==='string'?value:value?.id;const track=this.catalogue.get(id);if(!track)throw Error('Select a song from the bundled collection.');return track;}
 async download(track,signal){
  const response=await fetch(track.url,{mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'force-cache',signal});
  const buffer=await readTrack(response,track.bytes,signal);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),n=>n.toString(16).padStart(2,'0')).join('');
  if(signal.aborted||this.disposed)throw cancelled();
  if(hash!==track.sha256)throw Error('Music file integrity check failed.');
  this.buffers.delete(track.id);this.buffers.set(track.id,buffer);
  // At most three verified raw modules (6 MiB), plus the worker's current and
  // single prepared decoder. Prepared PCM is bounded to four stereo blocks.
  while(this.buffers.size>3)this.buffers.delete(this.buffers.keys().next().value);
  return buffer;
 }
 prefetch(value){
  let track;try{if(value!=null&&!this.disposed)track=this.track(value);}catch{return Promise.resolve(false);}
  const id=track?.id||null;
  if(this.prefetchId!==id){
   this.prefetchJob?.controller.abort();this.prefetchJob=null;this.prefetchId=id;
   this.preparing=null;this.preparedId=null;const prepareToken=++this.prepareSerial;
   if(this.worker)void this.request('discardPrepared',{prepareToken},[],false).catch(()=>{});
  }
  if(!track)return Promise.resolve(false);
  if(this.prefetchJob?.id===id)return this.prefetchJob.promise.then(()=>true,()=>false);
  if(this.buffers.has(id)){void this.prepareNext();return Promise.resolve(true);}
  if(this.current.trackId===id&&this.current.status==='loading')return Promise.resolve(true);
  const job={id:track.id,controller:new AbortController()};this.prefetchJob=job;
  job.promise=this.download(track,job.controller.signal).then(buffer=>{void this.prepareNext();return buffer;}).finally(()=>{if(this.prefetchJob===job)this.prefetchJob=null;});
  return job.promise.then(()=>true,()=>false);
 }
 async prepareNext(){
  const id=this.prefetchId,buffer=this.buffers.get(id);
  // The current PCM queue must be playing before module parsing uses the worker.
  if(!id||!buffer||!this.worker||!this.loaded||!this.current.audioStarted||this.current.trackId===id||this.preparedId===id||this.disposed)return false;
  if(this.preparing?.id===id)return this.preparing.promise;
  const prepareToken=++this.prepareSerial,job={id,prepareToken};this.preparing=job;
  const copy=buffer.slice(0);
  job.promise=this.request('prepare',{trackId:id,buffer:copy,prepareToken},[copy],false).then(result=>{
   if(this.preparing!==job||this.prefetchId!==id||result.stale)return false;
   this.preparedId=id;return true;
  },()=>false).finally(()=>{if(this.preparing===job)this.preparing=null;});
  return job.promise;
 }
 bufferFor(track){
  const cached=this.buffers.get(track.id);
  if(cached){this.buffers.delete(track.id);this.buffers.set(track.id,cached);return Promise.resolve(cached);}
  if(this.prefetchJob?.id===track.id){const job=this.prefetchJob;this.prefetchJob=null;this.abort=job.controller;return job.promise;}
  return this.download(track,this.abort.signal);
 }
 async load(value){return this.loadTrack(value,false);}
 async loadTrack(value,autoplay,recoveryPosition=null){
  let token;
  try{
   const startPosition=recoveryPosition??0;
   if(recoveryPosition===null){this.rebuildAttempts=0;this.renderedPCM=false;}
   const track=this.track(value);token=this.replace(this.wantPlaying);this.loaded=false;this.wantPlaying=autoplay;this.abort=new AbortController();
   if(autoplay)this.outputPrimed=false;
   // Adopt an in-flight speculative request before notifying the UI; its next
   // prefetch choice must not cancel this now-foreground load.
   const verifiedData=this.bufferFor(track);
   // A loading/error view must never combine this track's title with credits or
   // playback counters left over from the previously decoded module.
   this.emit({status:'loading',trackId:track.id,title:track.title||track.name,format:track.format||'',channels:track.channels||0,position:startPosition,duration:0,error:null,
    infoText:'',artist:'',tracker:'',message:'',type:'',type_long:'',decoder:'',samples:0,instruments:0,orders:0,patterns:0,
    order:0,pattern:0,row:0,bpm:0,speed:0,renderCPU:0,activeChannels:0,audioStarted:false});
   const [,verified]=await Promise.all([this.initialize(autoplay),verifiedData]);
   if(token!==this.generation||this.disposed)throw cancelled();
   const buffer=verified.slice(0);
   const result=await this.request('load',{trackId:track.id,buffer},[buffer]);if(token!==this.generation||this.disposed)throw cancelled();
   let position=0;
   if(startPosition>0){
    const seek=await this.request('seek',{position:clamp(startPosition,0,result.metadata.duration)});
    if(token!==this.generation||this.disposed)throw cancelled();
    position=seek.position;
   }
   this.preparedId=null;
   this.loaded=true;const playing=this.wantPlaying;
   const initialChunks=startPosition>0?[]:result.initialChunks||[],transfer=initialChunks.flatMap(chunk=>[chunk.left.buffer,chunk.right.buffer]);
   // Commit a fully primed song in one render-thread message. The old stream
   // keeps playing until this point, including while an uncached file loads.
   this.node.port.postMessage({type:'reset',generation:token,position,playing,initialChunks,initialEnded:startPosition===0&&result.initialEnded===true},transfer);
   this.emit({...result.metadata,title:result.metadata.title||track.name,status:playing?'playing':autoplay?'paused':'ready',position,error:null,sampleRate:this.context.sampleRate,outputBits:32,renderCPU:0});
   if(playing)this.monitorOutput();else this.suspendOutput();return this.state;
  }catch(error){if(token===undefined||token===this.generation){this.abort?.abort();this.fail(error);this.releaseAudio();}throw error;}
 }
 async play(value){
  if(value!==undefined){const track=this.track(value);if(track.id!==this.current.trackId||!this.loaded)return this.loadTrack(track,true);}
  if(!this.loaded){if(this.current.trackId)return this.loadTrack(this.current.trackId,true);throw Error('Select a song first.');}
  if(this.current.status==='ended')await this.seek(0);
  return this.resume();
 }
 async resume(){
  if(!this.loaded){
   if(this.current.status==='paused'&&this.current.trackId)return this.loadTrack(this.current.trackId,true,this.current.position);
   return this.play(this.current.trackId);
  }
  this.wantPlaying=true;this.outputPrimed=false;
  if(this.context?.state==='closed')return this.restartOutput();
  const generation=this.generation;
  try{await this.initialize(true);if(this.disposed||generation!==this.generation||!this.wantPlaying)return this.state;this.clearStart();this.node.port.postMessage({type:'resume'});this.emit({status:'playing',audioStarted:false,error:null});this.monitorOutput();return this.state;}catch(error){if(generation===this.generation)this.fail(error);throw error;}
 }
 pause(){this.wantPlaying=false;this.outputPrimed=false;this.wakeRequest=null;this.clearOutputCheck();this.clearStart();this.node?.port.postMessage({type:'pause'});if(this.loaded)this.emit({status:'paused',audioStarted:false,renderCPU:0});this.suspendOutput();}
 stop(){
  this.wantPlaying=false;this.outputPrimed=false;this.replace();this.loaded=false;this.prefetch(null);
  if(this.worker)this.worker.postMessage({type:'stop',generation:this.generation});
  this.wakeRequest=null;this.suspendOutput();this.emit({status:'stopped',position:0,order:0,pattern:0,row:0,error:null,renderCPU:0,activeChannels:0});
 }
 async seek(seconds){
  if(!this.loaded)return this.state;const token=this.replace();this.emit({audioStarted:false,renderCPU:0});
  try{
   const result=await this.request('seek',{position:clamp(seconds,0,this.current.duration)});if(token!==this.generation)return this.state;
   this.node.port.postMessage({type:'reset',generation:token,position:result.position,playing:this.wantPlaying});
   this.emit({position:result.position,...result.tracker,renderCPU:this.wantPlaying?clamp(result.tracker?.renderCPU,0,100):0,status:this.wantPlaying?'playing':'paused'});if(this.wantPlaying)this.monitorOutput();return this.state;
  }catch(error){if(token===this.generation){this.fail(error);this.releaseAudio();}throw error;}
 }
 setVolume(value){const volume=clamp(value,0,1);this.mixer?.setVolume(volume);this.emit({volume});}
 getSpectrum(left=this.spectrumBuffers.left,right=this.spectrumBuffers.right){
  for(const [channel,target]of [[0,left],[1,right]]){
   target.fill(0);if(!this.analysers||this.current.status!=='playing'||!this.current.audioStarted)continue;
   const data=this.frequencyData[channel];this.analysers[channel].getByteFrequencyData(data);
   for(let i=0;i<target.length;i++){
    const start=Math.max(1,Math.floor(Math.pow(data.length,i/target.length))),end=Math.max(start+1,Math.ceil(Math.pow(data.length,(i+1)/target.length)));
    let value=0;for(let n=start;n<Math.min(end,data.length);n++)value=Math.max(value,data[n]);target[i]=value;
   }
  }
  return {left,right};
 }
 spectrum(){return this.getSpectrum();}
 getWaveform(left,right){
  for(const [channel,target]of [[0,left],[1,right]]){
   target.fill(0);if(!this.analysers||this.current.status!=='playing'||!this.current.audioStarted)continue;
   const data=this.waveformData[channel];this.analysers[channel].getFloatTimeDomainData(data);for(let i=0;i<target.length;i++)target[i]=data[Math.floor(i*data.length/target.length)];
  }return {left,right};
 }
 releaseAudio(keepContext=false){
  this.clearOutputCheck();this.wakeRequest=null;this.outputInterrupted=false;
  if(keepContext)this.node?.port.postMessage({type:'dispose'});
  this.clearStart();this.loaded=false;this.preparing=null;this.preparedId=null;this.rejectRequests();this.worker?.terminate();this.node?.disconnect();this.mixer?.dispose();this.mixer=null;this.gain?.disconnect();this.splitter?.disconnect();this.analysers?.forEach(a=>a.disconnect());
  const context=this.context;this.worker=this.node=this.gain=this.splitter=this.analysers=this.initializing=null;
  if(!keepContext){this.context=null;this.workletReady=false;if(context){context.onstatechange=null;if(context.state!=='closed')void context.close().catch(()=>{});}}
 }
 dispose(){
  if(this.disposed)return;this.stop();this.prefetch(null);this.buffers.clear();this.disposed=true;this.releaseAudio();
 }
}
