export const CONSOLE_LIMIT=1000,CONSOLE_TEXT_LIMIT=131072;
const kinds=new Set(['command','reply','status','script']);
export const maskConsoleCommand=value=>String(value).replace(/^(Password|ChangePass)\s+.+$/i,'$1 ****');
export function splitConsoleCommands(value){
 const text=String(value||'').trim();if(text.length>4096||/[\x00-\x08\x0b-\x1f\x7f]/.test(text))throw Error('Command is too long or contains invalid characters.');
 // Semicolons are original command separators, but quoted parameters keep them.
 let quote='',part='',result=[];for(const character of text){if((character==='"'||character==="'")&&(quote===character||!quote&&(!part||/\s$/.test(part))))quote=quote?'':character;
  if(character===';'&&!quote){if(part.trim())result.push(part.trim());part='';}else part+=character;}
 if(quote)throw Error('Unterminated quoted parameter.');if(part.trim())result.push(part.trim());if(result.length>16)throw Error('Use at most 16 commands per line.');return result;
}
export const unquote=value=>/^(["']).*\1$/.test(value)?value.slice(1,-1):value;
export class ConsoleModel{
 constructor(){this.rows=[];this.sequence=0;this.history=[];this.index=0;this.draft='';}
 add(text,kind='status'){
  text=String(text??'').replace(/\r\n?/g,'\n').slice(0,32768);if(!text)return;
  if(!kinds.has(kind))kind='status';
  this.rows.push({id:++this.sequence,text,kind});
  let size=this.rows.reduce((sum,row)=>sum+row.text.length,0);while(this.rows.length>CONSOLE_LIMIT||size>CONSOLE_TEXT_LIMIT)size-=this.rows.shift().text.length;
 }
 remember(command){if(command&&this.history.at(-1)!==command)this.history.push(command);this.history=this.history.slice(-100);this.index=this.history.length;this.draft='';}
 previous(current){if(this.index===this.history.length)this.draft=current;this.index=Math.max(0,this.index-1);return this.history[this.index]??current;}
 next(){this.index=Math.min(this.history.length,this.index+1);return this.history[this.index]??this.draft;}
 clear(){this.rows=[];}
 text(){return this.rows.map(row=>row.text).join('\r\n');}
 snapshot(){return {rows:this.rows.map(row=>({text:row.text,kind:row.kind})),history:[...this.history]};}
 restore(saved){this.clear();this.history=[];for(const row of (Array.isArray(saved?.rows)?saved.rows:[]).slice(-CONSOLE_LIMIT))if(typeof row?.text==='string')this.add(row.text,row.kind);
  for(const value of (Array.isArray(saved?.history)?saved.history:[]).slice(-100))if(typeof value==='string'&&value.length<=4096&&!/[\x00-\x1f\x7f]/.test(value))this.history.push(value);
  this.index=this.history.length;this.draft='';}
}
