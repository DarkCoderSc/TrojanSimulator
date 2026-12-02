import {TwitchBoosterModel,VOICE_MS} from './model.js';
import {showMessageBox} from '/shared/message-box.js';
import {createSystemSound} from '/shared/system-sound.js';
import {startMelter} from './melter.js';
import {el} from '/shared/dom.js';
import {BOOSTER_MESSAGES} from './messages.js';
import {number,record} from '/shared/session/data.js';
import {MAX_SAVED_WINDOWS} from '/shared/session/windows.js';
import {lockBoosterDesktop} from './interaction-lock.js';
import {desktopAudio} from '/shared/desktop-audio.js';
import {showBoosterLogoffBanner} from './logoff-banner.js';

const prefix='shared-bonus-twitch-booster',base='/shared/bonus/twitch-booster/assets/';
const INITIAL_POPUPS=30,MAX_POPUPS=60,CASCADE_INTERVAL_MS=50,POPUP_INTERVAL_MS=600;
export class TwitchBoosterSimulation{
 constructor({wm,tray,prepareSound,onRestart,onChange,onMusicStart=()=>{}}){
  Object.assign(this,{wm,tray,prepareSound,onRestart,onChange,onMusicStart});this.model=new TwitchBoosterModel();
  this.language='fr';this.voices=Object.fromEntries(Object.entries(BOOSTER_MESSAGES).map(([language,copy])=>[language,createSystemSound(base+copy.voice,{resumable:true})]));
  this.music=createSystemSound(base+'song.mp3',{resumable:true});this.error=createSystemSound(base+'error.mp3',{maxVoices:8});
  this.sequence=0;this.cascadeShown=0;this.popupGeneration=0;this.requesting=false;this.resetting=false;this.suspended=false;
 }
 get copy(){return BOOSTER_MESSAGES[this.language];}
 get voice(){return this.voices[this.language];}
 get running(){return this.requesting||!['idle','finished'].includes(this.model.phase);}
 snapshot(){return {language:this.language,requesting:this.requesting,elapsed:this.model.elapsed(Date.now()),sequence:this.sequence,cascadeShown:this.cascadeShown,bannerDismissed:this.bannerDismissed===true,
  audio:this.suspendedAudio||{voice:this.voice.snapshot(),music:this.music.snapshot()},melt:this.stopMelter?.snapshot()};}
 restore(saved={}){
  this.language=saved.language==='en'?'en':'fr';this.sequence=Math.floor(number(saved.sequence,0,100000));
  if(saved.requesting===true){this.launch();return;}
  if(typeof saved.elapsed==='number'&&Number.isFinite(saved.elapsed)){
   this.start({restoring:true});this.model.restore(saved.elapsed,Date.now(),{voiceDurationMs:this.copy.voiceDurationMs});
   this.legacyCascade=saved.cascadeShown===undefined;
   this.cascadeShown=Math.floor(number(saved.cascadeShown,0,INITIAL_POPUPS,this.model.phase==='payload'?INITIAL_POPUPS:0));
   this.bannerDismissed=saved.bannerDismissed===true;
   this.model.pause(Date.now());this.pendingRestore={audio:record(saved.audio),melt:record(saved.melt)};
  }
 }
 afterRestore(){
  if(!this.pendingRestore||this.suspended)return;
  const {audio,melt}=this.pendingRestore;this.pendingRestore=null;
  const offset=(key,fallback)=>{const saved=record(audio[key]);return ['loading','blocked','playing','ended'].includes(saved.status)?number(saved.position,0,3600,fallback):fallback;};
  const elapsed=this.model.elapsed(Date.now());this.activate();
  if(this.model.phase==='payload'){
   this.payload(true,offset('music',Math.max(0,(elapsed-this.model.payloadAt)/1000)),melt);
   if(this.model.emitted.has('warning'))this.warning();
  }
  else if(this.model.phase==='voice'){
   this.playTrack(this.voice,'boosterVoice',offset('voice',Math.max(0,(elapsed-VOICE_MS)/1000)));
   this.tray.update('bonus-twitch-booster',{badge:null,label:this.copy.announcement});
  }else this.model.resume(Date.now());
 }
 restoreWindow(saved){
  if(saved.id===prefix+'-installed'&&this.model.phase==='voice')this.installed();
  else if(new RegExp('^'+prefix+'-popup-\\d{1,6}$').test(saved.id)&&this.model.phase==='payload'){
   const sequence=Number(saved.id.split('-').at(-1)),index=record(saved.data).boosterCascade;
   this.sequence=Math.max(this.sequence,sequence);
   // Old saves have no cascade identity and sequence numbers span runs. Keep
   // their oldest surviving batch rather than resurrecting missing dialogs.
   const cascade=Number.isInteger(index)&&index>=0&&index<INITIAL_POPUPS?index:this.legacyCascade&&this.legacyCascadeCount<INITIAL_POPUPS?this.legacyCascadeCount++:null;
   if(cascade!==null)this.cascadeShown=Math.max(this.cascadeShown,cascade+1);
   this.popup(saved.id,cascade===null?null:cascade/(INITIAL_POPUPS-1));
  }
 }
 dialog(options){const w=showMessageBox(this.wm,{icon:base+'twitch.png',captionIcon:base+'twitch.png',...options});w.node.lang=this.language;return w;}
 launch(){
  if(this.running){const w=[...this.wm.windows.values()].find(w=>w.id.startsWith(prefix));if(w)this.wm.restore(w.id);return;}
  this.requesting=true;this.onChange();
  const w=this.dialog({id:prefix+'-install',title:'Twitch Booster',kind:'[none]',width:430,
   message:this.copy.install,buttons:['Yes','No'],footer:this.copy.credit,
   onClose:()=>{this.requesting=false;this.onChange();},onChoice:answer=>{if(answer==='Yes')this.start();}});
  const label=el('span'),check=el('input',{type:'checkbox',checked:this.language==='fr','data-booster-french':'',onchange:()=>{this.language=check.checked?'fr':'en';refresh();this.onChange();}});
  const actions=w.content.querySelector('.shared-message-actions');
  actions.before(el('label',{class:'twitch-language'},check,label));
  const refresh=()=>{
   const copy=this.copy;w.node.lang=this.language;
   w.content.querySelector('.shared-message-text').textContent=copy.install;
   w.content.querySelector('.shared-message-footer').textContent=copy.credit;
   label.textContent=copy.choice;
   // The actions retain their stable Yes/No identifiers while labels localize.
   actions.children[0].textContent=copy.yes;actions.children[1].textContent=copy.no;
  };
  refresh();
 }
 start({restoring=false}={}){
  if(!this.model.start(Date.now(),{voiceDurationMs:this.copy.voiceDurationMs}))return;
  this.volumeRaised=false;
  this.cascadeShown=0;this.legacyCascade=false;this.legacyCascadeCount=0;this.suspended=false;this.suspendedAudio=null;
  this.bannerDismissed=false;
  this.prepareSound();for(const sound of [this.voice,this.music,this.error])sound.prepare();
  this.removeTray=this.tray.add({id:'bonus-twitch-booster',label:this.copy.installing,icon:base+'twitch.png',
   activate:()=>this.launch()});
  if(!restoring)this.activate();this.onChange();
 }
 activate(){
  clearInterval(this.timer);this.timer=setInterval(()=>this.tick(),50);
 }
 recoverAudio(reason){
  if(this.suspended||this.pendingRestore||this.model.startedAt===null)return;
  const {phase}=this.model,sound=phase==='voice'?this.voice:this.music;
  // An OS interruption also affects the pending greeting and payload cues.
  // Reuse the prepared context on return, even before either cue has started.
  this.error.prepare();
  if(phase!=='voice'&&phase!=='payload')return;
  if(sound.snapshot().status==='unavailable'){
   const offset=Math.max(0,(this.model.elapsed(Date.now())-(phase==='voice'?VOICE_MS:this.model.payloadAt))/1000);
   sound.prepare();this.playTrack(sound,phase==='voice'?'boosterVoice':'boosterMusic',offset);
  }else sound.resume(reason);
 }
 syncLock(){
  if(this.unlock)return;
  const voice=this.voice.snapshot();
  const spoken=voice.status==='unavailable'?Math.max(0,this.model.elapsed(Date.now())-VOICE_MS):voice.position*1000;
  if(this.model.phase!=='payload'&&(this.model.phase!=='voice'||spoken<this.copy.greetingEndMs))return;
  this.unlock=lockBoosterDesktop({wm:this.wm,prefix});
 }
 playTrack(sound,key,offset=0){
  sound.play(state=>{
   if(this.suspended)return;
   // Pause other music only when the audio source actually starts. Restored
   // voice/payload audio can remain blocked until the next trusted gesture.
   if(state==='playing'&&(sound===this.voice||sound===this.music)){
    // Pause competing music before raising the website mixer. A restored run
    // raises it on actual playback too, never during an autoplay/gesture wait.
    this.onMusicStart();
    if(!this.volumeRaised){
     this.volumeRaised=true;desktopAudio.set({master:1,wave:255,synth:255,cd:255,muted:false});this.onChange();
    }
   }
   this.wm.stage.dataset[key]=state;
   // Only the spoken introduction waits for audio. Once the payload begins,
   // the warning/reboot clock runs independently of playback or autoplay.
   if(sound===this.voice&&(state==='loading'||state==='blocked'))this.model.pause(Date.now());
   else this.model.resume(Date.now());
   this.syncLock();
  },offset);
 }
 installed(){
  return this.dialog({id:prefix+'-installed',title:'Twitch Booster',kind:'[none]',message:this.copy.complete});
 }
 warning(){
  if(this.bannerDismissed||this.removeBanner)return;
  this.removeBanner=showBoosterLogoffBanner({stage:this.wm.stage,copy:this.copy,onDismiss:()=>{
   this.bannerDismissed=true;this.removeBanner=null;this.onChange();
  }});this.onChange();
 }
 reboot(){this.reset();this.onRestart();}
 tick(){
  if(this.suspended)return;
  const now=Date.now(),events=this.model.tick(now);
  if(events.includes('reboot')){this.reboot();return;}
  for(const event of events){
   if(event==='installed'&&this.model.phase==='voice')this.installed();
   if(event==='voice'&&this.model.phase==='voice'){
    this.playTrack(this.voice,'boosterVoice');
    this.tray.update('bonus-twitch-booster',{badge:null,label:this.copy.announcement});
   }
   if(event==='payload')this.payload();
   if(event==='warning')this.warning();
  }
  this.syncLock();
 }
 payload(restoring=false,offset=0,melt={}){
  this.wm.close(prefix+'-installed');this.voice.stop();
  this.stopMelter?.();this.stopMelter=startMelter(this.wm.stage,{saved:melt,paused:()=>this.model.pausedAt!==null});
  this.wm.stage.classList.add('twitch-melting');this.playTrack(this.music,'boosterMusic',offset);
  this.tray.update('bonus-twitch-booster',{badge:null,label:this.copy.active});
  if(!restoring){this.cascadeShown=1;this.popup(undefined,0);}
  this.startPopupTimer();
  this.onChange();
 }
 startPopupTimer(){
  clearInterval(this.spamTimer);const generation=++this.popupGeneration;
  this.spamTimer=setInterval(()=>{
   if(generation!==this.popupGeneration||this.suspended||this.model.pausedAt!==null||this.model.phase!=='payload')return;
   if(this.cascadeShown<INITIAL_POPUPS){
    const index=this.cascadeShown++;this.popup(undefined,index/(INITIAL_POPUPS-1));
    if(this.cascadeShown===INITIAL_POPUPS)this.startPopupTimer();
   }else this.popup();
  },this.cascadeShown<INITIAL_POPUPS?CASCADE_INTERVAL_MS:POPUP_INTERVAL_MS);
 }
 popup(restoredId,cascadeProgress=null){
  const existing=[...this.wm.windows.values()].filter(w=>w.id.startsWith(prefix+'-popup-'));
  while(existing.length>=MAX_POPUPS||(!restoredId&&cascadeProgress===null&&this.wm.windows.size>=MAX_SAVED_WINDOWS)){
   // Only the later random popups rotate. The initial cascade remains until
   // individually dismissed, without widening the session's window budget.
   const replaceable=existing.find(w=>!Number.isInteger(w.boosterCascade));
   if(!replaceable)return;
   this.wm.close(replaceable.id);existing.splice(existing.indexOf(replaceable),1);
  }
  const id=restoredId||prefix+'-popup-'+(++this.sequence),width=360,height=150,stage=this.wm.stage;
  const w=this.dialog({id,title:this.copy.popupTitle,kind:'error',sound:false,width,height,
   x:Math.round(Math.random()*Math.max(0,stage.clientWidth-width)),y:Math.round(Math.random()*Math.max(0,stage.clientHeight-height)),
   message:this.copy.popup});
  w.boosterCascade=cascadeProgress===null?null:Math.round(cascadeProgress*(INITIAL_POPUPS-1));
  w.sessionCapture=()=>({boosterCascade:w.boosterCascade});
  if(cascadeProgress!==null){
   // Fit localized content first, then cascade in logical desktop coordinates.
   // Keep every window inside the stage, including at smaller desktop sizes.
   const progress=.5+.5*cascadeProgress;
   this.wm.position(w,Math.max(0,stage.clientWidth-w.width-8)*progress,Math.max(0,stage.clientHeight-w.height-8)*progress);
  }
  if(!restoredId)this.error.play();
 }
 suspend(){
  if(this.suspended||this.model.startedAt===null)return;
  this.suspended=true;this.model.pause(Date.now());
  this.suspendedAudio=this.pendingRestore?.audio||{voice:this.voice.snapshot(),music:this.music.snapshot()};
  clearInterval(this.timer);clearInterval(this.spamTimer);++this.popupGeneration;
  this.unlock?.();this.unlock=null;
  for(const sound of [...Object.values(this.voices),this.music,this.error])sound.stop();
 }
 resume(){
  if(!this.suspended)return;this.suspended=false;
  const audio=this.suspendedAudio;this.suspendedAudio=null;
  if(this.pendingRestore)return;
  this.activate();this.model.resume(Date.now());
  if(this.model.phase==='payload'){this.playTrack(this.music,'boosterMusic',audio?.music.position||0);this.startPopupTimer();}
  else if(this.model.phase==='voice')this.playTrack(this.voice,'boosterVoice',audio?.voice.position||0);
  this.syncLock();
 }
 reset(){
  if(this.resetting)return;this.resetting=true;
  clearInterval(this.timer);clearInterval(this.spamTimer);++this.popupGeneration;this.model.reset();this.requesting=false;this.pendingRestore=null;
  this.cascadeShown=0;this.legacyCascade=false;this.legacyCascadeCount=0;this.suspended=false;this.suspendedAudio=null;
  this.removeBanner?.();this.removeBanner=null;this.bannerDismissed=false;
  for(const sound of [...Object.values(this.voices),this.music,this.error])sound.stop();
  this.stopMelter?.();this.stopMelter=null;this.removeTray?.();this.removeTray=null;
  this.wm.stage.classList.remove('twitch-melting');
  delete this.wm.stage.dataset.boosterVoice;delete this.wm.stage.dataset.boosterMusic;
  for(const w of [...this.wm.windows.values()])if(w.id.startsWith(prefix))this.wm.close(w.id);
  this.unlock?.();this.unlock=null;
  this.resetting=false;this.onChange();
 }
}
