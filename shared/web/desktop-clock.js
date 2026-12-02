// Virtual wall time only. Animation, recording and countdown timers keep their
// real clocks so changing the date cannot skip effects or extend a recording.
export class DesktopClock {
 constructor({now=()=>Date.now()}={}){this.realNow=now;this.offset=0;this.listeners=new Set();}
 at(realTimestamp){return new Date(realTimestamp+this.offset);}
 now(){return this.at(this.realNow());}
 changed(){for(const listener of this.listeners)listener(this.now());}
 subscribe(listener){this.listeners.add(listener);return ()=>this.listeners.delete(listener);}
 setTime(value){
  const match=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(value).trim());
  if(!match)throw Error('Enter the time as HH:MM, for example 14:30.');
  const h=Number(match[1]),m=Number(match[2]),s=Number(match[3]||0),date=this.now();
  if(h>23||m>59||s>59)throw Error('The time must be between 00:00 and 23:59.');
  date.setHours(h,m,s,0);
  if(date.getHours()!==h||date.getMinutes()!==m)throw Error('That time does not exist in your current time zone.');
  this.offset=date.getTime()-this.realNow();this.changed();
 }
 setDate(value){
  const match=/^(\d{2}|\d{4})[:/\-](\d{1,2})[:/\-](\d{1,2})$/.exec(String(value).trim());
  if(!match)throw Error('Enter the date as YYYY:MM:DD, for example 2026:11:23.');
  let y=Number(match[1]);if(match[1].length===2)y+=y<70?2000:1900;
  const m=Number(match[2]),d=Number(match[3]),date=this.now();
  if(y<1601||y>9999||m<1||m>12||d<1||d>31)throw Error('Enter a valid calendar date between the years 1601 and 9999.');
  date.setFullYear(y,m-1,d);
  if(date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d)throw Error('That day does not exist in the selected month.');
  this.offset=date.getTime()-this.realNow();this.changed();
 }
 snapshot(){return {offset:this.offset};}
 restore(saved){
  const offset=saved?.offset,valid=typeof offset==='number'&&Number.isFinite(offset)&&Math.abs(offset)<3.2e14;
  const date=new Date(this.realNow()+(valid?offset:0));
  this.offset=valid&&date.getFullYear()>=1601&&date.getFullYear()<=9999?offset:0;
  this.changed();
 }
 reset(){this.offset=0;this.changed();}
}
export const desktopClock=new DesktopClock();
