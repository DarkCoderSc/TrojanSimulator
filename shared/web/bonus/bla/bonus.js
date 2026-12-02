import {showMessageBox} from '../../message-box.js';
import {BLA_ICON} from './content.js';

export const blaChooserId='shared-bonus-bla-language';

export function createBlaBonus({wm,browser,onChange}){
 browser.subscribeBla(onChange);
 const launch=()=>{
  if(browser.blaRunning)return browser.openBla();
  if(wm.windows.has(blaChooserId)){wm.restore(blaChooserId);return wm.windows.get(blaChooserId);}
  const chooser=showMessageBox(wm,{id:blaChooserId,title:'bla.htm',icon:BLA_ICON,kind:'question',
   message:'Choose a language before opening bla.htm in Internet Explorer. Français is the original version.',
   buttons:['Français','English','Cancel'],width:380,
   onChoice:answer=>{
    if(answer==='Français'||answer==='English')browser.openBla(answer==='Français'?'fr':'en');
   }});
  chooser.sessionRecipe={type:'bla-language'};
  return chooser;
 };
 return {launch,get running(){return browser.blaRunning;},
  suspend:()=>browser.suspendBla(),resume:()=>browser.resumeBla(),
  reset(){wm.close(blaChooserId);browser.stopBla();}};
}
