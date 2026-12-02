import {el} from '/shared/dom.js';

export function setHint(node,text){
 if(!text)return node;
 node.dataset.hint=String(text).replace(/\r\n?/g,'\n');
 node.removeAttribute('title');return node;
}

// One FlatHint presenter covers DFM controls, including controls created later.
export function installHints(stage){
 let target,timer,tip,point;
 const clear=()=>{
  clearTimeout(timer);tip?.remove();tip=null;
  if(target)target.removeAttribute('aria-describedby');target=null;
 };
 const show=()=>{
  if(!target?.isConnected||target.closest('[inert],.blocked')||!target.getClientRects().length)return clear();
  tip=el('div',{class:'sub7-hint',id:'sub7-flat-hint',role:'tooltip'},
   el('span',{class:'sub7-hint-pointer','aria-hidden':'true'}),el('span',{class:'sub7-hint-text',text:target.dataset.hint}));
  document.body.append(tip);target.setAttribute('aria-describedby',tip.id);
  const owner=target.closest('.retro-window'),scale=owner?owner.getBoundingClientRect().width/owner.offsetWidth:1;
  const maxWidth=Math.min(380,(innerWidth-12)/scale),text=tip.querySelector('.sub7-hint-text');
  // Measure before wrapping: WebKit's flex max-content width otherwise omits
  // the fixed arrow strip and wraps even a one-line hint prematurely.
  text.style.whiteSpace='pre';text.style.flex='none';
  tip.style.width=Math.min(maxWidth,Math.ceil(text.getBoundingClientRect().width)+17)+'px';
  text.style.whiteSpace='';text.style.flex='';
  tip.style.maxWidth=maxWidth+'px';tip.style.transform=`scale(${scale})`;
  const bounds=target.getBoundingClientRect(),x=point?.x??bounds.left,y=point?.y??bounds.bottom;
  tip.style.left=Math.max(4,Math.min(x+8,innerWidth-tip.offsetWidth*scale-4))+'px';
  const height=tip.offsetHeight*scale;
  tip.style.top=Math.max(4,y+18+height>innerHeight?y-height-8:y+18)+'px';
 };
 const schedule=(node,position)=>{
  if(node===target)return;
  clear();if(!node||node.closest('[inert],.blocked'))return;
  target=node;point=position;timer=setTimeout(show,500);
 };
 stage.addEventListener('pointerover',event=>schedule(event.target.closest('[data-hint]'),{x:event.clientX,y:event.clientY}));
 stage.addEventListener('pointermove',event=>{if(!tip)point={x:event.clientX,y:event.clientY};});
 stage.addEventListener('pointerout',event=>{if(target&&target.contains(event.target)&&!target.contains(event.relatedTarget))clear();});
 stage.addEventListener('focusin',event=>schedule(event.target.closest('[data-hint]')));
 stage.addEventListener('focusout',clear);
 document.addEventListener('pointerdown',clear,true);document.addEventListener('keydown',clear,true);
 // A receive memo scrolling to its tail does not move another control or its
 // hint. Dismiss only when an ancestor scrolls the hinted control itself.
 document.addEventListener('scroll',event=>{
  const scroller=event.target;
  if(target&&scroller!==target&&scroller?.contains?.(target))clear();
 },true);window.addEventListener('blur',clear);window.addEventListener('resize',clear);
 const changes=new MutationObserver(()=>{if(target&&(!target.isConnected||target.closest('[inert],.blocked')||!target.getClientRects().length))clear();});
 changes.observe(stage,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','inert','class']});
}
