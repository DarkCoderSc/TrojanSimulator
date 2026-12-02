import {desktopAudio,isRefreshingAudioRoute,refreshAudioRoute} from './desktop-audio.js';
import {activatePlaybackSession,isIOSAudioDevice} from './audio-session.js';

// All XP samples play through the same device. Creating a context for each
// dialog, startup sound and language can exhaust Safari's audio resources.
const START_DEADLINE_MS=1800,CLOCK_CHECK_MS=1000,CLOCK_INTERVAL_MS=4000;
const activeSounds=new Set(),rendering=new Set();
let sharedContext,sharedConstructor,wakeRequest,clockTimer,clockDue=0,cycling,cycled=false,replaced=false;
const syncActive=()=>{for(const sound of [...activeSounds])sound.sync();};
function clearClock(){
 clearTimeout(clockTimer);clockTimer=null;clockDue=0;
}
function releaseNode(node){
 rendering.delete(node);if(!rendering.size){clearClock();cycled=false;}
}
function getSoundContext(fresh=false){
 const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!Context)return null;
 if(fresh||sharedConstructor!==Context||sharedContext.state==='closed'){
  const previous=sharedContext,next=new Context();
  if(sharedConstructor!==Context)replaced=false;
  sharedContext=next;sharedConstructor=Context;wakeRequest=null;cycling=null;cycled=false;
  clearClock();
  for(const sound of [...activeSounds])sound.rebind(next);
  if(previous&&previous.state!=='closed')try{previous.close?.().catch(()=>{});}catch{}
 }
 return sharedContext;
}

function wakeContext(gesture){
 const context=sharedContext;
 if(!context||context.state==='closed'||context.state==='running')return;
 // WebKit can leave resume() pending until a trusted gesture. Issue at most
 // one passive and one gesture attempt while the same device is blocked.
 if(wakeRequest&&(!gesture||wakeRequest.gesture))return;
 const request={gesture,startedAt:Date.now()};wakeRequest=request;
 try{
  context.resume().then(()=>{if(context===sharedContext)syncActive();},()=>{}).finally(()=>{
   if(wakeRequest===request)wakeRequest=null;
  });
 }catch{wakeRequest=null;}
}

function checkClock(delay=CLOCK_CHECK_MS){
 const context=sharedContext;
 if(!rendering.size||!context?.suspend||globalThis.document?.hidden)return;
 const due=performance.now()+delay;if(clockTimer&&clockDue<=due)return;
 clearClock();clockDue=due;
 const clock=context.currentTime;
 clockTimer=setTimeout(()=>{
  clockTimer=null;
  if(context!==sharedContext||!rendering.size||globalThis.document?.hidden)return;
  if(context.state==='running'&&context.currentTime>clock){
   cycled=false;replaced=false;checkClock(CLOCK_INTERVAL_MS);return;
  }
  if(context.state==='closed'||(cycled&&!replaced)){
   replaced=true;
   try{getSoundContext(true);wakeContext(false);}catch{}
  }else if(!cycled&&context.state==='suspended'){
   cycled=true;wakeContext(false);
  }else if(!cycled&&(context.state==='running'||context.state==='interrupted')){
   cycled=true;cycling=context;
   void (async()=>{
    try{
     await context.suspend();
     if(context===sharedContext&&activeSounds.size&&!globalThis.document?.hidden)await context.resume();
    }catch{}finally{if(cycling===context){cycling=null;syncActive();}}
   })();
  }
  checkClock(cycled&&!replaced?CLOCK_CHECK_MS:CLOCK_INTERVAL_MS);
 },delay);
}

