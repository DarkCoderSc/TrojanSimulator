import {el} from '../dom.js';

const effectControlIcon=(name,className)=>el('img',{class:'effect-control-icon '+className,src:'/shared/assets/fontawesome-free/solid/'+name+'.svg',width:16,height:16,alt:'','aria-hidden':'true',draggable:false});

// A consistent escape hatch outside each effect's disappearing desktop content.
export function createEffectStopButton({label='Stop Infection',className='',onStop}){
 const text=el('span',{class:'effect-stop-label',text:label});
 const button=el('button',{class:'effect-stop '+className,type:'button','data-help':'Stop all active infections and restore any recoverable simulated changes.','aria-label':label,onclick:onStop},
  effectControlIcon('circle-stop','effect-stop-symbol'),text);
 button.setBusy=busy=>{button.disabled=busy;const value=busy?'Restoring...':label;text.textContent=value;button.setAttribute('data-help',busy?'Restoring the simulated desktop.':label==='Revert Action'?'Revert active actions and restore the simulated desktop.':'Stop all active infections and restore any recoverable simulated changes.');button.setAttribute('aria-label',value);};
 button.setLabel=value=>{label=value;button.setBusy(button.disabled);};
 return button;
}

export function createEffectControls({onStop,onOptions,onLaunchExplorer}){
 const stop=createEffectStopButton({onStop}),options=el('button',{class:'effect-options',type:'button','data-help':'Open extra actions and scenarios for the active infections.','aria-label':'Infection options','aria-haspopup':'menu','aria-expanded':'false',hidden:true,onclick:onOptions},
  effectControlIcon('gear','effect-options-symbol'));
 const explorer=el('button',{class:'effect-explorer',type:'button',hidden:true,'data-help':'Restart the simulated Windows desktop and taskbar.',onclick:onLaunchExplorer},
  el('img',{src:'/shared/windows-xp/hires/folder.png',alt:'',width:16,height:16}),el('span',{text:'Launch Explorer'}));
 return {node:el('div',{class:'effect-controls'},explorer,options,stop),explorer,stop,options};
}
