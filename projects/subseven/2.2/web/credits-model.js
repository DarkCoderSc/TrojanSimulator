// Ported from credits_unit.pas. A fixed 60 Hz tick models doWaitVBlank without
// making movement faster on a 120/144 Hz display. No Delphi code is evaluated.
export const WIDTH=384,HEIGHT=347,TICK=1000/60;

export function parseCredit(line){
 let text=line,size=12,color='#ffffff',bold=false,italic=false,underline=false,rule=false;
 const take=code=>{if(text.endsWith(String.fromCharCode(code))){text=text.slice(0,-1);return true;}return false;};
 if(take(2))size=36;
 if(take(3))color='#8080ff';
 if(take(4))color='#ffff00';
 if(take(5))color='#00ff00';
 bold=take(7);italic=take(8);underline=take(9);
 if(text.startsWith('http')){bold=italic=false;underline=true;color='#0000ff';}
 rule=take(1);
 return {text,size,color,bold,italic,underline,rule,height:size===36?41:15};
}

export function layoutCredits(lines){
 let y=0;
 const rows=lines.map(line=>{const row={...parseCredit(line),y};y+=row.height;return row;});
 return {rows,height:y};
}

export class CreditsModel{
 constructor(lines,random=Math.random){
  this.layout=layoutCredits(lines);this.angle=0;this.top=HEIGHT;this.frame=0;this.remainder=0;
  const rand=max=>Math.floor(random()*max);
  this.dots=Array.from({length:70},()=>({x:rand(WIDTH)+1,y:rand(HEIGHT)+1,dx:rand(3)+1,dy:rand(3)+1,px:rand(7)<=1,py:rand(7)<=1,color:rand(6)+1,count:0}));
 }
 advance(ms){
  this.remainder+=Math.max(0,ms);
  const ticks=Math.floor((this.remainder+1e-7)/TICK);this.remainder-=ticks*TICK;
  for(let i=0;i<ticks;i++)this.tick();
 }
 tick(){
  this.angle=(this.angle+.05)%(Math.PI*2);
  if(this.frame++%2===0)this.top--;
  if(this.top+this.layout.height<0)this.top=HEIGHT;
  for(const d of this.dots){
   d.x+=d.px?d.dx:-d.dx;
   if(d.x>WIDTH||d.x<0){d.px=!d.px;d.x+=d.px?d.dx:-d.dx;}
   d.y+=d.py?d.dy:-d.dy;
   // Original compared y with Width; use Height so stars stay on the surface.
   if(d.y>HEIGHT||d.y<0){d.py=!d.py;d.y+=d.py?d.dy:-d.dy;}
   if(++d.count===7){d.color=d.color%6+1;d.count=0;}
  }
 }
}

export function starPixels(dot){
 const palette=['','#000000','#808080','#c0c0c0','#ffffff','#c0c0c0','#808080'];
 const pixels=[[0,0]];
 if([3,4,5].includes(dot.color))pixels.push([-1,0],[1,0]);
 if([2,4,6].includes(dot.color))pixels.push([0,-1],[0,1]);
 return {color:palette[dot.color],pixels};
}

export function meshNormals(vertices,triangles){
 const normals=new Float32Array(vertices.length);
 for(let f=0;f<triangles.length;f+=3){
  const [a,b,c]=triangles.slice(f,f+3).map(i=>i*3);
  const ux=vertices[b]-vertices[a],uy=vertices[b+1]-vertices[a+1],uz=vertices[b+2]-vertices[a+2];
  const vx=vertices[c]-vertices[a],vy=vertices[c+1]-vertices[a+1],vz=vertices[c+2]-vertices[a+2];
  // The original X mesh uses Direct3D's clockwise, left-handed face winding.
  const x=uz*vy-uy*vz,y=ux*vz-uz*vx,z=uy*vx-ux*vy;
  const length=Math.hypot(x,y,z)||1;
  for(const n of [a,b,c]){normals[n]+=x/length;normals[n+1]+=y/length;normals[n+2]+=z/length;}
 }
 for(let i=0;i<normals.length;i+=3){const length=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;for(let j=0;j<3;j++)normals[i+j]/=length;}
 return normals;
}
