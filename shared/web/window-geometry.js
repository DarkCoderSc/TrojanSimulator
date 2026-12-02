export function resizeBounds(rect,direction,dx,dy,{minWidth,minHeight,right,bottom}) {
 let {x,y,width,height}=rect;
 if(direction.includes('e'))width=Math.max(minWidth,Math.min(width+dx,right-x));
 if(direction.includes('s'))height=Math.max(minHeight,Math.min(height+dy,bottom-y));
 if(direction.includes('w')){const edge=x+width;x=Math.max(0,Math.min(x+dx,edge-minWidth));width=edge-x;}
 if(direction.includes('n')){const edge=y+height;y=Math.max(0,Math.min(y+dy,edge-minHeight));height=edge-y;}
 return {x:Math.round(x),y:Math.round(y),width:Math.round(width),height:Math.round(height)};
}
