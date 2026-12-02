import {CLIENT_STATUS as status} from './client-status.js';

export const MEMO_LIMIT=16384;
const text=value=>typeof value==='string'?value.slice(0,MEMO_LIMIT):'';

// One simulated computer clipboard, independent of the editor memo and the
// host clipboard. Only inert, bounded strings enter the session snapshot.
export class ClientTools {
 constructor(){this.clipboard='';this.drafts={};}
 draft(name,value){if(['CLIPBRD','t2s_memo'].includes(name))this.drafts[name]=text(value);}
 getClipboard(){return {text:this.clipboard,status:this.clipboard?status.clipboardReceived:status.clipboardEmpty};}
 setClipboard(value){this.clipboard=text(value);return status.clipboardChanged;}
 clearClipboard(){this.clipboard='';return status.clipboardCleared;}
 snapshot(){return {clipboard:this.clipboard,drafts:{...this.drafts}};}
 restore(saved){
  this.clipboard=text(saved?.clipboard);this.drafts={};
  for(const name of ['CLIPBRD','t2s_memo'])if(typeof saved?.drafts?.[name]==='string')this.draft(name,saved.drafts[name]);
 }
}
