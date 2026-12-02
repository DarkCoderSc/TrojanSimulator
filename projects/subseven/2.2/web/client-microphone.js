import {MicrophoneRecorder,microphoneSettings,microphoneWavSize} from './microphone-recorder.js';
import {showMessageBox} from '/shared/message-box.js';
import {desktopAudio} from '/shared/desktop-audio.js';
import {acquireMicrophoneSession} from '/shared/audio-session.js';

const COMMANDS=new Set(['rwstartrecord','rwplaywav','rwcalcwavsize']);
export class ClientMicrophone{
 constructor(client){
  this.client=client;this.views=new Set();this.sequence=0;this.playback=null;this.url=null;this.disposed=false;
  this.recorder=new MicrophoneRecorder({acquireMicrophoneSession,onState:state=>this.changed(state),onRecording:recording=>{
   this.releasePlayback();this.url=URL.createObjectURL(recording.blob);
   client.log(`soundfile.wav received (${recording.bytes.toLocaleString('en-US')} bytes)`);
  },onError:error=>{
   const denied=['NotAllowedError','PermissionDeniedError','SecurityError'].includes(error?.name);
   client.log(denied?'microphone access denied.':'microphone recording failed.');
   this.message('Record microphone',denied?'The user prevented the browser from accessing the microphone. Allow microphone access for this page, then try again.':
    error?.name==='InsecureContextError'?'Microphone access requires HTTPS or a localhost address. Open the simulator using its localhost address, then try again.':
    error?.name==='MediaDevicesUnavailableError'?'This browser does not provide microphone access. Open the simulator in a browser that supports microphone recording.':
    error?.name==='NotFoundError'?'No microphone is available. Connect a microphone and try again.':
    error?.name==='NotReadableError'?'The microphone could not be read. It may be in use by another application.':
    'Microphone recording is unavailable. Use a browser with microphone and AudioWorklet support on HTTPS or localhost.','error');
  }});
 }
 handles(command){return COMMANDS.has(String(command).trim());}
 attach(view){
  this.views.add(view);const length=view.values.get('rwmillisecs'),quality=view.values.get('rwquality');
  // The plugin CFG stores oversized edit/dropdown extents; the native controls
  // shown in the original client use a single 20px field with flat chrome.
  length.style.height='20px';quality.style.height='20px';quality.selectedIndex=0;
  length.setAttribute('aria-label','Recording length in seconds');quality.setAttribute('aria-label','Recording quality');
  this.changed(this.recorder.state);
 }
 changed(state){
  for(const view of this.views){const button=view.values.get('rwstartrecording');
   button.textContent=state==='requesting'?'cancel':state==='recording'||state==='stopping'?'stop recording':'start recording';
   button.disabled=state==='stopping';button.setAttribute('aria-busy',String(state==='requesting'||state==='stopping'));
   view.values.get('rwmillisecs').disabled=state==='requesting'||state==='recording'||state==='stopping';
   view.values.get('rwquality').disabled=state==='requesting'||state==='recording'||state==='stopping';
  }
  if(state==='recording')this.client.log('recording microphone...');
  this.client.wm.changed();
 }
 settings(values){return microphoneSettings({seconds:values.get('rwmillisecs')?.value,quality:values.get('rwquality')?.value});}
 action(command,values){
  const name=String(command).trim();if(!this.handles(name))return false;
  if(name==='rwcalcwavsize'){
   const settings=this.settings(values),bytes=microphoneWavSize(settings);
   this.client.log(`Estimated wav size: ${(bytes/1024).toFixed(1)} kb`);
   this.message('Record microphone',`Estimated WAV size: ${(bytes/1024).toFixed(1)} KB\n${settings.seconds} seconds · 11,025 Hz · ${settings.bits}-bit mono`,'[none]');
  }
  if(name==='rwstartrecord'){
   if(this.recorder.state==='requesting'){void this.stop();this.client.log('microphone request cancelled.',false);}
   else if(this.recorder.state==='recording'||this.recorder.state==='stopping')void this.stop();
   else{const settings=this.settings(values),request=`recordmic ${settings.seconds*1000} ${settings.bits}`;
    if(this.client.authorize?.(request)===false)return true;
    if(this.client.plugins?.require(request,()=>this.client.log('Microphone plugin installed. Click start recording to request microphone access.',false))===false)return true;
    this.releasePlayback(false);if(this.client.wireCommand(request)===false)return;this.client.log('requesting microphone access...',false);void this.recorder.start(settings);}
  }
  if(name==='rwplaywav')void this.play();
  return true;
 }
 message(title,message,kind){if(this.disposed)return;showMessageBox(this.client.wm,{id:'client-microphone-message-'+ ++this.sequence,title,message,kind,icon:this.client.data.icons['16']});}
 async play(){
  if(!this.url||!this.recorder.recording){this.message('Record microphone','No WAV has been received yet. Start a recording, allow microphone access, then stop recording.','info');return;}
  if(['requesting','recording','stopping'].includes(this.recorder.state)){this.message('Record microphone','Stop recording before playing the received WAV.','info');return;}
  this.releasePlayback(false);const audio=this.playback=new Audio(this.url);this.binding=desktopAudio.bindMedia(audio,{volume:1,channel:'wave'});
  try{await audio.play();if(this.disposed||this.playback!==audio){audio.pause();return;}this.client.log('playing soundfile.wav',false);}
  catch{if(!this.disposed&&this.playback===audio)this.message('Record microphone','The browser could not play the recording. Click play received wav to try again.','error');}
 }
 releasePlayback(revoke=true){
  this.binding?.dispose();this.binding=null;
  if(this.playback){this.playback.pause();this.playback.removeAttribute('src');this.playback.load();this.playback=null;}
  if(revoke&&this.url){URL.revokeObjectURL(this.url);this.url=null;}
 }
 stop(){this.releasePlayback(false);return this.recorder.stop();}
 suspend(){return this.stop();}
 dispose(){if(this.disposed)return;this.disposed=true;this.recorder.dispose();this.releasePlayback();this.views.clear();}
}
