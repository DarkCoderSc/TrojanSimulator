import {createDecoder,DecoderSlots} from './audio-decoder.js';

let slots,port,generation=0,sampleRate=48000,ended=false,prepareToken=0,prepareEpoch=0;
const initialized=createDecoder().then(value=>{slots=new DecoderSlots(value);return value;});
// Initialization may reject before the first control message is delivered.
// The init request below reports that same rejection to the player explicitly.
initialized.catch(()=>{});
const fail=(error,request)=>postMessage({type:'error',request,generation,error:String(error?.message||error).slice(0,300)});
self.onmessage=async({data})=>{
 const message=data||{};
 try{
  if(message.type==='init'){
   sampleRate=Math.max(8000,Math.min(192000,Number(message.sampleRate)||48000));port=message.port;
   port.onmessage=({data})=>{
    const decoder=slots?.current;
    if(data?.type!=='pull'||data.generation!==generation||!decoder?.module||ended)return;
    try{
     const count=Math.max(0,Math.min(8,Math.trunc(data.count)||0));
     for(let i=0;i<count&&!ended;i++){
      const chunk=decoder.read(sampleRate);
      if(!chunk.frames){ended=true;port.postMessage({type:'eof',generation});break;}
      port.postMessage({type:'chunk',generation,...chunk},[chunk.left.buffer,chunk.right.buffer]);
     }
    }catch(error){ended=true;fail(error);port.postMessage({type:'eof',generation});}
   };
   await initialized;postMessage({type:'initialized',request:message.request,decoder:slots.current.libraryInfo()});return;
  }
  if(message.type==='prepare'||message.type==='discardPrepared'){
   if(!Number.isSafeInteger(message.prepareToken)||message.prepareToken<0)throw Error('Invalid preparation token.');
   const reply={type:message.type==='prepare'?'prepared':'discarded',request:message.request,trackId:message.trackId,prepareToken:message.prepareToken};
   if(message.prepareToken<prepareToken){postMessage({...reply,stale:true});return;}
   prepareToken=message.prepareToken;const epoch=prepareEpoch;
   await initialized;
   if(message.prepareToken!==prepareToken||epoch!==prepareEpoch){postMessage({...reply,stale:true});return;}
   if(message.type==='discardPrepared'){prepareEpoch++;slots.discardPrepared();postMessage(reply);return;}
   if(typeof message.trackId!=='string'||!/^[a-z0-9-]{1,80}$/.test(message.trackId))throw Error('Invalid preparation track.');
   const metadata=slots.prepare(message.trackId,message.buffer,sampleRate);
   postMessage({...reply,metadata});return;
  }
  if(!Number.isSafeInteger(message.generation)||message.generation<generation)return;
  generation=message.generation;const token=generation;
  await initialized;if(token!==generation)return;
  if(message.type==='load'){
   const result=slots.load(message.trackId,message.buffer,sampleRate);ended=result.initialEnded;
   const transfer=result.initialChunks.flatMap(chunk=>[chunk.left.buffer,chunk.right.buffer]);
   postMessage({type:'loaded',request:message.request,generation,...result},transfer);
  }else if(message.type==='seek'){
   const decoder=slots.current;
   ended=false;const position=decoder.seek(message.position);postMessage({type:'seeked',request:message.request,generation,position,tracker:decoder.tracker()});
  }else if(message.type==='stop'){
   ended=true;prepareEpoch++;slots.close();postMessage({type:'stopped',request:message.request,generation});
  }
 }catch(error){fail(error,message.request);}
};
