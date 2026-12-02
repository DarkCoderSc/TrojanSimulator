import {choice,number} from '../../session/data.js';
export const DAY=86_400_000,ENCRYPTION_DELAY=1800,ENCRYPTION_DURATION=6500,DECRYPTION_DURATION=4500;
export const countDown=milliseconds=>{
 let seconds=Math.max(0,Math.ceil(milliseconds/1000));
 return [Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
};
// Only toggles flags on the shared fictional records. No encryption or IO.
export class WannaCryModel{
 constructor(documents,{now=()=>Date.now()}={}){this.documents=documents;this.now=now;this.phase='idle';this.offset=0;}
 start(){if(!['idle','restored'].includes(this.phase))return false;this.documents.reset();this.offset=0;this.startedAt=this.now();this.phase='encrypting';return true;}
 advanceDay(){if(this.phase!=='idle')this.offset+=DAY;}
 decrypt(){if(this.phase!=='locked')return false;this.phase='decrypting';this.decryptAt=this.now();return true;}
 tick(){
  const n=this.documents.files.length,now=this.now();
  if(this.phase==='encrypting'){
   const ratio=Math.max(0,Math.min(1,(now-this.startedAt-ENCRYPTION_DELAY)/ENCRYPTION_DURATION));
   this.documents.setLockedCount(Math.floor(n*ratio));
   if(ratio===1)this.phase='locked';
  }
  if(this.phase==='decrypting'){
   const ratio=Math.max(0,Math.min(1,(now-this.decryptAt)/DECRYPTION_DURATION));
   this.documents.restoreCount(Math.floor(n*ratio));
   if(ratio===1)this.phase='restored';
  }
  const elapsed=this.phase==='idle'?0:Math.max(0,now-this.startedAt+this.offset);
  return {phase:this.phase,locked:this.documents.lockedCount,total:n,paymentLeft:Math.max(0,3*DAY-elapsed),lossLeft:Math.max(0,7*DAY-elapsed),amount:elapsed>=3*DAY?600:300};
 }
 reset(){this.phase='idle';this.offset=0;this.documents.reset();}
 snapshot(){return {phase:this.phase,elapsed:this.startedAt?this.now()-this.startedAt:0,offset:this.offset,decryptElapsed:this.decryptAt?this.now()-this.decryptAt:0};}
 restore(data={}){this.phase=choice(data.phase,['idle','encrypting','locked','decrypting','restored']);this.startedAt=this.now()-number(data.elapsed,0,365*DAY);this.offset=number(data.offset,0,365*DAY);this.decryptAt=this.now()-number(data.decryptElapsed,0,DECRYPTION_DURATION);}
}
