// Message dialogs follow their content instead of stretching the gap above
// their actions. Keep the window manager's geometry in sync as fonts, themes
// or localized text change.
export function fitDialogContent(wm,w,layout,{preferredWidth=w.width,position}={}){
 const fit=()=>{
  if(!w.node.isConnected||w.node.hidden||w.rolledUp)return;
  const wanted=typeof preferredWidth==='function'?preferredWidth():preferredWidth;
  const width=Math.min(wanted,Math.max(120,wm.stage.clientWidth-16));
  w.node.style.width=width+'px';
  const frame=w.node.offsetHeight-w.content.clientHeight;
  layout.style.maxHeight=Math.max(0,wm.stage.clientHeight-frame-16)+'px';
  const height=Math.ceil(layout.offsetHeight+frame);
  const point=position?.({width,height})||{x:Math.min(w.x,Math.max(0,wm.stage.clientWidth-width-8)),y:Math.min(w.y,Math.max(0,wm.stage.clientHeight-height-8))};
  const {x,y}=point;
  if(height!==w.height||width!==w.width||x!==w.x||y!==w.y)wm.setBounds(w,{x,y,width,height});
 };
 const observer=new ResizeObserver(fit);
 observer.observe(layout);observer.observe(wm.stage);
 const changes=new MutationObserver(fit);
 changes.observe(layout,{childList:true,characterData:true,subtree:true});
 (w.disposers??=[]).push(()=>{observer.disconnect();changes.disconnect();});
 document.fonts.ready.then(fit);
 fit();
 return fit;
}
