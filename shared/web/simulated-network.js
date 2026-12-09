import {desktopClock} from './desktop-clock.js';
import {isLocalHost,localAddress,NETWORK_IDENTITY} from './network-identity.js';
// An in-memory wire model for the simulated desktop. Never opens a socket,
// fetches a URL or reads host/browser traffic. Sequence numbers are relative.
const encoder=new TextEncoder(),decoder=new TextDecoder();
const address=value=>typeof value==='string'&&(isLocalHost(value)||/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/.test(value)&&Number(value.split('.').at(-1))<=255);
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export class SimulatedNetwork{
 constructor(){this.listeners=new Set();this.flows=new Map();this.port=49151;this.serial=0;}
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 nextPort(){this.port=this.port>=65535?49152:this.port+1;return this.port;}
 probe(key,port,host='127.0.0.1',{open=false,protocol='TCP'}={}){
  host=localAddress(host)||host;
  // A synchronous fictional TCP connect attempt. Closed ports must not produce
  // a successful handshake, and probes never remain as established sessions.
  if(!integer(Number(port),1,65535))return false;
  if(open){this.open(key,protocol,Number(port),host);this.close(key);return true;}
  const flow={protocol,ends:[{ip:'127.0.0.1',port:this.nextPort()},{ip:host,port:Number(port)}],seq:[0,0]};
  this.packet(flow,0,'SYN');this.packet(flow,1,'RST, ACK');return false;
 }
 packet(flow,side,flags,bytes=new Uint8Array(),binary=false){
  const peer=1-side,packet={id:++this.serial,time:desktopClock.now().getTime(),protocol:flow.protocol,direction:side===0?'OUT':'IN',source:flow.ends[side],destination:flow.ends[peer],flags,seq:flow.seq[side],ack:flags==='SYN'?0:flow.seq[peer],length:bytes.length,
   payload:binary?[...bytes].map(b=>b.toString(16).padStart(2,'0')).join(' '):decoder.decode(bytes),binary};
  flow.seq[side]=(flow.seq[side]+bytes.length+(flags.includes('SYN')||flags.includes('FIN')?1:0))>>>0;
  for(const listener of this.listeners)listener(packet);
 }
 open(key,protocol,port,host='127.0.0.1',{clientPort,clientHost='127.0.0.1',serverFirst=false}={}){
  host=localAddress(host)||host;
  if(this.flows.has(key))return key;
  clientPort??=this.nextPort();
  if(this.flows.size>=64)this.close(this.flows.keys().next().value);
  const flow={protocol,ends:[{ip:clientHost,port:clientPort},{ip:host,port:Number(port)}],seq:[0,0]};
  this.flows.set(key,flow);const first=serverFirst?1:0;
  this.packet(flow,first,'SYN');this.packet(flow,1-first,'SYN, ACK');this.packet(flow,first,'ACK');return key;
 }
 send(key,side,value,{binary=false}={}){
  const flow=this.flows.get(key);if(!flow)return;
  const limit=1024*1024,string=value instanceof Uint8Array?'':String(value);
  const bytes=value instanceof Uint8Array?value:encoder.encode(string.length>limit?string.slice(0,limit)+'\r\n[simulation payload truncated at 1,048,576 characters]':string);
  for(let offset=0;offset<bytes.length;){
   let end=Math.min(offset+1024,bytes.length);
   // Keep the display's UTF-8 text intact across packet boundaries. Byte counts
   // and ACKs still use the actual (at most 1024-byte) payload size.
   if(!binary){while(end>offset&&end<bytes.length&&(bytes[end]&0xc0)===0x80)end--;if(end===offset)end=Math.min(offset+1024,bytes.length);}
   this.packet(flow,side,'PSH, ACK',bytes.slice(offset,end),binary);this.packet(flow,1-side,'ACK');offset=end;
  }
 }
 exchange(key,command,reply){if(command)this.send(key,0,command+'\r\n');if(reply)this.send(key,1,reply+'\r\n');}
 close(key,reset=false,side=0){
  const flow=this.flows.get(key);if(!flow)return;
  // Subscribers inspecting NetStat during the closing packets must already
  // see the completed removal. A callback may also close this key again.
  this.flows.delete(key);
  if(reset)this.packet(flow,1,'RST, ACK');else{this.packet(flow,side,'FIN, ACK');this.packet(flow,1-side,'ACK');this.packet(flow,1-side,'FIN, ACK');this.packet(flow,side,'ACK');}
 }
 reset(){this.flows.clear();this.port=49151;this.serial=0;}
 snapshot(){return {port:this.port,serial:this.serial,flows:[...this.flows].filter(([key])=>!key.startsWith('ephemeral:')).map(([key,f])=>({key,...f}))};}
 restore(saved){
  this.reset();if(integer(saved?.port,49151,65535))this.port=saved.port;if(integer(saved?.serial,0,1e12))this.serial=saved.serial;
  for(const f of (Array.isArray(saved?.flows)?saved.flows:[]).slice(0,64)){
   if(typeof f?.key!=='string'||f.key.startsWith('ephemeral:')||f.key.length>100||!['TCP','FTP','FTP-DATA','TELNET','SOCKS4','SOCKS5','SubSeven','HTTP','HTTPS'].includes(f.protocol))continue;
   if(!Array.isArray(f.ends)||f.ends.length!==2||!f.ends.every(e=>address(e?.ip)&&integer(e.port,1,65535)))continue;
   if(!Array.isArray(f.seq)||f.seq.length!==2||!f.seq.every(n=>integer(n,0,0xffffffff)))continue;
   this.flows.set(f.key,{protocol:f.protocol,ends:f.ends.map(e=>({ip:e.ip,port:e.port})),seq:[...f.seq]});
  }
 }
}

