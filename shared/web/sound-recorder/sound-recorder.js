import {el} from '../dom.js';
import {fitDialogContent} from '../dialog-layout.js';
import {showMessageBox} from '../message-box.js';
import {openDesktopMenu} from '../desktop-menu.js';
import {virtualFilePicker} from '../virtual-file-picker.js';
import {desktopAudio} from '../desktop-audio.js';
import {DESKTOP_PATH,normalizePath,parentPath} from '../filesystem/model.js';
import {readWave,waveEnvelope,insertWave,loadVirtualWave} from './model.js';

const id='shared-sound-recorder',icon='/shared/windows-xp/png/volume-speaker.png';
const basename=path=>path?.split('\\').pop()||'Sound.wav';
const seconds=value=>Math.max(0,Number(value)||0);

// The controller owns the document independently of its window. Closing a
// window retains its unsaved draft; restoration never starts a microphone.
export class SoundRecorder{
 constructor({wm,fileSystem,recordings,audio=desktopAudio,notify=()=>{},AudioClass=globalThis.Audio,url=globalThis.URL,
  requestFrame=callback=>globalThis.requestAnimationFrame(callback),cancelFrame=frame=>globalThis.cancelAnimationFrame(frame)}={}){
  Object.assign(this,{wm,fileSystem,recordings,audio,notify,AudioClass,url,requestFrame,cancelFrame});
  this.entry={id,name:'Sound Recorder',file:'sndrec32.exe',desktop:false,icon};
  this.path='';this.draftId=null;this.recordingIntent=null;this.position=0;this.playing=false;this.generation=0;this.loadToken=0;this.pending=null;this.suspended=false;this.disposed=false;
 }
 get fs(){return typeof this.fileSystem==='function'?this.fileSystem():this.fileSystem;}
 get store(){return typeof this.recordings==='function'?this.recordings():this.recordings;}
 changed(){this.paint();if(!this.disposed)this.wm.changed();}
 error(error){if(this.disposed)return;showMessageBox(this.wm,{id:id+'-error',parent:this.window?.id,modalScope:'application',title:'Sound Recorder',kind:'error',message:error?.message||String(error),icon,captionIcon:icon});}
 launch(path){
  if(this.disposed)return;
  if(this.wm.windows.has(id)){this.wm.restore(id);this.window=this.wm.windows.get(id);}
  else{
   const w=this.window=this.wm.open({id,title:'Sound - Sound Recorder',width:290,height:165,icon,captionIcon:icon,className:'xp-dialog xp-sound-recorder',contentTheme:'classic',maximize:true,maximizeDisabled:true,processName:'sndrec32.exe',processMemory:3100});
   const position=el('span'),length=el('span'),canvas=el('canvas',{class:'sound-recorder-wave',width:120,height:37,'aria-label':'Audio waveform'});
   const inputStatus=el('span',{class:'sound-recorder-input-status',role:'status','aria-live':'polite',hidden:true});
   const slider=el('input',{class:'sound-recorder-slider',type:'range',min:0,max:0,step:.01,value:0,'aria-label':'Recording position','data-session-exclude':'true',oninput:event=>this.seek(Number(event.target.value))});
   const button=(key,label,action)=>el('button',{class:'xp-button',type:'button','aria-label':label,'data-hint':label,onclick:action},el('span',{class:'recorder-glyph '+key,'aria-hidden':'true'},...(['play','rewind','forward'].includes(key)?Array.from({length:key==='play'?1:2},()=>el('i')):[])));
   const rewind=button('rewind','Rewind',()=>this.seek(0)),forward=button('forward','Fast forward',()=>this.seek(this.wave?.duration||0)),play=button('play','Play',()=>void this.play()),stop=button('stop','Stop',()=>void this.stop()),record=button('record','Record',()=>this.record());
   const menu=el('button',{type:'button',text:'File','aria-haspopup':'menu','aria-expanded':'false',onclick:()=>this.fileMenu(menu)});
   const layout=el('div',{class:'sound-recorder-layout'},el('div',{class:'sound-recorder-menu'},menu),el('div',{class:'sound-recorder-meter'},el('div',{},el('span',{text:'Position:'}),position),el('div',{class:'sound-recorder-display'},canvas,inputStatus),el('div',{},el('span',{text:'Length:'}),length)),slider,el('div',{class:'sound-recorder-controls'},rewind,forward,play,stop,record));
   w.content.append(layout);this.refs={position,length,canvas,inputStatus,slider,rewind,forward,play,stop,record};fitDialogContent(this.wm,w,layout,{preferredWidth:290});
   w.sessionCapture=()=>this.snapshot();w.sessionRestore=value=>{this.position=Math.min(this.wave?.duration||0,seconds(value?.position));this.paint();};
   w.onClose=()=>{this.menu?.dismiss();this.menu=null;this.window=null;this.refs=null;this.stopPlayback();if(!this.suspended)void this.stop();};
   w.node.addEventListener('keydown',event=>{if(event.ctrlKey&&!event.altKey&&['n','o','s'].includes(event.key.toLowerCase())){event.preventDefault();const key=event.key.toLowerCase();if(key==='n')void this.newDocument();else if(key==='o')void this.openDialog();else void this.save(event.shiftKey);}});
  }
  this.paint();if(typeof path==='string'&&path)void this.openFile(path);else if(this.resumePlayback&&!this.suspended){this.resumePlayback=false;void this.play();}return this.window;
 }
 paint(){
  this.animateWaveform();const refs=this.refs;if(!refs)return;
  const length=Math.max(this.wave?.duration||0,this.previewLength||0),busy=!!this.pending||!!this.recording||this.loading;
  const positionText=this.position.toFixed(2)+' sec.',lengthText=length.toFixed(2)+' sec.';
  if(refs.position.textContent!==positionText)refs.position.textContent=positionText;if(refs.length.textContent!==lengthText)refs.length.textContent=lengthText;
  if(refs.slider.max!==String(length))refs.slider.max=String(length);refs.slider.value=String(Math.min(length,this.position));refs.slider.disabled=busy||!length;
  refs.rewind.disabled=refs.forward.disabled=busy||!length;refs.play.disabled=busy||!length||this.playing;refs.stop.disabled=!this.recording&&!this.playing;refs.record.disabled=busy||this.suspended||length>120||this.position>=120;
  const title=basename(this.path).replace(/\.wav$/i,'')+' - Sound Recorder';if(this.window?.title!==title)this.wm.setTitle?.(id,title);
  const mode=this.recording?.mode||this.inputState?.mode;
  const status=this.recording&&!this.suspended?(mode==='requesting'?'Waiting for\nmicrophone…':mode==='silence'?(this.inputFailure||'Microphone unavailable')+'\nRecording silence':''):'';
  if(refs.inputStatus.textContent!==status)refs.inputStatus.textContent=status;refs.inputStatus.hidden=!status;
  const ctx=refs.canvas.getContext('2d'),width=refs.canvas.width,height=refs.canvas.height;if(!ctx)return;
  ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
  const peaks=this.waveform(width),middle=Math.floor(height/2)+.5;
  ctx.fillStyle=ctx.strokeStyle='#00ff00';ctx.lineWidth=1;ctx.beginPath();
  for(let x=0;x<width;x++){const y=middle-peaks[x]*(height/2-2);if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
  for(let x=width-1;x>=0;x--)ctx.lineTo(x,middle+peaks[x]*(height/2-2));
  ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(0,middle);ctx.lineTo(width,middle);ctx.stroke();
 }
 waveform(width){
  if(this.suspended)return new Float32Array(width);
  if(this.recording?.mode==='microphone'&&!this.recording.paused){
   const chunk=this.recording.chunks?.at(-1),channels=this.inputState?.channels||2,sampleRate=this.inputState?.sampleRate||22050;
   if(chunk?.length)return waveEnvelope({frames:chunk.length/channels,channels,sampleRate,sample:(frame,channel)=>chunk[frame*channels+channel]||0},width);
  }
  // The playback cursor follows the media clock, not sparse timeupdate events.
  // Only this document's WAV is visualized; no extra device or output capture.
  if(this.playing&&this.wave){const peaks=waveEnvelope(this.wave,width,{start:this.position-.12,duration:.12}),volume=this.audio.level?.('wave')??1;return peaks.map(peak=>peak*volume);}
  return new Float32Array(width);
 }
 animateWaveform(){
  const active=this.refs&&!this.suspended&&!this.disposed&&(this.playing||this.recording);
  if(!active){if(this.waveFrame!=null)this.cancelFrame(this.waveFrame);this.waveFrame=null;return;}
  if(this.waveFrame!=null)return;
  this.waveFrame=this.requestFrame(()=>{
   this.waveFrame=null;if(this.playing&&this.player)this.position=Math.min(this.wave?.duration||0,seconds(this.player.currentTime));
   this.paint();
  });
 }
 fileMenu(anchor){
  const item=(label,action,disabled=false)=>el('button',{role:'menuitem',text:label,disabled,onclick:action});
  this.menu=openDesktopMenu(anchor,[item('New',()=>void this.newDocument(),!!this.pending),item('Open...',()=>void this.openDialog(),!!this.pending),item('Save',()=>void this.save(),!this.blob||!!this.pending||!!this.recording),item('Save As...',()=>void this.save(true),!this.blob||!!this.pending||!!this.recording),el('hr'),item('Quit',()=>this.wm.close(id))],'tray-menu',{placement:'menubar'});
 }
 seek(value){if(this.recording||this.pending)return;this.position=Math.min(this.wave?.duration||0,seconds(value));if(this.player)try{this.player.currentTime=this.position;}catch{}this.changed();}
 stopPlayback(){
  if(this.player){this.position=Math.min(this.wave?.duration||0,seconds(this.player.currentTime));this.player.pause();this.player.ontimeupdate=this.player.onended=this.player.onerror=null;this.binding?.dispose();this.player.removeAttribute?.('src');this.player.load?.();}
  if(this.objectURL)this.url.revokeObjectURL(this.objectURL);this.player=this.binding=this.objectURL=null;this.playing=false;this.paint();
 }
 async play(){
  if(!this.blob||this.recording||this.pending||this.loading||this.suspended||this.disposed)return false;
  this.stopPlayback();if(this.position>=(this.wave?.duration||0))this.position=0;
  let player;try{
   player=this.player=new this.AudioClass();this.objectURL=this.url.createObjectURL(this.blob);player.src=this.objectURL;
   this.binding=this.audio.bindMedia(player,{wantsPlayback:()=>this.playing&&!this.suspended});
   player.ontimeupdate=()=>{if(this.player===player){this.position=seconds(player.currentTime);this.changed();}};
   player.onended=()=>{if(this.player===player){this.position=this.wave?.duration||0;this.stopPlayback();this.changed();}};
   player.onerror=()=>{if(this.player===player){this.stopPlayback();this.error(Error('The sound could not be played.'));}};
   player.currentTime=this.position;await player.play();if(this.player!==player)return false;this.playing=true;this.changed();return true;
  }catch(error){if(this.player===player){this.stopPlayback();this.error(error);}return false;}
 }
 record(){
  if(this.recording||this.pending||this.loading||this.suspended||this.disposed||this.position>=120||(this.wave?.duration||0)>120)return false;
  this.stopPlayback();const epoch=this.generation,start=this.position,old=this.blob,previousId=this.draftId,intent='take-'+crypto.randomUUID();this.recordingIntent=intent;this.inputState={mode:'requesting'};this.inputFailure='';
  const handle=this.audio.recordMicrophone({seconds:Math.min(60,Math.max(1,Math.floor(120-start))),onFallback:error=>{
   if(epoch!==this.generation)return;
   this.inputFailure=['NotAllowedError','PermissionDeniedError','SecurityError'].includes(error?.name)?'Microphone access denied':['NotFoundError','DevicesNotFoundError'].includes(error?.name)?'No microphone found':'Microphone unavailable';
  },onProgress:value=>{if(epoch!==this.generation)return;this.inputState=value;this.position=Math.min(120,start+seconds(value.duration));this.previewLength=Math.max(this.wave?.duration||0,this.position);this.paint();},onComplete:result=>{
   if(epoch!==this.generation)return;this.recording=null;
   const pending=(async()=>{const blob=await insertWave(old,result.blob,start);if(epoch!==this.generation)return;const wave=await readWave(blob);if(epoch!==this.generation)return;
    this.blob=blob;this.wave=wave;this.previewLength=0;this.position=Math.min(wave.duration,start+result.duration);
    const draft=await this.store.putDraft({blob},previousId,{intent});if(epoch!==this.generation){void this.store.deleteDraft(draft.id).catch(()=>{});return;}this.draftId=draft.id;
   })();this.pending=pending;pending.catch(error=>{if(epoch===this.generation)this.error(error);}).finally(()=>{if(this.pending===pending)this.pending=null;if(epoch===this.generation)this.changed();});
  }});this.recording=handle.finished?null:handle;this.changed();return true;
 }
 async stop(){this.stopPlayback();const handle=this.recording;if(handle)await handle.stop();if(this.pending)await this.pending.catch(()=>{});this.changed();}
 confirm(message,buttons=['Yes','No','Cancel'],parent=id){
  return new Promise(resolve=>{let settled=false;const finish=value=>{if(!settled){settled=true;resolve(value);}};
   const w=showMessageBox(this.wm,{id:id+'-confirm',parent,modalScope:'application',title:'Sound Recorder',message,kind:'question',buttons,icon,captionIcon:icon,onChoice:finish});
   w.onClose=()=>queueMicrotask(()=>finish('Cancel'));
  });
 }
 async beforeReplace(){
  await this.stop();
  // A finished take can still be in memory when the draft store is full.
  if(!this.blob||(!this.draftId&&!this.recordingIntent))return true;
  const answer=await this.confirm('Do you want to save the changes to '+basename(this.path)+'?');
  if(answer==='Cancel')return false;if(answer==='Yes')return this.save();return true;
 }
 clearDocument({removeDraft=true}={}){
  const draft=this.draftId;this.stopPlayback();this.path='';this.blob=this.wave=null;this.draftId=this.recordingIntent=null;this.position=this.previewLength=0;this.loading=false;this.inputState=null;this.inputFailure='';
  if(removeDraft&&draft)void this.store?.deleteDraft(draft).catch(()=>{});this.changed();
 }
 async newDocument(){if(!await this.beforeReplace())return false;this.loadToken++;this.clearDocument();return true;}
 async openFile(path,{prompt=true}={}){
  if(!this.window)this.launch();if(prompt&&!await this.beforeReplace())return false;
  const token=++this.loadToken,epoch=this.generation;this.loading=true;this.paint();
  try{path=normalizePath(path);const blob=await loadVirtualWave(this.fs,this.store,path),wave=await readWave(blob);if(token!==this.loadToken||epoch!==this.generation)return false;
   this.clearDocument();this.path=path;this.blob=blob;this.wave=wave;this.changed();return true;
  }catch(error){if(token===this.loadToken&&epoch===this.generation)this.error(error);return false;}
  finally{if(token===this.loadToken){this.loading=false;this.paint();}}
 }
 async openDialog(){
  const epoch=this.generation,owner=this.window;
  if(!await this.beforeReplace())return;
  await this.store?.ready;
  if(this.disposed||this.generation!==epoch||owner!==this.window)return;
  return this.showOpenDialog();
 }
 showOpenDialog(){
  return virtualFilePicker(this.wm,{id:id+'-open',parent:id,fileSystem:this.fs,folder:'C:\\',folderLabel:'Local Disk (C:)',initialFolder:this.path?parentPath(this.path):DESKTOP_PATH,allowNavigation:true,acceptFile:entry=>/\.wav$/i.test(entry.name),typeLabel:'Sounds (*.wav)',onAccept:path=>{void this.openFile(path,{prompt:false});}});
 }
 async save(as=false){
  const epoch=this.generation;
  if(this.recording)await this.stop();if(this.pending)await this.pending.catch(()=>{});if(!this.blob)return false;
  if(epoch!==this.generation)return false;
  if(as||!this.path)return this.saveDialog();
  try{return await this.write(this.path,true);}catch(error){if(epoch===this.generation)this.error(error);return false;}
 }
 async write(path,overwrite){
  const epoch=this.generation,blob=this.blob,draftId=this.draftId;
  const pending=this.store.saveAt({blob},path,{overwrite,draftId});this.pending=pending;this.paint();
  try{const result=await pending;if(epoch!==this.generation)return false;
   this.path=result.path;this.draftId=this.recordingIntent=null;this.changed();return true;
  }finally{if(this.pending===pending)this.pending=null;if(epoch===this.generation)this.changed();}
 }
 saveDialog(){
  if(this.savePromise){this.wm.restore(id+'-save-as');return this.savePromise;}
  let resolve;const promise=new Promise(done=>{resolve=done;});this.savePromise=promise;let accepted=false;
  const w=virtualFilePicker(this.wm,{id:id+'-save-as',parent:id,fileSystem:this.fs,folder:'C:\\',folderLabel:'Local Disk (C:)',initialFolder:this.path?parentPath(this.path):DESKTOP_PATH,allowNavigation:true,mode:'save',initialName:basename(this.path),extension:'.wav',acceptFile:entry=>/\.wav$/i.test(entry.name),typeLabel:'Sounds (*.wav)',onAccept:async path=>{
   const target=this.fs.stat(path);if(target&&await this.confirm(basename(path)+' already exists. Do you want to replace it?',['Yes','No'],id+'-save-as')!=='Yes')return false;
   accepted=await this.write(path,!!target);return accepted;
  }});
  w.onClose=()=>{this.savePromise=null;resolve(accepted);};return promise;
 }
 snapshot(){return {path:this.path,draftId:this.draftId,recordingIntent:this.recordingIntent,position:this.position,playing:this.playing||this.resumePlayback===true};}
 async restore(value){
  this.generation++;this.loadToken++;this.loading=false;this.recording?.cancel();this.recording=null;this.pending=null;this.stopPlayback();this.clearDocument({removeDraft:false});
  this.suspended=false;this.disposed=false;const epoch=this.generation;
  try{
   const path=typeof value?.path==='string'&&value.path?normalizePath(value.path):'';
   const intent=typeof value?.recordingIntent==='string'&&/^take-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value.recordingIntent)?value.recordingIntent:null;
   const draft=await this.store?.resolveDraftIntent?.(intent)||await this.store?.resolveDraft(value?.draftId),blob=draft?.blob||(path?await loadVirtualWave(this.fs,this.store,path):null);
   if(!blob||epoch!==this.generation)return;const wave=await readWave(blob);if(epoch!==this.generation)return;
   this.blob=blob;this.wave=wave;this.path=path;this.draftId=draft?.id||null;this.recordingIntent=draft?intent:null;this.position=Math.min(wave.duration,seconds(value?.position));this.resumePlayback=value?.playing===true;this.changed();
  }catch{if(epoch===this.generation)this.clearDocument({removeDraft:false});}
 }
 restoreWindow(saved){if(saved?.id===id)return this.launch();if(saved?.id===id+'-open')return this.showOpenDialog();if(saved?.id===id+'-save-as'&&this.blob){void this.saveDialog();return this.wm.windows.get(saved.id);}}
 suspend(){this.resumePlayback=this.playing;this.suspended=true;this.recording?.pause();this.stopPlayback();this.paint();}
 resume(){this.suspended=false;this.recording?.resume();if(this.resumePlayback&&this.window){this.resumePlayback=false;void this.play();}this.paint();}
 reset(){this.generation++;this.loadToken++;this.loading=false;this.recording?.cancel();this.recording=null;this.pending=null;this.resumePlayback=false;this.suspended=false;this.menu?.dismiss();this.clearDocument();}
 dispose(){this.suspended=false;const stopped=this.stop();this.disposed=true;this.menu?.dismiss();return stopped;}
}
export const createSoundRecorder=options=>new SoundRecorder(options);
