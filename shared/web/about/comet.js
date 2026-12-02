// A tiny procedural DarkComet tribute: no sprite translation or video assets.
// The About window supplies the clock, so roll-up, backgrounding and disposal
// have the same lifetime as the credits. All coordinates are logical pixels.
import {LAST_PARAGRAPH_AT} from './credits-sequence.js';

export const COMET_START=LAST_PARAGRAPH_AT,COMET_END=COMET_START+9500;
const TAU=Math.PI*2,clamp=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
const mix=(a,b,t)=>a+(b-a)*t;
const random=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const bezier=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3;

export function cometFrame(elapsed,reducedMotion=false){
 const t=(elapsed-COMET_START)/1000;
 return {t,visible:!reducedMotion&&t>0&&elapsed<COMET_END,
  opacity:smooth(t/1.2)*(1-smooth((t-8)/1.5)),done:reducedMotion||elapsed>=COMET_END};
}

// The object curves towards the viewer, gathers speed, then flies past camera.
export function cometFlight(t){
 // One uninterrupted curve: no midpoint easing, pause or velocity reset.
 // Strictly decreasing x control points keep it moving across the banner.
 const p=Math.max(0,t/7.9);
 return {x:bezier(1.015,.83,.35,-.48,p),y:bezier(.07,.94,-.1,.97,p),r:mix(.16,3.1,p**1.6)};
}

