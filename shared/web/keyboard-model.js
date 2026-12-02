import {desktopClock} from './desktop-clock.js';
// Bounded keyboard state for the simulated desktop, never a system keyboard hook.
export const KEY_NAMES={ArrowLeft:'ARROW LEFT',ArrowRight:'ARROW RIGHT',ArrowUp:'ARROW UP',ArrowDown:'ARROW DOWN',
 Escape:'ESC',Enter:'RETURN',Backspace:'BACKSPACE',Delete:'DELETE',Tab:'TAB',Home:'HOME',End:'END',PageUp:'PAGE UP',PageDown:'PAGE DOWN',Cancel:'BREAK',
 Insert:'INSERT',Shift:'SHIFT',Control:'CTRL',Alt:'ALT',Meta:'WINDOWS',CapsLock:'CAPS LOCK',NumLock:'NUM LOCK',ScrollLock:'SCROLL LOCK',Pause:'PAUSE',PrintScreen:'PRINT SCREEN'};
for(let i=1;i<=12;i++)KEY_NAMES['F'+i]='F'+i;
const SPECIAL=new Map(Object.entries(KEY_NAMES).map(([key,label])=>[label,key]));
SPECIAL.set('ENTER','Enter');SPECIAL.set('ESCAPE','Escape');SPECIAL.set('SPACE',' ');
const clean=(value,max)=>typeof value==='string'?value.slice(0,max):'';
const dayStamp=date=>[date.getDate(),date.getMonth()+1,date.getFullYear()].map((v,i)=>String(v).padStart(i===2?4:2,'0')).join('/');
export function keyTokens(value){
 const tokens=[];let rest=clean(value,256);
 while(rest){
  const named=/^\[([^\]]+)\]/.exec(rest),key=named&&SPECIAL.get(named[1].toUpperCase());
  if(key){tokens.push(key);rest=rest.slice(named[0].length);}
  else{const char=[...rest][0];tokens.push(char);rest=rest.slice(char.length);}
 }
 return tokens;
}
export class KeyboardModel {
 constructor(){this.enabled=false;this.allDisabled=false;this.target=null;this.disabled='';this.replacements='';this.live='';this.days=[];this.lastWindow='';}
 configure(kind,value){
  value=clean(value,256);
  if(kind==='replacements'&&keyTokens(value).length%2)throw Error('Enter pairs of keys. For example, aAst replaces a with A and s with t.');
  if(kind==='disabled'||kind==='replacements')this[kind]=value;
 }
 translate(key){
  if(this.allDisabled)return null;
  if(keyTokens(this.disabled).includes(key))return null;
  const pairs=keyTokens(this.replacements);
  for(let i=0;i<pairs.length;i+=2)if(pairs[i]===key)return pairs[i+1];
  return key;
 }
 record(key,title,date=desktopClock.now()){
  if(!this.enabled)return;
  const token=KEY_NAMES[key]?'['+KEY_NAMES[key]+']'+(key==='Enter'?'\n':''):[...key].length===1?key:'';
  if(!token)return;
  const day=dayStamp(date);let entry=this.days.find(d=>d.date===day);
  if(!entry){entry={date:day,text:''};this.days.push(entry);this.lastWindow='';}
  title=clean(title,200).replace(/[\r\n\[\]]/g,' ');
  const header=this.lastWindow!==title?'\n\n[»'+title+'«]\n':'';this.lastWindow=title;
  this.live=(this.live+header+token).slice(-32768);entry.text=(entry.text+header+token).slice(-32768);
  while(this.days.length>14||this.days.reduce((sum,d)=>sum+d.text.length,0)>65536)this.days.shift();
  return header+token;
 }
 clearLive(){this.live='';this.lastWindow='';}
 clearHistory(){this.days=[];this.lastWindow='';}
 snapshot(){return {enabled:this.enabled,allDisabled:this.allDisabled,target:this.target,disabled:this.disabled,replacements:this.replacements,live:this.live,days:this.days.map(d=>({...d}))};}
 restore(saved){
  this.enabled=saved?.enabled===true;this.allDisabled=saved?.allDisabled===true;this.target=clean(saved?.target,100)||null;this.disabled=clean(saved?.disabled,256);
  this.replacements='';try{this.configure('replacements',saved?.replacements);}catch{}
  this.live=clean(saved?.live,32768);this.days=[];this.lastWindow='';let remaining=65536;
  for(const entry of (Array.isArray(saved?.days)?saved.days.slice(-14):[])){
   if(!/^\d{2}\/\d{2}\/\d{4}$/.test(entry?.date)||this.days.some(d=>d.date===entry.date))continue;
   const text=clean(entry.text,Math.min(32768,remaining));remaining-=text.length;this.days.push({date:entry.date,text});
  }
 }
}
