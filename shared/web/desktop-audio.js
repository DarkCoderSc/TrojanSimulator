import {AudioOutputRecorder} from './audio-output-recorder.js';
import {MicrophoneRecording} from './microphone-recording.js';

const defaults=()=>({master:1,wave:255,synth:255,cd:255,muted:false});
const bounded=(value,min,max,fallback)=>typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;

const routeChanges=new WeakMap();
export const isRefreshingAudioRoute=context=>routeChanges.has(context);
// Visibility and device events carry no browser user activation. Reopen the
// already authorized output without replacing the graph or its playheads.
export function refreshAudioRoute(context,shouldResume){
 if(context?.state!=='running'||!context.suspend||routeChanges.has(context))return;
 const attempt={};routeChanges.set(context,attempt);
 const finish=()=>{
  if(routeChanges.get(context)!==attempt)return;
  clearTimeout(attempt.timer);routeChanges.delete(context);
  if(shouldResume()&&context.state!=='closed'){
   try{Promise.resolve(context.resume()).catch(()=>{});}catch{}
  }
 };
 // WebKit can leave the suspend promise pending across a device handoff.
 attempt.timer=setTimeout(finish,1500);
 try{Promise.resolve(context.suspend()).then(finish,finish);}catch{finish();}
}

// Per-document simulated mixer. It changes only audio created by this website;
// it never reads or changes the host OS mixer or microphone input level.
export function createDesktopAudio(environment={}){
 let state=defaults();const listeners=new Set();
 const outputs=new Map(),media=new Set(),mediaNodes=new WeakMap();let recording=null,mediaContext=null;
 let pendingResume=null;
 const routedPlayback=()=>[...media].some(entry=>entry.routed&&entry.audio.paused===false);
 const resumeMedia=(gesture=false)=>{
  if(!['suspended','interrupted'].includes(mediaContext?.state))return;
  const now=Date.now();
  if(pendingResume&&(!gesture||pendingResume.gesture)&&now-pendingResume.time<2000)return;
  const attempt={gesture,time:now};pendingResume=attempt;
  try{Promise.resolve(mediaContext.resume()).catch(()=>{}).finally(()=>{if(pendingResume===attempt)pendingResume=null;});}
  catch{pendingResume=null;}
 };
 const register=(node,context)=>{
  if(!node||!context)return ()=>{};
  let output=outputs.get(node);
  if(output)output.references++;else{output={node,context,references:1};outputs.set(node,output);recording?.attach(output);}
  let released=false;return ()=>{if(released)return;released=true;if(--output.references)return;recording?.detach(output);outputs.delete(node);};
 };
 const routeMedia=entry=>{
  if(entry.routed||entry.disposed)return;
  const Context=environment.Context||globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Context)throw Error('Recording simulated audio is unavailable in this browser.');
  if(!mediaContext){
   mediaContext=new Context({latencyHint:'interactive'});
   mediaContext.addEventListener?.('statechange',()=>{
    if(!globalThis.document?.hidden&&!isRefreshingAudioRoute(mediaContext)&&routedPlayback())resumeMedia();
   });
  }
  resumeMedia();
  let nodes=mediaNodes.get(entry.audio);
  if(!nodes){
   const source=mediaContext.createMediaElementSource(entry.audio),gain=mediaContext.createGain();
   nodes={source,gain};mediaNodes.set(entry.audio,nodes);
  }
  entry.nodes=nodes;entry.routed=true;
  nodes.gain.gain.value=entry.volume;nodes.source.connect(nodes.gain);nodes.gain.connect(mediaContext.destination);
  // createMediaElementSource replaces the element's native speaker route.
  // Apply the mixer on its gain exactly once, in both playback and capture.
  entry.audio.volume=1;entry.audio.muted=false;
  entry.releaseOutput=register(nodes.gain,mediaContext);
  entry.onPlay=()=>{if(!entry.disposed)resumeMedia(true);};
  entry.audio.addEventListener?.('play',entry.onPlay);
 };
 const snapshot=()=>({...state});
 const publish=()=>{for(const listener of listeners)listener(snapshot());};
 const set=patch=>{
  if(!patch||typeof patch!=='object')return false;
  const next={...state};
  next.master=bounded(patch.master,0,1,next.master);
  for(const channel of ['wave','synth','cd'])next[channel]=Math.round(bounded(patch[channel],0,255,next[channel]));
  if(typeof patch.muted==='boolean')next.muted=patch.muted;
  if(Object.keys(next).every(key=>next[key]===state[key]))return false;
  state=next;publish();return true;
 };
 const subscribe=listener=>{listeners.add(listener);return ()=>listeners.delete(listener);};
 const level=(channel='wave')=>state.muted?0:state.master*(state[Object.hasOwn(state,channel)&&['wave','synth','cd'].includes(channel)?channel:'wave']/255);
 const bind=(apply,{volume=1,channel='wave'}={})=>{
  let local=bounded(volume,0,1,1),disposed=false;
  const update=()=>{if(!disposed)apply(local*level(channel));};
  const unsubscribe=subscribe(update);update();
  return {setVolume(value){local=bounded(value,0,1,local);update();},dispose(){disposed=true;unsubscribe();}};
 };
 const recoverAudio=reason=>{
  const reconnect=reason==='reconnect'||reason==='devicechange'||reason==='tabreturn';
  for(const entry of media){
   const {audio}=entry;
   if(audio.ended||audio.error)continue;
   if(audio.paused){
    if(!entry.wantsPlayback?.()||!(audio.currentTime>0))continue;
   }else if(!reconnect||entry.routed||!(audio.readyState>=2&&audio.currentTime>0))continue;
   // Keep the element and its playhead. Only its owner can authorize resuming
   // an externally paused player; a closed window releases the binding.
   const now=Date.now();
   const gesture=reason==='gesture'||reason==='reconnect';
   if(entry.retryAt!=null&&now-entry.retryAt<1500&&(!gesture||entry.retryGesture))continue;
   entry.retryAt=now;entry.retryGesture=gesture;
   if(!audio.paused)audio.pause();
   try{Promise.resolve(audio.play()).catch(()=>{});}catch{}
  }
  if(!mediaContext||!routedPlayback())return;
  if(isRefreshingAudioRoute(mediaContext))return;
  if(reconnect&&mediaContext.state==='running'){
   // A media element can be bound to only one MediaElementAudioSourceNode.
   // Reopen its existing speaker route; keep the recording tap attached.
   refreshAudioRoute(mediaContext,routedPlayback);
  }else resumeMedia(reason==='gesture'||reconnect);
 };
 return {snapshot,set,subscribe,level,recoverAudio,
  recordMicrophone(options={}){return new MicrophoneRecording({...environment,...options});},
  restore(value){state=defaults();if(!set(value))publish();},reset(){state=defaults();publish();},
  recordOutput(options={}){
   if(recording&&!recording.finished)throw Error('An output recording is already running.');
   const handle=new AudioOutputRecorder({...environment,...options,outputs:()=>outputs.values(),prepare:()=>{
    for(const entry of media)routeMedia(entry);
    return mediaContext?mediaContext.resume():undefined;
   },onRelease:handle=>{if(recording===handle)recording=null;}});
   recording=handle.finished?null:handle;return handle;
  },
  bindMedia(audio,{wantsPlayback,...options}={}){
   const entry={audio,wantsPlayback,volume:1,disposed:false,routed:false};media.add(entry);
   const binding=bind(value=>{
    entry.volume=value;
    if(entry.routed)entry.nodes.gain.gain.value=value;
    else{audio.volume=value;audio.muted=value===0;}
   },options);
   // A previously routed element cannot return to its native audio route.
   // Reuse its source when rebound, even after recording has completed.
   if(recording||mediaNodes.has(audio)){
    try{routeMedia(entry);}catch(error){recording?.fail(error);}
   }
   return {setVolume:binding.setVolume,dispose(){
    if(entry.disposed)return;entry.disposed=true;binding.dispose();media.delete(entry);entry.releaseOutput?.();
    if(entry.routed){audio.removeEventListener?.('play',entry.onPlay);try{entry.nodes.source.disconnect(entry.nodes.gain);}catch{}try{entry.nodes.gain.disconnect(mediaContext.destination);}catch{}}
   }};
  },
  bindGain(gain,{context=gain.context,...options}={}){const release=register(gain,context),binding=bind(value=>{
   const parameter=gain.gain;
   if(typeof parameter.setTargetAtTime==='function')parameter.setTargetAtTime(value,context?.currentTime||0,.015);
   else parameter.value=value;
  },options);return {setVolume:binding.setVolume,dispose(){binding.dispose();release();}};}
 };
}

export const desktopAudio=createDesktopAudio();

