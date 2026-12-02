// Original VCL text is placed on whole logical pixels. Browser centering can
// otherwise put an odd-width bitmap string at x + 0.5 and blur every glyph.
// Wrappers exist only in Original mode; Enhanced keeps its original DOM/layout.
export function installOriginalTypography(root=document.body){
 let pending=false;
 const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(update);}};
 const update=()=>{
  pending=false;
  if(document.documentElement.dataset.renderMode!=='original'){
   root.querySelectorAll('.bitmap-caption').forEach(n=>n.replaceWith(...n.childNodes));
   return;
  }
  const captions=[];
  for(const button of root.querySelectorAll('.sub7-window .retro-button,.popup-menu .retro-button')){
   if(!button.getClientRects().length||!button.textContent.trim())continue;
   let caption=button.querySelector(':scope > .bitmap-caption');
   if(!caption){
    if(button.childElementCount)continue;
    caption=document.createElement('span');caption.className='bitmap-caption';
    caption.append(...button.childNodes);button.append(caption);
   }
   caption.style.translate='none';captions.push(caption);
  }
  // Read positions in one pass before writing adjustments.
  const placements=captions.map(caption=>{
   const owner=caption.closest('.sub7-window,.popup-menu');
   const bounds=owner.getBoundingClientRect(),scale=bounds.width/owner.offsetWidth;
   const rect=caption.getBoundingClientRect(),x=(rect.left-bounds.left)/scale,y=(rect.top-bounds.top)/scale;
   return [caption,Math.floor(x+.001)-x,Math.floor(y+.001)-y];
  });
  for(const [caption,x,y]of placements)caption.style.translate=`${x}px ${y}px`;
 };
 const content=new MutationObserver(schedule);
 content.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden']});
 const mode=new MutationObserver(schedule);
 mode.observe(document.documentElement,{attributes:true,attributeFilter:['data-render-mode']});
 document.fonts.ready.then(schedule);document.fonts.addEventListener('loadingdone',schedule);
 window.addEventListener('resize',schedule);schedule();
 return ()=>{content.disconnect();mode.disconnect();document.fonts.removeEventListener('loadingdone',schedule);window.removeEventListener('resize',schedule);};
}
