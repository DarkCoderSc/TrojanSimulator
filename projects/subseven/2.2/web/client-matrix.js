import {el,button} from './controls.js';
import {MatrixModel} from './messaging-model.js';
import {openMatrixColors} from './matrix-colors.js';
import {attachMatrixCRT} from './matrix-crt.js';
import {MESSAGING_STATUS as status} from './messaging-status.js';

export class ClientMatrix {
 constructor(client){
  this.client=client;this.model=new MatrixModel();this.intent=0;
  this.unsubscribe=client.servers.subscribe(()=>{if(this.model.running&&!client.servers.model.records.get(this.model.server)?.running)this.stop();});
  this.unsubscribeWindows=client.wm.subscribe(()=>this.expanded());
 }
 attachPage(view){
  for(const name of ['MX_COL1','MX_COL2']){
   const input=view.values.get(name);
   input.value=name==='MX_COL1'?this.model.foreground:this.model.background;
   input.addEventListener('input',()=>{
    this.model[name==='MX_COL1'?'foreground':'background']=input.value;this.refresh();
   });
   input.addEventListener('click',event=>{event.preventDefault();openMatrixColors(this.client,input);});
  }
 }
 start(values){
  if(!this.client.connection)return this.client.connect();
  const intent=this.intent,names=['MX_MEMO','MX_COL1','MX_COL2'],fields=names.map(name=>values.get(name).value);
  if(this.client.plugins?.require('StartMatrix',()=>{if(intent===this.intent&&names.every((name,index)=>values.get(name).value===fields[index]))this.start(values);},{preflight:true})===false)return;
  if(this.model.running){this.client.windows.open('Matrix');this.openTerminal();return;}
  this.model.start({server:this.client.connection.id,opening:values.get('MX_MEMO').value,foreground:values.get('MX_COL1').value,background:values.get('MX_COL2').value});
  this.client.windows.open('Matrix');this.openTerminal();this.client.log(status.matrixStarted);this.refresh();
 }
 attachChat(w){
  w.node.classList.add('client-matrix-chat');
  const m=this.model,input=w.get('FlatEdit2'),nick=w.get('FlatEdit1'),prefix=w.get('FlatCheckBox1').input;
  input.maxLength=4096;nick.maxLength=60;input.value=m.clientDraft;nick.value=m.nickname;prefix.checked=m.prefix;
  input.setAttribute('aria-label','Message to Matrix');nick.setAttribute('aria-label','Matrix nickname');
  input.addEventListener('input',()=>{m.clientDraft=input.value.slice(0,4096);});nick.addEventListener('input',()=>{m.nickname=nick.value.slice(0,60);});prefix.addEventListener('change',()=>{m.prefix=prefix.checked;});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();this.send();}});
  this.refresh();
 }
 send(){
  if(!this.model.running)return this.client.log(status.matrixMissing,false);
  if(!this.client.connection||this.client.connection.id!==this.model.server)return this.client.connect();
  const m=this.model;if(!m.clientDraft)return;
  const message=(m.prefix?'<'+m.nickname.slice(0,60)+'>':'')+m.clientDraft.slice(0,4096);
  const draft=m.clientDraft,nickname=m.nickname,prefix=m.prefix,intent=this.intent;
  if(this.client.plugins?.require('AddToMatrix '+message,()=>{if(intent===this.intent&&m.clientDraft===draft&&m.nickname===nickname&&m.prefix===prefix)this.send();})===false)return;
  if(this.client.wireCommand('AddToMatrix '+message)===false)return;
  m.submitLocal();this.refresh();this.client.log('sending command "AddToMatrix '+m.lines.at(-1).text+'"');
 }
 openTerminal(){
  if(!this.model.running)return;
  const {wm}=this.client,id='client-matrix-terminal';
  if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  const width=Math.round(Math.max(230,wm.stage.clientWidth*.36)),height=Math.round(Math.max(150,wm.stage.clientHeight*.35));
  const w=wm.open({id,title:'Matrix',width,height,x:Math.max(0,wm.stage.clientWidth-width-16),y:16,
   className:'matrix-terminal',maximize:true,minimize:false,resizable:true,minWidth:200,minHeight:130,
   icon:this.client.data.icons['16'],onClose:()=>{this.expanded();if(!this.stopping)this.stop();}});
  w.sessionRecipe={type:'matrix-terminal'};
  const screen=el('div',{class:'matrix-screen'}),output=el('pre',{class:'matrix-output','aria-label':'Matrix conversation'});
  const input=el('textarea',{class:'matrix-input',rows:1,maxLength:4096,spellcheck:false,'aria-label':'Type in Matrix',value:this.model.draft});
  input.addEventListener('input',()=>{this.model.draft=input.value.slice(0,4096);this.refreshChat();input.style.height='1.3em';input.style.height=input.scrollHeight+'px';screen.scrollTop=screen.scrollHeight;});
  const submit=()=>{
   const draft=this.model.draft,intent=this.intent;
   if(!this.model.running||!draft||this.client.connection?.id!==this.model.server)return;
   if(this.client.plugins?.require('GetMatrixData',()=>{if(intent===this.intent&&wm.windows.get(id)===w&&this.model.draft===draft)submit();},{owner:w})===false)return;
   if(this.client.wireCommand('GetMatrixData')===false)return;this.client.wireReply('Matrix '+draft);this.model.submitRemote();input.value='';input.style.height='1.3em';this.refresh();
  };
  input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();submit();}});
  w.node.addEventListener('keydown',event=>{if(event.key==='Escape'&&w.maximized){event.preventDefault();wm.toggleMaximize(id);}});
  screen.append(output,input);screen.addEventListener('click',e=>{if(e.target===output||e.target===screen)input.focus();});
  const toggle=button('Full screen',()=>{wm.toggleMaximize(id);input.focus();},{class:'matrix-size-toggle'});
  const close=button('Close Matrix',()=>wm.close(id),{class:'matrix-close-toggle'});
  w.content.append(screen,toggle,close);w.matrix={screen,output,input};
  attachMatrixCRT(w,{getEnabled:()=>this.model.crt,onChange:enabled=>{this.model.crt=enabled;}});
  w.onResize=()=>{const full=!!w.maximized;w.node.classList.toggle('matrix-expanded',full);this.expanded();toggle.textContent=full?'Reduce Matrix':'Full screen';};
  const observer=new ResizeObserver(()=>{if(w.maximized&&(w.width!==wm.stage.clientWidth||w.height!==wm.stage.clientHeight))wm.setBounds(w,{x:0,y:0,width:wm.stage.clientWidth,height:wm.stage.clientHeight});});
  observer.observe(wm.stage);w.disposers??=[];w.disposers.push(()=>observer.disconnect());
  this.refresh();input.focus();return w;
 }
 expanded(){
  const {wm}=this.client,shell=wm.stage.closest('.desktop-shell');
  const full=[...wm.windows.values()].some(w=>w.maximized&&!w.minimized&&!w.node.hidden&&!(wm.isHidden?.(w)??w.remoteHidden)&&w.node.classList.contains('matrix-expanded'));
  if(shell.classList.contains('matrix-fullscreen')===full)return;
  shell.classList.toggle('matrix-fullscreen',full);
  // Hiding the taskbar changes viewport size without a browser resize.
  queueMicrotask(()=>window.dispatchEvent(new Event('resize')));
 }
 refreshChat(){
  const w=this.client.wm.windows.get('client-window-Matrix');if(!w)return;
  for(const [name,value]of [['Memo1',this.model.received()],['Memo2',this.model.sent()]]){const memo=w.get(name);if(memo.value!==value){memo.value=value;memo.scrollTop=memo.scrollHeight;}}
 }
 refresh(){
  this.refreshChat();const m=this.model,w=this.client.wm.windows.get('client-matrix-terminal');
  if(w){w.node.style.setProperty('--matrix-ink',m.foreground);w.node.style.setProperty('--matrix-paper',m.background);w.matrix.output.textContent=m.terminal();w.matrix.input.value=m.draft;w.matrix.screen.scrollTop=w.matrix.screen.scrollHeight;w.matrixCRT?.render();}
  const chat=this.client.wm.windows.get('client-window-Matrix');if(chat)chat.get('FlatEdit2').value=m.clientDraft;
 }
 stop(){
  if(this.stopping)return;this.intent++;this.stopping=true;const wasRunning=this.model.running;this.model.running=false;
  this.client.wm.close('client-matrix-terminal');this.client.wm.close('client-window-Matrix');
  this.expanded();this.stopping=false;
  if(wasRunning){if(this.client.wireCommand('StopMatrix',{silent:true})===false)return;this.client.log(status.matrixStopped);}
 }
 dispose(){this.unsubscribeWindows();this.stop();this.unsubscribe();}
}