export function createCometScene(canvas){
 const ctx=canvas.getContext('2d');
 let disposed=false,lastWidth=0,lastHeight=0,lastRatio=0,cleared=false;
 const stars=Array.from({length:90},(_,i)=>({x:random(i+2),y:random(i+92),z:.2+random(i+182)*.8}));
 const craters=Array.from({length:19},(_,i)=>{const a=random(i+310)*TAU,d=Math.sqrt(random(i+410))*.81;return {x:Math.cos(a)*d,y:Math.sin(a)*d,r:.045+random(i+510)*.11};});
 const dot=(x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,Math.max(.1,r),0,TAU);ctx.fill();};
 const glow=(x,y,r,color)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#387bff00');dot(x,y,r,g);};
 const point=(t,w,h)=>{const p=cometFlight(t);return {...p,x:p.x*w,y:p.y*h};};
 const core=(x,y,r,t)=>{
  ctx.save();ctx.translate(x,y);ctx.rotate(-.23+t*.07);
  ctx.globalCompositeOperation='screen';glow(0,0,r*2.25,'#2a9ae8a0');glow(-r*.27,-r*.34,r*1.4,'#84dcff90');
  // The uneven icy edge and cratered blue nucleus echo the supplied icon.
  ctx.globalCompositeOperation='source-over';ctx.beginPath();
  for(let i=0;i<=100;i++){const a=i/100*TAU,edge=r*(1+Math.sin(a*13+1)*.018+Math.sin(a*29)*.01);ctx.lineTo(Math.cos(a)*edge,Math.sin(a)*edge);}
  ctx.closePath();const sphere=ctx.createRadialGradient(-r*.39,-r*.48,r*.04,0,0,r*1.12);
  sphere.addColorStop(0,'#f1ffff');sphere.addColorStop(.18,'#b8eaff');sphere.addColorStop(.46,'#559cd6');sphere.addColorStop(.73,'#194875');sphere.addColorStop(.91,'#10263f');sphere.addColorStop(1,'#030c21');
  ctx.fillStyle=sphere;ctx.fill();ctx.save();ctx.clip();
  for(const c of craters){const cx=c.x*r,cy=c.y*r,rr=c.r*r;
   ctx.save();ctx.translate(cx,cy);ctx.scale(1,.69);
   const crater=ctx.createRadialGradient(-rr*.3,-rr*.35,rr*.05,0,0,rr);
   crater.addColorStop(0,'#06172bce');crater.addColorStop(.52,'#173856bb');crater.addColorStop(.8,'#315c7c77');crater.addColorStop(1,'#c6eeff33');
   dot(0,0,rr,crater);ctx.restore();
   ctx.strokeStyle='#c8efff70';ctx.lineWidth=Math.max(.5,r*.014);ctx.beginPath();ctx.ellipse(cx,cy,rr,rr*.69,-.1,.18,2.6);ctx.stroke();
  }
  for(let i=0;i<45;i++)dot((random(i+750)*2-1)*r,(random(i+850)*2-1)*r,.35+random(i+950)*r*.013,'#d8f5ff30');
  ctx.restore();ctx.globalCompositeOperation='screen';
  ctx.strokeStyle='#d9fbffbc';ctx.lineWidth=r*.035;ctx.beginPath();ctx.arc(0,0,r*1.015,3.25,5.3);ctx.stroke();
  glow(-r*.51,-r*.69,r*.2,'#edfffff0');ctx.restore();
 };
 const render=(elapsed,reducedMotion=false)=>{
  if(disposed||!ctx)return;
  const state=cometFrame(elapsed,reducedMotion);
  canvas.hidden=!state.visible;
  if(!state.visible){if(!cleared){ctx.clearRect(0,0,canvas.width,canvas.height);cleared=true;}return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const ratio=Math.min(globalThis.devicePixelRatio||1,2);
  if(w!==lastWidth||h!==lastHeight||ratio!==lastRatio){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);lastWidth=w;lastHeight=h;lastRatio=ratio;}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);cleared=false;
  const {t,opacity}=state;canvas.style.opacity=opacity;
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  // Leave the canvas transparent: the active Windows theme paints the form.
  const speed=smooth((t-4)/4);
  for(const s of stars){const x=((s.x*w-t*(3+speed*35)*s.z)%w+w)%w,y=((s.y*h+t*4*s.z)%h+h)%h;
   ctx.strokeStyle=`rgba(165,215,255,${(.25+.5*s.z)*(.8+.2*Math.sin(t*1.6+s.x*30))})`;ctx.lineWidth=s.z;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(1+speed*17)*s.z,y-speed*5*s.z);ctx.stroke();}
  // An elliptical bow wave at the point of arrival, with no backdrop wash.
  ctx.globalCompositeOperation='screen';
  const gate=smooth(t/1.5)*(1-smooth((t-3)/2.5));
  if(gate>0){ctx.save();ctx.translate(w*.82,h*.26);ctx.rotate(-.55);
   for(let i=0;i<3;i++){ctx.strokeStyle=`rgba(98,205,255,${gate*(.2-i*.045)})`;ctx.lineWidth=1.4-i*.25;ctx.beginPath();ctx.ellipse(0,0,(18+t*11+i*8),9+t*5+i*3,0,0,TAU);ctx.stroke();}ctx.restore();}
  const head=point(t,w,h),r=Math.min(w*.105,h*.23)*head.r;
  // Soft, expanding jets break up the tail's silhouette into turbulent vapour.
  for(let i=38;i>=0;i--){const age=i/38*2.15,p=point(t-age,w,h),a=(1-i/39)*.16;
   const curl=Math.sin(age*7+t*3)*age*9;
   glow(p.x+curl*.6,p.y+curl,Math.max(2,r*(.46+age*.35)),`rgba(33,160,235,${a})`);
  }
  // A broad blue ion tail surrounds fine, braided white/cyan plasma filaments.
  for(let strand=0;strand<12;strand++){
   ctx.beginPath();
   for(let j=0;j<65;j++){const age=j/64*2.55,p=point(t-age,w,h),spread=Math.sin(age*2.9+t*2+strand*.67)*age*(4+strand*.3);
    const x=p.x+spread*.55,y=p.y+spread; j?ctx.lineTo(x,y):ctx.moveTo(x,y);}
   const tail=point(t-2.55,w,h),plasma=ctx.createLinearGradient(head.x,head.y,tail.x,tail.y);
   const alpha=strand<5?.06+strand*.012:.09+(strand-5)*.023;
   plasma.addColorStop(0,`rgba(168,239,255,${alpha*2})`);plasma.addColorStop(.35,`rgba(36,149,241,${alpha})`);plasma.addColorStop(1,'#0d62af00');ctx.strokeStyle=plasma;
   ctx.lineWidth=strand<5?r*(1.8-strand*.2):Math.max(.65,r*.034);ctx.lineCap='round';ctx.stroke();
  }
  // Deterministic embers follow their own ballistic drift, independent of FPS.
  for(let i=0;i<120;i++){
   const age=((t*.8+random(i+1100)*2.4)%2.4),born=t-age;
   if(born<.3)continue;const p=point(born,w,h),angle=random(i+1300)*TAU;
   const drift=age*(8+random(i+1400)*23),x=p.x+Math.cos(angle)*drift,y=p.y+Math.sin(angle)*drift;
   const a=(1-age/2.4)*.7;ctx.fillStyle=`rgba(130,218,255,${a})`;
   ctx.fillRect(x,y,1+random(i+1500)*2,1+random(i+1500)*2);
  }
  if(t<8.1){
   // Curved shock front, not a fullscreen flash.
   ctx.save();ctx.translate(head.x,head.y);ctx.rotate(-.67);
   ctx.strokeStyle='#9defff55';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(0,0,r*1.28,r*1.55,0,1.45,4);ctx.stroke();ctx.restore();
   core(head.x,head.y,r,t);
  }
  if(t>7){const age=t-7;ctx.strokeStyle=`rgba(110,211,255,${Math.max(0,.35-age*.14)})`;ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(w*.27,h*.73,age*w*.38,age*h*.4,-.2,0,TAU);ctx.stroke();}
  ctx.globalCompositeOperation='source-over';
 };
 return {render,dispose(){disposed=true;canvas.hidden=true;canvas.width=canvas.height=1;}};
}
