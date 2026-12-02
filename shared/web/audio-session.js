// iPadOS desktop browsing can report the same platform as a Mac.
export function isIOSAudioDevice(nav=globalThis.navigator){
 return /iPad|iPhone|iPod/.test(nav?.userAgent||'') ||
  (nav?.platform==='MacIntel' && nav.maxTouchPoints>1);
}

const states=new WeakMap();
function audioSession(nav){
 try{return isIOSAudioDevice(nav)?nav.audioSession:null;}catch{return null;}
}
function stateFor(session){
 let state=states.get(session);
 if(!state){
  state={microphones:0,playbackRequested:false,ownsPlayback:false};
  states.set(session,state);
 }
 return state;
}
function switchType(session,from,to){
 try{
  if(session.type!==from)return false;
  session.type=to;
  return session.type===to;
 }catch{return false;}
}
function applyPlayback(session,state){
 if(state.playbackRequested&&!state.microphones&&switchType(session,'auto','playback'))state.ownsPlayback=true;
}

// Safari otherwise treats Web Audio as ambient sound (silenced by the ringer
// switch). The caller also unlocks the actual audio contexts in this gesture.
export function activatePlaybackSession(nav=globalThis.navigator){
 const session=audioSession(nav);
 if(!session)return;
 const state=stateFor(session);
 state.playbackRequested=true;
 applyPlayback(session,state);
}

// Keep Safari free to choose its input route from the permission request until
// the last microphone has stopped. Leave independently selected modes alone.
export function acquireMicrophoneSession(nav=globalThis.navigator){
 const session=audioSession(nav);
 if(!session)return;
 const state=stateFor(session);
 if(++state.microphones===1&&state.ownsPlayback){
  switchType(session,'playback','auto');
  state.ownsPlayback=false;
 }
 let released=false;
 return ()=>{
  if(released)return;
  released=true;
  state.microphones--;
  applyPlayback(session,state);
 };
}
