// Small PCM consumer only: parsing, decompression, mixing and seeking run in the
// dedicated decoder worker. Transferable buffers require no SharedArrayBuffer.
class ModPlugPCM extends AudioWorkletProcessor {
 constructor(){
  super();this.queue=[];this.offset=0;this.pending=0;this.generation=0;this.playing=false;this.started=false;this.eof=false;this.position=0;this.ticks=0;this.tracker={};
  this.port.onmessage=({data})=>{
   if(data.type==='dispose'){
    this.disposed=true;this.queue=[];this.decoder?.close();this.port.close();
   }else if(data.type==='attach'){
    this.decoder=data.port;this.decoder.onmessage=({data})=>{
     if(data.generation!==this.generation)return;
     if(data.type==='eof'){this.eof=true;this.pending=0;return;}
     if(data.type!=='chunk')return;
     this.pending=Math.max(0,this.pending-1);
     this.enqueue(data);
    };
   }else if(data.type==='reset'){
    this.queue=[];this.offset=this.pending=this.ticks=0;this.generation=data.generation;this.position=Number(data.position)||0;this.playing=data.playing===true;this.started=false;this.eof=data.initialEnded===true;this.tracker={};
    if(Array.isArray(data.initialChunks))for(const chunk of data.initialChunks.slice(0,4))this.enqueue(chunk);
    this.fill();
   }else if(data.type==='pause'){this.playing=false;this.started=false;this.report();}
   else if(data.type==='resume'){this.playing=true;this.started=false;this.fill();}
  };
 }
 enqueue(data){
  if(this.queue.length<8&&data?.left instanceof Float32Array&&data.right instanceof Float32Array&&data.frames===data.left.length&&data.frames===data.right.length&&data.frames>0&&data.frames<=2048)this.queue.push(data);
 }
 fill(){
  if(!this.playing||this.eof||!this.decoder)return;
  const available=this.queue.length+this.pending;
  if(available<4){const count=8-available;this.pending+=count;this.decoder.postMessage({type:'pull',generation:this.generation,count});}
 }
 report(type='progress'){this.port.postMessage({type,generation:this.generation,position:this.position,...this.tracker});}
 process(inputs,outputs){
  if(this.disposed)return false;
  const output=outputs[0],left=output[0],right=output[1];
  if(!this.playing||!left||!right)return true;
  let written=0;
  while(written<left.length&&this.queue.length){
   const head=this.queue[0],count=Math.min(left.length-written,head.frames-this.offset);
   left.set(head.left.subarray(this.offset,this.offset+count),written);right.set(head.right.subarray(this.offset,this.offset+count),written);
   this.offset+=count;written+=count;this.position=head.position+this.offset/sampleRate;this.tracker=head.tracker;
   if(this.offset===head.frames){this.queue.shift();this.offset=0;}
  }
  // Report actual PCM consumption, never merely a requested playback state.
  if(written&&!this.started){this.started=true;this.port.postMessage({type:'started',generation:this.generation,renderTime:currentTime});}
  this.fill();this.ticks+=left.length;
  if(this.ticks>=sampleRate/10){this.ticks=0;this.report();}
  if(this.eof&&!this.queue.length){this.playing=false;this.report('ended');}
  return true;
 }
}
registerProcessor('modplug-pcm',ModPlugPCM);
