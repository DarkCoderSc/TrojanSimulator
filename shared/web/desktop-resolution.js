import {el} from './dom.js';
import {DesktopResolution,fitResolution,resolutionMode} from './desktop-resolution-model.js';

export function createDesktopResolution({machine,surface,wm,zoom,onChange=()=>{}}){
 let revert;
 const model=new DesktopResolution({
  capture:()=>[...wm.windows.values()].map(w=>({id:w.id,bounds:{x:w.x,y:w.y,width:w.width,height:w.height},restoreBounds:w.restoreBounds})),
  recover:previous=>{
   for(const saved of previous){
    const w=wm.windows.get(saved.id);if(!w)continue;
    if(saved.restoreBounds)w.restoreBounds={...saved.restoreBounds};
    if(!w.maximized){wm.setBounds(w,saved.bounds);wm.position(w,Math.min(w.x,Math.max(0,wm.stage.clientWidth-w.width)),Math.min(w.y,Math.max(0,wm.stage.clientHeight-wm.visibleHeight(w))));}
   }
  },
  paint:mode=>{
   zoom.disabled=!!mode;
   const help=zoom.closest?.('[data-help]');
   if(help){zoom.removeAttribute('title');help.setAttribute('data-help',mode?'Restore the resolution to change desktop scale.':'Change the scale of the simulated desktop and its windows.');}
   else zoom.title=mode?'Restore the resolution to change desktop scale.':'';
   if(mode){
    if(!revert){revert=el('button',{class:'desktop-resolution-revert',onclick:()=>model.revert()});machine.append(revert);}
    revert.textContent='Restore resolution · '+mode.width+' × '+mode.height;
    revert.setAttribute('aria-label','Restore previous resolution');
   }else if(revert){revert.remove();revert=null;}
   document.querySelector('.desktop-menu')?.dismiss();document.querySelector('.popup-menu')?.dismiss();
   onChange();
  }
 });
 model.layout=()=>{
  const mode=resolutionMode(model.current());
  surface.classList.toggle('resolution-active',!!mode);machine.classList.toggle('has-fake-resolution',!!mode);
  if(!mode){
   for(const name of ['width','height','left','top','transform'])surface.style.removeProperty(name);
   delete surface.dataset.resolutionScale;return 1;
  }
  const layout=fitResolution(mode,machine.clientWidth,machine.clientHeight);
  Object.assign(surface.style,{width:layout.width+'px',height:layout.height+'px',left:layout.x+'px',top:layout.y+'px',transform:`scale(${layout.scale})`});
  surface.dataset.resolutionScale=String(layout.scale);return layout.scale;
 };
 return model;
}
