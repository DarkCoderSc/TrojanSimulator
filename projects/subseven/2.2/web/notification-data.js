import {DESKTOP_ACCOUNT} from '../../../../shared/desktop-account.js';
import {NETWORK_IDENTITY,isLocalHost} from '../../../../shared/network-identity.js';
export const CGI_URL='http://trojansimulator.lab/subseven.cgi';
export const ONLINE_MESSAGE='computer is online on ip: [$ip], port: [$port], password: [$password], connection: [$connection], server version: [$server_version].';
const text=(value,max=8192)=>typeof value==='string'?value.slice(0,max):'';
export function notificationVariables(server){
 return {ip:NETWORK_IDENTITY.ip,port:String(server.port),password:text(server.password,1024),connection:'LAN',server_version:'2.2',
  victim_name:text(server.label||server.settings?.fields?.FlatEdit4,256),username:DESKTOP_ACCOUNT.name,protect_password:text(server.settings?.fields?.FlatEdit5,1024),
  sysdir:'C:\\WINDOWS\\system32',windir:'C:\\WINDOWS',computername:NETWORK_IDENTITY.host};
}
export function expandNotification(value,server){
 const vars=notificationVariables(server);
 return text(value).replace(/\$(protect_password|server_version|victim_name|computername|connection|password|username|sysdir|windir|port|ip)\b/gi,(token,name)=>vars[name.toLowerCase()]).replaceAll('|','\n');
}
// The original helper generates 4–13 lowercase letters (a–y), followed by
// @hotmail.com. This is fictional metadata, never a real mail sender.
export function notificationSender(random=Math.random){return Array.from({length:4+Math.floor(random()*10)},()=>String.fromCharCode(97+Math.floor(random()*25))).join('')+'@hotmail.com';}
export function notificationPayload(notification,server,{random=Math.random}={}){
 const f=notification?.fields||{},expand=value=>expandNotification(value,server);
 if(notification?.kind==='ICQ'){
  const to=text(f.uin??f.FlatEdit1,200).trim();if(!to)return null;
  return {kind:'icq',to,from:expand('uin' in f?'na':f.FlatEdit2||'na'),subject:expand('uin' in f?'hi':f.FlatEdit3||'hi'),body:expand('uin' in f?ONLINE_MESSAGE:f.Memo1||ONLINE_MESSAGE)};
 }
 if(notification?.kind==='e-mail'){
  const to=text(f.email??f.FlatEdit3,1000).trim();if(!to)return null;
  return {kind:'mail',to,from:notificationSender(random),subject:'Online',body:expand('email' in f?ONLINE_MESSAGE:f.Memo1||ONLINE_MESSAGE)};
 }
 if(notification?.kind==='SIN'){
  const parts=text(f.address,512).trim().split(/\s+/),host='address' in f?parts[0]:text(f.FlatEdit1??f.ip,255),port='address' in f?parts[1]:f.FlatEdit3??f.port;
  if(!isLocalHost(host)||!/^\d{1,5}$/.test(String(port))||Number(port)<1||Number(port)>65535)return null;
  return {kind:'sin',host,port:Number(port),ip:NETWORK_IDENTITY.ip,info:expand('address' in f?parts.slice(2).join(' ')||'na':f.FlatEdit2||server.label||'na')};
 }
 if(notification?.kind==='CGI')return {kind:'cgi',url:CGI_URL,ip:NETWORK_IDENTITY.ip,port:server.port,windows:DESKTOP_ACCOUNT.name,victim:text(server.label,256),password:text(server.password,1024)};
 return null; // IRC configuration is retained, but delivery is not implemented.
}
export function serverNotifications(server){return (Array.isArray(server.settings?.notifications)?server.settings.notifications:[]).slice(0,256);}
