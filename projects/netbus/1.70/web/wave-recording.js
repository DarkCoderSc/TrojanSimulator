// Microphone permission is requested only by the explicit Record action.
// Denied/missing input keeps the historical timed workflow with a silent WAV.
export class NetBusWaveRecording{
 constructor({audio,recordings,onChange=()=>{},onError=()=>{},onSaved=()=>{}}){Object.assign(this,{audio,recordings,onChange,onError,onSaved});this.status='Idle';this.handle=null;this.pending=null;this.disposed=false;this.generation=0;}
 get active(){return Boolean(this.handle||this.pending);}
 start(value){
  if(this.active||this.disposed)return false;
  const seconds=Number(value);
  if(!/^\d+$/.test(String(value).trim())||!Number.isInteger(seconds)||seconds<1||seconds>120)throw Error('Enter a recording length between 1 and 120 seconds.');
  if(!this.audio?.recordMicrophone||!this.recordings)throw Error('Audio recording is unavailable in this browser.');
  const generation=++this.generation;
  this.status='Recording…';this.onChange();
  const complete=result=>{
   if(generation!==this.generation)return;
   this.handle=null;this.status='Saving…';
   this.pending=this.recordings.save(result).then(file=>{if(generation===this.generation){this.status=file.name;this.onSaved(file);}return file;},error=>{if(generation===this.generation){this.status='Not saved';this.onError(error);}return null;}).finally(()=>{if(generation===this.generation){this.pending=null;this.onChange();}});
   this.onChange();
  };
  try{const handle=this.audio.recordMicrophone({seconds,onProgress:progress=>{
   if(generation!==this.generation)return;
   const elapsed=typeof progress==='number'?progress:Number(progress?.duration??progress?.elapsed??0);
   this.status=Math.min(seconds,Math.floor(elapsed))+' / '+seconds+' seconds';this.onChange();
  },onComplete:complete,onError:error=>{if(generation!==this.generation)return;this.handle=null;this.status='Unavailable';this.onError(error);this.onChange();}});this.handle=handle.snapshot?.().active===false?null:handle;}
  catch(error){this.status='Unavailable';this.onChange();throw error;}
  this.onChange();return true;
 }
 stop(){const handle=this.handle;if(!handle)return this.pending||Promise.resolve(null);return Promise.resolve(handle.stop()).catch(()=>null);}
 pause(){this.handle?.pause();}
 resume(){this.handle?.resume();}
 cancel(){this.generation++;this.handle?.cancel();this.handle=null;this.pending=null;this.status='Idle';this.onChange();}
 dispose(){this.disposed=true;return this.stop();}
}
