// The original TSplash bitmap and geometry are preserved. The timing is a
// deliberately simulated load, measured from the supplied 60 fps recording.
export const SPLASH_DURATION=5120;
const stages=[[0,4],[2600,4],[2800,8],[3000,10],[3200,26],[3400,41],[3600,56],[3800,76],[4000,88],[4200,92],[5120,92]];
export function splashProgress(elapsed){
 const time=Math.max(0,Math.min(SPLASH_DURATION,Number(elapsed)||0));
 for(let i=1;i<stages.length;i++)if(time<=stages[i][0]){
  const [start,from]=stages[i-1],[end,to]=stages[i];
  return from+(to-from)*(time-start)/(end-start);
 }
 return 92;
}

export class ClientSplash {
 constructor(stage,data,{now=()=>performance.now(),schedule=fn=>requestAnimationFrame(fn),cancel=handle=>cancelAnimationFrame(handle),reducedMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true,document:doc=globalThis.document}={}){
  Object.assign(this,{stage,data,now,schedule,cancelFrame:cancel,reducedMotion,doc});this.node=null;this.frame=0;this.generation=0;this.promise=null;
 }
 get active(){return !!this.node;}
 play(onComplete){
  if(this.active)return this.promise;
  const make=(tag,attrs={})=>{const node=this.doc.createElement(tag);for(const [name,value]of Object.entries(attrs))name==='text'?node.textContent=value:node.setAttribute(name,String(value));return node;};
  const node=make('div',{class:'client-splash',role:'status','aria-label':'SubSeven loading','aria-busy':'true'});
  const image=make('img',{class:'client-splash-art',src:this.data.pictures['Splash.Image1'][0].url,alt:'SubSeven',width:200,height:83,draggable:false});
  const version=make('span',{class:'client-splash-version',text:'version: 2.2'});
  const gauge=make('div',{class:'client-splash-gauge',role:'progressbar','aria-label':'Loading SubSeven','aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':4});
  const fill=make('span',{class:'client-splash-fill'}),label=make('span',{class:'client-splash-label',text:'loading...'});
  gauge.append(fill);node.append(image,version,gauge,label);this.stage.append(node);this.node=node;
  const generation=++this.generation,started=this.now();
  this.promise=new Promise(resolve=>{this.resolve=resolve;});
  const result=this.promise;
  const finish=()=>{this.cleanup();this.resolve=null;this.promise=null;resolve(true);onComplete?.();};
  const resolve=this.resolve;
  const tick=()=>{
   if(generation!==this.generation||!this.node)return;
   const elapsed=this.now()-started;
   if(elapsed>=SPLASH_DURATION){finish();return;}
   const progress=this.reducedMotion()?stages.findLast(([time])=>time<=Math.max(0,elapsed))[1]:splashProgress(elapsed);
   fill.style.width=(177*progress/100)+'px';gauge.setAttribute('aria-valuenow',String(Math.round(progress)));
   this.frame=this.schedule(tick);
  };
  tick();return result;
 }
 cleanup(){this.cancelFrame(this.frame);this.frame=0;this.node?.remove();this.node=null;}
 cancel(){
  ++this.generation;this.cleanup();this.resolve?.(false);this.resolve=null;this.promise=null;
 }
 dispose(){this.cancel();}
}
