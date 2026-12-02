import {el} from './dom.js';
import {focusSimulatedControl} from './desktop-menu.js';

// Shared single-value Windows input dialog. Classic client controls can be
// requested independently of the current desktop's window-frame theme.
export function showInputDialog(wm,{id,parent=null,title='',prompt='',value='',maxLength=1024,contentTheme,icon,className='',fieldId='Value',onSubmit=()=>{},onCancel=()=>{},onChange=()=>{},submitDelay=0,countdownLabel=seconds=>'Send in '+seconds,onCountdownStart=()=>{},onCountdownCapture=()=>undefined,onCountdownRestore=()=>{},canSubmit=()=>true}){
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 const frame=()=>document.documentElement.dataset.desktopTheme==='classic'?{width:286,height:126}:{width:288,height:135};
 let accepted=false,pending=false,remaining=0,paused=false,timer=null,previous=0,atZero=false;
 const delay=Number.isFinite(submitDelay)?Math.max(0,Math.min(30,submitDelay))*1000:0;
 const clear=()=>{if(timer!==null)clearTimeout(timer);timer=null;};
 const w=wm.open({id,parent,modalScope:'application',title,...frame(),icon,contentTheme,className:'xp-dialog shared-input-dialog '+className,minimize:false,taskbar:false,processId:false,onClose:()=>{clear();pending=false;if(!accepted)onCancel();}});
 const input=el('input',{id:id+'-value',type:'text',value:String(value).slice(0,maxLength),maxLength,'data-control':fieldId,'aria-label':prompt});
 const accept=()=>{if(!canSubmit()){wm.close(id);return;}accepted=true;const result=input.value.slice(0,maxLength),active=wm.active,wasPending=pending;wm.close(id);if(wasPending&&active!==id&&wm.windows.has(active))wm.focus(active);onSubmit(result);};
 const paint=()=>{ok.disabled=pending;ok.textContent=pending?countdownLabel(Math.ceil(remaining/1000)):'OK';input.readOnly=pending;};
 const release=()=>{if(w.parent){w.owner=w.parent;w.parent=null;w.node.setAttribute('aria-modal','false');w.opener?.classList.remove('modal-trigger');wm.refreshBlocked?.();}paint();};
 const tick=()=>{
  timer=null;if(!pending||paused||!w.node.isConnected)return;
  const now=Date.now(),elapsed=Math.max(0,now-previous);previous=now;
  // Restoration and power screens suspend elapsed time instead of catching up.
  if(!wm.stage.inert&&!wm.stage.closest?.('[inert]')){
   if(remaining===0&&atZero){accept();return;}
   remaining=Math.max(0,remaining-elapsed);atZero=remaining===0;paint();wm.changed();
  }
  timer=setTimeout(tick,100);
 };
 const arm=()=>{clear();previous=Date.now();if(pending&&!paused)timer=setTimeout(tick,100);};
 const submit=()=>{if(pending)return;if(!delay){accept();return;}if(onCountdownStart()===false)return;pending=true;remaining=delay;atZero=false;release();arm();wm.changed();};
 const ok=el('button',{class:'xp-button',text:'OK',onclick:submit});
 const cancel=el('button',{class:'xp-button',text:'Cancel',onclick:()=>wm.close(id)});
 const body=el('div',{class:'shared-input-layout'},el('label',{htmlFor:input.id,text:prompt,'data-hint':prompt}),input,
  el('div',{class:'shared-input-actions'},ok,cancel));
 w.content.replaceChildren(body);w.refs.set('Value',input);w.refs.set('OKButton',ok);w.refs.set('CancelButton',cancel);
 if(delay){
  w.inputCountdown={suspend(){paused=true;clear();},resume(){paused=false;arm();},get active(){return pending;}};
  w.sessionCapture=()=>({inputCountdown:pending?{remaining,context:onCountdownCapture()}:null});
  w.sessionRestore=saved=>{
   const state=saved?.inputCountdown;if(!state||!Number.isFinite(state.remaining)||state.remaining<0||state.remaining>delay)return;
   if(onCountdownRestore(state.context)===false)return;
   pending=true;remaining=state.remaining;atZero=remaining===0;release();arm();
  };
 }
 input.addEventListener('input',()=>{onChange(input.value.slice(0,maxLength));wm.changed();});
 body.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();submit();}else if(event.key==='Escape'){event.preventDefault();wm.close(id);}});
 const observer=new MutationObserver(()=>wm.setBounds(w,{x:w.x,y:w.y,...frame()}));
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-desktop-theme']});
 (w.disposers??=[]).push(()=>{clear();observer.disconnect();});
 focusSimulatedControl(input,wm.stage);input.select();return w;
}
