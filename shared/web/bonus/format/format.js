import {el} from '../../dom.js';
import {showMessageBox} from '../../message-box.js';
import {createSystemSound} from '../../system-sound.js';
import {formatPlan,FormatTimeline,abbreviateFormatPath} from './model.js';
const ID='shared-bonus-format',icon='/shared/bonus/format/assets/format.svg';
export class FormatSimulation{
 constructor({wm,onChange,getFormatSession}){Object.assign(this,{wm,onChange,getFormatSession});this.running=false;this.sound=createSystemSound('/shared/bonus/format/assets/bios-error.wav');}
 launch(){
  if(this.running){if(this.wm.windows.has(ID))this.wm.restore(ID);return;}
  const session=this.getFormatSession();if(!session?.begin())return;
  this.running=true;this.sound.prepare();this.onChange();
  const warning=showMessageBox(this.wm,{id:ID,title:'Format 1.0',kind:'warning',width:420,closable:false,processId:ID,processName:'Format.exe',icon,captionIcon:icon,
   message:'Are you sure you want to format your hard drive?\n\nThis action will permanently delete your data and Windows installation.',buttons:['Yes','Yes'],onChoice:()=>this.start()});
  warning.sessionRecipe=null;
 }
 start(){
  if(!this.running||this.timeline)return;
  const session=this.getFormatSession(),width=Math.min(302,this.wm.stage.clientWidth-12);
  const w=this.wm.open({id:ID,title:'Formatting C: — Deleting Windows',width,height:180,minWidth:302,minHeight:180,className:'xp-dialog format-delete',closable:false,minimize:false,processId:ID,processName:'Format.exe',icon,captionIcon:icon});
  const path=el('div',{class:'format-path','aria-live':'polite',text:'Preparing to delete...'}),bar=el('div',{class:'format-progress-fill'}),progress=el('div',{class:'format-progress',role:'progressbar','aria-label':'Deletion progress','aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':0},bar);
  const lane=el('div',{class:'format-cancel-lane'}),cancel=el('button',{type:'button',class:'xp-button format-cancel',text:'Cancel',tabIndex:-1});
  let left=false;
  const move=side=>{left=side;cancel.style.left=left?'0':'calc(100% - 75px)';cancel.dataset.side=left?'left':'right';};
  const evade=event=>{
   if(!w.node.contains(event.target))return;
   const box=cancel.getBoundingClientRect(),area=lane.getBoundingClientRect(),margin=32*area.width/Math.max(1,lane.offsetWidth);
   const near=event.clientX>=box.left-margin&&event.clientX<=box.right+margin&&event.clientY>=box.top-margin&&event.clientY<=box.bottom+margin;
   if(!near)return;
   move(event.clientX>area.left+area.width/2);
   if(event.type==='pointerdown'&&event.clientY>=area.top&&event.clientY<=area.bottom){event.preventDefault();event.stopImmediatePropagation();}
  };
  // React to the approach, before a click can land. Hit testing never targets
  // the decoy button, even when the pointer jumps directly onto it.
  for(const type of ['pointermove','pointerdown'])window.addEventListener(type,evade,true);
  (w.disposers??=[]).push(()=>{for(const type of ['pointermove','pointerdown'])window.removeEventListener(type,evade,true);});
  for(const type of ['click','keydown','focus'])cancel.addEventListener(type,event=>{event.preventDefault();event.stopImmediatePropagation();move(!left);cancel.blur();});
  move(false);lane.append(cancel);
  w.content.append(el('img',{class:'format-animation',src:'/shared/bonus/format/assets/delete.gif',alt:'Files being deleted',draggable:false}),path,progress,lane);
  this.timeline=new FormatTimeline({plan:formatPlan(session.entries()),icons:session.iconIds(),erase:entry=>session.erase(entry),eraseFolders:entries=>session.eraseFolders(entries),eraseIcon:id=>session.eraseIcon(id),
   onFile:(entry,index,total)=>{const current=entry.kind==='shell'?entry.name:entry.path,contentWidth=path.clientWidth||Math.min(272,width-30);path.textContent=abbreviateFormatPath(current,Math.max(16,Math.floor(contentWidth/6)));path.dataset.hint=current;const percent=index===total?100:Math.min(99,Math.floor(index/Math.max(1,total)*100));bar.style.width=percent+'%';progress.setAttribute('aria-valuenow',percent);},
   onPhase:phase=>{w.node.dataset.phase=phase;
    if(phase==='taskbar'){session.closeApplications();session.removeTaskbar();}
    if(phase==='wallpaper')session.removeWallpaper();
    if(phase==='bios'){session.closeApplications();this.wm.close(ID);this.bios=el('section',{class:'format-bios',role:'alert','aria-label':'BIOS error'},el('div',{text:'Operating System not found'}),el('span',{class:'format-bios-cursor',text:'_','aria-hidden':'true'}));session.host.append(this.bios);void this.sound.play(state=>{if(this.bios)this.bios.dataset.soundState=state;});}
   }});this.timeline.start();
 }
 cancel(){
  if(this.recoveryPromise)return this.recoveryPromise;
  const session=this.getFormatSession();if(!session?.active)return Promise.resolve(true);
  this.restoring=true;this.timeline?.stop();this.sound.stop();this.onChange();
  this.recoveryPromise=(async()=>{try{await session.rollback();return !session.active;}finally{this.restoring=false;this.recoveryPromise=null;this.running=session.active;this.onChange();}})();
  return this.recoveryPromise;
 }
 snapshot(){return {phase:'idle'};}
 restore(){}
 reset(){this.timeline?.stop();this.timeline=null;this.sound.stop();this.bios?.remove();this.bios=null;this.running=false;this.wm.close(ID);this.onChange();}
 suspend(){}
 resume(){}
}
