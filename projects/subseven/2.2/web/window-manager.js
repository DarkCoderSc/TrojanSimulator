import {WindowManager as DesktopWindowManager} from '/shared/window-manager.js';

// SubSeven frame metrics belong here; interaction mechanics remain shared.
export class WindowManager extends DesktopWindowManager {
 // Decorative caption space is outside the logical form rectangle. Session
 // sizes and DFM controls keep their existing coordinates when themes change.
 captionInsetHeight(w){
  const root=this.stage.ownerDocument?.documentElement;
  if(root?.dataset.sub7CaptionInset!=='true'||!w.node.matches('.sub7-window:not(.matrix-terminal):not(.ttt-terminal):not(.credits-fullscreen)'))return 0;
  const width=Number(root.dataset.sub7CaptionInsetWidth);
  return Number.isInteger(width)&&width>0&&width<=4?(width+1)*2:0;
 }
 visibleHeight(w){return super.visibleHeight(w)+(w.rolledUp?0:this.captionInsetHeight(w));}
 setBounds(w,bounds){
  const extra=this.captionInsetHeight(w);
  if(extra&&w.resizable){
   const available=Math.max(w.minHeight??w.captionInsetMinHeight??80,this.stage.clientHeight-bounds.y-extra);
   bounds={...bounds,height:Math.min(bounds.height,available)};
  }
  super.setBounds(w,bounds);
 }
 open(options){
  const xp=options.className?.includes('xp-dialog');
  const app=options.id.startsWith('sin')?'sin':options.id.startsWith('client')?'client':'editor';
  const w=super.open({...options,captionRollup:!xp,
   ...(!xp&&options.taskGroup===undefined?{taskGroup:{id:'subseven-'+app,label:{sin:'S.I.N',client:'SubSeven',editor:'Edit Server'}[app],icon:options.icon}}:{}),
   ...(!xp?{processId:options.processId||(options.id.startsWith('sin')?'subseven-sin':options.id.startsWith('client')?'subseven-client':'subseven-editor'),
    processName:options.processName||(options.id.startsWith('sin')?'sin.exe':options.id.startsWith('client')?'sub7.exe':'EditServer.exe')}:{}),
   className:xp?options.className:'sub7-window '+(options.className||''),
   captionIcon:options.captionIcon!==undefined?options.captionIcon:(xp?undefined:'/projects/subseven/2.2/assets/sub7-title-logo.png')});
  w.captionInsetMinHeight??=options.minHeight??options.height;
  return w;
 }
}
