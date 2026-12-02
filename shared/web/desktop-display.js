import {el} from './dom.js';
import {focusSimulatedControl} from './desktop-menu.js';

const defaults=()=>({icons:true,start:true,clock:true,taskbar:true,monitorOn:true,taskManagerEnabled:true,flipHorizontal:false,flipVertical:false});
export class DesktopDisplay {
 constructor({paint=()=>{}}={}){this.state=defaults();this.paint=paint;}
 snapshot(){return {...this.state};}
 setVisible(part,visible){if(!['icons','start','clock','taskbar'].includes(part))return;this.state[part]=visible===true;this.paint(this.snapshot());}
 setMonitor(on){this.state.monitorOn=on===true;this.paint(this.snapshot());}
 setTaskManagerEnabled(enabled){this.state.taskManagerEnabled=enabled===true;this.paint(this.snapshot());}
 flip(axis){
  if(!['horizontal','vertical','both'].includes(axis))return;
  if(axis!=='vertical')this.state.flipHorizontal=!this.state.flipHorizontal;
  if(axis!=='horizontal')this.state.flipVertical=!this.state.flipVertical;
  this.paint(this.snapshot());
 }
 restoreOrientation(){this.state.flipHorizontal=false;this.state.flipVertical=false;this.paint(this.snapshot());}
 restore(saved){this.state=defaults();for(const key of Object.keys(this.state))if(typeof saved?.[key]==='boolean')this.state[key]=saved[key];this.paint(this.snapshot());}
 reset(){this.restore(null);}
}

export function createDesktopDisplay({machine,surface,icons,start,taskbar,clock,onChange=()=>{},sharedRecovery=false}){
 let screen=null,revert=null;
 const model=new DesktopDisplay({paint:state=>{
  for(const [part,node] of Object.entries({icons,start,clock,taskbar}))node.hidden=!state[part];
  const flipped=state.flipHorizontal||state.flipVertical;
  if(surface)surface.style.transform=flipped?`scale(${state.flipHorizontal?-1:1},${state.flipVertical?-1:1})`:'';
  if(flipped&&!revert&&!sharedRecovery){
   revert=el('button',{class:'desktop-flip-revert',text:'Restore screen orientation',onclick:()=>model.restoreOrientation()});
   machine.append(revert);
  }else if(!flipped&&revert){revert.remove();revert=null;}
  if(!state.monitorOn&&!screen){
   const wake=el('button',{class:'monitor-wake',text:'Turn monitor on',onclick:()=>model.setMonitor(true)});
   screen=el('section',{class:'desktop-monitor-off',role:'dialog','aria-label':'Monitor off','aria-modal':'true'},wake);
   machine.append(screen);focusSimulatedControl(wake,machine);
  }else if(state.monitorOn&&screen){screen.remove();screen=null;}
  onChange(state);
 }});
 return model;
}
