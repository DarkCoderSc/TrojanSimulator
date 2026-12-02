// Readable response bodies for the in-memory wire model. Response identifiers
// come from s7config.cfg; tab-separated bodies are an authored simulation format,
// not a claim to reproduce the historical binary protocol byte for byte.
export function wireTable(code,label,columns,rows){
 const cell=value=>String(value??'').replaceAll('\t','    ');
 return `${code} ${label} (${rows.length})\r\n${columns.join('\t')}\r\n`+rows.map(row=>row.map(cell).join('\t')).join('\r\n');
}
export const windowPayload=rows=>wireTable('RWM','Windows',['handle','caption','visibility'],rows.map(row=>[row.id,row.title,row.hidden?'hidden':'visible']));
export const filePayload=(path,rows)=>wireTable('RFM','File listing: '+path,['name','size','path'],rows.filter(row=>!row.parentEntry).map(row=>[row.name,row.kind==='directory'?'<DIR>':row.size||0,row.path]));
export const processPayload=rows=>wireTable('PRL','Processes',['PID','image','user','memory (KB)'],rows.map(row=>[row.pid,row.name,row.user,row.memory]));
export const foundPayload=paths=>'FFS Found files ('+paths.length+')\r\n'+paths.join('\r\n');
export const icqPayload=rows=>wireTable('ITF','ICQ identities',['uin','nickname'],rows.map(row=>[row.uin,row.nickname]));
// The MessageBox argument order is also recovered in EditServer's handler at
// 0x4aab50: adjacent button/icon indices, title, {||}, then message text.
export function messageCommand({title,text,kind,buttons}){
 const buttonIndex=['OK','Abort, Retry, Ignore','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'].indexOf(buttons);
 const iconIndex=['[none]','warning','info','error','question'].indexOf(kind);
 return 'MessageBox '+Math.max(0,buttonIndex)+Math.max(0,iconIndex)+title+'{||}'+text;
}
