const failure=name=>Object.assign(new Error(name),{name});
const stopTracks=stream=>{for(const track of stream?.getTracks?.()||[])track.stop();};

// Camera access begins only from start(). No images are recorded or persisted.
// A cancelled permission prompt may still resolve: its tracks are closed before
// they can be exposed to the view or revive a stopped capture.
export class WebcamStream{
 constructor({getUserMedia,secureContext,onState=()=>{},onStream=()=>{},onError=()=>{}}={}){
  Object.assign(this,{getUserMedia,secureContext,onState,onStream,onError});
  this.state='idle';this.generation=0;this.stream=null;this.disposed=false;this.listeners=[];
 }
 stateChanged(state){if(this.state!==state){this.state=state;this.onState(state);}}
 async start(){
  if(this.disposed||this.state!=='idle')return false;
  const generation=++this.generation;this.stateChanged('requesting');
  let stream;
  try{
   if((this.secureContext??globalThis.isSecureContext)===false)throw failure('InsecureContextError');
   const request=this.getUserMedia||globalThis.navigator?.mediaDevices?.getUserMedia?.bind(globalThis.navigator.mediaDevices);
   if(!request)throw failure('MediaDevicesUnavailableError');
   stream=await request({audio:false,video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:15,max:30}}});
   if(this.disposed||generation!==this.generation){stopTracks(stream);return false;}
   const tracks=stream.getVideoTracks?.()||stream.getTracks().filter(track=>track.kind==='video');
   if(!tracks.length||tracks.every(track=>track.readyState==='ended'))throw failure('NotFoundError');
   this.stream=stream;
   for(const track of tracks){
    const ended=()=>{if(this.stream===stream){this.stop();this.onError(failure('NotReadableError'));}};
    track.addEventListener?.('ended',ended);this.listeners.push([track,ended]);
   }
   this.onStream(stream);
   if(this.disposed||generation!==this.generation||this.stream!==stream)return false;
   this.stateChanged('active');return true;
  }catch(error){
   if(stream&&this.stream!==stream)stopTracks(stream);
   if(this.disposed||generation!==this.generation)return false;
   this.stop();this.onError(error);return false;
  }
 }
 stop(){
  this.generation++;
  for(const [track,ended] of this.listeners)track.removeEventListener?.('ended',ended);
  this.listeners=[];
  const stream=this.stream;this.stream=null;stopTracks(stream);
  this.onStream(null);this.stateChanged('idle');
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.stop();}
}

export function webcamErrorMessage(error){
 if(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(error?.name))return 'Webcam access was forbidden. Allow the browser to use your camera, then try again.';
 if(['NotFoundError','DevicesNotFoundError','OverconstrainedError'].includes(error?.name))return 'No webcam was found. Connect a webcam and try again.';
 if(error?.name==='NotReadableError'||error?.name==='TrackStartError')return 'The webcam is unavailable or was disconnected. It may be in use by another application.';
 if(error?.name==='InsecureContextError')return 'Webcam access requires HTTPS or a localhost address. Open the simulator using its localhost address, then try again.';
 if(error?.name==='MediaDevicesUnavailableError')return 'This browser does not provide webcam access. Use a browser with camera support.';
 return 'The webcam could not be started. Check the camera and the browser permission, then try again.';
}
