import createOpenMPT from './vendor/libopenmpt.js';

export const MODULE_MAX_BYTES=2*1024*1024;
export const PCM_FRAMES=2048;
const cleanInfo=value=>String(value||'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
// Only this worker-side adapter touches WASM. Each instance owns one module and
// two fixed PCM buffers; all input and returned C strings are released promptly.
export class ModuleDecoder {
 constructor(library,{now=()=>performance.now()}={}){this.lib=library;this.now=now;this.module=0;this.left=0;this.right=0;this.duration=0;this.renderCPU=0;this.measured=false;}
 string(pointer){if(!pointer)return '';try{return this.lib.UTF8ToString(pointer);}finally{this.lib._openmpt_free_string(pointer);}}
 key(value,read){
  const l=this.lib,saved=l.stackSave(),pointer=l.stackAlloc(value.length+1);
  try{for(let i=0;i<value.length;i++)l.HEAPU8[pointer+i]=value.charCodeAt(i);l.HEAPU8[pointer+value.length]=0;return read(pointer);}finally{l.stackRestore(saved);}
 }
 libraryInfo(){return this.key('library_version',key=>this.string(this.lib._openmpt_get_string(key)));}
 load(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<32||buffer.byteLength>MODULE_MAX_BYTES)throw Error('Invalid or oversized tracker file.');
  this.close();const l=this.lib,input=l._malloc(buffer.byteLength);if(!input)throw Error('Not enough memory to load this song.');
  try{
   l.HEAPU8.set(new Uint8Array(buffer),input);
   this.module=l._openmpt_module_create_from_memory2(input,buffer.byteLength,0,0,0,0,0,0,0);
  }finally{l._free(input);}
  if(!this.module)throw Error('This file could not be decoded as tracker music.');
  try{
   this.left=l._malloc(PCM_FRAMES*4);this.right=l._malloc(PCM_FRAMES*4);
   if(!this.left||!this.right)throw Error('Not enough memory to play this song.');
   l._openmpt_module_set_repeat_count(this.module,0);
   l._openmpt_module_set_render_param(this.module,2,100);
   l._openmpt_module_set_render_param(this.module,3,8);
   this.duration=l._openmpt_module_get_duration_seconds(this.module);
   if(!Number.isFinite(this.duration)||this.duration<=0||this.duration>86400)throw Error('This song has an invalid playback duration.');
   const meta={duration:this.duration,channels:l._openmpt_module_get_num_channels(this.module),orders:l._openmpt_module_get_num_orders(this.module),patterns:l._openmpt_module_get_num_patterns(this.module),samples:l._openmpt_module_get_num_samples(this.module),instruments:l._openmpt_module_get_num_instruments(this.module),decoder:this.libraryInfo()};
   for(const name of ['title','type','type_long','tracker','artist','message'])meta[name]=this.key(name,key=>this.string(l._openmpt_module_get_metadata(this.module,key))).slice(0,name==='message'?4096:256);
   meta.format=meta.type.toUpperCase();
   // Tracker authors often put their credits in sample/instrument names rather
   // than a song message. Read only bounded lists and publish one plain string.
   const names=(kind,count)=>{
    const result=[];
    for(let i=0;i<Math.min(64,Math.max(0,count));i++){
     const name=cleanInfo(this.string(l['_openmpt_module_get_'+kind+'_name'](this.module,i))).slice(0,128);
     if(name&&!result.includes(name))result.push(name);
    }
    return result.join(' / ');
   };
   const instrumentNames=names('instrument',meta.instruments),sampleNames=names('sample',meta.samples);
   meta.infoText=[meta.title,meta.artist&&'Artist: '+meta.artist,meta.tracker&&'Tracker: '+meta.tracker,
    (meta.type_long||meta.format)+' — '+meta.channels+' channels, '+meta.orders+' orders, '+meta.patterns+' patterns',
    meta.message,instrumentNames&&'Instruments: '+instrumentNames,sampleNames&&'Samples: '+sampleNames]
    .map(cleanInfo).filter(Boolean).join('   •   ').slice(0,8192);
   return meta;
  }catch(error){this.close();throw error;}
 }
 tracker(){
  const l=this.lib,m=this.module;return {order:l._openmpt_module_get_current_order(m),pattern:l._openmpt_module_get_current_pattern(m),row:l._openmpt_module_get_current_row(m),bpm:l._openmpt_module_get_current_tempo(m),speed:l._openmpt_module_get_current_speed(m),activeChannels:l._openmpt_module_get_current_playing_channels(m),renderCPU:this.renderCPU};
 }
 read(sampleRate=48000){
  if(!this.module)throw Error('No song is loaded.');
  if(!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>192000)throw Error('Invalid audio sample rate.');
  const l=this.lib,position=l._openmpt_module_get_position_seconds(this.module),tracker=this.tracker();
  const started=this.now(),frames=l._openmpt_module_read_float_stereo(this.module,sampleRate,PCM_FRAMES,this.left,this.right),elapsed=this.now()-started;
  if(!Number.isInteger(frames)||frames<0||frames>PCM_FRAMES)throw Error('The tracker decoder returned invalid audio.');
  if(frames){
   // This is decoder load, not the user's operating-system CPU utilization.
   const load=Number.isFinite(elapsed)?Math.max(0,Math.min(100,elapsed*sampleRate/(frames*10))):0;
   this.renderCPU=this.measured?this.renderCPU*.8+load*.2:load;this.measured=true;
  }
  tracker.renderCPU=this.renderCPU;
  return {frames,position,tracker,left:l.HEAPF32.slice(this.left/4,this.left/4+frames),right:l.HEAPF32.slice(this.right/4,this.right/4+frames)};
 }
 seek(seconds){if(!this.module)throw Error('No song is loaded.');return this.lib._openmpt_module_set_position_seconds(this.module,Math.max(0,Math.min(this.duration,Number(seconds)||0)));}
 close(){
  if(this.module)this.lib._openmpt_module_destroy(this.module);
  if(this.left)this.lib._free(this.left);if(this.right)this.lib._free(this.right);
  this.module=this.left=this.right=0;this.duration=0;this.renderCPU=0;this.measured=false;
 }
}
export const INITIAL_PCM_CHUNKS=4;
// One foreground module plus one speculative module share the same WASM heap.
// Promotion only swaps ownership; its opening PCM has already been rendered.
export class DecoderSlots {
 constructor(decoder){this.current=decoder;this.prepared=null;}
 prime(decoder,sampleRate){
  const chunks=[];let ended=false;
  for(let i=0;i<INITIAL_PCM_CHUNKS;i++){
   const chunk=decoder.read(sampleRate);if(!chunk.frames){ended=true;break;}chunks.push(chunk);
  }
  return {initialChunks:chunks,initialEnded:ended};
 }
 prepare(trackId,buffer,sampleRate){
  if(this.prepared?.trackId===trackId&&this.prepared.sampleRate===sampleRate)return this.prepared.metadata;
  this.discardPrepared();
  const decoder=new ModuleDecoder(this.current.lib,{now:this.current.now});
  try{
   const metadata=decoder.load(buffer),initial=this.prime(decoder,sampleRate);
   this.prepared={trackId,sampleRate,decoder,metadata,...initial};return metadata;
  }catch(error){decoder.close();throw error;}
 }
 load(trackId,buffer,sampleRate){
  if(this.prepared?.trackId===trackId&&this.prepared.sampleRate===sampleRate){
   const ready=this.prepared;this.prepared=null;this.current.close();this.current=ready.decoder;
   return {metadata:ready.metadata,initialChunks:ready.initialChunks,initialEnded:ready.initialEnded,prepared:true};
  }
  const metadata=this.current.load(buffer);
  return {metadata,...this.prime(this.current,sampleRate),prepared:false};
 }
 discardPrepared(){this.prepared?.decoder.close();this.prepared=null;}
 close(){this.current.close();this.discardPrepared();}
}
export async function createDecoder(){return new ModuleDecoder(await createOpenMPT({noInitialRun:true}));}
