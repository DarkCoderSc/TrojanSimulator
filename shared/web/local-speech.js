import {desktopAudio} from './desktop-audio.js';

// Only installed, on-device voices: typed text is never sent to a speech service.
// https://webaudio.github.io/web-speech-api/#dom-speechsynthesisvoice-localservice
export function localVoice(voices){
 const local=voices.filter(v=>v.localService===true);
 return local.find(v=>v.default&&/^en(?:-|$)/i.test(v.lang))||local.find(v=>/^en(?:-|$)/i.test(v.lang))||local.find(v=>v.default)||local[0];
}
export class LocalSpeech {
 constructor(synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance){Object.assign(this,{synth,Utterance,sequence:0});}
 stop(){
  this.sequence++;this.clearWait?.();this.clearWait=null;
  this.unsubscribeMixer?.();this.unsubscribeMixer=null;
  const current=this.current;this.current=null;
  if(current){current.onstart=current.onend=current.onerror=null;this.synth.cancel();}
  if(this.mixerPaused){this.synth.resume?.();this.mixerPaused=false;}
 }
 say(value,{onStart=()=>{},onEnd=()=>{},onError=()=>{}}={}){
  this.stop();const sequence=this.sequence;
  const content=typeof value==='string'?value.slice(0,16384):'';
  if(!content.trim()){onError('empty');return;}
  if(!this.synth||!this.Utterance){onError('unavailable');return;}
  const chunks=content.match(/[\s\S]{1,180}(?:\s|$)|[\s\S]{1,180}/g)||[];
  let started=false;
  const cleanupMixer=()=>{this.unsubscribeMixer?.();this.unsubscribeMixer=null;if(this.mixerPaused){this.synth.resume?.();this.mixerPaused=false;}};
  const syncMixer=()=>{
   const level=desktopAudio.level();if(this.current)this.current.volume=level;
   // SpeechSynthesis cannot be routed through Web Audio. Pausing its local
   // utterance also silences browsers that ignore a live volume-property edit.
   if(level===0&&!this.mixerPaused){this.synth.pause?.();this.mixerPaused=true;}
   else if(level>0&&this.mixerPaused){this.synth.resume?.();this.mixerPaused=false;}
  };
  this.unsubscribeMixer=desktopAudio.subscribe(syncMixer);
  const fail=reason=>{if(sequence!==this.sequence)return;this.sequence++;this.current=null;cleanupMixer();onError(reason);};
  const speak=voice=>{
   if(sequence!==this.sequence)return;
   if(!chunks.length){this.current=null;cleanupMixer();onEnd();return;}
   const utterance=new this.Utterance(chunks.shift());this.current=utterance;
   utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=1;utterance.pitch=1;utterance.volume=desktopAudio.level();
   utterance.onstart=()=>{if(sequence===this.sequence&&!started){started=true;onStart();}};
   utterance.onend=()=>{if(sequence===this.sequence)speak(voice);};
   utterance.onerror=event=>fail(event.error||'unavailable');
   try{this.synth.speak(utterance);syncMixer();}catch{fail('unavailable');}
  };
  const voice=localVoice(this.synth.getVoices());
  if(voice){speak(voice);return;}
  // Some browsers enumerate voices asynchronously on their first use.
  const ready=()=>{const voice=localVoice(this.synth.getVoices());if(voice){this.clearWait();speak(voice);}};
  const timer=setTimeout(()=>{this.clearWait();fail('unavailable');},2000);
  this.clearWait=()=>{clearTimeout(timer);this.synth.removeEventListener('voiceschanged',ready);};
  this.synth.addEventListener('voiceschanged',ready);
 }
}
