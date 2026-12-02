import {blaMessages, renderBlaPage, BLA_SOUND} from '../bonus/bla/content.js';
import {showMessageBox} from '../message-box.js';
import {desktopAudio} from '../desktop-audio.js';

// Each alert belongs to the simulated IE process. Opening the next one after
// the close stack unwinds lets a process kill dispose of both windows first.
export function createBlaPage(wm) {
 const listeners=new Set();
 let current=null, suspended=false;
 const publish=()=>{for(const listener of listeners)listener(Boolean(current));};
 function play(page){
  if(current!==page||suspended||typeof Audio==='undefined')return;
  if(!page.audio){
   page.audio=new Audio(BLA_SOUND);
   page.audio.loop=true;
   page.volume=desktopAudio.bindMedia(page.audio,{wantsPlayback:()=>current===page&&!suspended});
  }
  if(page.audio.paused)void page.audio.play().catch(()=>{});
 }
 function draw(page){
  const {w,recipe,messages,onReturn}=page;
  const content=renderBlaPage(recipe.language,()=>{if(current===page&&!w.blockUserClose)onReturn();},recipe.index===messages.length);
  content.addEventListener('pointerdown',()=>play(page),{once:true});
  content.addEventListener('keydown',()=>play(page),{once:true});
  w.refs.get('page').replaceChildren(content);
  w.refs.get('status').textContent=recipe.index===messages.length?'Done':'Opening page...';
  w.refs.get('zone').textContent='My Computer';
 }
 function showAlert(page,restoring=false){
  if(current!==page||wm.windows.get(page.w.id)!==page.w)return;
  const {w,recipe,messages}=page;
  if(recipe.index===messages.length){
   w.blockUserClose=false;
   draw(page);
   wm.changed();
   return;
  }
  const dialog=showMessageBox(wm,{
   id:w.id+'-bla-alert',parent:w.id,modalScope:'application',captionIcon:null,
   title:'Microsoft Internet Explorer',kind:'warning',message:messages[recipe.index],
   sound:restoring?false:'warning',
   onClose(){
    queueMicrotask(()=>{
     if(current!==page||wm.windows.get(w.id)!==w)return;
     ++recipe.index;
     w.sessionRecipe={...w.sessionRecipe,bla:{...recipe}};
     showAlert(page);
    });
   }
  });
  // Only the parent recipe owns the sequence. A generic message-box restore
  // would lose its acknowledgement handler.
  dialog.sessionRecipe={type:'bla-alert'};
  dialog.node.addEventListener('pointerdown',()=>play(page),{once:true});
  dialog.node.addEventListener('keydown',()=>play(page),{once:true});
 }
 function detach(w){
  const page=current;
  if(!page||page.w!==w)return;
  current=null;
  w.blockUserClose=false;
  const {bla,...browserRecipe}=w.sessionRecipe;
  w.sessionRecipe=browserRecipe;
  if(wm.windows.has(w.id+'-bla-alert'))wm.close(w.id+'-bla-alert');
  if(page.audio){
   page.audio.pause();
   page.volume.dispose();
   page.audio.removeAttribute('src');
   page.audio.load();
  }
  publish();
 }
 return {
  get running(){return Boolean(current);},
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  open(w,saved,onReturn,restoring){
   if(current)detach(current.w);
   const language=saved?.language==='en'?'en':'fr',messages=blaMessages[language];
   const index=Number.isInteger(saved?.index)&&saved.index>=0&&saved.index<=messages.length?saved.index:0;
   const recipe={language,index};
   const page=current={w,recipe,messages,onReturn};
   w.sessionRecipe={...w.sessionRecipe,bla:{...recipe}};
   w.blockUserClose=index<messages.length;
   draw(page);
   if(w.blockUserClose)showAlert(page,restoring);
   if(!restoring)play(page);
   publish();
  },
  detach,
  stop(){suspended=false;if(current)wm.close(current.w.id);},
  suspend(){suspended=true;current?.audio?.pause();},
  resume(){suspended=false;if(current)play(current);}
 };
}
