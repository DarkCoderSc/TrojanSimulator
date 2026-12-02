import {el} from '../dom.js';
import {desktopClock} from '../desktop-clock.js';
import {createSystemSound} from '../system-sound.js';
import {positionTrayBalloon} from '../tray-balloon.js';
import {NotificationModel,NotificationPopupQueue} from './model.js';
import {createMailWindows} from '../mail/message-window.js';
const assets='/shared/notifications/assets/',MAIL='shared-mail-notification',ICQ='shared-icq-notification';
export function createDesktopNotifications({wm,tray,host,now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
 let popup=null,popupId=null,removeMail=null,removeICQ=null,timer=null,suspended=false,disposed=false,restoring=false;
 const sounds={mail:createSystemSound(assets+'outlook-mail.mp3'),icq:createSystemSound(assets+'icq-message.mp3')},audible=new Set();
 const queue=new NotificationPopupQueue({now}),model=new NotificationModel(changed),mail=createMailWindows({wm,model});
 const rowFor=entry=>entry&&model[entry.kind]?.find(row=>row.id===entry.id&&(entry.kind!=='mail'||!row.read));
 const currentMail=()=>queue.active?.kind==='mail'&&rowFor(queue.active)||model.unread[0];
 const currentICQ=()=>queue.active?.kind==='icq'&&rowFor(queue.active)||model.icq[0];
 const stopTimer=()=>{if(timer!==null)cancel(timer);timer=null;};
 const clearPopup=()=>{popup?.remove();popup=null;popupId=null;Object.values(sounds).forEach(sound=>sound.stop());};
 function position(){if(popup&&queue.active){const anchor=tray.get(queue.active.kind==='mail'?MAIL:ICQ);if(anchor)positionTrayBalloon(popup,host,anchor);}}
 function changed(){if(restoring||disposed)return;render();wm.changed();}
 function render(){
  if(disposed)return;stopTimer();queue.prune(entry=>!!rowFor(entry));queue.advance();
  const retained=new Set([...model.mail,...model.icq].map(row=>row.id));for(const id of audible)if(!retained.has(id))audible.delete(id);
  const unread=model.unread;
  if(!unread.length||suspended){removeMail?.();removeMail=null;}
  else{
   if(!removeMail)removeMail=tray.add({id:MAIL,label:'Outlook Express — unread mail',icon:assets+'outlook-express.png',activate:()=>mail.reader(currentMail()?.id),actions:[{label:'Read message',run:()=>mail.reader(currentMail()?.id)}]});
   tray.update(MAIL,{badge:unread.length>1?unread.length:null,label:'Outlook Express — '+unread.length+' unread message'+(unread.length===1?'':'s')});
  }
  if(!model.icq.length||suspended){removeICQ?.();removeICQ=null;}
  else{
   if(!removeICQ)removeICQ=tray.add({id:ICQ,label:'ICQ — message received',icon:assets+'icq.png',activate:()=>{const row=currentICQ();if(row){queue.enqueue('icq',row.id);changed();}},actions:[{label:'Close notification',run:()=>model.dismissICQ(currentICQ()?.id)}]});
   tray.update(ICQ,{badge:model.icq.length>1?model.icq.length:null,label:'ICQ — '+model.icq.length+' message'+(model.icq.length===1?'':'s')});
  }
  const active=suspended?null:queue.active,row=rowFor(active);
  if(!row)clearPopup();
  else if(popupId!==row.id){
   clearPopup();popupId=row.id;
   if(active.kind==='mail'){
    const close=el('button',{type:'button',class:'xp-tray-balloon-close','aria-label':'Close mail notification',onclick:event=>{event.stopPropagation();queue.dismiss(row.id);changed();}});
    popup=el('section',{class:'xp-tray-balloon mail-notification',role:'status','aria-live':'polite','data-message-id':row.id},
     el('div',{class:'xp-tray-balloon-heading'},el('img',{class:'xp-tray-balloon-icon',src:assets+'outlook-express.png',alt:'',draggable:false}),el('strong',{class:'xp-tray-balloon-title',text:'Outlook Express'}),close),
     el('button',{type:'button',class:'mail-notification-open','aria-label':'Read new mail',onclick:()=>mail.reader(row.id)},el('span',{text:'From: '+row.from}),el('span',{text:'To: '+row.to}),el('strong',{text:row.subject})),el('span',{class:'xp-tray-balloon-tail','aria-hidden':'true'}));
   }else{
    popup=el('section',{class:'icq-message-toast',role:'status','aria-live':'polite','data-message-id':row.id},
     el('header',{},el('img',{src:assets+'icq.png',alt:'',draggable:false}),el('strong',{text:'icq.'}),el('span',{text:'Message received'}),
      el('button',{type:'button','aria-label':'Close ICQ notification',text:'×',onclick:()=>model.dismissICQ(row.id)})),
     el('div',{class:'icq-message-summary'},el('strong',{text:'From: '+row.from}),el('span',{text:'To ICQ #: '+row.to}),el('span',{text:'Subject: '+row.subject})),
     el('div',{class:'icq-message-text',text:row.body}));
   }
   host.append(popup);
   if(audible.delete(row.id))void sounds[active.kind].play(state=>{if(popup?.dataset.messageId===row.id)popup.dataset.soundState=state;});
  }
  position();if(!suspended&&queue.delay!==null)timer=schedule(()=>{timer=null;changed();},queue.delay);
 }
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(position):null;observer?.observe(host);observer?.observe(tray.node);
 const resize=()=>position();window.addEventListener('resize',resize);
 return {model,mail,
  receive(payload){
   if(disposed||!['mail','icq'].includes(payload?.kind))return null;
   const row=model.receive(payload.kind,{...payload,time:payload.time??desktopClock.now().getTime()});
   if(!suspended){sounds[payload.kind].prepare();audible.add(row.id);}queue.enqueue(payload.kind,row.id);changed();return row;
  },
  snapshot:()=>({model:model.snapshot(),queue:queue.snapshot()}),
  restore(saved){
   restoring=true;stopTimer();clearPopup();audible.clear();queue.reset();model.restore(saved?.model);
   if(saved?.queue?.version===1)queue.restore(saved.queue);
   else{
    // Migrate the previous independent balloons without replaying their sounds.
    for(const row of [...model.unread.filter(row=>row.id!==saved?.dismissedMail),...model.icq].sort((a,b)=>Number(a.id.split('-')[1])-Number(b.id.split('-')[1])))queue.enqueue(row.id.startsWith('mail-')?'mail':'icq',row.id);
   }
   if(suspended)queue.pause();restoring=false;changed();
  },
  restoreWindow:saved=>mail.restoreWindow(saved),
  suspend(){if(suspended)return;suspended=true;queue.pause();audible.clear();clearPopup();render();},
  resume(){if(!suspended)return;suspended=false;queue.resume();changed();},
  reset(){stopTimer();clearPopup();audible.clear();queue.reset();suspended=false;model.reset();},
  dispose(){disposed=true;stopTimer();clearPopup();audible.clear();observer?.disconnect();window.removeEventListener('resize',resize);removeMail?.();removeICQ?.();}
 };
}
