import {el} from '/shared/dom.js';
import {focusSimulatedControl} from '/shared/desktop-menu.js';

// This notice belongs to the simulated display, outside its distorted snapshot.
// Dismissal only hides the notice; the caller owns the five-minute deadline.
export function showBoosterLogoffBanner({stage,copy,onDismiss=()=>{}}){
 const host=stage.closest('.desktop-machine')||stage,previousFocus=document.activeElement;
 let removed=false;
 const dispose=()=>{if(removed)return;removed=true;overlay.remove();};
 const dismiss=()=>{
  if(removed)return;
  const restoreFocus=overlay.contains(document.activeElement);
  dispose();onDismiss();
  if(restoreFocus&&previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
 };
 const close=el('button',{class:'twitch-logoff-close',type:'button',text:copy.close,onclick:dismiss});
 const overlay=el('div',{class:'twitch-logoff-overlay',onkeydown:event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();}
 }},el('section',{class:'twitch-logoff-banner',role:'alertdialog','aria-modal':'true','aria-label':copy.logoffTitle},
  el('div',{class:'twitch-logoff-content'},
   el('h2',{text:copy.logoffTitle}),el('p',{text:copy.logoffMessage}),
   el('div',{class:'twitch-logoff-actions'},close))));
 host.append(overlay);focusSimulatedControl(close,stage);
 return dispose;
}
