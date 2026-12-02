// A bounded parser for the historical TypeKeys notation. No script evaluation.
export const TYPE_KEYS_LIMIT=16384;
const commands=['Cancel','Backspace','Tab','Enter','Pause','Escape','PageUp','PageDown','End','Home','ArrowLeft','ArrowUp','ArrowRight','ArrowDown','PrintScreen','Insert','Delete','Meta','Meta',
 ...Array.from({length:10},(_,i)=>String(i)),...Array.from({length:12},(_,i)=>'F'+(i+1))];
const aliases={break:'Cancel',backspace:'Backspace',bs:'Backspace',tab:'Tab',enter:'Enter',return:'Enter',pause:'Pause',escape:'Escape',esc:'Escape',prior:'PageUp',pageup:'PageUp',next:'PageDown',pagedown:'PageDown',end:'End',home:'Home',left:'ArrowLeft',up:'ArrowUp',right:'ArrowRight',down:'ArrowDown',printscreen:'PrintScreen',insert:'Insert',delete:'Delete',del:'Delete',lwin:'Meta',rwin:'Meta'};
for(let i=1;i<=12;i++)aliases['f'+i]='F'+i;
const shifted=Object.fromEntries([..."`1234567890-=[]\\;',./"].map((c,i)=>[c,[...'~!@#$%^&*()_+{}|:"<>?'][i]]));
export function parseTypeKeys(value){
 if(typeof value!=='string'||value.length>TYPE_KEYS_LIMIT)throw Error('Enter at most 16,384 characters.');
 const source=value.replace(/^TypeKeys[ \t]+/i,'').replace(/\r\n?/g,'\n'),out=[];
 let depth=0,mods={};
 const emit=(key,code)=>{
  const shiftKey=depth>0||!!mods.shiftKey;
  if([...key].length===1&&shiftKey)key=shifted[key]||key.toUpperCase();
  out.push({key,code:code||'',ctrlKey:!!mods.ctrlKey,altKey:!!mods.altKey,shiftKey,metaKey:false});mods={};
 };
 for(let i=0;i<source.length;){
  const c=String.fromCodePoint(source.codePointAt(i));i+=c.length;
  if('^+~'.includes(c)){mods[{'^':'ctrlKey','+':'altKey','~':'shiftKey'}[c]]=true;continue;}
  if(c==='('){depth++;continue;}if(c===')'){if(!depth)throw Error('A closing parenthesis needs an opening parenthesis.');depth--;continue;}
  if(c==='|'||c==='\n'){emit('Enter');continue;}if(c==='\t'){emit('Tab');continue;}
  if(c==='['){
   const end=source.indexOf(']',i),name=end<0?'':source.slice(i,end).toLowerCase();
   const index=/^\d{1,2}$/.test(name)?Number(name):0,key=index?commands[index-1]:aliases[name];
   if(key){emit(key,index>=20&&index<=29?'Numpad'+(index-20):index===18?'MetaLeft':index===19?'MetaRight':'');i=end+1;continue;}
  }
  emit(c);
 }
 if(depth)throw Error('Close the shift group with a parenthesis.');
 if(Object.keys(mods).length)throw Error('A modifier must be followed by a key.');
 return out;
}

export class SendKeysJob {
 constructor(){this.pending=null;this.keys=[];}
 start(text,server,clear){const keys=parseTypeKeys(text);if(!keys.length)throw Error('Enter some keys to send.');this.keys=keys;this.pending={text,server,clear:!!clear,remaining:10000,index:0};}
 cancel(){this.pending=null;this.keys=[];}
 advance(ms){if(this.pending)this.pending.remaining=Math.max(0,this.pending.remaining-Math.max(0,ms));}
 take(){const p=this.pending;return p&&p.remaining===0?this.keys[p.index++]:undefined;}
 get done(){return !!this.pending&&this.pending.index>=this.keys.length;}
 snapshot(){return this.pending?{...this.pending}:null;}
 restore(saved){
  this.cancel();if(!saved||typeof saved.text!=='string'||typeof saved.server!=='string'||saved.server.length>100)return;
  try{this.start(saved.text,saved.server,saved.clear===true);}catch{return;}
  const bounded=(n,max)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(max,n)):0;
  this.pending.remaining=bounded(saved.remaining,10000);this.pending.index=Math.floor(bounded(saved.index,this.keys.length));
  if(this.done)this.cancel();
 }
}
