import {desktopAudio} from '../desktop-audio.js';

// A window owns its player. Closing/resetting the window releases the media,
// including when a pending play request settles after it has been closed.
export function createAboutMusic({AudioClass=globalThis.Audio,onState=()=>{}}={}){
 const audio=new AudioClass('/shared/about/assets/icecave.mp3');
 audio.loop=true;audio.preload='metadata';const mixer=desktopAudio.bindMedia(audio,{volume:.3});
 let disposed=false,wanted=false,started=false,recovering=false,generation=0;
 const pause=()=>{wanted=started=recovering=false;++generation;audio.pause();if(!disposed)onState('paused');};
 const play=async(retry=false)=>{
  if(disposed)return;wanted=true;const request=++generation;
  recovering=retry;
  try{await audio.play();if(disposed||!wanted){audio.pause();return;}if(request===generation){started=true;onState('playing');}}
  catch{if(!disposed&&request===generation){if(!retry)wanted=started=false;onState('paused');}}
  finally{if(request===generation)recovering=false;}
 };
 const recover=()=>{if(started&&wanted&&audio.paused&&!recovering)void play(true);};
 return {audio,play,pause,recover,toggle:()=>wanted&&started&&!audio.paused?pause():play(),dispose:()=>{
  if(disposed)return;disposed=true;pause();mixer.dispose();audio.removeAttribute('src');audio.load();
 }};
}