export function formatPacket(p){
 const date=new Date(p.time),stamp=[date.getHours(),date.getMinutes(),date.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(date.getMilliseconds()).padStart(3,'0'),endpoint=e=>e.ip+':'+e.port;
 const direction=p.protocol==='SubSeven'?(p.direction==='OUT'?'OUT client -> server  ':'IN server -> client  '):'';
 const header=`[${stamp}] ${p.protocol}  ${direction}${endpoint(p.source)} -> ${endpoint(p.destination)}\r\nTCP [${p.flags}] Seq=${p.seq} Ack=${p.ack} Len=${p.length}`;
 const binaryLabel=p.protocol==='HTTP'?'HTTP response body':p.protocol==='TCP'?'TCP data':p.protocol==='TELNET'?'Telnet option negotiation':p.protocol.startsWith('SOCKS')?'SOCKS negotiation / authentication':p.payload.startsWith('17 ')?'TLS encrypted record':'TLS record';
 const bytes=p.protocol==='HTTP'&&p.binary&&p.length>64?p.payload.split(' ').slice(0,64).join(' ')+' ... ('+(p.length-64)+' more bytes)':p.payload;
 const payload=p.binary?binaryLabel+(p.protocol==='HTTP'?' (bundled image bytes)':' (synthetic bytes)')+'\r\n'+bytes:p.payload.replaceAll('\0','[NUL]');
 return header+(p.length?'\r\n'+payload:'')+'\r\n\r\n';
}

// Fictional, reserved destinations. This advances only while the sniffer runs.
// HTTPS deliberately contains opaque TLS records, never decrypted HTTP text.
export function backgroundTraffic(network,tick){
 const round=Math.floor(tick/8),step=tick%8,http='background-http',tls='background-https';
 if(step===0){network.close(http);network.open(http,'HTTP',80,'192.0.2.80');}
 if(step===1)network.send(http,0,`GET /news/bulletin-${round%4+1}.txt HTTP/1.1\r\nHost: news.example.test\r\nUser-Agent: Mozilla/4.0 (compatible; MSIE 6.0; Windows NT 5.1)\r\nAccept: text/plain\r\nConnection: close\r\n\r\n`);
 if(step===2){const body=[NETWORK_IDENTITY.host+': nightly backup complete.','Tyrell records: replication report filed.','X-Files: case notes updated.','Zion terminal: message queue empty.'][round%4]+'\r\n';network.send(http,1,`HTTP/1.1 200 OK\r\nDate: ${desktopClock.now().toUTCString()}\r\nServer: TrojanSimulator/1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${encoder.encode(body).length}\r\nConnection: close\r\n\r\n${body}`);}
 if(step===3)network.close(http);
 if(step===4){network.close(tls);network.open(tls,'HTTPS',443,'198.51.100.43');tlsResume(network,tls,round);}
 if(step===5||step===6){const bytes=new Uint8Array(165);bytes.set([23,3,1,0,160]);let seed=(round+1)*137+step;for(let i=5;i<bytes.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;bytes[i]=seed>>>24;}network.send(tls,step===5?0:1,bytes,{binary:true});}
 if(step===7)network.close(tls);
}

// An abbreviated TLS 1.0 session-resumption flight, consistent with the XP-era
// browser in the HTTP example. Records/lengths are structured; encrypted bytes
// are deliberately fabricated, not a real cryptographic implementation.
function tlsResume(network,key,round){
 const record=(side,type,body)=>network.send(key,side,new Uint8Array([type,3,1,body.length>>8,body.length&255,...body]),{binary:true});
 const handshake=(side,type,body)=>record(side,22,[type,0,body.length>>8,body.length&255,...body]);
 const random=offset=>Array.from({length:32},(_,i)=>(round*29+i*17+offset)&255),session=random(73);
 handshake(0,1,[3,1,...random(1),32,...session,0,2,0,47,1,0]);
 handshake(1,2,[3,1,...random(9),32,...session,0,47,0]);
 for(const side of [1,0]){record(side,20,[1]);record(side,22,[...random(side+23),...random(side+41).slice(0,16)]);}
}
