import {desktopAudio} from '../desktop-audio.js';

// A window owns its player. Closing/resetting the window releases the media,
// including when a pending play request settles after it has been closed.
export function createAboutMusic({AudioClass=globalThis.Audio,onState=()=>{}}={}){
 const audio=new AudioClass('/shared/about/assets/icecave.mp3');
 audio.loop=true;audio.preload='metadata';const mixer=desktopAudio.bindMedia(audio,{volume:.3});
 let disposed=false,wanted=false,generation=0;
 const pause=()=>{wanted=false;++generation;audio.pause();if(!disposed)onState('paused');};
 const play=async()=>{
  if(disposed)return;wanted=true;const request=++generation;
  try{await audio.play();if(disposed||!wanted){audio.pause();return;}if(request===generation)onState('playing');}
  catch{if(!disposed&&request===generation){wanted=false;onState('paused');}}
 };
 return {audio,play,pause,toggle:()=>wanted?pause():play(),dispose:()=>{
  if(disposed)return;disposed=true;pause();mixer.dispose();audio.removeAttribute('src');audio.load();
 }};
}
