// Entirely authored demo data. Seeds reproduce fictional accounts across reloads;
// this module never reads browser credentials, user input, or host account data.
const words=['amber','comet','cobalt','lunar','pixel','maple','orbit','silver','velvet','willow','echo','nova'];
const suffixes=['fox','owl','raven','otter','lynx','moth','finch','panda'];
const categories=['cached','ras','icq','aim'];
function generator(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export function fakePasswordAccounts(seed){
 const random=generator(seed),pick=items=>items[Math.floor(random()*items.length)];
 const account=()=>({user:pick(words)+'.'+pick(suffixes)+String(10+Math.floor(random()*90)),password:pick(words)+pick(suffixes)+String(100+Math.floor(random()*900))});
 const local=account(),dialup=account(),icq=[account(),account()],aim=[account(),account()];
 icq.forEach((row,i)=>{row.uin=String(10000000+Math.floor(random()*88000000)+i);});
 return {local,dialup,icq,aim,
  cached:[{...local,resource:'RETRO-LAB\\Shared'},{...dialup,resource:'mail.example.test'}],
  ras:[{...dialup,connection:'Retro Dial-up',phone:'555-0100'}],
  recorded:[
   {id:'icq-login',title:'ICQ 2000b — Login',editBoxes:[icq[0].uin,icq[0].user],passwords:[icq[0].password]},
   {id:'dialup-login',title:'Connect to Retro Dial-up',editBoxes:['Retro Dial-up',dialup.user,'555-0100'],passwords:[dialup.password]},
   {id:'network-login',title:'Enter Network Password',editBoxes:[local.user,'RETRO-LAB'],passwords:[local.password]},
   {id:'aim-login',title:'AOL Instant Messenger — Sign On',editBoxes:[aim[0].user],passwords:[aim[0].password]}
  ].sort((a,b)=>a.title.localeCompare(b.title,'en'))};
}
// Original text envelopes from the server's s7passwords resource. Pipe characters
// are line breaks in the client's CFG memos; account values are demo data above.
export function passwordReply(accounts,kind){
 if(!accounts)return '';
 if(kind==='cached')return 'cached passwords [resource name]-[pass]:||'+accounts.cached.map(row=>'['+row.resource+']-['+row.password+']|').join('');
 if(kind==='ras')return 'ras passwords [connection]-[login]-[pass]-[phone]:||'+accounts.ras.map(row=>`[${row.connection}]-[${row.user}]-[${row.password}]-[${row.phone}]|`).join('');
 if(kind==='icq')return 'icq passwords:|'+accounts.icq.map(row=>`uin: [${row.uin}], pass: [${row.password}] version: [2000x]|`).join('');
 if(kind==='aim')return 'aim passwords:|default aim user: '+accounts.aim[0].user+'|'+accounts.aim.map(row=>`user: ${row.user}, pass: ${row.password}|`).join('');
 return '';
}
export function recordedPasswordLines(rows){
 return rows.flatMap(row=>[...row.editBoxes.map(value=>row.title+'_T_'+value),...row.passwords.map(value=>row.title+'_P_'+value)]).join('\r\n');
}
export class PasswordsModel{
 constructor(random=Math.random){this.random=random;this.servers=new Map();}
 state(server){
  if(typeof server!=='string'||!server||server.length>100)return null;
  if(!this.servers.has(server)){
   if(this.servers.size>=64)this.servers.delete(this.servers.keys().next().value);
   this.servers.set(server,{seed:Math.floor(this.random()*0x100000000)>>>0,received:[],stolen:[],recordedLoaded:false,recordedCleared:false});
  }
  return this.servers.get(server);
 }
 accounts(server){const state=this.state(server);return state?fakePasswordAccounts(state.seed):null;}
 receive(server,kind){const state=this.state(server);if(!state||!categories.includes(kind))return false;if(!state.received.includes(kind))state.received.push(kind);return true;}
 captureICQ(server,index=0){const state=this.state(server);if(!state||!Number.isInteger(index)||index<0||index>1)return false;state.stolen.push(index);state.stolen=state.stolen.slice(-32);return true;}
 recorded(server){const state=this.state(server);return state?.recordedLoaded&&!state.recordedCleared?this.accounts(server).recorded:[];}
 refreshRecorded(server){const state=this.state(server);if(state)state.recordedLoaded=true;return this.recorded(server);}
 clearRecorded(server){const state=this.state(server);if(state){state.recordedLoaded=true;state.recordedCleared=true;}}
 snapshot(){return [...this.servers].map(([server,state])=>({server,...state,received:[...state.received],stolen:[...state.stolen]}));}
 restore(saved){
  this.servers.clear();
  for(const row of (Array.isArray(saved)?saved:[]).slice(0,64)){
   if(typeof row?.server!=='string'||!row.server||row.server.length>100||!Number.isInteger(row.seed)||row.seed<0||row.seed>0xffffffff)continue;
   this.servers.set(row.server,{seed:row.seed,received:[...new Set((Array.isArray(row.received)?row.received:[]).filter(v=>categories.includes(v)))],
    stolen:(Array.isArray(row.stolen)?row.stolen:[]).filter(v=>v===0||v===1).slice(-32),recordedLoaded:row.recordedLoaded===true,recordedCleared:row.recordedCleared===true});
  }
 }
}
