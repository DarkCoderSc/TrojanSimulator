import {canonicalAddress} from '/shared/network-identity.js';

export const NETBUS_SCAN_LIMIT=65536;
export const NETBUS_SCAN_INTERVAL=60;
const MAX_RESULTS=16384;
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const numeric=(value,min,max)=>/^\d+$/.test(String(value).trim())&&integer(Number(value),min,max)?Number(value):null;
const address=value=>{
 const ip=canonicalAddress(value);if(!ip||!/^\d+\.\d+\.\d+\.\d+$/.test(ip))return null;
 return ip.split('.').reduce((number,octet)=>number*256+Number(octet),0);
};
export const netbusScanAddress=value=>[24,16,8,0].map(shift=>(value>>>shift)&255).join('.');
export function netbusScanRange(fields){
 const from=address(fields.StartEdit),to=address(fields.EndEdit),port=numeric(fields.PortEdit,1,65535),sockets=numeric(fields.SocketEdit,1,255);
 if(from===null||to===null||from>to)throw Error('Enter an ordered IPv4 address range.');
 if(to-from+1>NETBUS_SCAN_LIMIT)throw Error('Choose a range of up to 65,536 addresses.');
 if(port===null)throw Error('Enter a port from 1 to 65535.');
 if(sockets===null)throw Error('Enter a maximum socket count from 1 to 255.');
 return {from,to,port,sockets,count:to-from+1};
}

