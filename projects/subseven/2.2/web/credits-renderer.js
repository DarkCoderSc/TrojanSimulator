import {WIDTH,HEIGHT,meshNormals} from './credits-model.js';

// Small, deterministic software renderer: the original X mesh, camera-relative
// chrome coordinates, bilinear lake texture, Gouraud light and a depth buffer.
// It works offline even when the browser has hardware/WebGL acceleration off.
export class CreditsRenderer{
 constructor(data,texture){
  this.vertices=data.vertices;this.triangles=data.triangles;this.normals=meshNormals(data.vertices,data.triangles);
  this.canvas=document.createElement('canvas');this.canvas.width=WIDTH;this.canvas.height=HEIGHT;
  this.context=this.canvas.getContext('2d',{alpha:false});this.image=this.context.createImageData(WIDTH,HEIGHT);
  this.depth=new Float32Array(WIDTH*HEIGHT);this.points=new Float32Array(data.vertices.length/3*7);
  const source=document.createElement('canvas');source.width=texture.width;source.height=texture.height;
  const ctx=source.getContext('2d');ctx.drawImage(texture,0,0);
  this.texture=ctx.getImageData(0,0,source.width,source.height).data;this.tw=source.width;this.th=source.height;
  this.packed=new Uint32Array(this.image.data.buffer);
 }
 render(angle){
  const {vertices:v,normals:n,points:p,triangles:t}=this,c=Math.cos(angle),s=Math.sin(angle);
  // D3DRM's default front=1, field=.5 gives focal length max(width,height).
  for(let i=0,j=0;i<v.length;i+=3,j+=7){
   const x=c*v[i]+s*v[i+2]-2.7,y=v[i+1]-7,z=-s*v[i]+c*v[i+2]+30;
   const nx=c*n[i]+s*n[i+2],ny=n[i+1],nz=-s*n[i]+c*n[i+2];
   const length=Math.hypot(x,y,z),ex=x/length,ey=y/length,ez=z/length,dot=ex*nx+ey*ny+ez*nz;
   const rx=ex-2*dot*nx,ry=ey-2*dot*ny,rz=ez-2*dot*nz;
   const m=2*Math.sqrt(rx*rx+ry*ry+(rz-1)*(rz-1))||1;
   p[j]=WIDTH/2+x*WIDTH/z;p[j+1]=HEIGHT/2-y*WIDTH/z;p[j+2]=1/z;
   p[j+3]=(.5+rx/m)/z;p[j+4]=(.5-ry/m)/z;
   p[j+5]=(.1+.9*Math.max(0,-nz))/z;p[j+6]=z;
  }
  this.packed.fill(0xff000000);this.depth.fill(0);
  for(let f=0;f<t.length;f+=3)this.triangle(t[f]*7,t[f+1]*7,t[f+2]*7);
  this.context.putImageData(this.image,0,0);return this.canvas;
 }
 triangle(a,b,c){
  const p=this.points,ax=p[a],ay=p[a+1],bx=p[b],by=p[b+1],cx=p[c],cy=p[c+1];
  const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(area)<.00001)return;
  const left=Math.max(0,Math.floor(Math.min(ax,bx,cx))),right=Math.min(WIDTH-1,Math.ceil(Math.max(ax,bx,cx)));
  const top=Math.max(0,Math.floor(Math.min(ay,by,cy))),bottom=Math.min(HEIGHT-1,Math.ceil(Math.max(ay,by,cy)));
  const out=this.image.data,texture=this.texture,tw=this.tw,th=this.th;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const w0=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/area;
   const w1=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/area,w2=1-w0-w1;
   if(w0<0||w1<0||w2<0)continue;
   const z=w0*p[a+2]+w1*p[b+2]+w2*p[c+2],pixel=y*WIDTH+x;
   if(z<=this.depth[pixel])continue;this.depth[pixel]=z;
   const u=(w0*p[a+3]+w1*p[b+3]+w2*p[c+3])/z,v=(w0*p[a+4]+w1*p[b+4]+w2*p[c+4])/z;
   const light=(w0*p[a+5]+w1*p[b+5]+w2*p[c+5])/z;
   const tx=(u-Math.floor(u))*(tw-1),ty=(v-Math.floor(v))*(th-1),ix=Math.floor(tx),iy=Math.floor(ty),fx=tx-ix,fy=ty-iy;
   const i00=(iy*tw+ix)*4,i10=(iy*tw+Math.min(ix+1,tw-1))*4,i01=(Math.min(iy+1,th-1)*tw+ix)*4,i11=(Math.min(iy+1,th-1)*tw+Math.min(ix+1,tw-1))*4;
   for(let channel=0;channel<3;channel++)out[pixel*4+channel]=((texture[i00+channel]*(1-fx)+texture[i10+channel]*fx)*(1-fy)+(texture[i01+channel]*(1-fx)+texture[i11+channel]*fx)*fy)*light;
  }
 }
}
