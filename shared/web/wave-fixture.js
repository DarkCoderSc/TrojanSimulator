import {normalizePath} from './filesystem/model.js';
import {desktopAudio} from './desktop-audio.js';

// A virtual filename is never a host path or a request URL. Only source URLs
// already declared by bundled filesystem fixtures can supply playable bytes.
export function resolveWaveFixture(fileSystem,path){
 const file=fileSystem.stat(normalizePath(String(path).trim()));
 if(!file||file.kind!=='file'||file.locked||!/^.*\.wav$/i.test(file.name||file.path))throw Error('The specified WAV file cannot be opened.');
 const url=file.sourceUrl;
 if(typeof url!=='string'||!/^\/(shared|projects)\/[A-Za-z0-9_./ -]+\.wav$/i.test(url)||url.includes('..')||url.length>512)throw Error('This WAV file has no bundled sound data.');
 const catalog=[...(fileSystem.base?.values()||[]),...[...(fileSystem.layers?.values()||[])].flat()];
 if(!catalog.some(entry=>entry.kind==='file'&&entry.userGenerated!==true&&entry.source!=='session'&&entry.sourceUrl===url&&/\.wav$/i.test(entry.path)&&Number(entry.size||0)<=16*1024*1024))throw Error('This WAV file has no bundled sound data.');
 return {path:file.path,url};
}

export class WaveFixturePlayer{
 constructor(fileSystem,{onChange=()=>{},onError=()=>{},audioFactory=()=>new Audio(),mixer=desktopAudio,recordings=null}={}){Object.assign(this,{fileSystem,onChange,onError,audioFactory,mixer,recordings});this.generation=0;this.attempt=0;this.suspended=false;this.disposed=false;}
 get active(){return Boolean(this.audio&&this.playing);}
 snapshot(){return this.audio?{path:this.path,position:Number.isFinite(this.audio.currentTime)?this.audio.currentTime:0,playing:this.playing}:null;}
 play(path,{position=0}={}){
  if(this.disposed)return false;
  const file=this.fileSystem.stat(normalizePath(String(path).trim()));
  if(file?.recordingId&&this.recordings){
   this.stop();const generation=this.generation;
   void this.recordings.resolve(path).then(recording=>{
    if(this.disposed||generation!==this.generation)return;
    if(!recording)throw Error('The specified WAV recording cannot be opened.');
    this.objectUrl=URL.createObjectURL(recording.blob);
    this.startAudio({path:recording.path,url:this.objectUrl},position);
   }).catch(error=>{if(!this.disposed&&generation===this.generation){this.stop();this.onError(error);}});
   return true;
  }
  const fixture=resolveWaveFixture(this.fileSystem,path);this.stop();return this.startAudio(fixture,position);
 }
 startAudio(fixture,position){
  const generation=this.generation;
  this.audio=this.audioFactory();this.path=fixture.path;this.playing=true;
  const audio=this.audio;audio.preload='auto';this.binding=this.mixer.bindMedia(audio,{channel:'wave',wantsPlayback:()=>this.playing&&!this.suspended});
  const valid=()=>!this.disposed&&generation===this.generation&&this.audio===audio;
  audio.onloadedmetadata=()=>{if(valid()&&position>0)audio.currentTime=Math.min(position,Number.isFinite(audio.duration)?audio.duration:position);};
  audio.onended=()=>{if(valid()){this.playing=false;this.onChange();}};
  audio.onerror=()=>{if(valid()){this.stop();this.onError(Error('The specified WAV file could not be played.'));}};
  audio.src=fixture.url;
  if(!this.suspended)this.resumePlayback();this.onChange();return true;
 }
 resumePlayback(){
  const audio=this.audio,generation=this.generation,attempt=++this.attempt;if(!audio||!this.playing||this.suspended)return;
  const failed=error=>{if(this.audio!==audio||generation!==this.generation||attempt!==this.attempt||this.disposed||this.suspended)return;
   // Permission denial remains resumable by the next explicit playback action.
   if(error?.name!=='AbortError'){this.playing=false;this.onChange();this.onError(Error('The sound could not be played. Try Play sound again.'));}
  };
  try{Promise.resolve(audio.play()).catch(failed);}catch(error){failed(error);}
 }
 restore(value){this.stop();if(value?.playing===true&&typeof value.path==='string'){try{this.play(value.path,{position:Number.isFinite(value.position)?Math.max(0,value.position):0});}catch{}}}
 suspend(){this.attempt++;this.suspended=true;this.audio?.pause();}
 resume(){this.suspended=false;this.resumePlayback();}
 stop(){this.generation++;this.attempt++;if(this.audio){this.audio.onended=null;this.audio.onerror=null;this.audio.onloadedmetadata=null;this.audio.pause();this.audio.removeAttribute('src');this.audio.load();}this.binding?.dispose();if(this.objectUrl)URL.revokeObjectURL(this.objectUrl);this.objectUrl=null;this.binding=null;this.audio=null;this.path='';this.playing=false;}
 dispose(){this.stop();this.disposed=true;}
}
