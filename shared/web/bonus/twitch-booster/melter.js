import {meltingSequence,MELT_FRAME_MS} from './melting-state.js';

// A frozen copy of this simulated desktop only. No screen-capture permission,
// host desktop access, input hooks, or native drawing APIs.
export function startMelter(stage,{saved={},paused=()=>false}={}){
 const sequence=meltingSequence(saved);
 // The viewport and taskbar share the flip surface; recovery/power overlays
 // live outside it and must not be included in the frozen desktop image.
 const surface=stage.closest('.desktop-flip-surface')||stage.closest('.desktop-machine')||stage;
 const taskbar=surface.querySelector(':scope > .taskbar');
 const viewport=taskbar?stage.parentElement:stage;
 // One image, including the taskbar, so strips flow across the desktop edge.
 // Two views retain the existing window and tray interaction layers.
 const buffer=document.createElement('canvas');
 const scale=Math.min(1,1600/surface.clientWidth);
 buffer.width=Math.round(surface.clientWidth*scale);buffer.height=Math.round(surface.clientHeight*scale);
 const canvas=document.createElement('canvas');canvas.className='twitch-melter';canvas.setAttribute('aria-hidden','true');
 // Use local layout coordinates: a vertical screen flip reverses client rects
 // but must not reverse where the source image is split for the tray canvas.
 const split=taskbar?Math.max(0,Math.min(buffer.height,Math.round(taskbar.offsetTop*scale))):buffer.height;
 canvas.width=buffer.width;canvas.height=split;
 const bar=taskbar?document.createElement('canvas'):null;
 if(bar){bar.className='twitch-melter-taskbar';bar.setAttribute('aria-hidden','true');bar.width=buffer.width;bar.height=buffer.height-split;}
 const ctx=buffer.getContext('2d'),view=canvas.getContext('2d'),barView=bar?.getContext('2d');
 let stopped=false,frame=0,last=0;
 const fit=()=>{
  const zoom=stage.getBoundingClientRect().width/stage.clientWidth;
  canvas.style.width=viewport.clientWidth/zoom+'px';canvas.style.height=viewport.clientHeight/zoom+'px';
  if(bar){bar.style.top=-parseFloat(getComputedStyle(taskbar).borderTopWidth)+'px';bar.style.height=taskbar.getBoundingClientRect().height+'px';}
 };
 const observer=new ResizeObserver(fit);observer.observe(viewport);observer.observe(stage);if(taskbar)observer.observe(taskbar);
 const present=()=>{
  view.drawImage(buffer,0,0,buffer.width,split,0,0,canvas.width,canvas.height);
  if(barView)barView.drawImage(buffer,0,split,buffer.width,bar.height,0,0,bar.width,bar.height);
 };
 const data=new Map();
 const inlineURL=async url=>{
  const absolute=new URL(url,location.href);if(absolute.origin!==location.origin)return '';
  if(!data.has(absolute.href))data.set(absolute.href,fetch(absolute).then(r=>r.blob()).then(blob=>new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob);})).catch(()=>''));
  return data.get(absolute.href);
 };
 const load=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
 const wallpaper=async()=>{
  ctx.fillStyle=getComputedStyle(stage).backgroundColor;ctx.fillRect(0,0,buffer.width,split);
  const url=/url\(["']?(.*?)["']?\)/.exec(getComputedStyle(stage).backgroundImage)?.[1];
  if(!url)return;
  try{
   const img=await load(await inlineURL(url));if(stopped)return;
   const r=stage.getBoundingClientRect(),s=surface.getBoundingClientRect(),cover=Math.max(r.width/img.width,r.height/img.height);
   const width=img.width*cover,height=img.height*cover;
   ctx.save();ctx.beginPath();ctx.rect(0,0,buffer.width,split);ctx.clip();
   ctx.drawImage(img,(r.left-s.left+(r.width-width)/2)*scale,(r.top-s.top+(r.height-height)/2)*scale,width*scale,height*scale);ctx.restore();
  }catch{}
 };
 const prepare=async()=>{
  const clone=surface.cloneNode(true),sources=[surface,...surface.querySelectorAll('*')],targets=[clone,...clone.querySelectorAll('*')];
  const properties=['display','position','top','left','right','bottom','width','height','padding','margin','box-sizing','border','border-radius','box-shadow','color','background','font','line-height','text-align','text-shadow','white-space','overflow','object-fit','opacity','transform','transform-origin','z-index','flex','flex-direction','align-items','justify-content','gap','grid-template-columns','grid-template-rows'];
  await Promise.all(sources.map(async(src,i)=>{
   const dst=targets[i],style=getComputedStyle(src);dst.removeAttribute('id');dst.removeAttribute('class');
   dst.style.cssText=properties.map(p=>p+':'+style.getPropertyValue(p)).join(';');
   // WebKit can omit CSS wallpaper images inside an SVG foreignObject.
   // Paint this layer directly into the buffer, beneath the cloned UI.
   if(src===stage||src===viewport){dst.style.background='transparent';return;}
   for(const match of style.background.matchAll(/url\(["']?(.*?)["']?\)/g))dst.style.background=dst.style.background.replace(match[0],`url("${await inlineURL(match[1])}")`);
   if(src instanceof HTMLImageElement)dst.src=await inlineURL(src.src);
   if(src instanceof HTMLInputElement)dst.setAttribute('value',src.value);
  }));
  if(stopped)return;
  clone.querySelectorAll('canvas,[data-window^="shared-bonus-twitch-booster"]').forEach(n=>n.remove());
  Object.assign(clone.style,{position:'relative',left:'0',top:'0',transform:'none',width:surface.clientWidth+'px',height:surface.clientHeight+'px'});
  const xml=new XMLSerializer().serializeToString(clone);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${buffer.width}" height="${buffer.height}" viewBox="0 0 ${surface.clientWidth} ${surface.clientHeight}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
  const snapshot=await load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));if(stopped)return;
  await wallpaper();if(stopped)return;
  ctx.drawImage(snapshot,0,0,buffer.width,buffer.height);canvas.dataset.snapshot='desktop-and-taskbar';
 };
 const fallback=async()=>{
  if(stopped)return;
  await wallpaper();if(stopped)return;
  const rect=surface.getBoundingClientRect();
  for(const icon of stage.querySelectorAll('.desktop-icon')){
   const r=icon.getBoundingClientRect(),x=(r.left-rect.left)*scale,y=(r.top-rect.top)*scale,img=icon.querySelector('img');
   if(img?.complete)ctx.drawImage(img,x+20*scale,y,32*scale,32*scale);
   ctx.font=`${11*scale}px Tahoma`;ctx.fillStyle='#fff';ctx.fillText(icon.textContent,x,y+48*scale);
  }
  if(taskbar){
   ctx.fillStyle='#245edc';ctx.fillRect(0,split,buffer.width,buffer.height-split);
   for(const node of taskbar.querySelectorAll('img,button,.task-clock')){
    const r=node.getBoundingClientRect(),x=(r.left-rect.left)*scale,y=(r.top-rect.top)*scale;
    if(node instanceof HTMLImageElement){if(node.complete&&node.naturalWidth)ctx.drawImage(node,x,y,r.width*scale,r.height*scale);}
    else{ctx.font=`${11*scale}px Tahoma`;ctx.fillStyle='#fff';ctx.fillText(node.textContent,x+4*scale,y+18*scale);}
   }
  }
  canvas.dataset.snapshot='wallpaper-icons-and-taskbar-fallback';
 };
 const strip=()=>{
  const [a,b,c]=sequence.next(),x=Math.floor(a*buffer.width),width=Math.min(buffer.width-x,Math.ceil((30+b*90)*scale)),down=Math.max(1,Math.round((1+c*2)*scale));
  ctx.drawImage(buffer,x,0,width,buffer.height-down,x,down,width,buffer.height-down);
 };
 const draw=now=>{
  if(stopped)return;
  // Preserve the original cumulative falling strips, with a slightly quicker
  // 60 ms cadence instead of 80 ms. Never replay a catch-up burst after sleep.
  if(!paused()&&now-last>=MELT_FRAME_MS){
   last=now;
   strip();
   present();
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
 const stop=()=>{stopped=true;cancelAnimationFrame(frame);observer.disconnect();canvas.remove();bar?.remove();};
 stop.snapshot=sequence.snapshot;return stop;
}
