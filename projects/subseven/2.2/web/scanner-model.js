import {isLocalHost,localAddress,canonicalAddress} from '../../../../shared/network-identity.js';
// Fictional scanner inventory. No browser/network API is used here.
export const COMMON_PORTS=Object.freeze([[21,'FTP'],[22,'SSH'],[23,'Telnet'],[25,'SMTP'],[53,'DNS'],[80,'HTTP'],[110,'POP3'],[135,'MS RPC'],[139,'NetBIOS'],[143,'IMAP'],[443,'HTTPS'],[445,'Microsoft-DS'],[3389,'Remote Desktop'],[5900,'VNC'],[8080,'HTTP proxy'],[27374,'SubSeven']]);
export const MAX_SCAN_HOSTS=1024;
const names=new Map(COMMON_PORTS),validPort=p=>Number.isInteger(Number(p))&&Number(p)>=1&&Number(p)<=65535;
export const serviceName=port=>names.get(Number(port))||'TCP service';
export function parseIP(value){
 const text=String(value??'').trim().toLowerCase();if(isLocalHost(text)){const address=canonicalAddress(text);return address.includes(':')?localAddress(text):address;}
 if(!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(text))return null;
 const bytes=text.split('.').map(Number);return bytes.every(n=>n<=255)?bytes.join('.'):null;
}
export const ipNumber=ip=>ip.split('.').reduce((n,b)=>n*256+Number(b),0);
export const numberIP=value=>[24,16,8,0].map(shift=>(value>>>shift)&255).join('.');
export function scanRange(start,end,port,delay){
 const first=parseIP(start),last=parseIP(end||start);if(!first||!last)throw Error('invalid IP values');
 const from=ipNumber(first),to=ipNumber(last);if(to<from)throw Error('The end IP must follow the start IP.');
 if(to-from+1>MAX_SCAN_HOSTS)throw Error('Choose a range of up to 1024 addresses for this demonstration.');
 if(!validPort(port))throw Error('Choose a port from 1 to 65535.');
 if(!/^\d{1,4}$/.test(String(delay))||Number(delay)>1000)throw Error('Choose a delay from 0 to 1000.');
 return {from,to,count:to-from+1,port:Number(port),delay:Number(delay)};
}
function hash(text,seed){let n=seed>>>0;for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;}
export class ScannerModel{
 constructor({seed=Math.floor(Math.random()*0xffffffff)}={}){this.seed=seed>>>0;this.cache=new Map();}
 ports(ip){
  ip=parseIP(ip);if(!ip)return [];
  if(!this.cache.has(ip)){
   const count=3+hash(ip,this.seed)%6;
   const ports=[...COMMON_PORTS].sort((a,b)=>hash(ip+':'+a[0],this.seed)-hash(ip+':'+b[0],this.seed)).slice(0,count).map(([port])=>port).sort((a,b)=>a-b);
   if(this.cache.size>=256)this.cache.delete(this.cache.keys().next().value);
   this.cache.set(ip,ports);
  }
  return [...this.cache.get(ip)];
 }
 isOpen(ip,port,listeners=[]){
  ip=parseIP(ip);if(!ip||!validPort(port))return false;
  if(isLocalHost(ip))return listeners.some(row=>row.proto==='TCP'&&row.state==='LISTEN'&&row.localPort===Number(port));
  return names.has(Number(port))?this.ports(ip).includes(Number(port)):hash(ip+':'+port,this.seed)%5===0;
 }
 results(ip,port,{overview=false,listeners=[]}={}){
  ip=parseIP(ip);if(!ip)return [];
  const loopback=isLocalHost(ip);
  const ports=loopback?[...new Set(listeners.filter(r=>r.proto==='TCP'&&r.state==='LISTEN').map(r=>r.localPort))].sort((a,b)=>a-b):overview?this.ports(ip):[Number(port)];
  if(overview&&!loopback&&!ports.includes(Number(port))&&this.isOpen(ip,port,listeners))ports.push(Number(port));
  return ports.filter(p=>this.isOpen(ip,p,listeners)).map(port=>{const service=loopback?listeners.find(r=>r.proto==='TCP'&&r.state==='LISTEN'&&r.localPort===port)?.service||serviceName(port):serviceName(port);return {ip,port,service,text:ip+':'+port+' ('+service+')'};});
 }
 snapshot(){return {seed:this.seed};}
 restore(saved){if(Number.isInteger(saved?.seed)&&saved.seed>=0&&saved.seed<=0xffffffff)this.seed=saved.seed;this.cache.clear();}
}
