// Shared, read-only view of the simulator service records and in-memory flows.
// No real networking, DNS lookup, operating-system process or socket inspection.
import {isLocalHost,localAddress} from './network-identity.js';
const values=source=>source instanceof Map?[...source.values()]:Array.isArray(source)?source:[];
const port=value=>Number.isInteger(Number(value))&&Number(value)>0&&Number(value)<=65535?Number(value):null;
const ip=value=>typeof value==='string'&&/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)&&value.split('.').every(n=>Number(n)<=255)?value:'127.0.0.1';
export function netstatRows({servers,ftp,telnet,socks,sin,flows,ports}={}){
 const rows=[],seen=new Set(),records=values(servers),active=new Set(records.filter(s=>s.running).map(s=>s.id));
 const add=(proto,localIP,localPort,remoteIP,remotePort,state)=>{
  const key=[proto,localIP,localPort,remoteIP,remotePort,state].join('|');if(seen.has(key)||rows.length>=160)return;
  seen.add(key);rows.push({proto,localIP,localPort,remoteIP,remotePort,state});
 };
 if(ports!=null){
  // Registry claims include temporary FTP passive listeners. An empty supplied
  // inventory is authoritative; stale service records cannot recreate ports.
  for(const entry of values(typeof ports.snapshot==='function'?ports.snapshot():ports)){
   if(!entry||!['TCP','UDP'].includes(entry.protocol)||!port(entry.port))continue;
   const address=entry.address==='0.0.0.0'?'0.0.0.0':localAddress(entry.address)||ip(entry.address);
   add(entry.protocol,address,port(entry.port),'0.0.0.0',0,entry.protocol==='TCP'?'LISTEN':'');
  }
 }else{
  // Legacy standalone consumers without the shared registry retain the same
  // fictional XP baseline and service-record presentation.
  for(const p of [135,139,445])add('TCP','0.0.0.0',p,'0.0.0.0',0,'LISTEN');
  for(const s of records)if(s.running&&port(s.port))add('TCP','0.0.0.0',port(s.port),'0.0.0.0',0,'LISTEN');
  for(const s of [...values(ftp),...values(telnet)])if(port(s.port)&&active.has(s.server))add('TCP','0.0.0.0',port(s.port),'0.0.0.0',0,'LISTEN');
  if(socks?.enabled===true&&port(socks.port))add('TCP',localAddress(socks.host)||'127.0.0.1',port(socks.port),'0.0.0.0',0,'LISTEN');
  // Original S.I.N WSocket is UDP, not a TCP listening connection.
  if(sin?.listening===true&&port(sin.port))add('UDP','0.0.0.0',port(sin.port),'0.0.0.0',0,'');
 }
 for(const flow of values(flows)){
  const [local,remote]=flow.ends||[];if(!port(local?.port)||!port(remote?.port))continue;
  add('TCP',ip(local.ip),port(local.port),ip(remote.ip),port(remote.port),'ESTABLISHED');
  // Both ends belong to this simulated computer for loopback and LAN aliases.
  if(isLocalHost(local.ip)&&isLocalHost(remote.ip))add('TCP',ip(remote.ip),port(remote.port),ip(local.ip),port(local.port),'ESTABLISHED');
 }
 if(ports==null)for(const p of [137,138,1900])add('UDP','0.0.0.0',p,'0.0.0.0',0,'');
 return rows;
}
// Recovered s7advanced.dll format at 0x459668: six fixed-width columns.
export function formatNetstat(rows){
 const line=([proto,localIP,localPort,remoteIP,remotePort,state])=>[String(proto).padEnd(5),String(localIP).padEnd(15),String(localPort).padEnd(5),String(remoteIP).padEnd(15),String(remotePort).padEnd(5),state].join(' ');
 return [line(['Proto','Local IP','Port','Remote IP','Port','State']),...rows.map(r=>line([r.proto,r.localIP,r.localPort,r.remoteIP,r.remotePort,r.state]))].join('\r\n');
}

// XP command prompt uses combined address:port columns, unlike the Sub7 memo.
export function formatCommandNetstat(rows,{protocol=null}={}){
 const line=(proto,local,foreign,state)=>'  '+String(proto).padEnd(7)+String(local).padEnd(23)+String(foreign).padEnd(23)+state;
 const filtered=rows.filter(row=>!protocol||row.proto===protocol);
 return ['Active Connections','',line('Proto','Local Address','Foreign Address','State'),
  ...filtered.map(row=>line(row.proto,row.localIP+':'+row.localPort,row.proto==='UDP'?'*:*':row.remoteIP+':'+row.remotePort,row.state==='LISTEN'?'LISTENING':row.state))].join('\n');
}
