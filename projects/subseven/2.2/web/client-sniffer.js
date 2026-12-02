import {el,setHint} from './controls.js';
import {formatPacket,backgroundTraffic} from '/shared/simulated-network.js';
import {Notepad} from '/shared/notepad.js';

// The recovered client appends received text to Memo1; it has no packet table.
// UDP forwarding is intentionally inactive on this entirely virtual desktop.
export class ClientSniffer{
 constructor(client){
  this.client=client;this.network=client.ftp.network;this.active=false;this.adapter=false;this.log='';this.tick=0;this.server=null;this.firstOffset=0;this.frame=0;this.suspended=false;this.intent=0;
  this.unsubscribe=this.network.subscribe(packet=>{if(this.active&&!this.suspended){
   if(client.plugins?.canRun('StartSniffer',client.servers.model.records.get(this.server))===false){this.stop();return;}
   this.log+=formatPacket(packet).replace(/\r\n?/g,'\n');
   if(this.log.length>60000){const start=this.log.indexOf('\n[',this.log.length-60000),drop=start>=0?start+1:this.log.length-60000;this.firstOffset+=drop;this.log=this.log.slice(drop);}
   this.queuePaint();
  }});
  this.unsubscribeServer=client.servers.subscribe(()=>{if(this.active&&!client.servers.model.records.get(this.server)?.running)this.stop();});
 }
 attach(w){
  w.node.classList.add(w.form==='Sniffer'?'client-sniffer-log':'client-sniffer-config');
  if(w.form==='Sniffer'){
   const memo=w.get('Memo1');memo.classList.add('xp-scrollable');memo.readOnly=true;memo.wrap='off';memo.setAttribute('aria-label','Captured simulated packets');memo.style.overflow='auto';memo.style.whiteSpace='pre';
   // Keep selection/scroll position while reading old packets. New logs follow
   // the tail only when the reader was already there.
   memo.addEventListener('scroll',()=>{w.followTail=memo.scrollTop+memo.clientHeight>=memo.scrollHeight-8;});w.followTail=true;w.renderOffset=this.firstOffset;
   memo.addEventListener('pointerdown',()=>{w.readingPointer=true;});
   const release=()=>{if(w.readingPointer){w.readingPointer=false;this.queuePaint();}};
   document.addEventListener('pointerup',release,true);document.addEventListener('pointercancel',release,true);window.addEventListener('blur',release);
   w.disposers??=[];w.disposers.push(()=>{document.removeEventListener('pointerup',release,true);document.removeEventListener('pointercancel',release,true);window.removeEventListener('blur',release);});
  }else{
   const adapters=w.get('FlatComboBox1'),ip=w.get('FlatComboBox2'),port=w.get('FlatSpinEditInteger1');
   adapters.setAttribute('aria-label','Available adapters');adapters.addEventListener('change',()=>{this.adapter=adapters.value==='loopback';});
   ip.replaceChildren(el('option',{value:'127.0.0.1',text:'127.0.0.1'}));ip.disabled=true;ip.setAttribute('aria-label','Receiving IP (local simulation)');
   port.disabled=true;port.setAttribute('aria-label','UDP forwarding port (not used)');
   for(const b of w.content.querySelectorAll('.vcl-spin-step'))b.disabled=true;
   for(const n of [ip,port])setHint(n,'Local simulation: captured data stays on this desktop. UDP forwarding is not used.');
   // Preserve the original two-line label geometry without relying on font
   // line-height expansion for the three intervening blank lines.
   w.get('Label2').textContent='UDP port to receive sniffed data:';
   const receiving=el('div',{class:'vcl-label',text:'receiving ip:'});Object.assign(receiving.style,{position:'absolute',left:'12px',top:'106px'});w.get('Panel1').append(receiving);
   w.get('Label3').textContent='* local simulation only';
   // Original Outlook buttons are actions, not disabled state indicators.
   w.get('OutlookBtn22').disabled=false;w.get('OutlookBtn23').disabled=false;
   this.refreshAdapters();
  }
  this.paint();
 }
 action(name,w){
  if(w.form==='Sniffer'){
   if(name==='ToolbarButton973')this.client.windows.open('PacketSniffer');
   if(name==='ToolbarButton971'){this.firstOffset+=this.log.length;this.log='';this.paint();}
   if(name==='ToolbarButton972')this.save();
   return;
  }
  if(name==='OutlookBtn25'){
   if(!this.client.connection)return this.client.connect();
   if(this.client.plugins?.require('GetAdapters',()=>{if(this.client.wm.windows.get(w.id)===w)this.action(name,w);},{owner:w})===false)return;
   if(this.client.wireCommand('GetAdapters')===false)return;this.adapter=true;this.client.wireReply('AdaptersList 0: Local simulation (127.0.0.1)');this.refreshAdapters();
  }
  if(name==='OutlookBtn22')this.start();
  if(name==='OutlookBtn23'){this.stop();this.client.wireCommand('StopSniffer');}
  if(name==='OutlookBtn24')this.client.windows.open('Sniffer');
 }
 start(){
  if(!this.client.connection)return this.client.connect();
  if(this.active&&this.client.plugins?.canRun('StartSniffer',this.client.servers.model.records.get(this.server))===false)this.stop();
  const intent=this.intent;
  if(this.client.plugins?.require('StartSniffer 0',()=>{if(intent===this.intent)this.start();})===false)return;
  if(!this.adapter)return this.client.help('packet sniffer','refresh the adapter list and pick an adapter to sniff.');
  if(this.active){this.client.windows.open('Sniffer');return;}
  if(this.client.wireCommand('StartSniffer 0')===false)return;
  this.server=this.client.connection.id;this.active=true;this.client.windows.open('Sniffer');this.schedule();this.paint();
  this.client.log('packet sniffer started.',false);
 }
 schedule(){
  clearInterval(this.timer);this.timer=null;if(!this.active||this.suspended)return;
  const timer=setInterval(()=>{
   if(this.timer!==timer||!this.active||this.suspended)return;
   if(this.client.plugins?.canRun('StartSniffer',this.client.servers.model.records.get(this.server))===false){this.stop();return;}
   if(this.active&&this.client.servers.model.records.get(this.server)?.running){backgroundTraffic(this.network,this.tick);this.tick=(this.tick+1)%8000000;}
  },1100);
  this.timer=timer;
 }
 suspend(){this.suspended=true;clearInterval(this.timer);this.timer=null;}
 resume(){if(!this.suspended)return;this.suspended=false;this.schedule();}
 stop(){
  this.intent++;
  clearInterval(this.timer);this.timer=null;
  const wasActive=this.active;this.active=false;
  this.network.close('background-http');this.network.close('background-https');
  this.tick=Math.ceil(this.tick/8)*8%8000000;
  this.paint();if(wasActive)this.client.log('packet sniffer stopped.',false);
 }
 paint(){
  const log=this.client.wm.windows.get('client-window-Sniffer');
  if(!log||log.readingPointer)return;
  const memo=log.get('Memo1');if(memo.value===this.log)return;
  const top=memo.scrollTop,left=memo.scrollLeft,start=memo.selectionStart,end=memo.selectionEnd,direction=memo.selectionDirection,
   removed=Math.max(0,this.firstOffset-(log.renderOffset??this.firstOffset)),follow=log.followTail&&start===end;
  memo.value=this.log;
  memo.setSelectionRange(Math.max(0,start-removed),Math.max(0,end-removed),direction);
  memo.scrollTop=follow?memo.scrollHeight:top;memo.scrollLeft=left;log.renderOffset=this.firstOffset;
 }
 queuePaint(){
  if(this.frame)return;
  this.frame=requestAnimationFrame(()=>{this.frame=0;this.paint();});
 }
 refreshAdapters(){
  const adapters=this.client.wm.windows.get('client-window-PacketSniffer')?.get('FlatComboBox1');if(!adapters)return;
  const value=this.adapter?'loopback':'',label=this.adapter?'Local simulation (127.0.0.1)':'N/A';
  if(adapters.options.length!==1||adapters.options[0].value!==value||adapters.options[0].text!==label)adapters.replaceChildren(el('option',{value,text:label}));
 }
 save(content){
  const {wm}=this.client,id='client-sniffer-export',captured=typeof content==='string'?content:this.log;
  const w=new Notepad(wm,{id,title:'sniffer.log - Notepad',content:captured,readOnly:true,icon:'/shared/windows-xp/hires/txt.png'}).launch();
  // Save is a snapshot. Incoming packets and clearing the live log must not
  // rewrite it; another explicit Save refreshes the same Notepad window.
  w.sessionRecipe={type:'sniffer-export',content:captured};
  w.ready=Promise.resolve(w.ready).then(()=>{
   if(wm.windows.get(id)!==w)return;
   const memo=w.content.querySelector('textarea');memo.value=w.sessionRecipe.content;
   memo.setSelectionRange(0,0);memo.scrollTop=0;memo.scrollLeft=0;
   if(wm.active===id)memo.focus();
  });
  return w;
 }
 snapshot(){return {active:this.active,adapter:this.adapter,log:this.log,server:this.server,tick:this.tick};}
 restore(s){
  this.log=typeof s?.log==='string'?s.log.slice(-60000).replace(/\r\n?/g,'\n'):'';this.adapter=s?.adapter===true;this.firstOffset=0;
  this.tick=Number.isSafeInteger(s?.tick)&&s.tick>=0?s.tick%8000000:0;
  const server=typeof s?.server==='string'&&this.client.servers.model.records.get(s.server);
  this.active=s?.active===true&&this.adapter&&server?.running===true&&server.firewall==='allowed';this.server=server?.id||null;
  this.schedule();
 }
 dispose(){clearInterval(this.timer);cancelAnimationFrame(this.frame);this.unsubscribe();this.unsubscribeServer();}
}
