import {el} from '../dom.js';
import {createPlayer} from './audio.js';
import {normalizePlayerState,nextTrackId,visibleTracks,clockText,SPECTRUM_MODES,songInformation,outputLevel,bitmapText,songInformationLines,centeredBitmapX} from './model.js';
import {drawStereoSpectrum,drawOutputMeter} from './spectrum.js';

const PLAYER='modplug-player',PLAYLIST='modplug-playlist',ABOUT='modplug-about',SETUP='modplug-setup';
const DEFAULT_ICON='/shared/modplug-player/assets/original-icon-1-32.png';
const btn=(text,label,action,extra={})=>el('button',{type:'button',class:'modplug-button',text,'data-hint':label,'aria-label':label,onclick:action,...extra});
const disabled=(text,label=text)=>btn(text,label+' (not available)',null,{disabled:true});
const desktopButton=(text,label,action)=>btn(text,label,action,{class:'xp-button'});
const boundedTracks=data=>(Array.isArray(data)?data:data?.tracks||[]).slice(0,10000).filter(track=>
 typeof track?.id==='string'&&track.id.length<=128&&typeof track.url==='string'&&track.url.startsWith('/shared/modplug-player/')&&!track.url.includes('..')&&
 typeof track.name==='string'&&['XM','MOD','IT','S3M'].includes(String(track.format).toUpperCase()));

