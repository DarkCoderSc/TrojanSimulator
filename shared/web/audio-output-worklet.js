// This processor handles the audio graph supplied by its caller; it never
// requests a device. Its speaker output stays silent for output and explicitly
// permissioned microphone recording alike.
class SimulatedOutputProcessor extends AudioWorkletProcessor{
 constructor(options){
  super();const requested=Number(options.processorOptions?.maxFrames);
  this.maxFrames=Math.max(1,Math.min(Math.round(sampleRate*120),Math.trunc(requested)||Math.round(sampleRate*10)));
  this.total=0;this.used=0;this.chunk=new Float32Array(4096);this.done=false;
  this.port.onmessage=event=>{if(event.data?.type==='stop')this.finish();};
 }
 flush(){if(!this.used)return;const samples=this.chunk.slice(0,this.used);this.port.postMessage({type:'chunk',samples},[samples.buffer]);this.used=0;}
 finish(){if(this.done)return;this.done=true;this.flush();this.port.postMessage({type:'complete'});}
 process(inputs,outputs){
  const output=outputs[0]||[];for(const channel of output)channel.fill(0);
  if(this.done)return false;
  const channels=inputs[0]||[],left=channels[0],right=channels[1]||left;
  const frames=output[0]?.length||left?.length||128;
  for(let frame=0;frame<frames&&!this.done;frame++){
   this.chunk[this.used++]=Number.isFinite(left?.[frame])?left[frame]:0;
   this.chunk[this.used++]=Number.isFinite(right?.[frame])?right[frame]:0;
   this.total++;if(this.used===this.chunk.length)this.flush();
   if(this.total>=this.maxFrames)this.finish();
  }
  return !this.done;
 }
}
registerProcessor('simulated-audio-output',SimulatedOutputProcessor);
