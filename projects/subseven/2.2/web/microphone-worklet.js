// Mono voice capture with bounded streaming resampling. Output remains silent:
// the microphone is never routed to the user's speakers while recording.
class LocalMicrophoneProcessor extends AudioWorkletProcessor{
 constructor(options){
  super();const settings=options.processorOptions||{};
  this.ratio=sampleRate/11025;this.remaining=this.ratio;this.sum=0;
  this.maxSamples=Math.max(11025,Math.min(1102500,Math.trunc(settings.maxSamples)||110250));
  this.total=0;this.used=0;this.chunk=new Float32Array(1024);this.done=false;
  this.port.onmessage=event=>{if(event.data?.type==='stop')this.finish();};
 }
 flush(){if(!this.used)return;const samples=this.chunk.slice(0,this.used);this.port.postMessage({type:'chunk',samples},[samples.buffer]);this.used=0;}
 finish(){if(this.done)return;this.done=true;this.flush();this.port.postMessage({type:'complete'});}
 write(sample){
  this.chunk[this.used++]=sample;this.total++;if(this.used===this.chunk.length)this.flush();
  if(this.total>=this.maxSamples)this.finish();
 }
 process(inputs,outputs){
  for(const channel of outputs[0]||[])channel.fill(0);
  if(this.done)return false;
  const channels=inputs[0]||[],input=channels[0];if(!input)return true;
  for(let i=0;i<input.length&&!this.done;i++){
   let value=0;for(const channel of channels)value+=Number.isFinite(channel[i])?channel[i]:0;value/=channels.length;
   let available=1;
   while(available>1e-8&&!this.done){const amount=Math.min(available,this.remaining);this.sum+=value*amount;this.remaining-=amount;available-=amount;
    if(this.remaining<1e-8){this.write(this.sum/this.ratio);this.remaining=this.ratio;this.sum=0;}
   }
  }
  return !this.done;
 }
}
registerProcessor('sub7-local-microphone',LocalMicrophoneProcessor);