export function createModPlugPlayer({wm,tray,tracks:providedTracks,manifestUrl='/shared/modplug-player/tracks.json',icon=DEFAULT_ICON}={}){
 let tracks=[],state=normalizePlayerState({},[]),engine=null,engineState={status:'idle',position:0,duration:0},loadPromise=null,restoration=null;
 let view=null,listView=null,frame=0,lastPaint=0,lastSave=0,contextMenu=null,disposed=false,handlingEnd=false,restorePositionPending=false,lifecycle=0,playIntent=0;
 const left=new Uint8Array(64),right=new Uint8Array(64),waveLeft=new Float32Array(2048),waveRight=new Float32Array(2048);
 let infoStarted=0,infoText='',infoLines=[],meterLevel=0,prefetchTarget=null,prefetchFrom=null,prefetchShuffle=false;
 const trayControls=new Map();
 const lcdFont=new Image();lcdFont.src='/shared/modplug-player/assets/lcdscreen-display.png';lcdFont.addEventListener('load',()=>paint());
 const changed=()=>wm.changed();
 const selected=()=>tracks.find(track=>track.id===state.trackId)||tracks[0];
 const ensureTracks=async()=>{
  loadPromise??=(async()=>{
   const source=providedTracks??await fetch(manifestUrl,{credentials:'same-origin'}).then(response=>{if(!response.ok)throw Error('The music library could not be opened.');return response.json();});
   const entries=boundedTracks(source);if(!entries.length)throw Error('The music library is empty.');
   engine?.setCatalogue(entries);tracks=entries;
   state=normalizePlayerState(state,tracks);
  })().catch(error=>{
   loadPromise=null;
   const previous=engine;engine=null;previous?.dispose();
   engineState={...engineState,status:'error',error:String(error.message||error)};paint();throw error;
  });
  await loadPromise;return tracks;
 };
 const alive=(epoch,intent)=>!disposed&&view&&epoch===lifecycle&&(intent===undefined||intent===playIntent);
 const getAudio=epoch=>{
  if(!engine){const audio=createPlayer({tracks,onstate:next=>{if(engine===audio&&alive(epoch))audioState(next);}});engine=audio;audio.setVolume(state.volume);}
  return engine;
 };
 const ensureAudio=async(epoch=lifecycle,intent,prime=false)=>{
  if(prime&&alive(epoch,intent))getAudio(epoch).primeOutput();
  await ensureTracks();return alive(epoch,intent)?getAudio(epoch):null;
 };
 function applyRestoredState(epoch=lifecycle){
  if(restoration?.epoch===epoch)return restoration.promise;
  const task={epoch};restoration=task;
  task.promise=(async()=>{
   await ensureTracks();if(!alive(epoch))return;const position=state.position,id=state.trackId;
   const audio=await ensureAudio(epoch);if(!restorePositionPending||!audio||!alive(epoch))return;
   restorePositionPending=false;task.loading=true;await audio.load(id);if(!task.loading||!alive(epoch)||engine!==audio)return;
   const result=await audio.seek(position);
   if(task.loading&&alive(epoch)&&engine===audio){
    state.position=result.position;task.loading=false;audio.setVolume(state.volume);
   }
  })().catch(()=>{if(task.loading&&alive(epoch))restorePositionPending=true;}).finally(()=>{if(restoration===task)restoration=null;if(alive(epoch)){paint();paintPlaylist();}});
  return task.promise;
 }
 function audioState(next){
  const before=engineState.status;engineState=next;
  if(next.trackId&&next.trackId!==state.trackId)resetInformation();
  if(!next.audioStarted)meterLevel=0;
  if(next.trackId&&tracks.some(track=>track.id===next.trackId))state.trackId=next.trackId;
  if(!restoration?.loading&&next.trackId===state.trackId&&Number.isFinite(next.position))state.position=next.position;
  paint();
  if(next.status==='ended'&&before!=='ended'&&!handlingEnd){handlingEnd=true;advance(1,true).finally(()=>{handlingEnd=false;});}
  if(before!==next.status)changed();
  warmNextTrack();
 }
 function warmNextTrack(){
  if(!engine?.loaded||!tracks.length)return;
  if(prefetchFrom===state.trackId&&prefetchShuffle===state.shuffle)return;
  prefetchFrom=state.trackId;prefetchShuffle=state.shuffle;
  prefetchTarget=nextTrackId(tracks,state.trackId,{shuffle:state.shuffle});
  engine.prefetch?.(prefetchTarget);
 }
 async function playTrack(id=state.trackId,{remember=true,epoch=lifecycle,intent=++playIntent,prime=true}={}){
  try{const audio=await ensureAudio(epoch,intent,prime);if(!audio||!alive(epoch,intent))return;const track=tracks.find(item=>item.id===id)||selected();if(!track)return;
   resetInformation();
   if(remember&&state.trackId!==track.id){state.history.push(state.trackId);state.history=state.history.filter(Boolean).slice(-128);}
   if(restoration)restoration.loading=false;restorePositionPending=false;
   state.trackId=state.selectionId=track.id;state.position=0;await audio.play(track.id);if(alive(epoch)&&engine===audio){paintPlaylistSelection();changed();}
  }catch(error){if(error?.name==='AbortError'||!alive(epoch,intent))return;engineState={...engineState,status:'error',error:String(error.message||error)};paint();}
 }
 async function play(prime=true){
  const epoch=lifecycle,intent=++playIntent;
  try{const audio=await ensureAudio(epoch,intent,prime);if(!audio||!alive(epoch,intent))return;await applyRestoredState(epoch);if(!alive(epoch,intent)||engine!==audio)return;
   if(audio.state?.trackId===state.trackId&&['paused','ready','stopped'].includes(audio.state.status)){await audio.resume();}
   else if(audio.state?.status!=='playing')await playTrack(state.trackId,{epoch,intent,prime:false});
  }catch(error){if(error?.name==='AbortError'||!alive(epoch,intent))return;engineState={...engineState,status:'error',error:String(error.message||error)};paint();}
 }
 async function advance(direction,automatic=false){
  const epoch=lifecycle,intent=++playIntent;
  try{
   const audio=await ensureAudio(epoch,intent,!automatic);if(!audio||!alive(epoch,intent))return;
   const id=direction>0&&state.shuffle&&!(automatic&&state.repeat)&&prefetchFrom===state.trackId&&prefetchShuffle===state.shuffle
    ?prefetchTarget:nextTrackId(tracks,state.trackId,{direction,automatic,repeat:state.repeat,shuffle:state.shuffle,history:state.history});
   if(!id)return;
   if(direction<0&&state.shuffle)state.history.pop();
   await playTrack(id,{remember:direction>0,epoch,intent,prime:false});
  }catch{}
 }
 function pausePlayback(){++playIntent;engine?.pause();if(view&&(!engine||engineState.status==='idle')){engineState={...engineState,status:'paused'};paint();}changed();}
 function pause(){if(engineState.status==='playing')pausePlayback();else if(['paused','ready'].includes(engineState.status))play();}
 function stop(){++playIntent;restorePositionPending=false;if(restoration)restoration.loading=false;prefetchFrom=null;resetInformation();engine?.stop();state.position=0;paint();changed();}
 function seek(seconds){if(!engine||!Number.isFinite(seconds))return;if(restoration)restoration.loading=false;Promise.resolve(engine.seek(Math.max(0,Math.min(engineState.duration||0,seconds)))).catch(()=>{});changed();}
 function toggle(name){state[name]=!state[name];warmNextTrack();paint();changed();}
 function setSpectrum(mode){if(!SPECTRUM_MODES.includes(mode))return;state.spectrum=mode;if(mode!=='hidden')state.stereoSpectrum=mode==='stereo';paint();changed();}
 function removeTrayControls(){for(const control of trayControls.values())control.remove();trayControls.clear();}
 function syncTrayControls(){
  if(!tray||!view||!state.taskbarControls||disposed){removeTrayControls();return;}
  const busy=engineState.status==='loading',playing=engineState.status==='playing';
  for(const [kind,label,activate] of [['next','Next track',()=>advance(1)],['play',playing?'Pause':'Play',()=>engineState.status==='playing'?pause():play()],['stop','Stop',stop]]){
   const id=PLAYER+'-'+kind;let control=trayControls.get(kind);
   if(!control||!tray.get(id)){
    control={remove:tray.add({id,label:'ModPlug Player: '+label,icon,activate})};
    const button=tray.get(id);button.classList.add('modplug-tray-control');button.dataset.transport=kind;
    button.querySelector('img')?.remove();button.append(el('span',{class:'modplug-tray-glyph','aria-hidden':'true'},el('i'),el('i')));
    trayControls.set(kind,control);
   }
   const button=tray.get(id);button.disabled=(!tracks.length||(kind==='play'&&busy))&&!(kind==='play'&&restoration);button.dataset.playing=String(playing);
   tray.update(id,{label:'ModPlug Player: '+label});
  }
 }
 function resetInformation(){state.showInfo=false;infoStarted=0;infoText='';infoLines=[];}
 async function toggleInformation(){
  const epoch=lifecycle;state.showInfo=!state.showInfo;infoStarted=performance.now();infoText='';paint();changed();
  if(state.showInfo){try{const audio=await ensureAudio(epoch);if(state.showInfo&&audio&&alive(epoch)&&!audio.loaded&&audio.state.status!=='loading'){await audio.load(state.trackId);if(alive(epoch))paint();}}catch(error){if(error?.name!=='AbortError'&&alive(epoch))paint();}}
 }
 function closeMenu(){contextMenu?.remove();contextMenu=null;document.removeEventListener('pointerdown',outsideMenu,true);document.removeEventListener('keydown',menuKey,true);}
 function outsideMenu(event){if(!contextMenu?.contains(event.target))closeMenu();}
 function menuKey(event){
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeMenu();view?.body.focus({preventScroll:true});return;}
  if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&contextMenu){event.preventDefault();event.stopPropagation();const items=[...contextMenu.querySelectorAll('button')],index=items.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next]?.focus();}
 }
 function spectrumMenu(event){
  event.preventDefault();event.stopPropagation();closeMenu();
  contextMenu=el('div',{class:'modplug-spectrum-menu',role:'menu','aria-label':'Spectrum display'});
  if(state.spectrum==='hidden')contextMenu.append(btn('Show spectrum','Show spectrum',()=>{setSpectrum(state.stereoSpectrum?'stereo':'mono');closeMenu();}));
  for(const [mode,label] of [['stereo','Stereo'],['mono','Mono'],['hidden','Hide']])contextMenu.append(btn(label,label,()=>{setSpectrum(mode);closeMenu();},{role:'menuitemradio','aria-checked':String(state.spectrum===mode)}));
  document.body.append(contextMenu);Object.assign(contextMenu.style,{left:Math.max(0,Math.min(event.clientX,innerWidth-contextMenu.offsetWidth-4))+'px',top:Math.max(0,Math.min(event.clientY,innerHeight-contextMenu.offsetHeight-4))+'px'});
  document.addEventListener('pointerdown',outsideMenu,true);document.addEventListener('keydown',menuKey,true);contextMenu.querySelector('button').focus({preventScroll:true});
 }
 function transport(kind,label,action){return btn('',label,action,{class:'modplug-button modplug-transport mp-'+kind,'data-action':kind});}
 function dragBody(w){
  w.node.addEventListener('pointerdown',event=>{
   if(event.button!==0||event.target.closest('.window-titlebar,button,input,select,textarea,a')||wm.children(w.id).length)return;
   const start={x:event.clientX,y:event.clientY,wx:w.x,wy:w.y};let moved=false;
   const doc=w.node.ownerDocument;
   const move=e=>{if(e.pointerId!==event.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(!moved&&Math.hypot(dx,dy)<3)return;if(!moved)w.node.setPointerCapture(event.pointerId);moved=true;e.preventDefault();wm.position(w,start.wx+dx/wm.scale(),start.wy+dy/wm.scale());};
   const end=e=>{if(e.pointerId!==event.pointerId)return;doc.removeEventListener('pointermove',move);doc.removeEventListener('pointerup',end);doc.removeEventListener('pointercancel',end);if(w.node.hasPointerCapture(event.pointerId))w.node.releasePointerCapture(event.pointerId);if(moved){w.draggedUntil=performance.now()+200;changed();}};
   doc.addEventListener('pointermove',move);doc.addEventListener('pointerup',end);doc.addEventListener('pointercancel',end);
  });
 }
 function applyLayout(){
  if(!view)return;const hidden=state.spectrum==='hidden',height=state.compact?22:hidden?130:178;
  view.w.node.classList.toggle('compact-mode',state.compact);view.w.node.classList.toggle('spectrum-hidden',hidden);
  view.body.hidden=state.compact;view.spectrum.hidden=hidden;
  view.compactButton.setAttribute('aria-label',state.compact?'Expand ModPlug Player':'Compact ModPlug Player');view.compactButton.setAttribute('aria-pressed',String(state.compact));
  if(view.w.height!==height)wm.setBounds(view.w,{x:view.w.x,y:view.w.y,width:416,height});
 }
 function launch({restoring=false}={}){
  if(wm.windows.has(PLAYER)){wm.restore(PLAYER);return wm.windows.get(PLAYER);}
  resetInformation();
  const epoch=++lifecycle,intent=++playIntent;
  if(!restoring){restorePositionPending=false;state.position=0;}
  const w=wm.open({id:PLAYER,title:'ModPlug Player',width:416,height:state.compact?22:state.spectrum==='hidden'?130:178,className:'xp-dialog modplug-window modplug-main',icon,captionIcon:icon,processId:PLAYER,processName:'ModPlug.exe',processMemory:12400,onClose:()=>{
   ++lifecycle;++playIntent;view=null;restoration=null;restorePositionPending=false;handlingEnd=false;resetInformation();cancelAnimationFrame(frame);closeMenu();removeTrayControls();
   const previous=engine;engine=null;previous?.dispose();prefetchTarget=prefetchFrom=null;engineState={status:'stopped',position:0,duration:0};state.position=0;
   for(const id of [PLAYLIST,ABOUT,SETUP])if(wm.windows.has(id))wm.close(id);
  }});
  w.sessionRecipe={type:'modplug-player'};w.sessionFieldsReady=true;
  const captionControls=w.chrome.querySelector('.window-controls'),compactButton=el('button',{class:'system-button compact-toggle','aria-label':'Compact ModPlug Player',onclick:()=>toggle('compact')});captionControls.insertBefore(compactButton,captionControls.querySelector('.close'));
  const miniTime=el('span',{class:'modplug-mini-time',text:'00:00'}),miniButtons={};
  const miniTools=el('div',{class:'modplug-mini-tools'},miniTime);
  for(const [kind,label,action] of [['stop','Stop (compact)',stop],['play','Play (compact)',()=>engineState.status==='playing'?pause():play()],['previous','Previous track (compact)',()=>advance(-1)],['next','Next track (compact)',()=>advance(1)]]){miniButtons[kind]=btn('',label,action,{class:'modplug-mini-button','data-mini':kind});miniTools.append(miniButtons[kind]);}
  w.chrome.append(miniTools);dragBody(w);
  const body=el('div',{class:'modplug-body',tabIndex:0,oncontextmenu:spectrumMenu}),lcd=el('div',{class:'modplug-lcd',role:'button',tabIndex:0,'aria-label':'Song information','aria-pressed':String(state.showInfo),'data-hint':'Double-click to scroll song information',ondblclick:()=>{if(!(performance.now()<w.draggedUntil))toggleInformation();}});
  const songCount=el('span'),order=el('span',{class:'modplug-order'}),elapsed=el('span',{class:'modplug-time',text:'00:00'}),title=el('span',{class:'modplug-song-title',text:'ModPlug Player'}),length=el('span',{text:'00:00'}),details=el('span'),format=el('span',{class:'modplug-format'});
  const seekbar=el('input',{type:'range',min:0,max:1,step:.1,value:0,class:'modplug-seek','aria-label':'Track position',disabled:true});
  // The player bookmark owns this asynchronous control, including old sessions.
  seekbar.dataset.sessionExclude='true';
  seekbar.addEventListener('input',()=>seek(Number(seekbar.value)));
  const lcdCanvas=el('canvas',{width:342,height:20,hidden:true,'aria-hidden':'true'}),clockCanvas=el('canvas',{class:'modplug-clock',width:50,height:20,hidden:true,'aria-hidden':'true'}),songLine=el('div',{class:'modplug-lcd-song'},title,lcdCanvas);
  const timePanel=el('div',{class:'modplug-lcd-time'},el('span',{text:'MIN SEC'}),elapsed,clockCanvas);
  lcd.append(timePanel,el('fieldset',{class:'modplug-lcd-song-field'},el('legend',{class:'modplug-lcd-legend'},songCount,order,length),songLine),el('div',{class:'modplug-lcd-bottom'},details,format,el('span',{text:'AGC'}),el('span',{text:'HQ'})));
  const controls=el('div',{class:'modplug-controls'}),buttons={};
  const add=(node,column,row,span=1)=>{
   Object.assign(node.style,{left:((column-1)*40)+'px',top:(column<=5?[0,24,42][row-1]:(row-1)*20)+'px',width:(span*40)+'px',height:(column<=5?[24,16,18][row-1]:20)+'px'});
   const spriteY=column<=5?(row===1?0:row===2?72:null):[0,40,80][row-1];
   if(spriteY!==null){node.classList.add('modplug-sprite');const spriteX=row===3&&column>=6&&column<=8?{6:240,7:280,8:200}[column]:40*(column-1);node.style.setProperty('--sprite-x',(-spriteX)+'px');node.style.setProperty('--sprite-y',(-spriteY)+'px');node.style.setProperty('--sprite-down-y',(-(spriteY+(column<=5?(row===1?24:16):20)))+'px');}
   controls.append(node);return node;
  };
  add(disabled('Open'),1,1);buttons.play=add(transport('play','Play',()=>play()),2,1,2);buttons.pause=add(transport('pause','Pause',pause),4,1);buttons.stop=add(transport('stop','Stop',stop),5,1);
  add(disabled('Info'),6,1);buttons.repeat=add(btn('Repeat','Repeat current song',()=>toggle('repeat'),{'aria-pressed':'false','data-action':'repeat'}),7,1);add(disabled('Save As'),8,1);add(disabled('Delete'),9,1);
  add(btn('Setup','ModPlug Player Setup',()=>setup()),1,2);buttons.rewind=add(transport('rewind','Seek backward 10 seconds',()=>seek(state.position-10)),2,2);buttons.forward=add(transport('forward','Seek forward 10 seconds',()=>seek(state.position+10)),3,2);buttons.previous=add(transport('previous','Previous track',()=>advance(-1)),4,2);buttons.next=add(transport('next','Next track',()=>advance(1)),5,2);
  add(disabled('Details'),6,2);buttons.shuffle=add(btn('Shuffle','Shuffle playlist',()=>toggle('shuffle'),{'aria-pressed':'false','data-action':'shuffle'}),7,2);add(disabled('Save List'),8,2);add(disabled('Clear'),9,2);
  const volume=el('input',{type:'range',min:0,max:1,step:.01,value:state.volume,class:'modplug-volume','aria-label':'Volume','aria-orientation':'vertical'});volume.addEventListener('input',()=>{state.volume=Number(volume.value);engine?.setVolume(state.volume);changed();});controls.append(seekbar,volume);
  add(btn('About','About ModPlug Player',about),6,3);add(btn('Playlist','Open playlist',playlist),7,3);add(disabled('Save Wav'),8,3);add(disabled('Remove'),9,3);
  const meter=el('canvas',{class:'modplug-meter',width:18,height:54,'aria-label':'Global output level'});controls.append(meter);
  const spectrum=el('div',{class:'modplug-spectrum',oncontextmenu:spectrumMenu,tabIndex:0,'aria-label':'Spectrum display. Right-click for Stereo, Mono or Hide.'}),canvas=el('canvas',{width:403,height:45});
  spectrum.append(canvas);
  spectrum.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){const r=spectrum.getBoundingClientRect();spectrumMenu({preventDefault:()=>event.preventDefault(),stopPropagation:()=>event.stopPropagation(),clientX:r.left+8,clientY:r.top+8});}});
  body.append(lcd,controls,spectrum);w.content.append(body);view={w,body,lcd,songCount,order,elapsed,title,length,details,format,seekbar,buttons,volume,canvas,spectrum,meter,lcdCanvas,clockCanvas,timePanel,songLine,compactButton,miniTime,miniButtons};
  w.ready=(restoring?applyRestoredState(epoch):playTrack(undefined,{remember:false,epoch,intent})).then(()=>{if(alive(epoch)){paint();paintPlaylist();}}).catch(()=>{});paint();frame=requestAnimationFrame(animate);return w;
 }
 function paint(){
  syncTrayControls();
  if(!view)return;const track=selected(),index=tracks.indexOf(track),busy=engineState.status==='loading';
  view.songCount.textContent='SONG—'+String(Math.max(0,index+1)).padStart(3,'0')+'of'+String(tracks.length).padStart(3,'0');
  view.order.textContent=String(Math.max(0,engineState.order||0)).padStart(3,'0')+'/'+String(engineState.orders||0).padStart(3,'0');
  view.elapsed.textContent=clockText(state.position);view.length.textContent='-'+clockText(Math.max(0,(engineState.duration||0)-state.position));
  view.title.textContent=engineState.status==='error'?'Unable to play this song':engineState.status==='loading'?'Loading…':engineState.title||track?.title||track?.name||'ModPlug Player';
  view.title.dataset.hint=engineState.error||view.title.textContent;
  view.lcd.setAttribute('aria-pressed',String(state.showInfo));
  const information=songInformation(track,engineState),lcdInformation=bitmapText((engineState.title||track?.title||track?.name||'')+'\n'+(engineState.infoText||information));if(lcdInformation!==infoText){infoText=lcdInformation;infoLines=songInformationLines(track,engineState);infoStarted=performance.now();}
  view.lcd.dataset.hint=state.showInfo?information:'Double-click to scroll song information';drawLcd(performance.now());
  view.details.textContent=((engineState.sampleRate||48000)/1000).toFixed(1).replace(/\.0$/,'')+'kHz '+(engineState.outputBits||32)+'Bit Stereo CPU:'+Math.round(engineState.renderCPU||0)+'%';
  view.details.dataset.hint='Audio output configuration and tracker decoder CPU load';
  view.format.textContent=String(engineState.activeChannels||0).padStart(2,'0')+'/'+String(engineState.channels||track?.channels||0).padStart(2,'0')+'Chn '+(engineState.format||track?.format||'');
  view.buttons.pause.disabled=!tracks.length||busy;view.buttons.play.disabled=view.buttons.pause.disabled&&!restoration&&engineState.status!=='error';
  for(const name of ['stop','previous','next'])view.buttons[name].disabled=!tracks.length;
  view.buttons.pause.setAttribute('aria-pressed',String(engineState.status==='paused'));view.buttons.play.setAttribute('aria-pressed',String(engineState.status==='playing'));
  view.buttons.stop.setAttribute('aria-pressed',String(engineState.status==='stopped'));
  view.buttons.repeat.setAttribute('aria-pressed',String(state.repeat));view.buttons.shuffle.setAttribute('aria-pressed',String(state.shuffle));
  const canSeek=engineState.duration>0&&['ready','playing','paused','ended'].includes(engineState.status);
  for(const name of ['rewind','forward'])view.buttons[name].disabled=!canSeek;
  view.seekbar.disabled=!canSeek;view.seekbar.max=engineState.duration||1;if(!view.seekbar.matches(':active'))view.seekbar.value=state.position;
  if(document.activeElement!==view.volume)view.volume.value=state.volume;
  view.miniTime.textContent=clockText(state.position);view.miniButtons.play.dataset.playing=String(engineState.status==='playing');view.miniButtons.play.dataset.hint=(engineState.status==='playing'?'Pause':'Play')+' (compact)';view.miniButtons.play.setAttribute('aria-label',view.miniButtons.play.dataset.hint);
  for(const key of ['play','stop'])view.miniButtons[key].setAttribute('aria-pressed',String(key==='play'?engineState.status==='playing':engineState.status==='stopped'));
  for(const button of Object.values(view.miniButtons))button.disabled=!tracks.length;
  view.miniButtons.play.disabled=view.buttons.play.disabled;
  applyLayout();
  const caption='ModPlug Player'+(track?' - '+track.name:'');if(view.w.title!==caption)wm.setTitle(PLAYER,caption);
  view.w.chrome.querySelector('.window-title').textContent=state.compact?engineState.title||track?.title||track?.name||'ModPlug Player':caption;
 }
 function drawLcd(now){
  if(!view||!lcdFont.complete||!lcdFont.naturalWidth)return;
  view.lcdCanvas.hidden=view.clockCanvas.hidden=false;view.songLine.classList.add('bitmap-ready');view.timePanel.classList.add('bitmap-ready');
  const draw=(canvas,rows)=>{const context=canvas.getContext('2d');context.imageSmoothingEnabled=false;context.fillStyle='#80b800';context.fillRect(0,0,canvas.width,20);for(const {value,x=0,y=0} of rows){for(let index=0;index<Math.min(34,value.length);index++){const code=value.charCodeAt(index),n=(code>=32&&code<128?code:63)-32;context.drawImage(lcdFont,(n%32)*10,60+Math.floor(n/32)*20,10,20,x+index*10,y,10,20);}}};
  draw(view.clockCanvas,[{value:view.elapsed.textContent}]);
  if(state.showInfo){const distance=Math.max(0,now-infoStarted)*.025,cycle=Math.max(1,infoLines.length),row=Math.floor(distance/22)%cycle,y=-Math.floor(distance%22);draw(view.lcdCanvas,[{value:infoLines[row]||'',y},{value:infoLines[(row+1)%cycle]||'',y:y+22}].map(line=>({...line,x:centeredBitmapX(line.value,view.lcdCanvas.width)})));}
  else draw(view.lcdCanvas,[{value:bitmapText(view.title.textContent),x:centeredBitmapX(view.title.textContent,view.lcdCanvas.width)}]);
 }
 function drawSpectrum(){
  if(!view)return;left.fill(0);right.fill(0);engine?.getSpectrum(left,right);
  drawStereoSpectrum(view.canvas,left,right,state.spectrum);
  waveLeft.fill(0);waveRight.fill(0);engine?.getWaveform(waveLeft,waveRight);
  meterLevel=engineState.audioStarted?Math.max(outputLevel(waveLeft,waveRight),meterLevel*.82):0;drawOutputMeter(view.meter,meterLevel);
 }
 function animate(now){
  if(!view)return;
  if(!view.w.minimized&&!view.w.node.hidden&&!state.compact&&now-lastPaint>40){lastPaint=now;drawSpectrum();if(state.showInfo)drawLcd(now);}
  if(engineState.status==='playing'&&now-lastSave>2000){lastSave=now;changed();}
  frame=requestAnimationFrame(animate);
 }
 function playlist(options){
  launch(options);if(wm.windows.has(PLAYLIST)){wm.restore(PLAYLIST);return wm.windows.get(PLAYLIST);}
  const w=wm.open({id:PLAYLIST,title:'ModPlug Player Playlist - Xylitol_xylibox.mol',width:530,height:410,minWidth:350,minHeight:240,className:'xp-dialog modplug-window modplug-playlist',icon,captionIcon:icon,processId:PLAYER,processName:'ModPlug.exe',resizable:true,onClose:()=>{listView=null;}});
  w.sessionRecipe={type:'modplug-playlist'};w.sessionFieldsReady=true;
  const search=el('input',{type:'search',value:state.query,maxLength:120,'aria-label':'Search playlist',placeholder:'Find a song…'}),header=el('div',{class:'modplug-playlist-heading'},el('span',{text:'Song'}),el('span',{text:'Type'}),el('span',{text:'Size'}));
  const rows=el('div',{class:'modplug-track-list',role:'listbox','aria-label':'Music playlist',tabIndex:0}),count=el('span'),previous=desktopButton('◀','Previous playlist page',()=>{state.page--;paintPlaylist();changed();}),next=desktopButton('▶','Next playlist page',()=>{state.page++;paintPlaylist();changed();});
  const body=el('div',{class:'modplug-playlist-body'},el('div',{class:'modplug-playlist-search'},el('label',{text:'Playlist: '},search)),header,rows,el('div',{class:'modplug-playlist-footer'},count,previous,next,desktopButton('Play','Play selected song',()=>playTrack(state.selectionId)),desktopButton('Close','Close playlist',()=>wm.close(PLAYLIST))));
  search.addEventListener('input',()=>{const query=search.value.slice(0,120);if(query!==state.query){state.page=0;listView.pendingScroll=null;}state.query=query;paintPlaylist();changed();});
  rows.addEventListener('keydown',event=>{const entries=[...rows.children],current=entries.findIndex(row=>row.dataset.trackId===state.selectionId);let index;
   if(event.key==='ArrowDown')index=Math.min(entries.length-1,current+1);if(event.key==='ArrowUp')index=Math.max(0,current-1);if(event.key==='Home')index=0;if(event.key==='End')index=entries.length-1;
   if(index!==undefined&&entries[index]){event.preventDefault();entries[index].click();entries[index].scrollIntoView({block:'nearest'});}if(event.key==='Enter'){event.preventDefault();playTrack(state.selectionId);}
  });
  w.content.append(body);listView={w,search,rows,count,previous,next};w.ready=ensureTracks().then(paintPlaylist).catch(()=>{});
  w.sessionCapture=()=>({scrollTop:listView?.pendingScroll?.top??rows.scrollTop});
  w.sessionRestore=(data,scroll)=>{
   const index=[...w.content.querySelectorAll('*')].indexOf(rows);
   const top=data.scrollTop??scroll?.find(item=>item?.i===index)?.y;
   if(Number.isFinite(top)&&top>0){if(tracks.length)rows.scrollTop=top;else listView.pendingScroll={top,query:state.query,page:state.page};}
  };
  paintPlaylist();return w;
 }
 function paintPlaylist(){
  if(!listView)return;const page=visibleTracks(tracks,state.query,state.page);
  if(tracks.length)state.page=page.page;
  if(document.activeElement!==listView.search)listView.search.value=state.query;
  listView.rows.replaceChildren(...page.tracks.map(track=>{
   const row=el('div',{class:'modplug-track',role:'option','data-track-id':track.id,'aria-selected':String(track.id===state.selectionId)},el('span',{text:track.name,'data-hint':track.name}),el('span',{text:track.format}),el('span',{text:Math.ceil(track.bytes/1024)+' KB'}));
   row.addEventListener('click',()=>{state.selectionId=track.id;listView.rows.focus({preventScroll:true});paintPlaylistSelection();changed();});row.addEventListener('dblclick',()=>playTrack(track.id));return row;
  }));
  listView.count.textContent=page.count?`${page.offset+1}–${page.offset+page.tracks.length} of ${page.count} songs`:'No songs found';listView.previous.disabled=page.page===0;listView.next.disabled=page.page===page.pages-1;
  const pending=listView.pendingScroll;
  if(pending&&tracks.length){if(pending.query===state.query&&pending.page===page.page)listView.rows.scrollTop=pending.top;listView.pendingScroll=null;}
 }
 function paintPlaylistSelection(){if(listView)for(const row of listView.rows.children)row.setAttribute('aria-selected',String(row.dataset.trackId===state.selectionId));}
 function setup(options){
  launch(options);if(wm.windows.has(SETUP)){wm.restore(SETUP);return wm.windows.get(SETUP);}
  const w=wm.open({id:SETUP,title:'ModPlug Player Setup',width:318,height:192,owner:PLAYER,minimize:false,taskbar:false,className:'xp-dialog modplug-window modplug-setup',icon,captionIcon:icon,processId:PLAYER,processName:'ModPlug.exe'});
  w.sessionRecipe={type:SETUP};w.sessionFieldsReady=true;
  const initial=snapshot();let edited=false;
  const show=el('input',{type:'checkbox',class:'xp-checkbox',id:'modplug-show-spectrum',checked:initial.spectrum!=='hidden'}),stereo=el('input',{type:'checkbox',class:'xp-checkbox',id:'modplug-stereo-spectrum',checked:initial.stereoSpectrum}),taskbar=el('input',{type:'checkbox',class:'xp-checkbox',id:'modplug-taskbar-controls',checked:initial.taskbarControls});
  const pending=()=>show.checked!==(state.spectrum!=='hidden')||stereo.checked!==state.stereoSpectrum||taskbar.checked!==state.taskbarControls;
  const refresh=()=>{stereo.disabled=!show.checked;apply.disabled=!pending();};
  const commit=()=>{edited=true;const options={stereoSpectrum:stereo.checked,spectrum:show.checked?(stereo.checked?'stereo':'mono'):'hidden',taskbarControls:taskbar.checked};Object.assign(state,options);paint();refresh();changed();};
  const apply=desktopButton('Apply','Apply ModPlug Player Setup',commit);
  const body=el('div',{class:'modplug-setup-body'},el('div',{class:'modplug-setup-tabs',role:'tablist','aria-label':'ModPlug Player Setup'},el('button',{type:'button',role:'tab','aria-selected':'true','aria-controls':'modplug-display-settings',text:'Display'})),
   el('div',{class:'modplug-setup-panel',id:'modplug-display-settings',role:'tabpanel','aria-label':'Display'},el('label',{},show,'Show Spectrum Analyser'),el('label',{},stereo,'Stereo Spectrum'),el('label',{},taskbar,'Task Bar Controls')),
   el('div',{class:'modplug-setup-actions'},desktopButton('OK','Confirm ModPlug Player Setup',()=>{commit();wm.close(SETUP);}),desktopButton('Cancel','Cancel ModPlug Player Setup',()=>wm.close(SETUP)),apply));
  for(const input of [show,stereo,taskbar])input.addEventListener('change',()=>{edited=true;refresh();changed();});
  w.content.append(body);refresh();
  // Restore committed options before replaying the shared window field draft.
  w.ready=ensureTracks().then(()=>{if(wm.windows.get(SETUP)!==w||edited)return;show.checked=state.spectrum!=='hidden';stereo.checked=state.stereoSpectrum;taskbar.checked=state.taskbarControls;refresh();}).catch(()=>{});
  return w;
 }
 function about(options){
  launch(options);if(wm.windows.has(ABOUT)){wm.restore(ABOUT);return wm.windows.get(ABOUT);}
  const w=wm.open({id:ABOUT,title:'About ModPlug Player',width:440,height:210,parent:PLAYER,minimize:false,taskbar:false,className:'xp-dialog modplug-window modplug-about',icon,captionIcon:icon,processId:PLAYER,processName:'ModPlug.exe'});
  w.sessionRecipe={type:'modplug-about'};
  const body=el('div',{class:'modplug-about-body'},el('img',{class:'modplug-about-icon',src:icon,alt:'ModPlug Player',width:48,height:48}),el('div',{class:'modplug-about-credits'},
   el('p',{text:'ModPlug Player Version 1.46.02'}),el('p',{text:'Copyright © 1998-2002 Olivier Lapicque\nSupport: olivier@modplug.com'})),
   desktopButton('OK','Close About ModPlug Player',()=>wm.close(ABOUT)),el('p',{class:'modplug-original-url',text:'Get the latest updates at "http://www.modplug.com"'}),
   el('div',{class:'modplug-about-simulation'},el('p',{text:'A simulated desktop recreation of the original player, with real playback of the included music. Original player and music belong to their respective creators.'}),el('a',{href:'https://github.com/ModPlugPlayer/ModPlugPlayer',target:'_blank',rel:'noopener noreferrer',text:'ModPlug Player project on GitHub'}),' · ',el('a',{href:'/shared/modplug-player/assets/NOTICE.txt',target:'_blank',rel:'noopener',text:'Credits and notices'})));
  w.content.append(body);return w;
 }
 function restore(saved){
  if(!saved||typeof saved!=='object')return;
  state=normalizePlayerState(saved,tracks.length?tracks:null);restorePositionPending=true;
  if(view)view.w.ready=applyRestoredState().catch(()=>{});
 }
 function snapshot(){
  return normalizePlayerState(state,tracks.length?tracks:null);
 }
 function restoreWindow(saved){const id=typeof saved==='string'?saved:saved?.id||saved?.recipe?.type,options={restoring:true};if(id===PLAYLIST)return playlist(options);if(id===ABOUT)return about(options);if(id===SETUP)return setup(options);return launch(options);}
 function reset(){for(const id of [ABOUT,PLAYLIST,SETUP,PLAYER])if(wm.windows.has(id))wm.close(id);removeTrayControls();engine?.dispose();engine=null;state=normalizePlayerState({},tracks);restorePositionPending=false;changed();}
 function dispose(){reset();disposed=true;engine?.dispose();cancelAnimationFrame(frame);closeMenu();removeTrayControls();}
 return {entry:{id:PLAYER,name:'ModPlug Player',label:'ModPlug Player',file:'ModPlug.exe',icon,launch,desktopCell:{column:0,row:1}},launch,playlist,about,setup,pausePlayback,resumePlayback:()=>play(false),
  recoverAudio:reason=>engine?.recoverAudio(reason),snapshot,restore,restoreWindow,reset,dispose,get state(){return {...state,...engineState};}};
}
