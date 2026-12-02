import {isLocalHost} from '../../../../shared/network-identity.js';
export const ADDRESS_BOOK_LIMIT=256,ADDRESS_BOOK_TEXT_LIMIT=65536;
const states=new Set(['n/a','online','offline']);
function entryFields(value){
 const host=typeof value?.host==='string'?value.host.trim():'',port=String(value?.port??''),comment=typeof value?.comment==='string'?value.comment:'';
 if(!host||host.length>255||(/[\s:,\x00-\x1f\x7f]/.test(host)&&!isLocalHost(host)))throw Error('Enter an IP address, ICQ UIN or host name without a port.');
 if(!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535)throw Error('Enter a port from 1 to 65535.');
 if(comment.length>1024||/[\x00-\x1f\x7f]/.test(comment))throw Error('The comment must be one line, up to 1024 characters.');
 return {host,port:Number(port),comment};
}
// Original text layout recovered from the client save/load handlers:
// host + ':' + port + ',' + comment, one entry per Windows text line.
export function parseAddressBook(text){
 if(typeof text!=='string'||text.length>ADDRESS_BOOK_TEXT_LIMIT)throw Error('The address book file is too large.');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(line=>line.trim());
 if(lines.length>ADDRESS_BOOK_LIMIT)throw Error('The address book can contain up to 256 entries.');
 return lines.map((line,index)=>{
  const match=/^([^:]+):(\d+),(.*)$/.exec(line);
  if(!match)throw Error('Invalid address book entry on line '+(index+1)+'.');
  try{return entryFields({host:match[1],port:match[2],comment:match[3]});}
  catch(error){throw Error('Line '+(index+1)+': '+error.message);}
 });
}
export class AddressBookModel{
 constructor(){this.entries=[];this.sequence=0;this.closeOnConnect=true;}
 add(value){if(this.entries.length>=ADDRESS_BOOK_LIMIT)throw Error('The address book can contain up to 256 entries.');const entry={...entryFields(value),id:'address-'+(++this.sequence),status:'n/a'};this.entries.push(entry);return entry;}
 edit(id,value){const entry=this.entries.find(e=>e.id===id);if(!entry)throw Error('The selected entry no longer exists.');const next=entryFields(value),changed=next.host!==entry.host||next.port!==entry.port;Object.assign(entry,next);if(changed)entry.status='n/a';return entry;}
 remove(id){this.entries=this.entries.filter(e=>e.id!==id);}
 ping(id,records){const entry=this.entries.find(e=>e.id===id);if(!entry)return;const loopback=isLocalHost(entry.host);entry.status=loopback&&[...records].some(r=>r.running&&r.firewall==='allowed'&&r.port===entry.port)?'online':'offline';return entry.status;}
 serialize(){const text=this.entries.map(({host,port,comment})=>host+':'+port+','+comment).join('\r\n')+(this.entries.length?'\r\n':'');if(text.length>ADDRESS_BOOK_TEXT_LIMIT)throw Error('The address book is too large to save in one text file.');return text;}
 load(text){const rows=parseAddressBook(text);this.entries=[];for(const row of rows)this.add(row);return rows.length;}
 snapshot(){return {entries:this.entries.map(e=>({...e})),closeOnConnect:this.closeOnConnect};}
 restore(saved){
  this.entries=[];this.sequence=0;this.closeOnConnect=saved?.closeOnConnect!==false;
  const used=new Set(),rows=Array.isArray(saved?.entries)?saved.entries.slice(0,ADDRESS_BOOK_LIMIT):[];
  for(const raw of rows){const match=/^address-([1-9]\d{0,8})$/.exec(raw?.id);if(match)this.sequence=Math.max(this.sequence,Number(match[1]));}
  for(const raw of rows){try{const entry=this.add(raw);if(/^address-[1-9]\d{0,8}$/.test(raw.id)&&!used.has(raw.id))entry.id=raw.id;used.add(entry.id);entry.status=states.has(raw.status)?raw.status:'n/a';}catch{}}
 }
}