// Every attempted address is evaluated against the shared in-memory listener
// model. Socket count limits a timer batch; no browser/host socket is opened.
export class NetBusPortScan{
 constructor(features,{now=()=>globalThis.performance?.now?.()??Date.now(),setTimer=(callback,delay)=>setTimeout(callback,delay),clearTimer=id=>clearTimeout(id)}={}){
  Object.assign(this,{features,now,setTimer,clearTimer});this.run=null;this.timer=null;this.window=null;this.suspended=false;this.disposed=false;this.epoch=0;this.tickStart=null;
 }
 get active(){return this.run?.active===true;}
 canRun(){return !this.disposed&&!this.suspended&&!this.features.suspended&&!this.features.restoring&&!this.features.restoringWindows&&this.window&&this.features.wm.windows.get(this.window.id)===this.window;}
 checkpoint(){
  if(this.tickStart!==null&&this.run){const elapsed=Math.max(0,this.now()-this.tickStart);this.run.elapsed=Math.min(NETBUS_SCAN_LIMIT*NETBUS_SCAN_INTERVAL,this.run.elapsed+elapsed);this.run.remaining=Math.max(0,this.run.remaining-elapsed);this.tickStart=this.now();}
 }
 clear(){this.checkpoint();this.clearTimer(this.timer);this.timer=null;this.tickStart=null;this.epoch++;}
 start(w,button){
  if(this.disposed)return false;
  if(this.active){this.stop();return false;}
  if(!w||this.features.wm.windows.get(w.id)!==w)return false;
  const fields=this.features.state.forms.scan;
  for(const key of ['StartEdit','EndEdit','PortEdit','SocketEdit'])if(w.refs.get(key))fields[key]=String(w.refs.get(key).value).slice(0,64);
  let range;try{range=netbusScanRange(fields);}catch(error){this.features.error(error);return false;}
  this.clear();this.window=w;this.run={...range,index:0,active:true,elapsed:0,remaining:NETBUS_SCAN_INTERVAL};
  this.paint(w);this.schedule();this.features.changed();return true;
 }
 schedule(){
  if(!this.active||this.timer!==null||!this.canRun())return;
  const epoch=this.epoch;this.tickStart=this.now();
  this.timer=this.setTimer(()=>{if(epoch!==this.epoch)return;this.advance();},this.run.remaining);
 }
 advance(){
  this.checkpoint();this.timer=null;this.tickStart=null;
  if(!this.active)return;
  if(!this.window||this.features.wm.windows.get(this.window.id)!==this.window){this.stop();return;}
  if(!this.canRun())return;
  const run=this.run,fields=this.features.state.forms.scan,found=[];
  try{
   const end=Math.min(run.count,run.index+run.sockets);
   while(run.index<end){
    const host=netbusScanAddress(run.from+run.index),open=Boolean(this.features.services.desktopServices.telnet?.endpoint(host,run.port));
    run.index++;
    // The same lookup controls the result list and SYN/ACK vs RST traffic.
    this.features.services.ftp?.network?.probe('netbus:scan',run.port,host,{open});
    if(open)found.push(host);
   }
  }catch(error){this.stop();this.features.error(error);return;}
  if(found.length){
   let text=(String(fields.IPMemo||'')+(fields.IPMemo?'\n':'')+found.join('\n'));
   if(text.length>MAX_RESULTS){text=text.slice(-MAX_RESULTS);const newline=text.indexOf('\n');text=newline<0?'':text.slice(newline+1);}
   fields.IPMemo=text;
  }
  run.active=run.index<run.count;run.remaining=NETBUS_SCAN_INTERVAL;this.paint(this.window);this.schedule();this.features.changed();
 }
 paint(w){
  if(!w||this.disposed)return;
  this.window=w;const run=this.run,fields=this.features.state.forms.scan;
  if(this.active){Object.assign(fields,{StartEdit:netbusScanAddress(run.from),EndEdit:netbusScanAddress(run.to),PortEdit:String(run.port),SocketEdit:String(run.sockets)});}
  for(const key of ['StartEdit','EndEdit','PortEdit','SocketEdit']){const field=w.refs.get(key);if(field){field.disabled=this.active;if(this.active)field.value=fields[key];}}
  const button=w.refs.get('StartButton');if(button){button.textContent=this.active?'Stop':'Start';button.disabled=false;}
  const progress=w.refs.get('ProgressBar1');if(progress){progress.max=100;progress.value=run?Math.floor(run.index/run.count*100):0;}
  const current=w.refs.get('IPLabel');if(current)current.textContent=run?netbusScanAddress(run.from+Math.max(0,run.index-1)):'0.0.0.0';
  const memo=w.refs.get('IPMemo');if(memo){memo.value=String(fields.IPMemo||'').slice(-MAX_RESULTS);memo.scrollTop=memo.scrollHeight;}
  this.schedule();
 }
 stop(){
  this.clear();if(this.run)this.run.active=false;
  if(this.window)this.paint(this.window);this.features.changed();
 }
 suspend(){this.suspended=true;this.clear();if(this.window)this.paint(this.window);}
 resume(){if(this.disposed)return;this.suspended=false;if(this.window)this.paint(this.window);this.schedule();}
 snapshot(){this.checkpoint();return this.run?{from:this.run.from,to:this.run.to,port:this.run.port,sockets:this.run.sockets,index:this.run.index,active:this.run.active,elapsed:this.run.elapsed,remaining:this.run.remaining}:null;}
 restore(value){
  this.clear();this.window=null;this.run=null;if(this.disposed||!value||typeof value!=='object')return;
  const {from,to,port,sockets,index}=value;
  if(!integer(from,0,0xffffffff)||!integer(to,from,0xffffffff)||to-from+1>NETBUS_SCAN_LIMIT||!integer(port,1,65535)||!integer(sockets,1,255)||!integer(index,0,to-from+1))return;
  const elapsed=typeof value.elapsed==='number'&&Number.isFinite(value.elapsed)?Math.max(0,Math.min(NETBUS_SCAN_LIMIT*NETBUS_SCAN_INTERVAL,value.elapsed)):0;
  const remaining=typeof value.remaining==='number'&&Number.isFinite(value.remaining)?Math.max(0,Math.min(NETBUS_SCAN_INTERVAL,value.remaining)):NETBUS_SCAN_INTERVAL;
  this.run={from,to,port,sockets,index,count:to-from+1,active:value.active===true&&index<to-from+1,elapsed,remaining};
 }
 dispose(){if(this.disposed)return;this.clear();this.disposed=true;this.window=null;if(this.run)this.run.active=false;}
}
