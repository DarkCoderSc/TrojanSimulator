// Local terminal state. Messages are text, never terminal commands or markup.
const text=(value,max=4096)=>typeof value==='string'?Array.from(value).slice(0,max).join(''):'';
const integer=(value,min,max,fallback)=>Number.isFinite(value)?Math.min(max,Math.max(min,Math.floor(value))):fallback;

export class RealisticMatrixModel {
 constructor(){this.running=false;this.server='';this.crt=false;this.message='';this.characters=[];this.index=0;this.remaining=70;}
 start(server){this.running=true;this.server=text(server,100);this.clear();}
 clear(){this.message='';this.characters=[];this.index=0;this.remaining=70;}
 stop(){this.running=false;this.clear();}
 send(value){
  if(!this.running)return false;
  const message=text(value);if(!message)return false;
  this.message=message;this.characters=Array.from(message);this.index=0;this.remaining=70;return true;
 }
 get typing(){return this.running&&this.index<this.characters.length;}
 get visible(){return this.characters.slice(0,this.index).join('');}
 step(){
  if(!this.typing)return;
  const character=this.characters[this.index++];
  // Small, deterministic pauses make each line feel typed rather than streamed.
  this.remaining=/[.!?\n]/.test(character)?230:/[,;:]/.test(character)?130:45+(this.index*17%4)*13;
 }
 snapshot(){return {running:this.running,server:this.server,crt:this.crt,message:this.message,index:this.index,remaining:this.remaining};}
 restore(saved){
  this.running=saved?.running===true;this.server=text(saved?.server,100);this.crt=saved?.crt===true;
  this.message=text(saved?.message);this.characters=Array.from(this.message);
  this.index=integer(saved?.index,0,this.characters.length,0);this.remaining=integer(saved?.remaining,0,1000,70);
 }
}
