import {el} from './dom.js';
import {desktopClock} from './desktop-clock.js';

export function createTaskClock(){
 const clock=el('time',{class:'task-clock',tabIndex:0});
 const timeFormat=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'});
 const dateFormat=new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 let timer;
 const refresh=()=>{
  clearTimeout(timer);
  const now=desktopClock.now(),time=timeFormat.format(now),date=dateFormat.format(now);
  clock.textContent=time;
  clock.dateTime=now.toISOString();
  clock.dataset.hint=date;
  clock.setAttribute('aria-label',`${time} — ${date}`);
  // Align the next update to the local clock's next minute, including midnight.
  timer=setTimeout(refresh,60000-((now.getTime()%60000+60000)%60000));
 };
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 window.addEventListener('pageshow',refresh);
 const unsubscribe=desktopClock.subscribe(refresh);
 window.addEventListener('pagehide',event=>{clearTimeout(timer);if(!event.persisted)unsubscribe();});
 refresh();
 return clock;
}
