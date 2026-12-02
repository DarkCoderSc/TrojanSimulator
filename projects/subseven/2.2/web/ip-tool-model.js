import {isLocalHost,localAddress,NETWORK_IDENTITY} from '../../../../shared/network-identity.js';
const LIMIT=256;
const prefixes=['192.0.2','198.51.100','203.0.113'];
const clean=value=>typeof value==='string'?value.trim().slice(0,253):'';
export const ipv4=value=>{const s=clean(value),parts=s.split('.');return parts.length===4&&parts.every(p=>/^\d{1,3}$/.test(p)&&Number(p)<=255)?parts.map(Number).join('.'):null;};
const hostKey=value=>clean(value).toLowerCase().replace(/\.$/,'');
const validHost=value=>!!value&&value.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part));
const validUIN=value=>/^\d{1,10}$/.test(value)&&Number(value)>0&&Number(value)<=4294967295;
const freshSeed=()=>globalThis.crypto?.getRandomValues?crypto.getRandomValues(new Uint32Array(1))[0]:Math.floor(Math.random()*4294967296);

// Fictional DNS/ICQ answers are seeded once per simulation. Documentation-only
// IPv4 ranges are used for generated answers, never a DNS or ICMP request.
export class IPToolModel {
 constructor({seed=freshSeed()}={}){this.seed=seed>>>0;this.hosts=new Map();this.uins=new Map();this.reverse=new Map();}
 hash(value){let h=(2166136261^this.seed)>>>0;for(const c of value){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h;}
 remember(map,key,value){if(map.size>=LIMIT&&!map.has(key))map.delete(map.keys().next().value);map.set(key,value);return value;}
 generated(key){const n=this.hash(key);return prefixes[n%prefixes.length]+'.'+(1+Math.floor(n/3)%254);}
 resolveHost(value){
  const host=hostKey(value),literal=ipv4(host)||localAddress(host);
  if(literal)return literal;
  if(!validHost(host)||/^[\d.]+$/.test(host))return null;
  if(['localhost',NETWORK_IDENTITY.host.toLowerCase()].includes(host))return '127.0.0.1';
  const ip=this.hosts.get(host)||this.remember(this.hosts,host,this.generated('host:'+host));
  if(!this.reverse.has(ip))this.remember(this.reverse,ip,host);return ip;
 }
 resolveUIN(value){
  const raw=clean(value);if(!validUIN(raw))return null;
  const uin=String(Number(raw)),ip=this.uins.get(uin)||this.remember(this.uins,uin,this.generated('uin:'+uin));
  if(!this.reverse.has(ip))this.remember(this.reverse,ip,'icq-'+uin+'.users.example.test');return ip;
 }
 reverseLookup(value){
  const ip=ipv4(value)||localAddress(value);if(!ip||ip==='0.0.0.0'||ip==='255.255.255.255')return null;
  if(ip.startsWith('127.'))return 'localhost';
  if(ip===NETWORK_IDENTITY.ip)return NETWORK_IDENTITY.host.toLowerCase();
  return this.reverse.get(ip)||this.remember(this.reverse,ip,'host-'+ip.replaceAll('.','-')+'.trojansimulator.example.test');
 }
 ping(value){
  const ip=ipv4(value)||localAddress(value);if(!ip||ip==='0.0.0.0'||ip==='255.255.255.255')return {ip:clean(value),error:'Bad IP address'};
  return {ip,bytes:56,msecs:isLocalHost(ip)?1:12+this.hash('ping:'+ip)%87};
 }
 snapshot(){return {seed:this.seed,hosts:[...this.hosts],uins:[...this.uins],reverse:[...this.reverse]};}
 restore(saved){
  if(Number.isInteger(saved?.seed)&&saved.seed>=0&&saved.seed<=4294967295)this.seed=saved.seed;
  this.hosts.clear();this.uins.clear();this.reverse.clear();
  const entries=value=>Array.isArray(value)?value.slice(-LIMIT):[];
  for(const entry of entries(saved?.hosts))if(Array.isArray(entry)&&entry.length===2){const key=hostKey(entry[0]),ip=ipv4(entry[1]);if(validHost(key)&&ip)this.hosts.set(key,ip);}
  for(const entry of entries(saved?.uins))if(Array.isArray(entry)&&entry.length===2){const key=clean(entry[0]),ip=ipv4(entry[1]);if(validUIN(key)&&ip)this.uins.set(String(Number(key)),ip);}
  for(const entry of entries(saved?.reverse))if(Array.isArray(entry)&&entry.length===2){const ip=ipv4(entry[0]),host=hostKey(entry[1]);if(ip&&validHost(host))this.reverse.set(ip,host);}
 }
}
