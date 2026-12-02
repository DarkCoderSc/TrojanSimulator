import {el} from './dom.js';
import {SystemColors,colorInk,trailLength,reverseButton,reverseButtons} from './desktop-effects-model.js';
import {desktopHostControl} from './desktop-menu.js';

// Effects are limited to this document's simulated desktop and its menus.
export function createDesktopEffects({shell,getTheme,setTheme,onChange=()=>{}}){
 const root=document.documentElement;
 const colors=new SystemColors({getTheme,setTheme,paint:value=>{
  root.classList.toggle('system-colors-active',!!value);
  for(const key of ['menu','face','window']){
   if(value){root.style.setProperty('--system-'+key,value[key]);root.style.setProperty('--system-'+key+'-ink',colorInk(value[key]));}
   else {root.style.removeProperty('--system-'+key);root.style.removeProperty('--system-'+key+'-ink');}
  }
  onChange();
 }});
 let reversed=false,length=0,down=null,lastClick=null,trail=[],frame=0,position=null,positionNode=null;
 const workspace=shell.querySelector('.workspace');
 const setPosition=(x,y)=>{
  if(x===null||!workspace||!Number.isFinite(x)||!Number.isFinite(y)){
   position=null;positionNode?.remove();positionNode=null;workspace?.classList.remove('mouse-positioned');onChange();return;
  }
  position={x:Math.max(0,Math.min(workspace.clientWidth-1,Math.round(x))),y:Math.max(0,Math.min(workspace.clientHeight-1,Math.round(y)))};
  if(!positionNode){positionNode=el('span',{class:'mouse-trail-cursor mouse-position-cursor','aria-hidden':'true'});workspace.append(positionNode);}
  positionNode.style.transform=`translate(${position.x}px,${position.y}px)`;workspace.classList.add('mouse-positioned');onChange();
 };
 const layer=el('div',{class:'mouse-trail-layer','aria-hidden':'true'});(shell.querySelector('.desktop-machine')||shell).append(layer);
 const inDesktop=target=>target instanceof Element&&!desktopHostControl(target,shell)&&!!target.closest('.desktop-machine,.desktop-menu:not(.simulator-menu),.popup-menu');
 const blocked=target=>!!target.closest('[inert],.booster-locked .desktop-icons');
 const copy=(event,type,detail=1)=>new MouseEvent(type,{bubbles:true,cancelable:true,view:window,clientX:event.clientX,clientY:event.clientY,screenX:event.screenX,screenY:event.screenY,button:type==='contextmenu'?2:0,buttons:0,detail,ctrlKey:event.ctrlKey,shiftKey:event.shiftKey,altKey:event.altKey,metaKey:event.metaKey});
 const activate=target=>{
  const control=target.closest('button,input,textarea,select,[tabindex]');
  if(control&&!control.disabled&&!blocked(control))control.focus({preventScroll:true});
 };
 const intercept=event=>{
  if(!reversed||!event.isTrusted||!inDesktop(event.target))return;
  const physical=event.button;
  if(['contextmenu','click','dblclick','auxclick'].includes(event.type)){
   // Keyboard activation remains available; suppress only physical mouse clicks.
   if(event.type==='click'&&event.detail===0)return;
   event.preventDefault();event.stopImmediatePropagation();return;
  }
  if(physical!==0&&physical!==2&&event.type!=='pointermove')return;
  Object.defineProperty(event,'button',{value:reverseButton(physical)});Object.defineProperty(event,'buttons',{value:reverseButtons(event.buttons)});
  if(event.type==='pointerdown'){
   down={target:event.target,x:event.clientX,y:event.clientY,physical};
   if(physical===2)activate(event.target);
  }
  if(event.type==='mousedown')event.preventDefault();
  if(event.type==='mouseup'){
   const press=down;down=null;
   if(!press||press.physical!==physical||Math.hypot(event.clientX-press.x,event.clientY-press.y)>5)return;
   const target=document.elementFromPoint(event.clientX,event.clientY);
   if(!target||blocked(target)||!(press.target===target||press.target.contains(target)||target.contains(press.target)))return;
   if(physical===0){target.dispatchEvent(copy(event,'contextmenu'));lastClick=null;}
   else{
    const now=performance.now(),double=lastClick?.target===target&&now-lastClick.time<500;
    lastClick=double?null:{target,time:now};target.dispatchEvent(copy(event,'click',double?2:1));
    if(double&&target.isConnected)target.dispatchEvent(copy(event,'dblclick',2));
   }
  }
 };
 const types=['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','auxclick','contextmenu'];
 for(const type of types)window.addEventListener(type,intercept,{capture:true,passive:false});
 const paintTrail=()=>{
  const now=performance.now();trail=trail.filter(p=>now-p.time<240);
  while(layer.children.length>trail.length)layer.lastChild.remove();
  trail.forEach((p,i)=>{let cursor=layer.children[i];if(!cursor){cursor=el('span',{class:'mouse-trail-cursor'});layer.append(cursor);}cursor.style.transform=`translate(${p.x}px,${p.y}px)`;cursor.style.opacity=String((1-(now-p.time)/240)*.65);});
  frame=trail.length?requestAnimationFrame(paintTrail):0;
 };
 const move=event=>{
  // A remote move affects only the modeled cursor. The next real pointer move
  // gives control back to the visitor, including access to the host toolbar.
  if(position&&event.isTrusted&&inDesktop(event.target))setPosition(null);
  if(!length||!inDesktop(event.target)||event.pointerType==='touch')return;
  const now=performance.now();if(trail.length&&now-trail.at(-1).time<12)return;
  trail.push({x:event.clientX,y:event.clientY,time:now});trail=trail.slice(-length);if(!frame)frame=requestAnimationFrame(paintTrail);
 };
 window.addEventListener('pointermove',move,{passive:true});
 const clearTrail=()=>{cancelAnimationFrame(frame);frame=0;trail=[];layer.replaceChildren();};
 const mouse={
  reverse(value){reversed=value===true;down=null;lastClick=null;shell.classList.toggle('mouse-reversed',reversed);onChange();},
  setTrail(value){length=trailLength(value);clearTrail();onChange();},
  setPosition,
  snapshot:()=>({reversed,trail:length,...(position?{position:{...position}}:{})}),
  restore(value){this.reverse(value?.reversed===true);this.setTrail(value?.trail);setPosition(value?.position?.x??null,value?.position?.y);},
  reset(){this.reverse(false);this.setTrail(0);setPosition(null);}
 };
 return {colors,mouse,active:()=>!!(colors.snapshot()||reversed||length||position),snapshot:()=>({colors:colors.snapshot(),mouse:mouse.snapshot()}),restore(value){colors.restore(value?.colors);mouse.restore(value?.mouse);},
  reset(){colors.clear();mouse.reset();},dispose(){colors.clear(false);mouse.reset();layer.remove();for(const type of types)window.removeEventListener(type,intercept,true);window.removeEventListener('pointermove',move);}};
}
