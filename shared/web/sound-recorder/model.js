import {validateRecordedWave,RECORDING_LIMITS} from '../audio-recordings.js';
import {resolveWaveFixture} from '../wave-fixture.js';
import {OUTPUT_SAMPLE_RATE,OUTPUT_MAX_SECONDS,encodeOutputWav} from '../audio-output-recorder.js';

export async function readWave(blob){
 const info=await validateRecordedWave(blob),view=new DataView(await blob.arrayBuffer());let offset=12,dataOffset=0;
 while(offset<view.byteLength){const size=view.getUint32(offset+4,true);if(view.getUint32(offset,false)===0x64617461){dataOffset=offset+8;break;}offset+=8+size+(size&1);}
 const frames=Math.round(info.duration*info.sampleRate),bytes=info.bits/8;
 const sample=(frame,channel=0)=>{
  if(frame<0||frame>=frames)return 0;
  const at=dataOffset+frame*info.blockAlign+Math.min(channel,info.channels-1)*bytes;
  if(info.bits===8)return (view.getUint8(at)-128)/128;
  if(info.bits===16)return view.getInt16(at,true)/32768;
  if(info.bits===32)return view.getInt32(at,true)/2147483648;
  let value=view.getUint8(at)|(view.getUint8(at+1)<<8)|(view.getUint8(at+2)<<16);if(value&0x800000)value-=0x1000000;return value/8388608;
 };
 return {...info,blob,frames,sample};
}
export function waveEnvelope(wave,count=512,window){
 count=Math.max(0,Math.min(4096,Math.floor(Number(count)||0)));
 const peaks=new Float32Array(count);if(!wave?.frames)return peaks;
 if(window){
  const rate=Number(wave.sampleRate),start=Number(window.start??0),duration=Number(window.duration??wave.frames/rate);
  if(!Number.isFinite(rate)||rate<=0||!Number.isFinite(start)||!Number.isFinite(duration)||duration<=0)return peaks;
  const first=Math.floor(start*rate),frames=Math.ceil(duration*rate);
  if(!Number.isFinite(first)||!Number.isFinite(frames)||first>=wave.frames||first+frames<=0)return peaks;
  // Inspect only the visible interval, once per frame. Unlike the full-file
  // preview, this short moving window retains even single-frame transients.
  // Bins beyond either end remain silent instead of repeating edge samples.
  for(let index=0;index<count;index++){
   const begin=Math.max(0,first+Math.floor(index*frames/count)),end=Math.min(wave.frames,first+Math.floor((index+1)*frames/count));
   let peak=0;for(let frame=begin;frame<end;frame++)for(let channel=0;channel<wave.channels;channel++)peak=Math.max(peak,Math.abs(wave.sample(frame,channel)));
   peaks[index]=peak;
  }
  return peaks;
 }
 for(let index=0;index<count;index++){
  const start=Math.floor(index*wave.frames/count),end=Math.max(start+1,Math.floor((index+1)*wave.frames/count)),step=Math.max(1,Math.floor((end-start)/256));
  let peak=0;for(let frame=start;frame<end;frame+=step)for(let channel=0;channel<wave.channels;channel++)peak=Math.max(peak,Math.abs(wave.sample(frame,channel)));
  peaks[index]=peak;
 }return peaks;
}
export async function insertWave(previous,recording,position=0){
 const incoming=await readWave(recording),old=previous?await readWave(previous):null;
 if(old?.duration>OUTPUT_MAX_SECONDS)throw Error('Recording edits are limited to 120 seconds.');
 const start=Math.min(old?.duration||0,Math.max(0,Number(position)||0));
 const frames=Math.min(OUTPUT_SAMPLE_RATE*OUTPUT_MAX_SECONDS,Math.ceil(Math.max(old?.duration||0,start+incoming.duration)*OUTPUT_SAMPLE_RATE));
 const samples=new Float32Array(frames*2),startFrame=Math.round(start*OUTPUT_SAMPLE_RATE),lastFrame=Math.min(frames,startFrame+Math.round(incoming.duration*OUTPUT_SAMPLE_RATE));
 for(let frame=0;frame<frames;frame++)for(let channel=0;channel<2;channel++){
  const source=frame>=startFrame&&frame<lastFrame?incoming:old;
  if(source){const sourceFrame=Math.floor((frame-(source===incoming?startFrame:0))*source.sampleRate/OUTPUT_SAMPLE_RATE);samples[frame*2+channel]=source.sample(sourceFrame,channel);}
 }
 return new Blob([encodeOutputWav([samples],frames)],{type:'audio/wav'});
}
export async function loadVirtualWave(fileSystem,recordings,path,{fetcher=globalThis.fetch}={}){
 let entry=fileSystem.stat(path);
 if(!entry&&recordings){await recordings.ready;entry=fileSystem.stat(path);}
 if(entry?.recordingId){const recording=await recordings?.resolve(path);if(!recording)throw Error('This WAV recording is no longer available.');return recording.blob;}
 const fixture=resolveWaveFixture(fileSystem,path),response=await fetcher(fixture.url);
 if(!response.ok)throw Error('The specified WAV file could not be opened.');
 if(Number(response.headers?.get('content-length'))>RECORDING_LIMITS.fileBytes)throw Error('This WAV file is too large.');
 const reader=response.body?.getReader?.();
 if(!reader){const blob=await response.blob();if(blob.size>RECORDING_LIMITS.fileBytes)throw Error('This WAV file is too large.');return blob;}
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>RECORDING_LIMITS.fileBytes)throw Error('This WAV file is too large.');chunks.push(value);}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
 return new Blob(chunks,{type:'audio/wav'});
}
