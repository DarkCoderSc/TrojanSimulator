import {renderDesktopSurface,captureResourceURL} from '../../desktop-capture.js';
import {meltingSequence,MELT_FRAME_MS} from './melting-state.js';

// A frozen copy of this simulated desktop only. No screen-capture permission,
// host desktop access, input hooks, or native drawing APIs.
export function startMelter(stage,{saved={},paused=()=>false}={}){
 const sequence=meltingSequence(saved);
 // The viewport and taskbar share the flip surface; recovery/power overlays
 // live outside it and must not be included in the frozen desktop image.
 const surface=stage.closest('.desktop-flip-surface')||stage.closest('.desktop-machine')||stage;
 const tray=surface.querySelector(':scope > .taskbar');
 const taskbar=tray?.clientHeight?tray:null;
 const viewport=stage.parentElement||stage;
 // One image, including the taskbar, so strips flow across the desktop edge.
 // Two views retain the existing window and tray interaction layers.
 const buffer=document.createElement('canvas');
 const width=surface.clientWidth,height=surface.clientHeight;
 // Keep the original display resolution, including Retina detail, within
 // two 4K RGBA buffers (the two view canvases share the second buffer budget).
 const density=stage.ownerDocument?.defaultView?.devicePixelRatio||1;
 const scale=Math.min(density,8192/Math.max(1,width,height),Math.sqrt(8294400/Math.max(1,width*height)));
 buffer.width=Math.max(1,Math.round(width*scale));buffer.height=Math.max(1,Math.round(height*scale));
 const canvas=document.createElement('canvas');canvas.className='twitch-melter';canvas.setAttribute('aria-hidden','true');
 // Use local layout coordinates: a vertical screen flip reverses client rects
 // but must not reverse where the source image is split for the tray canvas.
 const desktopHeight=taskbar?taskbar.offsetTop:height;
 const split=Math.min(buffer.height,Math.round(desktopHeight*scale));
 canvas.width=buffer.width;canvas.height=split;
 const bar=taskbar?document.createElement('canvas'):null;
 if(bar){bar.className='twitch-melter-taskbar';bar.setAttribute('aria-hidden','true');bar.width=buffer.width;bar.height=buffer.height-split;}
 const ctx=buffer.getContext('2d'),view=canvas.getContext('2d'),barView=bar?.getContext('2d');
 let stopped=false,frame=0,last=0;
 const fit=()=>{
  // The overlay is a child of the already-zoomed stage. Only its local
  // zoom matters here; an outer resolution transform also affects the tray.
  const unzoomedWidth=parseFloat(getComputedStyle(stage).width)||stage.clientWidth;
  const zoom=viewport.clientWidth/unzoomedWidth||1;
  canvas.style.width=width/zoom+'px';canvas.style.height=desktopHeight/zoom+'px';
  if(bar){bar.style.top=-(parseFloat(getComputedStyle(taskbar).borderTopWidth)||0)+'px';bar.style.width=width+'px';bar.style.height=height-desktopHeight+'px';}
 };
 const observer=new ResizeObserver(fit);observer.observe(viewport);observer.observe(stage);if(taskbar)observer.observe(taskbar);
 const present=(x=0,w=buffer.width)=>{
  if(split)view.drawImage(buffer,x,0,w,split,x,0,w,split);
  if(bar?.height)barView.drawImage(buffer,x,split,w,bar.height,x,0,w,bar.height);
 };
 const controller=new AbortController();
 const stageStyle=getComputedStyle(stage),backgroundColor=stageStyle.backgroundColor;
 const backgroundURL=/url\(["']?(.*?)["']?\)/.exec(stageStyle.backgroundImage)?.[1];
 const wallpaper=async()=>{
  ctx.fillStyle=backgroundColor;ctx.fillRect(0,0,buffer.width,split);
  if(!backgroundURL)return;
  // Paint wallpaper separately: WebKit can omit CSS backgrounds in SVG
  // foreignObject. These are intrinsic screen coordinates before any outer
  // zoom, letterboxing or flip is applied.
  const src=captureResourceURL(backgroundURL,stage.ownerDocument.baseURI);if(!src)return;
  const img=new Image();img.src=src;
  try{
   await img.decode();if(stopped)return;
   const cover=Math.max(width/img.naturalWidth,desktopHeight/img.naturalHeight);
   const w=img.naturalWidth*cover,h=img.naturalHeight*cover;
   ctx.save();ctx.beginPath();ctx.rect(0,0,buffer.width,split);ctx.clip();
   ctx.drawImage(img,(width-w)*scale/2,(desktopHeight-h)*scale/2,w*scale,h*scale);ctx.restore();
  }catch{}
 };
 const background=wallpaper();
 const prepare=async()=>{
  const [snapshot]=await Promise.all([renderDesktopSurface(surface,{
   width,height,size:{width:buffer.width,height:buffer.height},signal:controller.signal,
   exclude:node=>node.matches('[data-window^="shared-bonus-twitch-booster"],.twitch-melter,.twitch-melter-taskbar'),
   transparent:node=>node===viewport||node===stage
  }),background]);
  if(stopped)return;
  ctx.drawImage(snapshot,0,0,buffer.width,buffer.height);canvas.dataset.snapshot='desktop-and-taskbar';
 };
 const fallback=async()=>{
  if(stopped)return;
  await background;if(stopped)return;
  const rect=surface.getBoundingClientRect(),sx=buffer.width/rect.width,sy=buffer.height/rect.height;
  const matrix=getComputedStyle(surface).transform,flip=matrix&&matrix!=='none'?new DOMMatrixReadOnly(matrix):null;
  const rectOf=node=>{
   const r=node.getBoundingClientRect();
   return {x:(flip?.a<0?rect.right-r.right:r.left-rect.left)*sx,y:(flip?.d<0?rect.bottom-r.bottom:r.top-rect.top)*sy,w:r.width*sx,h:r.height*sy};
  };
  if(taskbar){ctx.fillStyle='#245edc';ctx.fillRect(0,split,buffer.width,buffer.height-split);}
  for(const node of surface.querySelectorAll('.desktop-icon img,.desktop-icon > span:last-child,.taskbar img,.taskbar button,.task-clock')){
   const {x,y,w,h}=rectOf(node);if(!w||!h)continue;
   if(node instanceof HTMLImageElement){
    if(node.complete&&node.naturalWidth)ctx.drawImage(node,x,y,w,h);
   }else{
    const style=getComputedStyle(node);ctx.fillStyle=style.color;
    const logicalHeight=parseFloat(style.height)||node.offsetHeight||1;
    ctx.font=(parseFloat(style.fontSize)||11)*h/logicalHeight+'px '+(style.fontFamily||'Tahoma');ctx.fillText(node.textContent,x,y+h*.75);
   }
  }
  canvas.dataset.snapshot='wallpaper-icons-and-taskbar-fallback';
 };
 const strip=(paint=false)=>{
  const [a,b,c]=sequence.next(),x=Math.floor(a*buffer.width),width=Math.min(buffer.width-x,Math.ceil((30+b*90)*scale)),down=Math.max(1,Math.round((1+c*2)*scale));
  ctx.drawImage(buffer,x,0,width,buffer.height-down,x,down,width,buffer.height-down);
  if(paint)present(x,width);
 };
 const draw=now=>{
  if(stopped)return;
  // Preserve the original cumulative falling strips, with a slightly quicker
  // 60 ms cadence instead of 80 ms. Never replay a catch-up burst after sleep.
  if(!paused()&&now-last>=MELT_FRAME_MS){
   last=now;
   strip(true);
  }
  frame=requestAnimationFrame(draw);
 };
 prepare().catch(fallback).then(()=>{
  if(stopped)return;
  // Rebuild the saved distortion in bounded chunks before showing the canvas.
  let remaining=sequence.replay;
  const restore=()=>{
   if(stopped)return;
   const count=Math.min(100,remaining);for(let i=0;i<count;i++)strip();remaining-=count;
   if(remaining){frame=requestAnimationFrame(restore);return;}
   fit();present();stage.append(canvas);if(bar)taskbar.append(bar);last=performance.now();frame=requestAnimationFrame(draw);
  };restore();
 });
 const stop=()=>{stopped=true;controller.abort();cancelAnimationFrame(frame);observer.disconnect();canvas.remove();bar?.remove();};
 stop.snapshot=sequence.snapshot;return stop;
}
