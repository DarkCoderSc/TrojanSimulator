import {el,button} from './controls.js';
import {RealisticMatrixModel} from './realistic-matrix-model.js';
import {attachMatrixCRT} from './matrix-crt.js';
import {showMessageBox} from '/shared/message-box.js';

const terminalId='client-realistic-matrix-terminal';
export class ClientRealisticMatrix {
 constructor(client){
  this.client=client;this.model=new RealisticMatrixModel();this.timer=null;this.suspended=false;this.intent=0;
  this.unsubscribe=client.servers.subscribe(()=>{if(this.model.running&&!client.servers.model.records.get(this.model.server)?.running)this.stop();});
 }
 start(){
  if(!this.client.connection)return this.client.connect();
  if(this.model.running&&this.client.plugins?.canRun('rmopen')===false)this.stop();
  const intent=this.intent;
  if(this.client.plugins?.require('rmopen',()=>{if(intent===this.intent)this.start();})===false)return;
  if(!this.model.running){if(this.client.wireCommand('rmopen')===false)return;this.model.start(this.client.connection.id);this.client.log('Matrix opened.');}
  return this.openTerminal();
 }
 send(values){
  if(!this.model.running){this.message('Open Matrix before sending a message.');return;}
  if(this.client.connection?.id!==this.model.server){this.message('Reconnect to the server that opened Matrix before sending a message.');return;}
  const value=values.get('rmmsg')?.value||'';
  if(!value){this.message('no text specified');return;}
  if(this.client.plugins?.canRun('rmdisplay')===false)this.disarm();
  const intent=this.intent;
  if(this.client.plugins?.require('rmdisplay '+value,()=>{if(intent===this.intent&&values.get('rmmsg')?.value===value)this.send(values);})===false)return;
  if(this.client.wireCommand('rmdisplay '+Array.from(value).slice(0,4096).join(''))===false)return;
  this.disarm();this.model.send(value);
  this.client.log('sending command "rmdisplay '+this.model.message+'"',false);this.render();this.arm();
 }
 openTerminal(){
  if(!this.model.running)return;
  const {wm}=this.client;
  if(wm.windows.has(terminalId)){wm.restore(terminalId);this.arm();return wm.windows.get(terminalId);}
  const width=Math.round(Math.min(wm.stage.clientWidth,Math.max(260,wm.stage.clientWidth*.36)));
  const height=Math.round(Math.min(wm.stage.clientHeight,Math.max(160,wm.stage.clientHeight*.35)));
  const w=wm.open({id:terminalId,title:'Realistic Matrix',width,height,x:Math.max(0,wm.stage.clientWidth-width-16),y:16,
   className:'matrix-terminal realistic-matrix-terminal',maximize:true,minimize:false,resizable:true,minWidth:230,minHeight:150,
   icon:this.client.data.icons['16'],onClose:()=>{this.client.matrix.expanded(false);if(!this.stopping)this.stop();}});
  w.sessionRecipe={type:'realistic-matrix-terminal'};
  w.node.style.setProperty('--matrix-ink','#00ff00');w.node.style.setProperty('--matrix-paper','#000000');
  const screen=el('div',{class:'matrix-screen',tabIndex:0,'aria-label':'Realistic Matrix screen'});
  const output=el('pre',{class:'matrix-output realistic-matrix-output','aria-label':'Matrix message'});
  const text=el('span',{class:'realistic-matrix-text'}),cursor=el('span',{class:'matrix-block-cursor','aria-hidden':'true',text:'\u00a0'});
  output.append(text,cursor);screen.append(output);
  const size=button('Full screen',()=>wm.toggleMaximize(w.id),{class:'matrix-size-toggle'});
  const close=button('Close Matrix',()=>this.stop(),{class:'matrix-close-toggle'});
  w.content.append(screen,size,close);w.matrix={screen,output,text};
  w.matrix.crt=attachMatrixCRT(w,{getEnabled:()=>this.model.crt,onChange:enabled=>{this.model.crt=enabled;}});
  w.onResize=()=>{
   w.node.classList.toggle('matrix-expanded',!!w.maximized);this.client.matrix.expanded(!!w.maximized);
   size.textContent=w.maximized?'Reduce Matrix':'Full screen';w.matrix.crt.render();
  };
  w.node.addEventListener('keydown',event=>{if(event.key==='Escape'&&w.maximized){event.preventDefault();event.stopPropagation();wm.toggleMaximize(w.id);}});
  const observer=new ResizeObserver(()=>{
   if(w.maximized&&(w.width!==wm.stage.clientWidth||w.height!==wm.stage.clientHeight))wm.setBounds(w,{x:0,y:0,width:wm.stage.clientWidth,height:wm.stage.clientHeight});
  });
  observer.observe(wm.stage);w.disposers??=[];w.disposers.push(()=>observer.disconnect());
  this.render();this.arm();screen.focus();return w;
 }
 render(){
  const w=this.client.wm.windows.get(terminalId);if(!w)return;
  w.matrix.text.textContent=this.model.visible;w.matrix.screen.scrollTop=w.matrix.screen.scrollHeight;
  w.matrix.crt.render();
 }
 arm(){
  if(this.timer!==null||this.suspended||!this.model.typing||!this.client.wm.windows.has(terminalId))return;
  this.deadline=Date.now()+this.model.remaining;
  const timer=setTimeout(()=>{
   if(this.timer!==timer)return;
   this.timer=null;
   if(this.suspended||!this.model.typing)return;
   if(this.client.plugins?.canRun('rmdisplay')===false){this.stop();return;}
   this.model.step();this.render();
   if(this.model.typing)this.arm();else this.client.log('Message shown.');
  },this.model.remaining);
  this.timer=timer;
 }
 disarm(){
  if(this.timer===null)return;
  this.model.remaining=Math.max(0,this.deadline-Date.now());clearTimeout(this.timer);this.timer=null;
 }
 suspend(){this.disarm();this.suspended=true;}
 resume(){this.suspended=false;this.arm();}
 stop(){
  if(this.stopping)return;this.intent++;this.stopping=true;const wasRunning=this.model.running;
  this.disarm();this.model.stop();this.client.wm.close(terminalId);this.client.matrix.expanded(false);this.stopping=false;
  if(wasRunning){if(this.client.wireCommand('rmclose',{silent:true})===false)return;this.client.log('Matrix closed.');}
 }
 message(message){return showMessageBox(this.client.wm,{id:'client-realistic-matrix-message',title:'sub7',message,kind:'[none]',icon:this.client.data.icons['16']});}
 snapshot(){const state=this.model.snapshot();if(this.timer!==null)state.remaining=Math.max(0,this.deadline-Date.now());return state;}
 restore(saved){this.disarm();this.model.restore(saved);}
 dispose(){this.stop();this.unsubscribe();}
}
