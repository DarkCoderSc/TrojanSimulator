// Low-resolution CRT-style histories, redrawn at the actual CSS size.
function surface(canvas){
 const width=Math.max(1,Math.round(canvas.clientWidth)),height=Math.max(1,Math.round(canvas.clientHeight));
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
 const c=canvas.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,width,height);return {c,width,height};
}
export function graph(canvas,values,color='#00ff00'){
 const {c,width,height}=surface(canvas);c.lineWidth=1;c.strokeStyle='#005b32';c.beginPath();
 for(let x=.5;x<width;x+=12){c.moveTo(x,0);c.lineTo(x,height);}for(let y=.5;y<height;y+=12){c.moveTo(0,y);c.lineTo(width,y);}c.stroke();
 c.strokeStyle=color;c.beginPath();values.forEach((value,i)=>{const x=i/(values.length-1)*(width-1),y=height-1-Math.min(100,value)/100*(height-2);i?c.lineTo(x,y):c.moveTo(x,y);});c.stroke();
}
export function meter(canvas,percent,label){
 const {c,width,height}=surface(canvas),bottom=height-28,top=8,barWidth=Math.min(34,width-16),left=Math.round((width-barWidth)/2);
 for(let y=bottom;y>top;y-=4){c.fillStyle=(bottom-y)/(bottom-top)*100<percent?'#00ff00':'#003000';c.fillRect(left,y,barWidth,2);c.fillStyle='#000';c.fillRect(Math.floor(width/2),y,1,2);}
 c.fillStyle='#00ff00';c.font="bold 12px 'XP Tahoma',Tahoma,sans-serif";c.textAlign='center';c.fillText(label,width/2,height-9);
}
