import {desktopAudio} from './desktop-audio.js';

// All XP samples play through the same device. Creating a context for each
// dialog, startup sound and language can exhaust Safari's audio resources.
let sharedContext,sharedConstructor;
function getSoundContext(){
 const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!Context)return null;
 if(sharedConstructor!==Context||sharedContext.state==='closed'){
  sharedContext=new Context();sharedConstructor=Context;
 }
 return sharedContext;
}

async function loadSound(url,context){
 const abort=new AbortController();
 let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(new Error('Sound preparation timed out'));},30000);});
 try{
  const decode=async()=>{
   const response=await fetch(url,{signal:abort.signal});
   if(!response.ok)throw new Error('System sound unavailable');
   return context.decodeAudioData(await response.arrayBuffer());
  };
  return await Promise.race([decode(),deadline]);
 }finally{clearTimeout(timer);}
}

// Resume on the launch gesture, then play the locally decoded sound much later.
// No muted pre-play, external player, or network dependency at playback time.
export function createSystemSound(url,{resumable=false,maxVoices=1}={}) {
 let context,ready,source,output,mixer,finish,generation=0,pending,stateListener,waitingVoices,clockTimer;
 let status='idle',position=0,startedAt=0,duration=0;
 // Resumable tracks retain a single timeline. Short effects may opt into a
 // bounded set of voices sharing the same decoded buffer.
 const voiceLimit=resumable?1:Number.isInteger(maxVoices)?Math.max(1,Math.min(16,maxVoices)):1,voices=new Set();
 const voicePosition=voice=>voice.source?Math.min(voice.duration,voice.position+Math.max(0,context.currentTime-voice.startedAt)):voice.position;
 const snapshot=()=>{
  const voice=voiceLimit>1?[...voices].at(-1):null;
  return voice?{status:voice.status,position:voicePosition(voice),duration:voice.duration}:{status,position:source?Math.min(duration,position+Math.max(0,context.currentTime-startedAt)):position,duration};
 };
 const disconnectSource=()=>{
  clearTimeout(clockTimer);clockTimer=null;
  if(source){source.onended=null;try{source.stop();}catch{}source.disconnect();source=null;}
  mixer?.dispose();mixer=null;output?.disconnect();output=null;
 };
 const prepare=()=>{
  try{
   const next=getSoundContext();if(!next)return;
   if(context!==next){
    if(context&&!resumable)stateListener?.();
    if(source){position=snapshot().position;disconnectSource();}
    context?.removeEventListener?.('statechange',stateListener);
    context=next;if(stateListener)context.addEventListener?.('statechange',stateListener);
   }
   if(context.state!=='running')context.resume().then(()=>{if(context===next)pending?.();}).catch(()=>{});
   // A transient fetch/decode failure must not poison this sound for the life of the tab.
   ready??=loadSound(url,context).catch(()=>{ready=null;return null;});
  }catch{/* The simulator can advance silently if the audio device is unavailable. */}
 };
 const finishVoice=(voice,{stop=false,state}={})=>{
  if(voice.finished)return;voice.finished=true;
  voice.position=state==='ended'?voice.duration:voicePosition(voice);voices.delete(voice);
  if(voice.source){voice.source.onended=null;if(stop)try{voice.source.stop();}catch{}voice.source.disconnect();voice.source=null;}
  voice.mixer?.dispose();voice.mixer=null;voice.output?.disconnect();voice.output=null;
  if(!voices.size){
   status=state||'idle';position=voice.position;duration=voice.duration;
   context?.removeEventListener?.('statechange',stateListener);stateListener=null;
  }
  voice.resolve();if(state)voice.onState?.(state);
 };
 const stop=()=>{
  position=snapshot().position;
  ++generation;
  for(const voice of [...voices])finishVoice(voice,{stop:true});
  disconnectSource();
  context?.removeEventListener?.('statechange',stateListener);stateListener=null;pending=null;status='idle';
  finish?.();finish=null;
 };
 // On WebKit an interrupted output may still report "running" while its
 // rendering clock is frozen. Probe once at start/foreground, never by polling.
 const checkClock=()=>{
  if(clockTimer||!pending||!context||!['running','interrupted'].includes(context.state)||typeof context.suspend!=='function'||globalThis.document?.hidden)return;
  const device=context,operation=pending,time=device.currentTime;
  clockTimer=setTimeout(()=>{
   clockTimer=null;
   if(pending!==operation||context!==device||globalThis.document?.hidden)return;
   if(device.state!=='interrupted'&&(device.state!=='running'||device.currentTime!==time))return;
   void device.suspend().then(()=>{
    // Suspending and resuming the device preserves the source and its offset.
    // Another sound on the same stalled device may have replaced this one.
    if(device===sharedContext&&!globalThis.document?.hidden&&device.state!=='closed')return device.resume();
   }).catch(()=>{});
  },1000);
 };
 // Called synchronously by a real user gesture if autoplay was suspended.
 // Keep the pending offset; do not replace it with a fresh play from zero.
 const resume=reason=>{
  if(!resumable||!['blocked','loading','playing'].includes(status))return;
  if(context?.state!=='running')prepare();
  // WebKit can deliver the visibility/gesture event before its statechange.
  pending?.();
  if(reason==='foreground'||context?.state==='interrupted')checkClock();
 };
 const startVoices=()=>{
  // Do not retain one decode continuation per rapid play/cancel. One wake-up
  // examines only the bounded current set, including requests after a stop.
  if(waitingVoices&&waitingVoices.ready===ready)return;
  const waiting={ready};waitingVoices=waiting;
  Promise.resolve(ready).then(buffer=>{
   if(waitingVoices!==waiting)return;waitingVoices=null;
   if(voices.size&&buffer&&context?.state==='running'&&!stateListener){
    stateListener=()=>{
     if(context.state!=='running')for(const voice of [...voices])finishVoice(voice,{stop:true,state:'unavailable'});
    };
    context.addEventListener?.('statechange',stateListener);
   }
   for(const voice of [...voices]){
    if(voice.finished||voice.generation!==generation||voice.status!=='loading')continue;
    try{
     if(!buffer||context?.state!=='running'){finishVoice(voice,{state:'unavailable'});continue;}
     voice.duration=buffer.duration;voice.position=Math.min(voice.duration,voice.position);
     if(voice.position>=voice.duration){finishVoice(voice,{state:'ended'});continue;}
     voice.source=context.createBufferSource();voice.source.buffer=buffer;
     voice.output=context.createGain();voice.mixer=desktopAudio.bindGain(voice.output,{context});
     voice.source.connect(voice.output);voice.output.connect(context.destination);voice.startedAt=context.currentTime;
     voice.source.onended=()=>finishVoice(voice,{state:'ended'});
     voice.source.start(0,voice.position);voice.status='playing';voice.onState?.('playing');
    }catch{finishVoice(voice,{stop:true,state:'unavailable'});}
   }
  });
 };
 const playVoice=(onState,offset)=>{
  while(voices.size>=voiceLimit)finishVoice(voices.values().next().value,{stop:true});
  let resolve;const done=new Promise(finish=>{resolve=finish;});
  voices.add({onState,resolve,generation,status:'loading',position:Number.isFinite(offset)?Math.max(0,offset):0,duration:0,startedAt:0});
  startVoices();
  return done;
 };
 const play=async (onState,offset=0)=>{
  if(voiceLimit>1)return playVoice(onState,offset);
  stop();const current=generation;position=Number.isFinite(offset)?Math.max(0,offset):0;duration=0;status='loading';
  if(resumable)onState?.('loading');
  const buffer=await ready;
  if(current!==generation)return;
  if(!buffer){status='unavailable';onState?.(status);return;}
  duration=buffer.duration;position=Math.min(duration,position);
  if(position>=duration){status='ended';onState?.(status);return;}
  if(!resumable&&context?.state!=='running'){status='unavailable';onState?.(status);return;}
  return new Promise(resolve=>{
   const update=value=>{if(status!==value){status=value;onState?.(value);}};
   finish=resolve;
   const complete=value=>{
    if(current!==generation||!pending)return;
    if(source)position=value==='ended'?duration:snapshot().position;
    disconnectSource();pending=null;finish=null;
    context.removeEventListener?.('statechange',stateListener);stateListener=null;
    update(value);resolve();
   };
   pending=()=>{
    if(current!==generation)return;
    if(context.state!=='running'){
     if(!resumable){complete('unavailable');return;}
     if(context.state==='closed'&&source){position=snapshot().position;disconnectSource();}
     update('blocked');
     return;
    }
    if(source){update('playing');return;}
    try{
     const node=context.createBufferSource();source=node;source.buffer=buffer;
     output=context.createGain();mixer=desktopAudio.bindGain(output,{context});
     source.connect(output);output.connect(context.destination);startedAt=context.currentTime;
     source.onended=()=>{
      if(source!==node)return;
      if(context.state==='closed'&&resumable)pending();else complete('ended');
     };
     source.start(0,position);update('playing');if(resumable)checkClock();
    }catch{complete('unavailable');}
   };
   stateListener=()=>pending?.();
   context.addEventListener?.('statechange',stateListener);
   pending();
  });
 };
 return {prepare,play,stop,resume,snapshot};
}