// On iOS a restored desktop may get its first tap before any sound is prepared.
// Open the device in that gesture so a later XP cue can use the same output.
export function recoverSystemAudio(reason){
 if(globalThis.document?.hidden)return;
 try{
  if(reason==='gesture'){
   activatePlaybackSession();
   if(!sharedContext&&isIOSAudioDevice())getSoundContext();
  }
  if(!sharedContext)return;
  if(reason==='reconnect'||sharedContext.state==='closed'){replaced=false;getSoundContext(true);}
  else if((reason==='devicechange'||reason==='tabreturn')&&sharedContext.state==='running'){
   const context=sharedContext;refreshAudioRoute(context,()=>sharedContext===context&&!globalThis.document?.hidden);
   checkClock();return;
  }
  else if(reason==='gesture'&&sharedContext.state!=='running'&&!replaced&&wakeRequest?.gesture&&Date.now()-wakeRequest.startedAt>START_DEADLINE_MS){
   // A previous trusted resume itself never settled. Give the next actual
   // interaction one fresh device rather than adding unbounded resume calls.
   replaced=true;getSoundContext(true);
  }
  wakeContext(reason==='gesture'||reason==='reconnect');
  if(reason!=='gesture')checkClock();
 }catch{/* An audio device may be temporarily unavailable while switching routes. */}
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
export function createSystemSound(url,{resumable=false,maxVoices=1,startupCue=false}={}) {
 let context,ready,source,output,mixer,finish,generation=0,pending,stateListener,waitingVoices,complete,deadlineTimer,onsetAt=0;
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
  if(source){releaseNode(source);source.onended=null;try{source.stop();}catch{}source.disconnect();source=null;}
  mixer?.dispose();mixer=null;output?.disconnect();output=null;
 };
 const duringStartup=()=>startupCue&&onsetAt>0&&performance.now()-onsetAt<START_DEADLINE_MS;
 const handle={
  sync:()=>stateListener?.(),
  rebind(next){
   if(context===next)return;
   for(const voice of [...voices])finishVoice(voice,{stop:true,state:'unavailable'});
   if(!resumable&&(!startupCue||(source&&!duringStartup())))complete?.('unavailable');
   if(source){position=snapshot().position;disconnectSource();}
   context?.removeEventListener?.('statechange',stateListener);
   context=next;
   if(stateListener){context.addEventListener?.('statechange',stateListener);stateListener();}
  }
 };
 const prepare=()=>{
  try{
   const next=getSoundContext();if(!next)return;
   handle.rebind(next);wakeContext(globalThis.navigator?.userActivation?.isActive===true);
   // A transient fetch/decode failure must not poison this sound for the life of the tab.
   ready??=loadSound(url,context).catch(()=>{ready=null;return null;});
  }catch{/* The simulator can advance silently if the audio device is unavailable. */}
 };
 const finishVoice=(voice,{stop=false,state}={})=>{
  if(voice.finished)return;voice.finished=true;
  if(state==='ended'&&voice.source&&context.currentTime>voice.startedAt)replaced=false;
  voice.position=state==='ended'?voice.duration:voicePosition(voice);voices.delete(voice);
  if(voice.source){releaseNode(voice.source);voice.source.onended=null;if(stop)try{voice.source.stop();}catch{}voice.source.disconnect();voice.source=null;}
  voice.mixer?.dispose();voice.mixer=null;voice.output?.disconnect();voice.output=null;
  if(!voices.size){
   status=state||'idle';position=voice.position;duration=voice.duration;
   context?.removeEventListener?.('statechange',stateListener);stateListener=null;
   activeSounds.delete(handle);
  }
  voice.resolve();if(state)voice.onState?.(state);
 };
 const stop=()=>{
  position=snapshot().position;
  ++generation;
  for(const voice of [...voices])finishVoice(voice,{stop:true});
  disconnectSource();
  clearTimeout(deadlineTimer);deadlineTimer=null;onsetAt=0;
  activeSounds.delete(handle);
  context?.removeEventListener?.('statechange',stateListener);stateListener=null;pending=null;complete=null;status='idle';
  finish?.();finish=null;
 };
 // Called synchronously by a real user gesture if autoplay was suspended.
 // Keep the pending offset; do not replace it with a fresh play from zero.
 const resume=reason=>{
  if(!resumable||!['blocked','loading','playing'].includes(status))return;
  if(context?.state==='closed')prepare();
  wakeContext(reason==='gesture');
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
     if(cycling!==context&&!isRefreshingAudioRoute(context)&&context.state!=='running')for(const voice of [...voices])finishVoice(voice,{stop:true,state:'unavailable'});
    };
    context.addEventListener?.('statechange',stateListener);
   }
   for(const voice of [...voices]){
    if(voice.finished||voice.generation!==generation||voice.status!=='loading')continue;
    try{
     if(!buffer||context?.state!=='running'||globalThis.document?.hidden||Date.now()-voice.requestedAt>=START_DEADLINE_MS){finishVoice(voice,{state:'unavailable'});continue;}
     voice.duration=buffer.duration;voice.position=Math.min(voice.duration,voice.position);
     if(voice.position>=voice.duration){finishVoice(voice,{state:'ended'});continue;}
     voice.source=context.createBufferSource();voice.source.buffer=buffer;
     voice.output=context.createGain();voice.mixer=desktopAudio.bindGain(voice.output,{context});
     voice.source.connect(voice.output);voice.output.connect(context.destination);voice.startedAt=context.currentTime;
     voice.source.onended=()=>finishVoice(voice,{state:'ended'});
     voice.source.start(0,voice.position);rendering.add(voice.source);checkClock(CLOCK_INTERVAL_MS);voice.status='playing';voice.onState?.('playing');
    }catch{finishVoice(voice,{stop:true,state:'unavailable'});}
   }
  });
 };
 const playVoice=(onState,offset)=>{
  while(voices.size>=voiceLimit)finishVoice(voices.values().next().value,{stop:true});
  let resolve;const done=new Promise(finish=>{resolve=finish;});
  voices.add({onState,resolve,generation,status:'loading',requestedAt:Date.now(),position:Number.isFinite(offset)?Math.max(0,offset):0,duration:0,startedAt:0});
  activeSounds.add(handle);
  startVoices();
  return done;
 };
 const play=(onState,offset=0)=>{
  if(context&&context!==sharedContext)handle.rebind(sharedContext);
  if(voiceLimit>1)return playVoice(onState,offset);
  stop();const current=generation;position=Number.isFinite(offset)?Math.max(0,offset):0;duration=0;status='loading';
  if(resumable)onState?.('loading');
  return new Promise(resolve=>{
   finish=resolve;activeSounds.add(handle);
   let expiresAt=0;
   const update=value=>{if(status!==value){status=value;onState?.(value);}};
   complete=value=>{
    if(current!==generation||!finish)return;
    if(value==='ended'&&source&&context.currentTime>startedAt)replaced=false;
    if(source)position=value==='ended'?duration:snapshot().position;
    clearTimeout(deadlineTimer);deadlineTimer=null;
    disconnectSource();pending=null;finish=null;complete=null;
    context?.removeEventListener?.('statechange',stateListener);stateListener=null;activeSounds.delete(handle);
    update(value);resolve();
   };
   const expire=()=>{
    if(deadlineTimer)return;
    expiresAt=Date.now()+START_DEADLINE_MS;
    const expireRequest=complete;deadlineTimer=setTimeout(()=>expireRequest('unavailable'),START_DEADLINE_MS);
   };
   // Decode and device wake race on the first click in Safari. A one-shot
   // gets a short lifetime starting with the request, including decode time.
   if(!resumable)expire();
   Promise.resolve(ready).then(buffer=>{
    if(current!==generation||!finish)return;
    if(!buffer){complete('unavailable');return;}
    duration=buffer.duration;position=Math.min(duration,position);
    if(position>=duration){complete('ended');return;}
    pending=()=>{
     if(current!==generation||cycling===context||isRefreshingAudioRoute(context))return;
     if(expiresAt&&Date.now()>=expiresAt){complete('unavailable');return;}
     if(context.state!=='running'){
      if(!resumable){
       if(context.state==='closed'||(source&&!duringStartup()))complete('unavailable');
       else{
        expire();
        // Keep the just-started chime attached during brief device handoff.
        // Its context clock preserves the fractional offset.
        if(source)wakeContext(false);
       }
       return;
      }
      if(context.state==='closed'&&source){position=snapshot().position;disconnectSource();}
      update('blocked');return;
     }
     clearTimeout(deadlineTimer);deadlineTimer=null;expiresAt=0;
     if(source){update('playing');return;}
     if(!resumable&&globalThis.document?.hidden){complete('unavailable');return;}
     try{
      const node=context.createBufferSource();source=node;source.buffer=buffer;
      output=context.createGain();mixer=desktopAudio.bindGain(output,{context});
      source.connect(output);output.connect(context.destination);startedAt=context.currentTime;
      source.onended=()=>{
       if(source!==node)return;
       if(context.state==='closed'&&resumable)pending();else complete('ended');
      };
      source.start(0,position);onsetAt=performance.now();rendering.add(node);checkClock();update('playing');
     }catch{complete('unavailable');}
    };
    stateListener=()=>pending?.();
    context.addEventListener?.('statechange',stateListener);
    pending();
   });
  });
 };
 return {prepare,play,stop,resume,snapshot};
}
