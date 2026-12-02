import {desktopAudio} from './desktop-audio.js';

// Resume on the launch gesture, then play the locally decoded sound much later.
// No muted pre-play, external player, or network dependency at playback time.
export function createSystemSound(url,{resumable=false,maxVoices=1}={}) {
 let context,ready,source,output,mixer,finish,generation=0,pending,stateListener,waitingVoices;
 let status='idle',position=0,startedAt=0,duration=0;
 // Resumable tracks retain a single timeline. Short effects may opt into a
 // bounded set of voices sharing this instance's context and decoded buffer.
 const voiceLimit=resumable?1:Number.isInteger(maxVoices)?Math.max(1,Math.min(16,maxVoices)):1,voices=new Set();
 const voicePosition=voice=>voice.source?Math.min(voice.duration,voice.position+Math.max(0,context.currentTime-voice.startedAt)):voice.position;
 const snapshot=()=>{
  const voice=voiceLimit>1?[...voices].at(-1):null;
  return voice?{status:voice.status,position:voicePosition(voice),duration:voice.duration}:{status,position:source?Math.min(duration,position+Math.max(0,context.currentTime-startedAt)):position,duration};
 };
 const prepare=()=>{
  const AudioContext=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AudioContext)return;
  context??=new AudioContext();
  if(context.state!=='running')context.resume().catch(()=>{});
  ready??=fetch(url).then(response=>{
   if(!response.ok)throw new Error('System sound unavailable');
   return response.arrayBuffer();
  }).then(bytes=>context.decodeAudioData(bytes)).catch(()=>null);
 };
 const finishVoice=(voice,{stop=false,state}={})=>{
  if(voice.finished)return;voice.finished=true;
  voice.position=state==='ended'?voice.duration:voicePosition(voice);voices.delete(voice);
  if(voice.source){voice.source.onended=null;if(stop)try{voice.source.stop();}catch{}voice.source.disconnect();voice.source=null;}
  voice.mixer?.dispose();voice.mixer=null;voice.output?.disconnect();voice.output=null;
  if(!voices.size){status=state||'idle';position=voice.position;duration=voice.duration;}
  voice.resolve();if(state)voice.onState?.(state);
 };
 const stop=()=>{
  position=snapshot().position;
  ++generation;
  for(const voice of [...voices])finishVoice(voice,{stop:true});
  if(source){source.onended=null;source.stop();source.disconnect();source=null;}
  mixer?.dispose();mixer=null;output?.disconnect();output=null;
  context?.removeEventListener?.('statechange',stateListener);stateListener=null;pending=null;status='idle';
  finish?.();finish=null;
 };
 // Called synchronously by a real user gesture if autoplay was suspended.
 // Keep the pending offset; do not replace it with a fresh play from zero.
 const resume=()=>{
  if(!resumable||!context||!['blocked','loading'].includes(status))return;
  context.resume().then(()=>stateListener?.()).catch(()=>{});
 };
 const startVoices=()=>{
  // Do not retain one decode continuation per rapid play/cancel. One wake-up
  // examines only the bounded current set, including requests after a stop.
  if(waitingVoices&&waitingVoices.ready===ready)return;
  const waiting={ready};waitingVoices=waiting;
  Promise.resolve(ready).then(buffer=>{
   if(waitingVoices!==waiting)return;waitingVoices=null;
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
   pending=()=>{
    if(current!==generation)return;
    if(context.state!=='running'){update('blocked');return;}
    if(source){update('playing');return;}
    source=context.createBufferSource();source.buffer=buffer;
    output=context.createGain();mixer=desktopAudio.bindGain(output,{context});
    source.connect(output);output.connect(context.destination);startedAt=context.currentTime;
    source.onended=()=>{
     source.disconnect();source=null;mixer?.dispose();mixer=null;output?.disconnect();output=null;position=duration;pending=null;finish=null;
     context.removeEventListener?.('statechange',stateListener);stateListener=null;
     update('ended');resolve();
    };
    source.start(0,position);update('playing');
   };
   stateListener=()=>pending?.();
   if(resumable)context.addEventListener?.('statechange',stateListener);
   pending();
  });
 };
 return {prepare,play,stop,resume,snapshot};
}
