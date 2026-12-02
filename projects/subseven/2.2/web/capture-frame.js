// All coordinates refer to the fictional 800 × 600 canvas, never a real screen.
export function capturePoint(clientX,clientY,bounds,width=800,height=600){
 if(!bounds||bounds.width<=0||bounds.height<=0)return null;
 const x=(clientX-bounds.left)/bounds.width,y=(clientY-bounds.top)/bounds.height;
 return x>=0&&x<1&&y>=0&&y<1?{x:Math.floor(x*width),y:Math.floor(y*height)}:null;
}

export function captureQuality(value,width=800,height=600){
 const quality=Number.isFinite(Number(value))?Math.max(1,Math.min(100,Math.round(Number(value)))):45;
 const scale=.08+.92*quality/100;
 return {quality,width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

// Downsampling makes the original preview's coarse blocks visible. JPEG adds
// the compression loss expected of a screen-transfer preview. Both canvases
// contain only our generated desktop; the browser never requests capture access.
export async function makeCaptureFrame(source,quality){
 const plan=captureQuality(quality,source.width,source.height);
 const frame=document.createElement('canvas');frame.width=plan.width;frame.height=plan.height;
 frame.getContext('2d').drawImage(source,0,0,frame.width,frame.height);
 if(plan.quality===100)return {image:frame,bytes:source.width*source.height*3,...plan};
 const encoded=frame.toDataURL('image/jpeg',Math.max(.08,plan.quality/100));
 const image=new Image();
 await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Unable to render the simulated capture.'));image.src=encoded;});
 return {image,bytes:Math.floor((encoded.length-encoded.indexOf(',')-1)*.75),...plan};
}
