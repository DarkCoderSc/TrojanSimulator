import {DESKTOP_ACCOUNT} from './desktop-account.js';

// One fictional adapter shared by every desktop service. Never inspects the host.
export const NETWORK_IDENTITY=Object.freeze({get host(){return DESKTOP_ACCOUNT.machineName;},ip:'192.168.1.100',mask:'255.255.255.0',gateway:'192.168.1.1',mac:'00-0C-29-7A-22-01',adapter:'Local Area Connection',description:'Intel(R) PRO/1000 MT Network Connection'});

export function canonicalAddress(value){
 const host=String(value??'').trim().toLowerCase();
 if(host==='localhost'||host==='localhost.')return '127.0.0.1';
 // Parsing only normalizes numeric spellings. No URL is fetched; paths,
 // credentials, schemes, query strings and ports are rejected.
 if(!host||host.length>255||!/^[[\]a-fx0-9:.]+$/.test(host))return null;
 try{
  const ipv6=host.includes(':');
  if(ipv6&&!/^\[?[a-f0-9:.]+\]?$/.test(host))return null;
  const url=new URL('http://'+(ipv6&&!host.startsWith('[')?'['+host+']':host)+'/');
  if(url.port||url.username||url.password)return null;
  return url.hostname;
 }catch{return null;}
}
export function isLoopback(value){
 const address=canonicalAddress(value);
 if(!address)return false;
 if(address==='[::1]')return true;
 if(/^127\.\d+\.\d+\.\d+$/.test(address))return true;
 const mapped=/^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/.exec(address);
 return !!mapped&&(parseInt(mapped[1],16)>>>8)===127;
}
export function localAddress(value,identity=NETWORK_IDENTITY){
 if(isLoopback(value))return '127.0.0.1';
 const host=String(value??'').trim().toLowerCase().replace(/\.$/,'');
 return host===identity.host.toLowerCase()||canonicalAddress(value)===identity.ip?identity.ip:null;
}
export const isLocalHost=value=>localAddress(value)!==null;
export function formatIpconfig(all=false){
 const n=NETWORK_IDENTITY;
 return 'Windows IP Configuration\n\n'+(all?'        Host Name . . . . . . . . . . . . : '+n.host+'\n        Primary Dns Suffix  . . . . . . . :\n        Node Type . . . . . . . . . . . . : Hybrid\n        IP Routing Enabled. . . . . . . . : No\n        WINS Proxy Enabled. . . . . . . . : No\n\n':'')+
  'Ethernet adapter '+n.adapter+':\n\n        Connection-specific DNS Suffix  . :\n'+
  (all?'        Description . . . . . . . . . . . : '+n.description+'\n        Physical Address. . . . . . . . . : '+n.mac+'\n        Dhcp Enabled. . . . . . . . . . . : No\n':'')+
  '        IP Address. . . . . . . . . . . . : '+n.ip+'\n        Subnet Mask . . . . . . . . . . . : '+n.mask+'\n        Default Gateway . . . . . . . . . : '+n.gateway;
}
