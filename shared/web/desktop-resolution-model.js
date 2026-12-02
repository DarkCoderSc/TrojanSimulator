// Fictional display modes: no browser, operating-system or physical-display API.
export const RESOLUTION_MODES=Object.freeze([
 [640,480],[800,600],[1024,768],[1280,720],[1280,1024],[1600,1200],[1920,1080]
].map(([width,height])=>Object.freeze({id:width+'x'+height,width,height,bits:32,label:width+'x'+height+' [32 bit]'})));
export const resolutionMode=id=>RESOLUTION_MODES.find(mode=>mode.id===id)||null;

export function fitResolution(mode,width,height){
 const availableWidth=Math.max(1,Number.isFinite(width)?width:1),availableHeight=Math.max(1,Number.isFinite(height)?height:1);
 const scale=Math.min(availableWidth/mode.width,availableHeight/mode.height);
 return {width:mode.width,height:mode.height,scale,x:Math.max(0,(availableWidth-mode.width*scale)/2),y:Math.max(0,(availableHeight-mode.height*scale)/2)};
}

const bounded=value=>Number.isFinite(value)?Math.max(0,Math.min(16384,value)):0;
const bounds=value=>value&&typeof value==='object'?{x:bounded(value.x),y:bounded(value.y),width:Math.max(1,bounded(value.width)),height:Math.max(1,bounded(value.height))}:null;
function windowLayouts(saved){
 return (Array.isArray(saved)?saved:[]).slice(0,256).flatMap(w=>{
  if(typeof w?.id!=='string'||w.id.length>200||!w.bounds)return [];
  return [{id:w.id,bounds:bounds(w.bounds),restoreBounds:bounds(w.restoreBounds)}];
 });
}
export class DesktopResolution {
 constructor({capture=()=>[],paint=()=>{},recover=()=>{}}={}){Object.assign(this,{capture,paint,recover});this.id=null;this.previous=[];}
 list(){return RESOLUTION_MODES.map(mode=>({...mode}));}
 current(){return this.id;}
 apply(id){
  const mode=resolutionMode(id);if(!mode)throw Error('Choose an available screen resolution.');
  if(!this.id)this.previous=windowLayouts(this.capture());
  this.id=mode.id;this.paint(mode);return mode;
 }
 revert(){
  if(!this.id)return;
  const previous=this.previous;this.id=null;this.previous=[];this.paint(null);this.recover(previous);
 }
 snapshot(){return {mode:this.id,previous:windowLayouts(this.previous)};}
 restore(saved){this.id=resolutionMode(saved?.mode)?.id||null;this.previous=this.id?windowLayouts(saved?.previous):[];this.paint(resolutionMode(this.id));}
 reset(){this.revert();}
}
