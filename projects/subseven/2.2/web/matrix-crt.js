import {el,button} from './controls.js';

// One stationary glass overlay covers the scrollable screen, never its controls.
// Both Matrix experiences use this presentation; their models own the setting.
export function attachMatrixCRT(w,{getEnabled=()=>false,onChange=()=>{}}={}){
 if(w.matrixCRT)return w.matrixCRT;
 const screen=w.content.querySelector('.matrix-screen');
 if(!screen)throw new Error('Matrix CRT requires a Matrix screen');
 w.node.classList.add('matrix-crt-capable');
 const glass=el('div',{class:'matrix-crt-glass','aria-hidden':'true'},el('div',{class:'matrix-crt-grain'}));
 const existingActions=w.content.querySelector('.matrix-actions');
 const actions=existingActions||el('div',{class:'matrix-actions','aria-label':'Matrix display controls',role:'group'});
 const toggle=button('CRT: Off',()=>{onChange(getEnabled()!==true);render();},{class:'matrix-crt-toggle','aria-label':'CRT display','aria-pressed':'false'});
 actions.prepend(toggle);
 for(const control of w.content.querySelectorAll('.matrix-size-toggle,.matrix-close-toggle'))if(control.parentElement!==actions)actions.append(control);
 w.content.append(glass);if(!existingActions)w.content.append(actions);
 function render(){
  const enabled=getEnabled()===true;
  const atBottom=screen.scrollHeight-screen.scrollTop-screen.clientHeight<2;
  w.node.classList.toggle('matrix-crt',enabled);
  toggle.textContent=enabled?'CRT: On':'CRT: Off';toggle.setAttribute('aria-pressed',String(enabled));
  if(atBottom)screen.scrollTop=screen.scrollHeight;
 }
 const controller={render,button:toggle,actions,destroy:()=>{
  toggle.remove();glass.remove();w.node.classList.remove('matrix-crt','matrix-crt-capable');
  delete w.matrixCRT;
 }};
 w.matrixCRT=controller;w.disposers??=[];w.disposers.push(controller.destroy);render();return controller;
}
