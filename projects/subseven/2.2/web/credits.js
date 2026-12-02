import {el,place,frameArea} from './controls.js';
import {CreditsModel,WIDTH,HEIGHT,starPixels} from './credits-model.js';
import {CreditsRenderer} from './credits-renderer.js';
import {number,list,record} from '/shared/session/data.js';

let assets;
const loadAssets=()=>assets??=(async()=>{
 const response=await fetch('/projects/subseven/2.2/data/credits.json');if(!response.ok)throw new Error('Credits data unavailable');
 const data=await response.json(),texture=new Image();texture.src=data.texture;await texture.decode();
 await Promise.all([
  document.fonts.load('12px "Sub7 Credits Courier"'),document.fonts.load('bold 36px "Sub7 Credits Courier"'),document.fonts.load('italic 12px "Sub7 Credits Courier"'),
  document.fonts.load('12px "Sub7 Pixel courier-12"'),document.fonts.load('bold 12px "Sub7 Pixel courier-12-bold"'),
  document.fonts.load('bold 36px "Sub7 Pixel courier-36-bold"'),document.fonts.load('italic 12px "Sub7 Pixel courier-12"')
 ]);return {data,texture};
})().catch(error=>{assets=null;throw error;});

export function openCredits(wm,form){
 if(wm.windows.has('client-about')){wm.restore('client-about');return;}
 const frame=frameArea(0,0),normalBounds=()=>{const area=frameArea(0,0);return {width:WIDTH+area.left+area.right,height:HEIGHT+area.top+area.bottom};};
 // Keep the historical canvas pixels intact; only its surrounding frame shrinks.
 const w=wm.open({id:'client-about',title:'sub7 credits',...normalBounds(),minimize:false,taskbar:false,className:'client-about'});
 const stage=place(el('div',{class:'client-about-stage',tabIndex:0,'aria-label':'SubSeven credits animation. Escape closes. Alt+Enter toggles full screen.'}),frame.left,frame.top,WIDTH,HEIGHT);
 const canvas=el('canvas',{class:'credits-canvas',width:WIDTH,height:HEIGHT,'aria-hidden':'true'});
 const loading=el('span',{class:'credits-loading',text:'Loading credits…',role:'status'});
 stage.append(canvas,loading);w.content.append(stage);stage.focus();
 let disposed=false,raf=0,last=null,model,renderer,fullscreen=false,savedBounds;
 const context=canvas.getContext('2d',{alpha:false});
 const mode=()=>document.documentElement.dataset.renderMode==='original';
 const resize=()=>{
  const dpr=mode()?1:Math.min(2,window.devicePixelRatio||1);
  canvas.width=WIDTH*dpr;canvas.height=HEIGHT*dpr;
  context.setTransform(dpr,0,0,dpr,0,0);context.textAlign='center';context.textBaseline='top';
  context.imageSmoothingEnabled=!mode();if(model)draw();
 };
 const font=row=>{
  const family=mode()?(row.size===36?'Sub7 Pixel courier-36-bold':row.bold?'Sub7 Pixel courier-12-bold':'Sub7 Pixel courier-12'):'Sub7 Credits Courier';
  return `${row.italic?'italic ':''}${row.bold?'bold ':''}${row.size}px "${family}"`;
 };
 const draw=()=>{
  context.drawImage(renderer.render(model.angle),0,0,WIDTH,HEIGHT);
  for(const dot of model.dots){const star=starPixels(dot);context.fillStyle=star.color;for(const[x,y]of star.pixels)context.fillRect(dot.x+x,dot.y+y,1,1);}
  for(const row of model.layout.rows){
   const y=model.top+row.y;if(y+row.height<0||y>HEIGHT||!row.text.trim())continue;
   context.font=font(row);
   // The source draws four black copies around each centered credit line.
   context.fillStyle='#000';for(const[x,dy]of [[0,1],[0,-1],[1,0],[-1,0]])context.fillText(row.text,WIDTH/2+x,y+dy);
   context.fillStyle=row.color;context.fillText(row.text,WIDTH/2,y);
   const textWidth=context.measureText(row.text).width;
   if(row.underline)context.fillRect(Math.round((WIDTH-textWidth)/2),y+row.height-3,Math.ceil(textWidth),1);
   if(row.rule){
    const gap=textWidth+14,total=Math.min(WIDTH-8,46*7),length=Math.max(0,(total-gap)/2);
    context.fillRect(Math.floor((WIDTH-total)/2),y+row.height-3,Math.floor(length),1);
    context.fillRect(Math.ceil((WIDTH+gap)/2),y+row.height-3,Math.floor(length),1);
   }
  }
 };
 const active=()=>!document.hidden&&!w.node.hidden&&wm.windows.get(w.id)===w;
 const animate=time=>{
  if(disposed)return;
  if(active()){
   if(last!==null)model.advance(Math.min(100,time-last));
   draw();last=time;
  }else last=null;
  raf=requestAnimationFrame(animate);
 };
 const onVisibility=()=>{last=null;};document.addEventListener('visibilitychange',onVisibility);
 const observer=new MutationObserver(resize);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-render-mode']});
 const toggleFullscreen=()=>{
  fullscreen=!fullscreen;w.node.classList.toggle('credits-fullscreen',fullscreen);
  if(fullscreen){savedBounds={x:w.x,y:w.y,width:w.width,height:w.height};wm.setBounds(w,{x:0,y:0,width:wm.stage.clientWidth,height:wm.stage.clientHeight});}
  else wm.setBounds(w,savedBounds);
  stage.focus();
 };
 const key=event=>{
  if(wm.active!==w.id)return;
  if(event.altKey&&event.key==='Enter'){event.preventDefault();event.stopImmediatePropagation();toggleFullscreen();}
  else if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();wm.close(w.id);}
 };
 w.node.addEventListener('keydown',key,true);
 w.onResize=()=>{if(fullscreen){stage.style.width='100%';stage.style.height='100%';}else{const area=frameArea(0,0);place(stage,area.left,area.top,WIDTH,HEIGHT);}};
 const reframe=()=>{if(fullscreen)savedBounds={...savedBounds,...normalBounds()};else wm.setBounds(w,{x:w.x,y:w.y,...normalBounds()});};
 document.addEventListener('sub7-frame-layout-change',reframe);
 (w.disposers??=[]).push(()=>document.removeEventListener('sub7-frame-layout-change',reframe));
 w.disposers??=[];w.disposers.push(()=>{disposed=true;cancelAnimationFrame(raf);observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);w.node.removeEventListener('keydown',key,true);});
 w.ready=loadAssets().then(({data,texture})=>{
  if(disposed)return;
  model=new CreditsModel(data.lines);renderer=new CreditsRenderer(data,texture);loading.remove();
  const transcript=el('div',{class:'credits-transcript'},...model.layout.rows.filter(r=>r.text.trim()).map(r=>el('p',{text:r.text})));
  stage.append(transcript);resize();raf=requestAnimationFrame(animate);
  w.sessionCapture=()=>({angle:model.angle,top:model.top,frame:model.frame,remainder:model.remainder,dots:model.dots,fullscreen,savedBounds});
  w.sessionRestore=s=>{model.angle=number(s.angle,0,Math.PI*2);model.top=number(s.top,-model.layout.height,HEIGHT,HEIGHT);model.frame=number(s.frame,0,1e9);model.remainder=number(s.remainder,0,17);
   list(s.dots,70).forEach((d,i)=>{d=record(d);model.dots[i]={x:number(d.x,0,WIDTH),y:number(d.y,0,HEIGHT),dx:number(d.dx,1,3),dy:number(d.dy,1,3),px:d.px===true,py:d.py===true,color:Math.floor(number(d.color,1,6)),count:Math.floor(number(d.count,0,6))};});if(s.fullscreen===true&&!fullscreen){toggleFullscreen();const b=record(s.savedBounds);savedBounds={x:number(b.x,0,wm.stage.clientWidth),y:number(b.y,0,wm.stage.clientHeight),...normalBounds()};}draw();};
 }).catch(()=>{if(!disposed)loading.textContent='Credits could not be loaded. Close this window and try again.';});
 return w;
}
