import {CGI_URL} from './notification-data.js';
import {NETWORK_IDENTITY} from '../../../../shared/network-identity.js';
const text=(value,max)=>typeof value==='string'?value.slice(0,max):'';
export function isNotificationSite(value){
 try{const url=new URL(value);return url.protocol==='http:'&&url.hostname==='trojansimulator.lab'&&!url.port&&!url.username&&!url.password&&url.pathname==='/subseven.cgi'&&!url.search;}catch{return false;}
}
export function validateNotificationLog(value){
 return (Array.isArray(value)?value:[]).slice(0,32).filter(row=>row?.ip===NETWORK_IDENTITY.ip&&Number.isInteger(row.port)&&row.port>0&&row.port<65536&&Number.isFinite(row.time)&&row.time>=0&&row.time<8640000000000000)
  .map(row=>({ip:row.ip,port:row.port,time:row.time,windows:text(row.windows,256),victim:text(row.victim,256),password:text(row.password,1024)}));
}
export function appendNotificationLog(rows,payload,time){
 const row=validateNotificationLog([{...payload,time}])[0];if(!row)return validateNotificationLog(rows);
 // The bundled CGI replaces previous entries sharing the first two IP octets.
 const prefix=ip=>ip.split('.').slice(0,2).join('.');
 return [row,...validateNotificationLog(rows).filter(old=>prefix(old.ip)!==prefix(row.ip))].slice(0,32);
}
export function notificationLogPage(rows,now){
 const time=value=>new Date(value).toLocaleTimeString('en-GB',{hour12:false}),date=new Date(now);
 return {title:'SubSeven IP Logger',serverTime:'Servers Time: '+date.toLocaleDateString('en-GB',{weekday:'long',day:'2-digit'})+', '+time(now),
  columns:['Windows Name','ID','IP','PORT','TIME','PASS'],
  rows:validateNotificationLog(rows).map(row=>[row.windows,row.victim,row.ip,String(row.port),time(row.time),row.password||'-'])};
}
export function notificationLogAddress(payload){
 const row=validateNotificationLog([{...payload,time:0}])[0];if(!row)return null;
 return CGI_URL+'?'+new URLSearchParams({action:'log',ip:row.ip,port:String(row.port),id:row.victim,win:row.windows,s7pass:'',rpass:row.password});
}
export function parseNotificationLog(query){
 const limits={action:3,ip:15,port:5,id:256,win:256,s7pass:1024,rpass:1024},keys=[...query.keys()];
 if(query.get('action')!=='log'||keys.length!==new Set(keys).size||keys.some(key=>!Object.hasOwn(limits,key)||query.get(key).length>limits[key])||!query.get('win')||!/^\d{1,5}$/.test(query.get('port')||''))return null;
 return validateNotificationLog([{ip:query.get('ip'),port:Number(query.get('port')),windows:query.get('win'),victim:query.get('id')||'',password:query.get('rpass')||'',time:0}])[0]||null;
}
export function notificationLogHTML(page){
 const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const rows=page.rows.length?page.rows:[Array(6).fill('-')],cells=(values,tag)=>values.map(value=>'<'+tag+(tag==='th'?' scope="col"':'')+'>'+escape(value)+'</'+tag+'>').join('');
 return '<!doctype html><html><head><meta charset="utf-8"><title>'+escape(page.title)+'</title></head><body><section class="subseven-cgi"><div class="subseven-cgi-time">'+escape(page.serverTime)+'</div><h1>'+escape(page.title)+'</h1><nav>'+['View Log','About','Admin Menu'].map(label=>'<button type="button">['+label+']</button>').join('')+'</nav><div class="subseven-cgi-content"><table><caption>VIEW LOG</caption><thead><tr>'+cells(page.columns,'th')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+cells(row,'td')+'</tr>').join('')+'</tbody></table></div></section></body></html>';
}
export {CGI_URL};
