// Windows' classic color dialog uses a 0..240 HSL scale (hue wraps at 240).
export const BASIC_COLORS=Object.freeze([
 '#ff8080','#ffff80','#80ff80','#00ff80','#80ffff','#0080ff','#ff80c0','#ff80ff',
 '#ff0000','#ffff00','#80ff00','#00ff40','#00ffff','#0080c0','#8080c0','#ff00ff',
 '#804040','#ff8040','#00ff00','#008080','#004080','#8080ff','#800040','#ff0080',
 '#800000','#ff8000','#008000','#008040','#0000ff','#0000a0','#800080','#8000ff',
 '#400000','#804000','#004000','#004040','#000080','#000040','#400040','#400080',
 '#000000','#808000','#808040','#808080','#408080','#c0c0c0','#400040','#ffffff'
]);
export const boundedColorNumber=(value,max)=>Math.max(0,Math.min(max,Number.isFinite(Number(value))?Number(value):0));
export function colorHex(value,fallback='#000000'){
 return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():fallback;
}
export function colorRGB(value){const hex=colorHex(value);return [1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16));}
export function rgbHex(rgb){return '#'+rgb.slice(0,3).map(value=>Math.round(boundedColorNumber(value,255)).toString(16).padStart(2,'0')).join('');}
export function rgbHSL(rgb,previousHue=0){
 const [r,g,b]=rgb.map(value=>boundedColorNumber(value,255)/255),high=Math.max(r,g,b),low=Math.min(r,g,b),difference=high-low,l=(high+low)/2;
 if(!difference)return {h:boundedColorNumber(previousHue,239),s:0,l:l*240};
 let h=high===r?(g-b)/difference+(g<b?6:0):high===g?(b-r)/difference+2:(r-g)/difference+4;
 return {h:h*40,s:difference/(1-Math.abs(2*l-1))*240,l:l*240};
}
export function hslRGB({h,s,l}){
 h=boundedColorNumber(h,240)/40;s=boundedColorNumber(s,240)/240;l=boundedColorNumber(l,240)/240;
 const chroma=(1-Math.abs(2*l-1))*s,x=chroma*(1-Math.abs(h%2-1)),m=l-chroma/2;
 const rgb=h<1?[chroma,x,0]:h<2?[x,chroma,0]:h<3?[0,chroma,x]:h<4?[0,x,chroma]:h<5?[x,0,chroma]:[chroma,0,x];
 return rgb.map(value=>Math.round((value+m)*255));
}
export function customColorList(value){return Array.from({length:16},(_,index)=>colorHex(Array.isArray(value)?value[index]:null));}
