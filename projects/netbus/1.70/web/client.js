import {el} from '/shared/dom.js';
import {showMessageBox} from '/shared/message-box.js';
import {MAIN_FORM,BUTTONS,FIELDS,LABELS} from './main-form.js';
import {freshState,restoreState,addHost} from './state.js';

export const CLIENT_ID='netbus-client';
export const CLIENT_ICON='/projects/netbus/1.70/assets/cf/netbus.png';
const keys={HostBox:'host',PortEdit:'port',IntervalBox:'interval',IntervalEdit:'seconds',DelayEdit:'delay',MouseXEdit:'mouseX',MouseYEdit:'mouseY'};
const CREDITS_HEIGHT=129,CREDITS_LINE_HEIGHT=15,CREDITS_BOTTOM_MARGIN=5,CREDITS_STEP_MS=50;
const place=(node,x,y,width,height)=>{Object.assign(node.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'});return node;};
export const frameSize=(width,height)=>document.documentElement.dataset.desktopTheme==='classic'?{width:width+6,height:height+24}:{width:width+8,height:height+33};
export function keepClientSize(wm,w,width,height){
 const observer=new MutationObserver(()=>wm.setBounds(w,{x:w.x,y:w.y,...frameSize(width,height)}));
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-desktop-theme']});
 (w.disposers??=[]).push(()=>observer.disconnect());
}

export class NetBusClient{
 constructor(wm,{runtime=null}={}){
  this.wm=wm;this.runtime=runtime;this.state=freshState();this.connectionHost='';
  this.intervalActive=false;this.intervalRemaining=0;this.intervalAnchor=null;this.intervalTimer=null;this.intervalConnection=null;this.intervalEpoch=0;this.transferStatus='';
  this.creditsStarted=false;this.creditsElapsed=0;this.creditsAnchor=null;this.creditsTimer=null;this.creditsNode=null;this.suspended=false;this.disposed=false;
 }
 snapshot(){this.readFields();return {...restoreState(this.state),transferStatus:this.transferStatus,cdInterval:this.intervalActive&&this.runtime?.connected&&this.intervalConnection===this.runtime.connection?{remaining:this.intervalLeft(),generation:this.intervalConnection.generation}:null,creditsAnimation:{started:this.creditsStarted,elapsedMs:Math.floor(this.readCreditsElapsed())}};}
 restore(value){
  this.state=restoreState(value);this.cancelCreditsTimer();
  this.stopInterval();this.transferStatus=value?.transferStatus==='100% done'?'100% done':'';
  if(value?.cdInterval&&this.state.interval&&this.runtime?.connected&&value.cdInterval.generation===this.runtime.connection?.generation&&Number.isFinite(value.cdInterval.remaining)&&value.cdInterval.remaining>=0){
   this.intervalActive=true;this.intervalRemaining=Math.max(1,Math.min(65535000,value.cdInterval.remaining));this.intervalAnchor=null;this.intervalConnection=this.runtime.connection;
  }
  const saved=value?.creditsAnimation;
  this.creditsStarted=saved?.started===true;
  this.creditsElapsed=this.creditsStarted&&Number.isFinite(saved?.elapsedMs)?Math.max(0,Math.min(this.creditsDuration(),saved.elapsedMs)):0;
  this.creditsAnchor=this.creditsStarted&&this.creditsElapsed<this.creditsDuration()&&!this.suspended&&!this.disposed?performance.now():null;
  this.renderCredits();
 }
 creditsDuration(){return (Math.min(64,(this.credits||'').split('\n').length)*CREDITS_LINE_HEIGHT+CREDITS_BOTTOM_MARGIN)*CREDITS_STEP_MS;}
 readCreditsElapsed(){
  if(!this.creditsStarted)return 0;
  const elapsed=Math.min(this.creditsDuration(),this.creditsElapsed+(this.creditsAnchor===null?0:Math.max(0,performance.now()-this.creditsAnchor)));
  if(elapsed===this.creditsDuration()){this.creditsElapsed=elapsed;this.creditsAnchor=null;}
  return elapsed;
 }
 cancelCreditsTimer(){if(this.creditsTimer!==null)clearTimeout(this.creditsTimer);this.creditsTimer=null;}
 renderCredits(){
  this.cancelCreditsTimer();if(!this.creditsNode||this.disposed)return;
  const elapsed=this.readCreditsElapsed();
  this.creditsNode.style.transform='translateY('+(CREDITS_HEIGHT-Math.floor(elapsed/CREDITS_STEP_MS))+'px)';
  if(!this.suspended&&this.creditsStarted&&elapsed<this.creditsDuration())this.creditsTimer=setTimeout(()=>this.renderCredits(),CREDITS_STEP_MS);
 }
 suspend(){
  this.intervalEpoch++;this.intervalRemaining=this.intervalLeft();this.intervalAnchor=null;if(this.intervalTimer!==null)clearTimeout(this.intervalTimer);this.intervalTimer=null;
  this.creditsElapsed=this.readCreditsElapsed();this.creditsAnchor=null;this.suspended=true;this.cancelCreditsTimer();
 }
 resume(){
  if(this.disposed)return;
  this.suspended=false;
  if(this.creditsStarted&&this.creditsAnchor===null&&this.creditsElapsed<this.creditsDuration())this.creditsAnchor=performance.now();
  this.renderCredits();
  this.armInterval();
 }
 dispose(){this.suspend();this.stopInterval();this.disposed=true;this.creditsNode=null;}
 intervalLeft(){return Math.max(0,this.intervalRemaining-(this.intervalAnchor===null?0:Math.max(0,performance.now()-this.intervalAnchor)));}
 intervalSeconds(){const value=Number(this.state.seconds);if(!/^\d+$/.test(this.state.seconds)||!Number.isInteger(value)||value<1||value>65535)throw Error('Enter an interval between 1 and 65535 seconds.');return value;}
 armInterval(){
  const epoch=++this.intervalEpoch;
  if(this.intervalTimer!==null)clearTimeout(this.intervalTimer);this.intervalTimer=null;
  if(!this.intervalActive||this.suspended||this.disposed)return;
  if(!this.runtime?.connected||this.intervalConnection!==this.runtime.connection){this.stopInterval();return;}
  this.intervalAnchor=performance.now();
  this.intervalTimer=setTimeout(()=>{
   if(epoch!==this.intervalEpoch)return;
   this.intervalTimer=null;this.intervalAnchor=null;if(this.disposed||this.suspended||!this.intervalActive||!this.runtime?.connected||this.intervalConnection!==this.runtime.connection)return this.stopInterval();
   this.features?.command('CD-ROM',{open:'toggle'},()=>{
    const open=this.features.services.fileSystem.opticalInserted!==false;this.features.services.desktopServices.setCDTrayOpen(open);this.features.state.appliedEject=open;
   });
   try{this.intervalRemaining=this.intervalSeconds()*1000;this.armInterval();}catch(error){this.stopInterval();this.message('interval-error',error.message);}
   this.wm.changed();
  },Math.max(1,this.intervalRemaining));
 }
 stopInterval(){this.intervalEpoch++;if(this.intervalTimer!==null)clearTimeout(this.intervalTimer);this.intervalTimer=null;this.intervalActive=false;this.intervalAnchor=null;this.intervalRemaining=0;this.intervalConnection=null;this.features?.paintMainCaption?.('EjectButton');}
 updateTiming(field){
  this.readFields();try{
   if(field==='IntervalBox'&&!this.state.interval)this.stopInterval();
   if(field==='IntervalEdit'){const seconds=this.intervalSeconds();if(this.intervalActive){this.intervalRemaining=seconds*1000;this.armInterval();}}
   if(field==='DelayEdit'&&this.runtime?.connected)this.runtime.setFunctionDelay(this.state.delay);
  }catch(error){this.message('timing-error',error.message);}this.wm.changed();
 }
 readFields(w=this.wm.windows.get(CLIENT_ID),memoWindow=this.wm.windows.get('netbus-memo')){
  for(const [id,key]of Object.entries(keys)){
   const input=w?.refs.get(id);if(!input)continue;
   if(input.type==='checkbox')this.state[key]=input.checked;
   else{const value=input.value.slice(0,id==='HostBox'?255:8);if(input.value!==value)input.value=value;this.state[key]=value;}
  }
  const memo=memoWindow?.refs.get('Memo');if(memo){const value=memo.value.slice(0,16000);if(memo.value!==value)memo.value=value;this.state.memo=value;}
 }
 launch(){
  if(this.wm.windows.has(CLIENT_ID)){this.wm.restore(CLIENT_ID);return this.wm.windows.get(CLIENT_ID);}
  const w=this.wm.open({id:CLIENT_ID,title:MAIN_FORM.title,...frameSize(MAIN_FORM.width,MAIN_FORM.height),icon:CLIENT_ICON,captionIcon:CLIENT_ICON,
   className:'xp-dialog netbus-window',contentTheme:'classic',buttonFocus:'classic',maximize:true,maximizeDisabled:true,processName:'NetBus.exe',processMemory:4200,
   onClose:()=>{this.readFields(w);this.stopInterval();this.runtime?.disconnect();}});
  keepClientSize(this.wm,w,MAIN_FORM.width,MAIN_FORM.height);
  const form=el('div',{class:'netbus-main-form'}),controls=[];
  for(const [name,caption,x,y,width,height,field]of LABELS)form.append(place(el('label',{class:'netbus-label',text:caption,htmlFor:CLIENT_ID+'-'+field}),x,y,width,height));
  for(const [name,label,x,y,width,height,order,initial]of FIELDS){
   const key=keys[name],input=el('input',{id:CLIENT_ID+'-'+name,'data-field':name,'aria-label':label,
    type:name==='IntervalBox'?'checkbox':'text',maxLength:name==='HostBox'?255:8,
    ...(name==='IntervalBox'?{checked:this.state[key]}:{value:this.state[key]??initial}),
    oninput:()=>this.readFields(),onchange:()=>name==='IntervalBox'?this.updateTiming(name):this.readFields(),onblur:()=>['DelayEdit','IntervalEdit'].includes(name)&&this.updateTiming(name)});
   w.refs.set(name,input);
   let node=input;
   if(name==='IntervalBox')node=el('label',{class:'netbus-checkbox'},input,el('span',{text:label}));
   else if(name==='HostBox'){
    const arrow=el('button',{type:'button',class:'netbus-combo-arrow','aria-label':'Saved hosts','aria-expanded':'false','aria-haspopup':'listbox',tabIndex:-1},el('span',{'aria-hidden':'true'}));
    const list=el('div',{class:'netbus-host-list',role:'listbox','aria-label':'Saved hosts',hidden:true});
    const close=()=>{list.hidden=true;arrow.setAttribute('aria-expanded','false');};
    const open=()=>{list.replaceChildren(...this.state.hosts.map(host=>el('button',{type:'button',role:'option','aria-selected':String(host===input.value),text:host,onclick:()=>{input.value=host;this.readFields();close();input.focus();}})));list.hidden=false;arrow.setAttribute('aria-expanded','true');list.querySelector('button')?.focus();};
    arrow.addEventListener('click',()=>list.hidden?open():close());
    node=el('div',{class:'netbus-combo'},input,arrow,list);
    node.addEventListener('keydown',event=>{
     if(event.key==='Escape'&&!list.hidden){event.preventDefault();event.stopPropagation();close();input.focus();}
     else if(event.key==='ArrowDown'&&event.target===input){event.preventDefault();open();}
     else if(['ArrowDown','ArrowUp'].includes(event.key)&&!list.hidden){const rows=[...list.querySelectorAll('button')],index=rows.indexOf(document.activeElement);event.preventDefault();rows[(index+(event.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus();}
    });
    node.addEventListener('focusout',event=>{if(!node.contains(event.relatedTarget))close();});
   }
   controls.push([order,place(node,x,y,width,height)]);
  }
  for(const [name,caption,x,y,width,height,order,hint]of BUTTONS){
   const button=el('button',{type:'button',class:'xp-button netbus-button',text:this.features?.mainCaption(name,caption)||caption,'data-hint':hint||undefined,'data-control':name,onclick:()=>this.action(name,caption)});
   w.refs.set(name,button);
   controls.push([order,place(button,x,y,width,height)]);
  }
  controls.sort((a,b)=>a[0]-b[0]).forEach(([,control])=>form.append(control));
  const status=el('div',{class:'netbus-status',role:'status'},el('span',{text:'No connection'}),el('span',{text:this.transferStatus,'aria-label':'Transfer progress'}));
  form.append(status);w.content.append(form);w.refs.set('StatusBar1',status);
  this.refreshConnection();const host=w.refs.get('HostBox');host.focus();host.select();return w;
 }
 refreshConnection(){
  const w=this.wm.windows.get(CLIENT_ID);if(!w)return;
  const connected=this.runtime?.connected===true;
  if(!connected){this.stopInterval();this.setTransferStatus(null);}
  else if(this.intervalActive&&this.intervalConnection!==this.runtime.connection)this.stopInterval();
  w.refs.get('ConnectButton').textContent=connected?'Cancel':'Connect!';
  const status=connected?'Connected to '+(this.runtime.connection?.host||this.connectionHost||this.state.host)+' (ver 1.70)':'No connection';
  this.setStatus(status);
 }
 setStatus(text){const status=this.wm.windows.get(CLIENT_ID)?.refs.get('StatusBar1');if(status)status.children[0].textContent=text;}
 setTransferStatus(value){this.transferStatus=Number.isFinite(value)?Math.max(0,Math.min(100,Math.floor(value)))+'% done':'';const status=this.wm.windows.get(CLIENT_ID)?.refs.get('StatusBar1');if(status)status.children[1].textContent=this.transferStatus;}
 connect(password){
  this.readFields();
  if(!this.state.host.trim()||!/^\d{1,5}$/.test(this.state.port)||Number(this.state.port)<1||Number(this.state.port)>65535)return this.message('connection-error','Enter a host name and a port between 1 and 65535.');
  if(!this.runtime)return this.message('connection-unavailable','No connection. NetBus server connections are not available in this version of the simulation.');
  this.connectionHost=this.state.host.trim();this.setStatus('Connecting to '+this.connectionHost+'...');
  const result=this.runtime.connect({host:this.connectionHost,port:this.state.port,password});
  if(result.status==='password-required')return this.passwordDialog();
  this.refreshConnection();
  if(result.status!=='connected')this.setStatus(result.status==='access-denied'?'No connection':"Couldn't connect to "+this.connectionHost);
  return result;
 }
 passwordDialog(){
  const id='netbus-password';if(this.wm.windows.has(id)){this.wm.restore(id);return this.wm.windows.get(id);}
  let submitting=false;
  const w=this.wm.open({id,parent:CLIENT_ID,modalScope:'application',title:'Password',...frameSize(233,93),className:'xp-dialog netbus-password',contentTheme:'classic',icon:CLIENT_ICON,minimize:false,processId:false,
   onClose:()=>{if(!submitting){this.runtime?.disconnect();this.refreshConnection();}}});
  keepClientSize(this.wm,w,233,93);
  const body=el('div',{class:'netbus-password-body'}),input=el('input',{id:id+'-Password','aria-label':'Connection password',type:'password',maxLength:128,'data-session-exclude':'true'});
  const accept=()=>{const password=input.value.slice(0,128);submitting=true;this.wm.close(id);this.connect(password);};
  body.append(place(el('label',{text:'Password required to connect to this host:',htmlFor:id+'-Password'}),8,9,217,13),place(input,8,27,217,21),
   place(el('button',{class:'xp-button',text:'OK',onclick:accept}),70,59,75,25),
   place(el('button',{class:'xp-button',text:'Cancel',onclick:()=>this.wm.close(id)}),150,59,75,25));
  for(const node of body.children)node.style.position='absolute';
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();accept();}});w.content.append(body);input.focus();return w;
 }
 message(id,message){return showMessageBox(this.wm,{id:'netbus-'+id,parent:this.wm.windows.has(CLIENT_ID)?CLIENT_ID:null,modalScope:'application',title:'NetBus',icon:CLIENT_ICON,contentTheme:'classic',message,kind:'info'});}
 action(name,caption){
  this.readFields();
  if(name==='AboutButton')return this.about();
  if(name==='MemoButton')return this.memo();
  if(name==='AddIPBtn'){
   if(!addHost(this.state,this.state.host))return this.message('host-error','Enter a host name or IP address. Up to 64 addresses can be saved.');
   return;
  }
  if(name==='DelIPBtn'){this.state.hosts=this.state.hosts.filter(host=>host!==this.state.host.trim());return;}
  if(name==='ConnectButton'){
   if(this.runtime?.connected){this.runtime.disconnect();this.refreshConnection();return;}
   return this.connect();
  }
  if(name==='SvrSetupBtn'&&this.setup)return this.setup.open();
  if(name==='EjectButton'&&(this.intervalActive||this.state.interval&&this.runtime?.connected&&!this.features?.state.flags.eject)){
   if(this.intervalActive){this.stopInterval();this.wm.changed();return;}
   try{this.intervalRemaining=this.intervalSeconds()*1000;this.intervalActive=true;this.intervalConnection=this.runtime.connection;this.armInterval();this.features?.paintMainCaption?.(name);this.wm.changed();}catch(error){this.message('interval-error',error.message);}return;
  }
  if(this.features?.action(name,caption))return;
  if(name==='ScanButton'||name==='SvrSetupBtn')return this.message('unavailable',caption+' is not available in this version of the simulation.');
  return this.message('unavailable',caption+' is not available in this version of the NetBus simulation.');
 }
 memo(){
  const id='netbus-memo';if(this.wm.windows.has(id)){this.wm.restore(id);return this.wm.windows.get(id);}
  const w=this.wm.open({id,title:'NetBus Memo',...frameSize(403,188),className:'xp-dialog netbus-memo',contentTheme:'classic',icon:CLIENT_ICON,owner:CLIENT_ID,minimize:false,taskbar:false,processId:false,onClose:()=>this.readFields(undefined,w)});
  keepClientSize(this.wm,w,403,188);
  const input=el('textarea',{'aria-label':'NetBus memo','data-field':'Memo',maxLength:16000,value:this.state.memo,oninput:()=>this.readFields()});
  w.refs.set('Memo',input);w.content.append(el('div',{class:'netbus-memo-body'},input,
   el('span',{class:'netbus-memo-info',text:'Use this memo for any purpose you want. You could use it to store information you may need to use later.'}),
   el('button',{type:'button',class:'xp-button netbus-memo-close',text:'Close',onclick:()=>this.wm.close(id)})));input.focus();return w;
 }
 about({restoring=false}={}){
  const id='netbus-about';if(this.wm.windows.has(id)){this.wm.restore(id);return this.wm.windows.get(id);}
  // Closing the form stops DOM work, not the marquee's logical clock. A completed
  // marquee restarts on a new open, while restoring an open form keeps its end frame.
  if(!this.creditsStarted||(!restoring&&this.readCreditsElapsed()>=this.creditsDuration())){
   this.creditsStarted=true;this.creditsElapsed=0;this.creditsAnchor=this.suspended||this.disposed?null:performance.now();
  }
  const w=this.wm.open({id,title:'About...',...frameSize(298,272),icon:CLIENT_ICON,className:'xp-dialog netbus-about',contentTheme:'classic',parent:CLIENT_ID,modalScope:'application',minimize:false,processId:false});
  keepClientSize(this.wm,w,298,272);
  const credits=el('pre',{class:'netbus-credits-text',text:this.credits||''}),viewport=el('div',{class:'netbus-credits'},credits);
  this.creditsNode=credits;w.refs.set('Credits',credits);w.refs.set('CreditsViewport',viewport);
  (w.disposers??=[]).push(()=>{if(this.creditsNode===credits){this.cancelCreditsTimer();this.creditsNode=null;}});
  const body=el('div',{class:'netbus-about-body'},el('div',{class:'netbus-about-panel'},
   el('img',{class:'netbus-about-logo',src:'/projects/netbus/1.70/assets/cf/about.png',alt:'NetBus',width:169,height:35}),
   el('span',{class:'netbus-version',text:'Version 1.70'}),el('span',{class:'netbus-copyright',text:'Copyright 1998'}),el('strong',{class:'netbus-author',text:'Carl-Fredrik Neikter'}),
   viewport),el('button',{type:'button',class:'xp-button netbus-about-ok',text:'OK',onclick:()=>this.wm.close(id)}));
  w.content.append(body);this.renderCredits();body.querySelector('button').focus();return w;
 }
 restoreWindow(saved){
  if(saved.id===CLIENT_ID)return this.launch();
  if(saved.id==='netbus-password'){this.launch();return this.passwordDialog();}
  const setup=this.setup?.restoreWindow(saved);if(setup)return setup;
  const feature=this.features?.restoreWindow(saved);if(feature)return feature;
  if(saved.id==='netbus-memo'){this.launch();return this.memo();}
  if(saved.id==='netbus-about'){this.launch();return this.about({restoring:true});}
  const messages={
   'netbus-host-error':'Enter a host name or IP address. Up to 64 addresses can be saved.',
   'netbus-connection-error':'Enter a host name and a port between 1 and 65535.',
   'netbus-connection-unavailable':'No connection. NetBus server connections are not available in this version of the simulation.',
   'netbus-no-connection':'No connection'
  };
  if(messages[saved.id])return this.message(saved.id.slice(7),messages[saved.id]);
  if(saved.id==='netbus-unavailable')return this.message('unavailable','This feature is not available in this version of the simulation.');
 }
}
