import {el} from '/shared/dom.js';
import {CGI_URL,notificationPayload,serverNotifications} from './notification-data.js';
import {appendNotificationLog,isNotificationSite,notificationLogPage,notificationLogHTML,notificationLogAddress,parseNotificationLog} from './notification-log.js';

// The original CGI and executable samples remain private. This renders only
// their historical notification fields as inert, local DOM elements.
export function createSubSevenNotifications({state,servers,desktopServices,wm}){
 const {notifications,browser,clock}=desktopServices;
 const unsubscribe=servers.model.subscribeLifecycle(({record})=>{
  if(record.firewall!=='allowed')return;
  for(const configured of serverNotifications(record)){
   const payload=notificationPayload(configured,record);if(!payload)continue;
   if(payload.kind==='cgi'){
    if(desktopServices.http)desktopServices.http.request(notificationLogAddress(payload));
    else{state.cgiLog=appendNotificationLog(state.cgiLog,payload,clock.now().getTime());wm.changed();}
   }
   else if(['mail','icq'].includes(payload.kind))notifications.receive(payload);
  }
 });
 function render(initial=notificationLogPage(state.cgiLog,clock.now().getTime())){
  const page=el('section',{class:'subseven-cgi'}),content=el('div',{class:'subseven-cgi-content'});
  const link=(label,action)=>el('button',{type:'button',text:'['+label+']',onclick:action});
  const log=(snapshot=notificationLogPage(state.cgiLog,clock.now().getTime()))=>{
   const table=el('table',{},el('caption',{text:'VIEW LOG'}),el('thead',{},el('tr',{},...snapshot.columns.map(text=>el('th',{scope:'col',text})))));
   const rows=snapshot.rows,body=el('tbody');
   for(const row of rows)body.append(el('tr',{},...row.map(text=>el('td',{text}))));
   if(!rows.length)body.append(el('tr',{},...Array.from({length:6},()=>el('td',{text:'-'}))));
   table.append(body);content.replaceChildren(table);
  };
  page.append(el('div',{class:'subseven-cgi-time',text:initial.serverTime}),el('h1',{text:initial.title}),
   el('nav',{},link('View Log',()=>log()),link('About',()=>content.replaceChildren(el('h2',{text:'About'}),el('p',{text:'SubSeven IP Logger v1.0'}),el('p',{text:'Original CGI by Black-Fire.'}))),
    link('Admin Menu',()=>content.replaceChildren(el('h2',{text:'Admin Menu'}),el('p',{text:'Log maintenance'}),link('Clear Log',()=>{state.cgiLog=[];wm.changed();log();})))),content);
  log(initial);return page;
 }
 const unregisterHTTP=desktopServices.http?.registerSite({id:'subseven-notifications',host:'trojansimulator.lab',address:'192.0.2.7',port:80,handle(request){
  let address;try{address=new URL(request.target,CGI_URL);}catch{}
  const query=address?.searchParams;if(address){address=new URL(address.href);address.search='';}
  if(!address||!isNotificationSite(address.href))return {status:404,reason:'Not Found',headers:{},body:'<!doctype html><title>404 Not Found</title><h1>Not Found</h1>'};
  if(query.size){
   const payload=parseNotificationLog(query);
   if(!payload)return {status:400,reason:'Bad Request',headers:{},body:'<!doctype html><title>400 Bad Request</title><h1>Invalid notification</h1>'};
   if(request.method!=='HEAD'){state.cgiLog=appendNotificationLog(state.cgiLog,payload,clock.now().getTime());wm.changed();}
   return {status:200,reason:'OK',headers:{'Content-Type':'text/html; charset=utf-8'},body:'<!doctype html><title>Information Log</title><h1>INFORMATION LOG</h1><p>Information logged successfully!</p>'};
  }
  const page=notificationLogPage(state.cgiLog,clock.now().getTime());
  return {status:200,reason:'OK',headers:{'Content-Type':'text/html; charset=utf-8','Server':'SubSeven-IP-Logger/1.0'},body:notificationLogHTML(page),page};
 }});
 const unregister=browser.registerSite({id:'subseven-notifications',title:'SubSeven IP Logger',favorite:{label:'SubSeven Logger',address:CGI_URL},matches:isNotificationSite,http:!!unregisterHTTP,render});
 return {dispose(){unsubscribe();unregister();unregisterHTTP?.();}};
}
