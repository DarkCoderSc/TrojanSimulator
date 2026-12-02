const text=(v,max)=>typeof v==='string'?v.slice(0,max):'';
const stamp=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<8640000000000000?v:0;
const message=(v={})=>({from:text(v.from,1000),to:text(v.to,1000),cc:text(v.cc,1000),subject:text(v.subject,200),body:text(v.body,16000),time:stamp(v.time)});
export const NOTIFICATION_POPUP_MS=7000,NOTIFICATION_GAP_MS=600;
const popupReference=value=>['mail','icq'].includes(value?.kind)&&new RegExp('^'+value.kind+'-[1-9]\\d{0,8}$').test(value?.id)?{kind:value.kind,id:value.id}:null;

// A shared presentation queue, independent of unread mail and retained ICQ
// messages. Expiring a popup never marks its message read or deletes it.
export class NotificationPopupQueue{
 constructor({now=()=>Date.now()}={}){this.now=now;this.reset();}
 reset(){this.pending=[];this.active=null;this.phase='idle';this.deadline=0;this.paused=false;this.pausedRemaining=0;}
 get remaining(){return this.phase==='idle'?0:this.paused?this.pausedRemaining:Math.max(0,this.deadline-this.now());}
 get delay(){return this.paused||this.phase==='idle'?null:this.remaining;}
 enqueue(kind,id){const entry=popupReference({kind,id});if(!entry||this.active?.id===id||this.pending.some(row=>row.id===id))return false;this.pending.push(entry);this.pending=this.pending.slice(0,32);return true;}
 gap(){this.active=null;this.phase='gap';this.deadline=this.now()+NOTIFICATION_GAP_MS;this.pausedRemaining=NOTIFICATION_GAP_MS;}
 dismiss(id){this.pending=this.pending.filter(row=>row.id!==id);if(this.active?.id===id)this.gap();}
 prune(valid){this.pending=this.pending.filter(valid);if(this.active&&!valid(this.active))this.gap();}
 advance(){
  if(this.paused)return;
  if(this.phase==='visible'&&this.remaining===0)this.gap();
  if(this.phase==='gap'&&this.remaining===0)this.phase='idle';
  if(this.phase==='idle'&&this.pending.length){this.active=this.pending.shift();this.phase='visible';this.deadline=this.now()+NOTIFICATION_POPUP_MS;}
 }
 pause(){if(!this.paused){this.pausedRemaining=this.remaining;this.paused=true;}}
 resume(){if(this.paused){this.paused=false;this.deadline=this.now()+this.pausedRemaining;}}
 snapshot(){return {version:1,phase:this.phase,active:this.active&&{...this.active},pending:this.pending.map(row=>({...row})),remaining:this.remaining};}
 restore(value){
  this.reset();const seen=new Set();
  if(value?.phase==='visible'){this.active=popupReference(value.active);if(this.active){seen.add(this.active.id);this.phase='visible';}}
  else if(value?.phase==='gap')this.phase='gap';
  for(const input of (Array.isArray(value?.pending)?value.pending:[]).slice(0,32)){const row=popupReference(input);if(row&&!seen.has(row.id)){seen.add(row.id);this.pending.push(row);}}
  const max=this.phase==='visible'?NOTIFICATION_POPUP_MS:NOTIFICATION_GAP_MS;
  const remaining=typeof value?.remaining==='number'&&Number.isFinite(value.remaining)?Math.max(0,Math.min(max,value.remaining)):max;
  this.deadline=this.now()+remaining;
 }
}
export class NotificationModel{
 constructor(onChange=()=>{}){this.onChange=onChange;this.sequence=0;this.mail=[];this.icq=[];this.sent=[];}
 receive(kind,value){
  if(!['mail','icq'].includes(kind))return null;
  const row={...message(value),id:kind+'-'+ ++this.sequence,read:false};
  this[kind]=[...this[kind],row].slice(kind==='mail'?-24:-8);this.trim();this.onChange();return row;
 }
 trim(){
  while(JSON.stringify([this.mail,this.icq,this.sent]).length>160000){
   const oldest=['sent','mail','icq'].filter(kind=>this[kind].length).sort((a,b)=>Number(this[a][0].id.split('-')[1])-Number(this[b][0].id.split('-')[1]))[0];
   if(!oldest)break;this[oldest].shift();
  }
 }
 get unread(){return this.mail.filter(row=>!row.read);}
 read(id){const row=this.mail.find(m=>m.id===id);if(row&&!row.read){row.read=true;this.trim();this.onChange();}return row;}
 dismissICQ(id){this.icq=this.icq.filter(m=>m.id!==id);this.trim();this.onChange();}
 send(value){const row=message(value);if(!row.to.trim())throw Error('Please specify a recipient for this message.');this.sent=[...this.sent,{...row,id:'sent-'+ ++this.sequence}].slice(-8);this.trim();this.onChange();return row;}
 snapshot(){return structuredClone({sequence:this.sequence,mail:this.mail,icq:this.icq,sent:this.sent});}
 restore(saved){
  this.sequence=Number.isSafeInteger(saved?.sequence)&&saved.sequence>=0&&saved.sequence<1e9?saved.sequence:0;
  for(const [kind,limit]of [['mail',24],['icq',8],['sent',8]]){
   const seen=new Set();this[kind]=[];
   for(const input of (Array.isArray(saved?.[kind])?saved[kind]:[]).slice(-limit)){
    const match=new RegExp('^'+kind+'-([1-9]\\d{0,8})$').exec(input?.id||'');if(!match||seen.has(input.id))continue;
    seen.add(input.id);this.sequence=Math.max(this.sequence,Number(match[1]));this[kind].push({...message(input),id:input.id,...(kind==='sent'?{}:{read:input.read===true})});
   }
  }
  this.trim();this.onChange();
 }
 reset(){this.sequence=0;this.mail=[];this.icq=[];this.sent=[];this.trim();this.onChange();}
}
export function replyDraft(original,mode='reply'){
 const prefix=mode==='forward'?'Fw: ':'Re: ',subject=original.subject.toLowerCase().startsWith(prefix.toLowerCase())?original.subject:prefix+original.subject;
 const recipients=mode==='reply-all'?[original.from,...String(original.to).split(/[;,]/),...String(original.cc||'').split(/[;,]/)].map(s=>s.trim()).filter(s=>s&&s.toLowerCase()!==original.to.trim().toLowerCase()):[original.from];
 return {from:original.to,to:mode==='forward'?'':[...new Set(recipients)].join('; '),cc:'',subject,
  body:'\n\n----- Original Message -----\nFrom: '+original.from+'\nTo: '+original.to+'\nSent: '+new Date(original.time).toLocaleString('en-US')+'\nSubject: '+original.subject+'\n\n'+original.body};
}
