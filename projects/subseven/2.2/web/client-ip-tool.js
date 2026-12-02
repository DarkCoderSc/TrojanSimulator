import {IPToolModel} from './ip-tool-model.js';
import {surface} from './controls.js';

const MAX_MEMO=32768;
const fieldNames={host:'FlatEdit32',uin:'FlatEdit1',ip:'FlatEdit34'};
const stateOf=s=>({host:typeof s?.host==='string'?s.host.slice(0,253):'www.tripod.com',uin:typeof s?.uin==='string'?s.uin.slice(0,10):'',ip:typeof s?.ip==='string'?s.ip.slice(0,15):'0.0.0.0',memo:typeof s?.memo==='string'?s.memo.slice(-MAX_MEMO):''});

export class ClientIPTool {
 constructor(client,{model=new IPToolModel(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}={}){this.client=client;this.model=model;this.setTimer=setTimer;this.clearTimer=clearTimer;this.state=stateOf();this.pending=null;}
 attach(w){
  this.window=w;w.node.classList.add('client-ip-tool');surface(w.get('Panel1'),'page');
  const memo=w.get('DisplayMemo');surface(memo,'results');memo.classList.add('xp-scrollable');memo.readOnly=true;memo.setAttribute('aria-label','IP tool status');
  for(const [key,name] of Object.entries(fieldNames)){const input=w.get(name);input.value=this.state[key];input.maxLength=key==='host'?253:key==='uin'?10:15;input.setAttribute('aria-label',key==='host'?'Host name':key==='uin'?'ICQ UIN':'IP address');input.addEventListener('input',()=>{this.capture(w);this.client.wm.changed();});}
  memo.value=this.state.memo;
  w.sessionCapture=()=>this.capture(w);
  w.sessionRestore=s=>{this.state=stateOf(s);for(const [key,name] of Object.entries(fieldNames))w.get(name).value=this.state[key];memo.value=this.state.memo;};
  w.disposers??=[];w.disposers.push(()=>{this.capture(w);if(this.pending?.window===w)this.cancel();if(this.window===w)this.window=null;});return w;
 }
 capture(w=this.window){if(w)this.state=stateOf({host:w.get('FlatEdit32').value,uin:w.get('FlatEdit1').value,ip:w.get('FlatEdit34').value,memo:w.get('DisplayMemo').value});return {...this.state};}
 append(w,...lines){const memo=w.get('DisplayMemo');memo.value=(memo.value+(memo.value?'\n':'')+lines.join('\n')).slice(-MAX_MEMO);memo.scrollTop=memo.scrollHeight;this.capture(w);this.client.wm.changed();}
 cancel(){if(!this.pending)return;const pending=this.pending;this.pending=null;this.clearTimer(pending.timer);pending.window.get('OutlookBtn117').textContent='resolve host name';}
 suspend(){this.cancel();}
 dispose(){this.cancel();this.window=null;}
 action(name,w){
  if(this.client.wm.stage.inert)return;
  if(name==='OutlookBtn119'){this.cancel();w.get('DisplayMemo').value='';this.capture(w);this.client.wm.changed();return;}
  if(this.pending){if(name==='OutlookBtn117'&&this.pending.kind==='host'){this.cancel();this.client.wm.changed();}return;}
  let kind,value,start,finish;
  if(name==='OutlookBtn117'){
   kind='host';value=w.get('FlatEdit32').value.trim();start="resolving host '"+value+"'";
   finish=()=>{const ip=this.model.resolveHost(value);if(ip)w.get('FlatEdit34').value=ip;return [ip?"host '"+value+"' is "+ip:"unknown host '"+value+"'"];};
   w.get('OutlookBtn117').textContent='cancel';
  }else if(name==='OutlookBtn1'){
   kind='uin';value=w.get('FlatEdit1').value.trim();start='resolving uin: '+value+'...';
   this.client.log('resolving UIN: '+value+'...',false);
   finish=()=>{const ip=this.model.resolveUIN(value);if(ip)w.get('FlatEdit34').value=ip;this.client.log(ip?'UIN resolved to : '+ip+'.':'error resolving UIN.',false);return [ip?'ip number for uin: '+value+' is '+ip:'failed to retrieve ip number.'];};
  }else if(name==='OutlookBtn2'){
   kind='reverse';value=w.get('FlatEdit34').value.trim();start="resolving ip '"+value+"'";
   finish=()=>{const host=this.model.reverseLookup(value);if(host)w.get('FlatEdit32').value=host;return host?["ip resolved to: '"+host+"' (1 addresses).",value,'']:['dns not found. error #11001.'];};
  }else if(name==='OutlookBtn118'){
   kind='ping';value=w.get('FlatEdit34').value.trim();start='sending 56 bytes to '+value+'...';
   finish=()=>{const result=this.model.ping(value);return [result.error?"can't ping host ("+value+') : '+result.error:'received '+result.bytes+' bytes from '+result.ip+' in '+result.msecs+' msecs'];};
  }else return;
  this.append(w,start);
  const pending={kind,window:w,timer:null};this.pending=pending;
  pending.timer=this.setTimer(()=>{
   if(this.pending!==pending)return;this.pending=null;w.get('OutlookBtn117').textContent='resolve host name';
   if(this.client.wm.stage.inert||this.window!==w)return;this.append(w,...finish());
  },kind==='ping'?360:240);
 }
 snapshot(){return {model:this.model.snapshot(),state:this.capture()};}
 restore(saved){this.cancel();this.model.restore(saved?.model);this.state=stateOf(saved?.state);}
}
