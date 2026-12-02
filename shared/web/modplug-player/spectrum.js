// Original-width LED columns: nine per stereo channel, twenty in mono.
// The quiet LEDs stay visible, including the red high-level band at the top.
const clamp=value=>Math.max(0,Math.min(1,Number(value)||0));
const color=(row,rows,lit)=>{
 const t=row/Math.max(1,rows-1);
 if(t>.78)return lit?'#ff3030':'#502020';
 return lit?'#00e8e8':'#004040';
};
function panel(context,values,x,width,height,bands){
 // Each channel has its own recessed border; the space between stays gray.
 context.fillStyle='#3c3c3c';context.fillRect(x,0,width,height);
 context.fillStyle='#b8b8b8';context.fillRect(x+width-1,0,1,height);context.fillRect(x,height-1,width,1);
 context.fillStyle='#000';context.fillRect(x+1,1,width-2,height-2);
 const rows=(height-1)/2,columnWidth=(width-bands-1)/bands;
 for(let band=0;band<bands;band++){
  const begin=Math.floor(values.length*band/bands),end=Math.max(begin+1,Math.floor(values.length*(band+1)/bands));
  let peak=0,sum=0;
  for(let bin=begin;bin<end;bin++){const value=Number(values[bin])||0;sum+=value;peak=Math.max(peak,value);}
  const amount=Math.round(clamp((peak*.65+sum/(end-begin)*.35)/255)*rows);
  const left=x+1+band*(columnWidth+1);
  for(let row=0;row<rows;row++){
   context.fillStyle=color(row,rows,row<amount);
   context.fillRect(left,height-2-row*2,columnWidth,1);
  }
 }
}
// Fit the bevel to complete LED cells. Any remainder belongs to the gray
// surround, never to a black inset between the LEDs and their outer bevel.
const panelWidth=(available,bands)=>bands*(Math.max(1,Math.floor((available-bands-1)/bands))+1)+1;
export function drawStereoSpectrum(canvas,left,right,mode='stereo'){
 const context=canvas.getContext('2d');if(!context)return;
 context.fillStyle='#787878';context.fillRect(0,0,canvas.width,canvas.height);
 const height=Math.max(3,2*Math.floor((canvas.height-1)/2)+1);
 if(mode==='mono'){
  const merged=left.map((value,index)=>Math.round((value+(right[index]||0))/2));
  const width=panelWidth(canvas.width,20);
  panel(context,merged,Math.floor((canvas.width-width)/2),width,height,20);
 }else{
  const gap=40,width=panelWidth(Math.floor((canvas.width-gap)/2),9);
  panel(context,left,0,width,height,9);panel(context,right,canvas.width-width,width,height,9);
 }
}
export function drawOutputMeter(canvas,level){
 const context=canvas.getContext('2d');if(!context)return;
 context.fillStyle='#000';context.fillRect(0,0,canvas.width,canvas.height);
 const rows=Math.floor(canvas.height/2),amount=Math.round(clamp(level)*rows);
 for(let row=0;row<rows;row++){
  const ratio=row/Math.max(1,rows-1),lit=row<amount;
  context.fillStyle=ratio>.88?(lit?'#ff2600':'#361000'):ratio>.64?(lit?'#e7df00':'#302b00'):(lit?'#1cff00':'#093000');
  context.fillRect(1,canvas.height-1-row*2,canvas.width-2,1);
 }
}
