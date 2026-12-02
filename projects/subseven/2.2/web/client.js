import {installClientRestrictions} from './client-restrictions.js';
import {commandAuthorized,restrictionCommand} from './restriction-model.js';
import {ClientSplash} from './client-splash.js';
import {ClientConnectionPicker} from './client-connection-picker.js';
import {ClientPCInfo} from './client-pc-info.js';
import {ClientProxy} from './client-proxy.js';
import {ClientServerOptions} from './client-server-options.js';
import {ClientIPTool} from './client-ip-tool.js';
import {ClientAddressBook} from './client-address-book.js';
import {ClientWeb} from './client-web.js';
import {ClientScanners} from './client-scanners.js';
import {ClientConsole} from './client-console.js';
import {ClientPlugins} from './client-plugins.js';
import {el,button,place,setHint} from './controls.js';
import {ClientPageHost} from './client-page-host.js';
import {ClientSendKeys} from './client-send-keys.js';
import {ClientTicTacToe} from './client-tictactoe.js';
import {ClientMatrix} from './client-matrix.js';
import {ClientRealisticMatrix} from './client-realistic-matrix.js';
import {ClientResolution} from './client-resolution.js';
import {ClientPasswords} from './client-passwords.js';
import {ClientMessages} from './client-messages.js';
import {ClientFileSearch} from './client-file-search.js';
import {ClientFileTransfers} from './client-file-transfers.js';
import {ClientRegistry} from './client-registry.js';
import {ClientNetworkBrowser} from './client-network-browser.js';
import {ClientSniffer} from './client-sniffer.js';
import {ClientMicrophone} from './client-microphone.js';
import {ClientScreenCapture} from './client-screen-capture.js';
import {ClientWebcam} from './client-webcam.js';
import {ClientWindows} from './client-windows.js';
import {ConnectionHistory} from './connection-history.js';
import {ClientTools} from './client-tools.js';
import {CLIENT_STATUS} from './client-status.js';
import {LocalSpeech} from '/shared/local-speech.js';
import {ClientKeyboard} from './client-keyboard.js';
import {KEYBOARD_STATUS} from './keyboard-status.js';
import {openCredits} from './credits.js';
import {fitDialogContent} from '/shared/dialog-layout.js';
import {showMessageBox} from '/shared/message-box.js';
import {text,number,list,record} from '/shared/session/data.js';

const windowAliases={ip_tool:'IPTool',address_book:'AddressBook',console:'Console',settings:'Preferences',proxies:'proxies',
 file_manager:'FileM',queue:'Queue',windows_manager:'WinM',window_manager:'WinM',screen_capture:'Capture',progress_window:'TransferForm',
 plugin_manager:'Plugins',pcinfo:'PCInfo',onconnectcommands:'es',scanner:'Scanner',keylogger:'keylogger',logged_keys:'LoggedKeys',
 message_manager:'MsgManager',spies:'Spies',icq_takeover:'icqtakeover',find_files:'FindFiles',found_files:'FoundFiles',
 packet_sniffer:'PacketSniffer',sniffer_log:'Sniffer',recorded_passwords:'Recorded',regedit:'regedit',network:'network',
 processes:'Processes',webcam:'Webcam',tictactoe:'TTT',commands:'CommandsCFG',script_tester:'ScriptTester'};
// Original pages.cfg parameters; the callbacks operate only on the fake desktop.
const powerCommands=new Map([['RestartComputer 1','shutdown'],['RestartComputer 2','poweroff'],['RestartComputer 3','hibernate'],['RestartComputer 4','reboot'],['RestartComputer 5','logoff']]);

// Delayed plugin actions keep the values that were submitted. Results still go
// to the originating live controls; switching pages cannot change the request.
function pendingPageValues(values){
 return new Map([...values].map(([key,node])=>{
  let value=node.value;const selectedIndex=node.selectedIndex,checked=node.querySelector?.('input')?.checked;
  return [key,{get value(){return value;},set value(next){value=next;node.value=next;},selectedIndex,
   querySelector:selector=>selector==='input'?{checked}:null}];
 }));
}

export class Client {
 constructor({wm,data,servers,editor,sin,fileSystem,processes,ftp,effects,powerActions,desktopServices,registryModel}){
  Object.assign(this,{wm,data,servers,editor,sin,fileSystem,processes,ftp,effects,powerActions,desktopServices,registryModel});this.host=data.defaults.host;this.port=data.defaults.port;
  this.splash=new ClientSplash(wm.stage,data);this.connectionPicker=new ClientConnectionPicker(this);this.pcInfo=new ClientPCInfo(this);this.proxy=new ClientProxy(this);
  this.serverOptions=new ClientServerOptions(this);this.ipTool=new ClientIPTool(this);
  this.addressBook=new ClientAddressBook(this);this.web=new ClientWeb(this);this.scanners=new ClientScanners(this);this.console=new ClientConsole(this);this.plugins=new ClientPlugins(this);
  this.networkBrowser=new ClientNetworkBrowser(this);this.portRedirects=new Map();this.unsubscribeRedirects=servers.subscribe(()=>{for(const id of this.portRedirects.keys())if(!servers.model.records.get(id)?.running)this.portRedirects.delete(id);});this.history=new ConnectionHistory();this.tools=new ClientTools();this.speech=new LocalSpeech();this.logs=[];this.dialogSequence=0;this.windows=new ClientWindows(this);this.keyboard=new ClientKeyboard(this);
  this.pages=new ClientPageHost(this);this.sendKeys=new ClientSendKeys(this);this.matrix=new ClientMatrix(this);this.realisticMatrix=new ClientRealisticMatrix(this);this.tictactoe=new ClientTicTacToe(this);this.messages=new ClientMessages(this);this.fileSearch=new ClientFileSearch(this);
  this.sniffer=new ClientSniffer(this);this.microphone=new ClientMicrophone(this);this.screenCapture=new ClientScreenCapture(this);this.webcam=new ClientWebcam(this);
  this.resolution=new ClientResolution(this);this.passwords=new ClientPasswords(this);this.transfers=new ClientFileTransfers(this);this.registry=new ClientRegistry(this);installClientRestrictions(this);
 }
 launch({skipSplash=false}={}){
  if(this.wm.windows.has('client')){this.wm.restore('client');return this.wm.windows.get('client');}
  if(!skipSplash&&!this.wm.stage.inert)return this.splash.play(()=>this.launch({skipSplash:true}));
  this.compact=false;this.pageName=null;
  const w=this.wm.open({id:'client',title:'SubSeven',width:462,height:356,icon:this.data.icons['16'],className:'sub7-client',onClose:()=>{
   clearInterval(this.clock);this.unsubscribe?.();this.pcInfo.cancelHome();this.speech.stop();this.microphone.suspend();this.screenCapture.stop();this.webcam.stop();this.sendKeys.cancel();this.matrix.stop();this.realisticMatrix.stop();this.tictactoe.stop();this.sniffer.stop();this.messages?.spies?.stop();this.messages?.closeTakeover?.();this.passwords.cancelPrompt();this.ftp.network.close('sub7-client');this.connection=null;this.fileSearch?.cancel();this.scanners?.connectionChanged();this.transfers.connectionChanged();this.registry.connectionChanged();
   for(const other of [...this.wm.windows.values()])if(other.processId==='subseven-client')this.wm.close(other.id);
   this.web.stop();this.scanners.suspend();this.console.reset();this.logs=[];this.shortStatus.textContent='SubSeven 2.2';this.shortStatus.dataset.hint='';this.connectedAt=0;this.refreshStatus();
  }});this.main=w;
  const stopSpeech=()=>{this.speech.stop();this.pcInfo.cancelHome();};window.addEventListener('pagehide',stopSpeech);
  w.disposers??=[];w.disposers.push(()=>window.removeEventListener('pagehide',stopSpeech));
  const c=w.content;
  this.connectionBar=place(el('div',{class:'client-connection'}),3,21,380,41);
  this.hostInput=place(el('input',{class:'vcl-edit',value:this.host,'aria-label':'Destination',oninput:event=>{this.host=event.target.value;}}),66,10,119,22);
  this.portInput=place(el('input',{class:'vcl-edit',value:this.port,'aria-label':'Port',inputMode:'numeric',oninput:event=>{this.port=event.target.value;}}),217,10,48,22);
  this.connectButton=place(button('connect',()=>this.connect(),{class:'retro-button vcl-outlook'}),273,9,71,24);
  this.destinationLabel=place(el('label',{text:'destination:'}),8,16,55,14);
  this.connectionBar.append(this.destinationLabel,this.hostInput,
   place(el('label',{text:'port:'}),192,16,22,14),this.portInput,this.connectButton,
   place(button('...',()=>this.windows.open('ConHist'),{title:'Connection history',class:'retro-button vcl-outlook'}),353,9,15,24));
  this.compactConnect=place(button('',()=>this.connect(),{class:'client-tool client-compact-connect',title:'connect/disconnect','aria-label':'Connect'}),134,15,20,22);
  this.compactConnect.append(el('img',{src:this.data.lists['Main.ImageList1'][28].url,width:16,height:16,alt:'',draggable:false}));
  this.compactConnect.hidden=true;this.connectionBar.append(this.compactConnect);
  c.append(this.connectionBar);
  for(const input of [this.hostInput,this.portInput])input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();this.connect();}});
  this.logo=place(button('',()=>this.about(),{class:'client-logo','aria-label':'About SubSeven',title:'click to open the about window'}),384,21,75,66);
  this.logo.append(el('img',{src:this.data.bitmaps.BITMAP_1.url,alt:'',draggable:false}));c.append(this.logo);
  const toolbar=place(el('div',{class:'client-toolbar','aria-label':'Client toolbar'}),3,63,380,24);
  for(const panelName of ['Panel5','Panel7']){
   const panel=this.data.forms.Main.children.find(n=>n.name===panelName);
   const group=place(el('div',{class:'client-toolbar-group '+(panelName==='Panel5'?'client-toolbar-primary':'client-toolbar-secondary')}),panelName==='Panel5'?0:139,0,panel.p.Width,panel.p.Height);
   for(const n of panel.children.filter(n=>n.class==='TToolbarButton97')){
    const image=this.data.lists['Main.ImageList1'][n.p.ImageIndex];if(!image)continue;
    const hint=n.p.Hint.split('\r\n')[0],shrink=n.name==='ToolbarButton977';
    const b=place(button('',event=>this.toolbar(n.name,event.currentTarget),{class:'client-tool',title:n.p.Hint,'aria-label':hint}),shrink?227:n.p.Left,n.p.Top,shrink?14:n.p.Width,n.p.Height);
    b.append(el('img',{src:image.url,width:16,height:16,alt:'',draggable:false}));group.append(b);
    if(n.name==='ToolbarButton976'){this.expandButton=b;b.hidden=true;}
   }
   toolbar.append(group);
  }c.append(toolbar);
  this.tree=place(el('nav',{class:'client-tree xp-scrollable','aria-label':'SubSeven functions'}),3,88,155,250);
  let menuIndex=0;
  const build=(items,depth=0,parent='')=>el('ul',{},...items.flatMap(item=>{
   const index=menuIndex++;
   const children=item.children.length?build(item.children,depth+1,item.label):null;
   // Count archived nodes for old session indices, but omit hidden siblings so
   // tree connector lines end at the last visible item.
   const omitted=parent==='connection'&&item.label==='connect commands'||item.action.toLowerCase()==='open script_tester'||
    parent==='plugins'&&['list plugins','get commands'].includes(item.label);
   if(omitted)return [];
   if(children)children.hidden=true;
   const b=el('button',{class:(children?'client-tree-group':'client-tree-item')+(depth===0?' client-tree-root':''),text:item.label,'data-menu-index':index,
    'aria-expanded':children?'false':null,onclick:()=>{
     this.tree.querySelectorAll('.selected').forEach(n=>n.classList.remove('selected'));b.classList.add('selected');
     if(item.action)this.action(item.action,item.label);
     else if(children){children.hidden=!children.hidden;b.setAttribute('aria-expanded',String(!children.hidden));}
    }});
   return [el('li',{},b,children)];
  }));
  this.tree.append(build(this.data.menu));this.tree.querySelector('button')?.classList.add('selected');c.append(this.tree);
  this.page=place(el('div',{class:'client-page','aria-label':'Client page'}),159,88,300,250);
  this.page.append(el('img',{class:'client-home',src:this.data.bitmaps.BITMAP_2.url,alt:'SubSeven',draggable:false}));c.append(this.page);
  this.status=el('span',{text:'ready.'});this.version=el('span',{text:'v.x.x'});this.elapsed=el('span',{text:'0:00:00'});this.shortStatus=el('span',{text:this.logs.at(-1)||'SubSeven 2.2'});
  c.append(place(el('footer',{class:'client-status'},this.status,this.version,this.elapsed,this.shortStatus,el('span',{text:'overall: n/a'})),3,340,456,13));
  const hintTargets={ConectButton:this.connectButton,ConBtn:this.compactConnect,PingButton:this.connectionBar.querySelector('button[data-hint="Connection history"]'),
   StatusLabel:this.status,TimeLabel:this.elapsed,Label4:this.version,ShortStatus:this.shortStatus,Overall:c.querySelector('.client-status>span:last-child'),Image2:this.logo};
  const hints=node=>{if(node.p.Hint&&hintTargets[node.name])setHint(hintTargets[node.name],node.p.Hint);node.children.forEach(hints);};hints(this.data.forms.Main);
  this.unsubscribe=this.servers.subscribe(()=>{
   if(this.connection&&(!this.connection.running||this.connection.firewall!=='allowed'||!this.servers.model.records.has(this.connection.id)))this.disconnect();
  });
  this.clock=setInterval(()=>this.refreshStatus(),1000);this.refreshStatus();
  if(this.savedClient){
   const saved=this.savedClient;this.savedClient=null;
   if(saved.compact===true)this.toggleCompact();
   if(typeof saved.pageName==='string'&&Object.hasOwn(this.data.pages,saved.pageName))this.action(saved.pageName,saved.pageName);
   const buttons=[...this.tree.querySelectorAll('button')],byIndex=new Map(buttons.map(b=>[Number(b.dataset.menuIndex),b]));
   for(const index of list(saved.expanded,256)){const b=byIndex.get(index);if(b?.classList.contains('client-tree-group')){b.nextElementSibling.hidden=false;b.setAttribute('aria-expanded','true');}}
   if(byIndex.has(saved.selected)){buttons.forEach(b=>b.classList.remove('selected'));byIndex.get(saved.selected).classList.add('selected');}
   const server=this.servers.model.records.get(saved.connection);if(server?.running&&server.firewall==='allowed'){this.connection=server;this.connectedAt=Date.now()-number(saved.connectedElapsed,0,365*86400000);this.refreshStatus();}
  }
  this.passwords.render();
  this.transfers.connectionChanged();this.registry.connectionChanged();return w;
 }
 toolbar(name){
  const forms={ToolbarButton9716:'IPTool',ToolbarButton9715:'AddressBook',ToolbarButton9710:'FileM',ToolbarButton9711:'WinM',ToolbarButton9713:'Capture',ToolbarButton979:'Console',ToolbarButton978:'TransferForm',ToolbarButton971:'CommandsCFG',ToolbarButton972:'Preferences',ToolbarButton9712:'Plugins'};
  if(forms[name])return this.windows.open(forms[name]);
  if(name==='ToolbarButton975')return this.sin.launch();
  if(name==='ToolbarButton974')return this.editor.launch();
  if(name==='ToolbarButton9717')return this.desktopServices.documents.openDownloads();
  if(name==='ToolbarButton977'||name==='ToolbarButton976')return this.toggleCompact();
  // Keep archived icons visible; their unimplemented actions remain inert.
 }
 toggleCompact(){
  this.compact=!this.compact;this.main.node.classList.toggle('compact',this.compact);
  this.destinationLabel.textContent=this.compact?'ip/uin/host:':'destination:';
  this.expandButton.hidden=!this.compact;this.compactConnect.hidden=!this.compact;
  this.wm.setBounds(this.main,{x:this.main.x,y:this.main.y,width:this.compact?162:462,height:356});
  this.main.chrome.ondblclick=()=>{if(this.compact)this.toggleCompact();};
 }
 action(action,label){
  if(this.web?.run(action))return;
  if(this.console?.routeAction?.(action))return;
  if(/^(?:open\s+pcinfo(?:;pcinfo)?|pcinfo|getpcinfo)$/i.test(action.trim()))return this.pcInfo.request('basic');
  if(/^getmorepcinfo$/i.test(action.trim()))return this.pcInfo.request('more');
  if(/^gethomeinfo$/i.test(action.trim()))return this.pcInfo.home();
  const pageName=Object.keys(this.data.pages).find(name=>name.toLowerCase()===action.toLowerCase());
  if(pageName){
   this.pages.show(pageName,label);return;
  }
  const open=/^open\s+([^;]+)/i.exec(action);
  if(open){const form=windowAliases[open[1].trim().toLowerCase()];if(form)return this.windows.open(form);}
  if(action.toLowerCase()==='netstat')return this.windows.open('NetStat');
  this.pageAction(action,label);
 }
 pageAction(command,label,values=new Map()){
  this.console?.macro?.(command);
  if(command==='ClearSendKeys'){this.sendKeys.clear(values);return;}
  if(command==='HelpSendKeys'){this.sendKeys.help();return;}
  if(!['rwplaywav','rwcalcwavsize'].includes(command.trim())&&!this.authorize(command,{preflight:true}))return;
  if(command.trim()==='DisableKeys'){this.keyboard.disableAll(false);return;}
  const microphoneCommand=this.microphone?.handles(command.trim());
  if(microphoneCommand&&command.trim()!=='rwstartrecord'){this.microphone.action(command.trim(),values);return;}
  if(!this.connection){this.connect();return;}
  // Controller actions below validate their own arguments and retain their
  // original cancellation / browser-permission paths. Plain CFG actions share
  // one plugin gate before any wire request or simulated desktop mutation.
  if(!microphoneCommand&&!['StartScanner','StopScan','SendTypedKeys','rmstart','rmmessage','rmclose','rmstop','GetResolutions','DoChangeResolution'].includes(command.trim())&&!/^getmorepcinfo$/i.test(command.trim())&&!this.passwords?.handles(command.trim())&&this.plugins?.canRun(command)===false){
   const submitted=pendingPageValues(values),matrixIntent=this.matrix?.intent;
   if(this.plugins.require(command,()=>{if(command.trim()!=='DoStartMatrix'||this.matrix?.intent===matrixIntent)this.pageAction(command,label,submitted);},{preflight:true})===false)return;
  }
  if(this.serverOptions?.handles(command))return this.serverOptions.action(command);
  if(command.trim()==='DoWebDownload')return this.web.download();
  if(command.trim()==='GetDownloadStatus')return this.web.status();
  if(this.scanners?.action?.(command.trim(),values))return;
  if(this.passwords?.handles(command.trim())){this.passwords.action(command.trim());return;}
  if(/^(?:pcinfo|getpcinfo)$/i.test(command.trim()))return this.pcInfo.request('basic');
  if(/^getmorepcinfo$/i.test(command.trim()))return this.pcInfo.request('more');
  if(/^gethomeinfo$/i.test(command.trim()))return this.pcInfo.home();
  if(this.wirePageCommand(command,values)===false)return;
  if(microphoneCommand){this.microphone.action(command.trim(),values);return;}
  if(this.systemAction(command.trim(),values))return;
  const powerAction=powerCommands.get(command.trim());
  if(powerAction&&typeof this.powerActions?.[powerAction]==='function'){
   this.log('sending command "'+command.trim()+'"',false);this.powerActions[powerAction]();return;
  }
  if(command.startsWith('DisableKeys ')){this.keyboard.disableAll(true);return;}
  switch(command.trim()){
   case 'GetResolutions':this.resolution.receive();return;
   case 'DoChangeResolution':this.resolution.apply();return;
   case 'rmstart':this.realisticMatrix.start();return;
   case 'rmclose':case 'rmstop':if(this.authorize('rmclose'))this.realisticMatrix.stop();return;
   case 'rmmessage':this.realisticMatrix.send(values);return;
   case 'DoOpenBrowser':
    this.desktopServices?.browser.open(values.get('URL')?.value||'');this.log('browser opened.');return;
   case 'DoFlip':{
    const selected=name=>values.get(name)?.querySelector('input')?.checked===true;
    const axis=selected('flip_3')?'both':selected('flip_2')?'vertical':'horizontal';
    if(this.wireCommand('FlipScreen '+(axis!=='vertical'?1:0)+' '+(axis!=='horizontal'?1:0))===false)return;
    this.desktopServices?.display.flip(axis);this.log('screen flipped.');return;
   }
   case 'DoChangeColors':this.effects.colors.apply({menu:values.get('WC_COLOR1').value,face:values.get('WC_COLOR2').value,window:values.get('WC_COLOR3').value});this.log('windows colors changed.');return;
   case 'RestoreWindowsColors':this.effects.colors.clear();this.log('windows colors restored.');return;
   case 'ReverseMouseButtons':this.effects.mouse.reverse(true);this.log('mouse buttons reversed.');return;
   case 'RestoreMouseButtons':this.effects.mouse.reverse(false);this.log('mouse buttons restored.');return;
   case 'SetMouseTrail $GetData(mbspin)':case 'SetMouseTrail 0':this.effects.mouse.setTrail(command.trim()==='SetMouseTrail 0'?0:values.get('mbspin').value);this.log('mouse trails set.');return;
   case 'HideMouse':case 'ShowMouse':case 'StartMouseControl':case 'StopMouseControl':
    this.help('Mouse','This action is not simulated. Hiding or taking control of your real pointer would make the local desktop difficult to use. Your mouse stays under your control; button swapping and mouse trails work inside this simulation.');return;
   case 'AppRedirectEnable':
    try{this.desktopServices.telnet.enable(this.connection.id,{port:values.get('AppRedirectPort')?.value||23});this.log('app redirect enabled.');}
    catch(error){this.log('app redirect error: '+error.message);if(error.code==='PORT_IN_USE')showMessageBox(this.wm,{id:'client-port-error',title:'Windows',message:error.message,kind:'error',parent:'client'});else this.help('sub7',error.message);}return;
   case 'AppRedirectDisable':this.desktopServices.telnet.disable(this.connection.id);this.log('app redirect disabled.');return;
   case 'DoRunTelnet':this.desktopServices.launchTelnet(this.host,Number(values.get('AppRedirectPort')?.value||23));return;
   case 'START_PR':this.portRedirects.set(this.connection.id,true);this.log('port redirect enabled.');return;
   case 'RemovePortRedirect':this.portRedirects.delete(this.connection.id);this.log('port redirect disabled.');return;
   case 'GetPortRedirect':this.log('port redirect '+(this.portRedirects.get(this.connection.id)?'enabled.':'disabled.'));return;
   case 'FTP_ON':
    try{this.ftp.enable(this.connection.id,{port:values.get('ftp_port').value,maxClients:values.get('ftp_users').value,folder:values.get('ftp_folder').value,password:values.get('ftp_password').value});this.log('FTP Server enabled');}
    catch(error){this.wireReply('FTP Server error: '+error.message);if(error.code==='PORT_IN_USE')showMessageBox(this.wm,{id:'client-port-error',title:'Windows',message:error.message,kind:'error',parent:'client'});else this.help('FTP server',error.message);}return;
   case 'DisableFTPServer':this.ftp.disable(this.connection.id);this.log('FTP Server disabled');return;
   case 'DoStartMatrix':this.matrix.start(values);return;
   case 'SendTypedKeys':this.sendKeys.start(values);return;
   case 'DoPrint':
    this.log(KEYBOARD_STATUS.printError);this.help('SubSeven','No printer is installed on this computer. :(');return;
   case 'GetClipboardText':{
    const result=this.tools.getClipboard();
    if(result.text)this.wireReply('clipboard text: '+result.text);
    if(result.text){values.get('CLIPBRD').value=result.text;this.tools.draft('CLIPBRD',result.text);}
    this.log(result.status,!result.text);return;
   }
   case 'DoSetClipboard':this.log(this.tools.setClipboard(values.get('CLIPBRD').value));return;
   // pages.cfg says ClearClipboardText; the original plugin handles ClearClipboard.
   case 'ClearClipboardText':case 'ClearClipboard':this.log(this.tools.clearClipboard());return;
   case 'Text2Speech':
    this.log(CLIENT_STATUS.speechFound);
    this.help('SubSeven','Text2speech engine FOUND.\n\nYes, this simulated machine has a voice. The dial-up modem can take a break: type a line, click “say it!”, and let the computer do the talking.\n\nPlayback uses an installed voice on your own computer.');return;
   case 'DoT2S':
    this.speech.say(values.get('t2s_memo').value,{
     onEnd:()=>this.log(CLIENT_STATUS.speechDone),
     onError:reason=>{
      this.log(CLIENT_STATUS.speechError);
      this.help('SubSeven',reason==='empty'?'Give this computer something to say. Enter some text, then click “say it!”.':'The simulated speech engine is installed, but your browser could not play this text with a local voice. Check that a system voice is available, then click “say it!” again.');
     }
    });return;
  }
  this.log('not available in this client preview: '+label);
  this.help(label,'This first client version includes the original interface and the simulated connection workflow. This feature is not simulated yet.');
 }
 systemAction(command,values){
  const services=this.desktopServices;if(!services)return false;
  const {audio,clock,display}=services;
  const pad=value=>String(value).padStart(2,'0');
  switch(command){
   case 'GetVolumeSettings':{
    const state=audio.snapshot(),levels=['wave','synth','cd'].map((key,index)=>{values.get('vol_Spin'+(index+1)).value=String(state[key]);return state[key];});
    this.wireReply(`Volumes: 1:${levels[0]},2:${levels[1]},3:${levels[2]}.`);this.log('volume settings received',false);return true;
   }
   case 'DoSetVolumeSettings':{
    const levels=['wave','synth','cd'].map((key,index)=>[key,Number(values.get('vol_Spin'+(index+1))?.value)]);
    if(levels.some(([,value])=>!Number.isInteger(value)||value<0||value>255))this.help('Volume settings','Choose a whole number from 0 to 255 for each volume.');
    else{audio.set(Object.fromEntries(levels));this.log('volume settings changed.');}return true;
   }
   case 'GetTimeAndDate':{
    const date=clock.now(),year=date.getFullYear(),month=pad(date.getMonth()+1),day=pad(date.getDate()),hour=pad(date.getHours()),minute=pad(date.getMinutes());
    values.get('td_eb1').value=hour+':'+minute;values.get('td_eb2').value=year+':'+month+':'+day;
    this.wireReply(`Time/Date: Y=${year} M=${month} D=${day},T:H=${hour} N=${minute}.`);this.log('server time and date received',false);return true;
   }
   case 'DoSetTime':case 'DoSetDate':
    try{if(command==='DoSetTime')clock.setTime(values.get('td_eb1').value);else clock.setDate(values.get('td_eb2').value);this.log(command==='DoSetTime'?'server time changed.':'server date changed.');}
    catch(error){this.help('Time and date',error.message);}return true;
  }
  const match=/^(SetDesktop|SetStartButton|SetClock|SetTaskBar|SetMonitor|SetSpeaker|SetCDROM|SetCtrlAltDel|SetNumLock|SetCapsLock|SetScrollLock) ([01])$/.exec(command);
  if(!match)return false;
  const [,operation,value]=match,on=value==='1';
  const visibleParts={SetDesktop:['icons','desktop icons'],SetStartButton:['start','Start button'],SetClock:['clock','clock'],SetTaskBar:['taskbar','taskbar']};
  if(visibleParts[operation]){const [part,label]=visibleParts[operation];display.setVisible(part,!on);this.log(label+(on?' hidden.':' shown.'));return true;}
  if(operation==='SetMonitor'){display.setMonitor(on);this.log('monitor turned '+(on?'on.':'off.'));return true;}
  if(operation==='SetSpeaker'){audio.set({muted:!on});this.log(on?'speaker started.':'speaker stopped.');return true;}
  if(operation==='SetCDROM'){services.setCDTrayOpen(on);this.log(on?'CD-ROM tray opened.':'CD-ROM tray closed.');return true;}
  if(operation==='SetCtrlAltDel'){display.setTaskManagerEnabled(!on);this.log(on?'CtrlAltDel disabled.':'CtrlAltDel enabled.');return true;}
  // Lock-key LEDs have no effect on the host keyboard or on simulated typing.
  return true;
 }
 authorize(command,{silent=false,preflight=false}={}){
  if(!this.connection||this.connection.settings?.fields?.FlatCheckBox13!==true||commandAuthorized(this.connection.settings,command,{preflight}))return true;
  if(!silent&&!this.wm.stage.inert){
   if(this.wm.windows.has('client-restriction-denied')){this.wm.restore('client-restriction-denied');return false;}
   const owner=this.wm.windows.get(this.wm.active)?.processId==='subseven-client'?this.wm.active:'client';
   this.help('Feature not authorized','This feature is not authorized by this server.\n\nCommand: '+restrictionCommand(command),undefined,undefined,undefined,'client-restriction-denied',owner);
  }
  return false;
 }
 wireCommand(command,{silent=false}={}){
  if(!this.connection)return;
  if(!this.authorize(command,{silent}))return false;
  if(this.plugins?.canRun(command)===false)return false;
  this.console?.sent?.(command);this.wireData(command);return true;
 }
 wireData(data){
  if(!this.connection)return;
  this.ftp.network.open('sub7-client','SubSeven',this.connection.port,this.host);
  this.ftp.network.send('sub7-client',0,String(data)+'\r\n');
 }
 wireReply(data){
  if(!this.connection)return;
  this.console?.received?.(String(data));
  this.ftp.network.open('sub7-client','SubSeven',this.connection.port,this.host);
  this.ftp.network.send('sub7-client',1,String(data)+'\r\n');
 }
 wirePageCommand(command,values){
  const get=name=>values.get(name)?.value||'',color=name=>{const hex=get(name).replace('#','');return parseInt(hex.slice(4,6)+hex.slice(2,4)+hex.slice(0,2),16)||0;};
  // Expand the original commands.cfg macros as data; never execute the scripts.
  const expanded={
   AppRedirectEnable:()=>`StartAppRedirect ${get('AppRedirectPort')}`,
   AppRedirectDisable:()=> 'StopAppRedirect',
   START_PR:()=>`SetPortRedirect ${get('pr_in')} ${get('pr_host')} ${get('pr_out')}`,
   FTP_ON:()=>`EnableFTPServer ${get('ftp_port')} ${get('ftp_users')} ${get('ftp_folder')}?${get('ftp_password')}`,
   DoOpenBrowser:()=>`OpenBrowser ${get('URL')}`,
   DoSetClipboard:()=>`SetClipboardText ${get('CLIPBRD')}`,ClearClipboardText:()=> 'ClearClipboard',
   DoT2S:()=>`Text2Speech ${get('t2s_memo')}`,
   DoPrint:()=>`PrintText ${[1,2,3,4].map(n=>Number(!!values.get('print_check'+n)?.querySelector('input')?.checked)).join('')}${get('print_font')} ${get('print_memo')}`,
   DoStartMatrix:()=>`StartMatrix 1 ${color('MX_COL2')} ${color('MX_COL1')} ${get('MX_MEMO')}`,
   DoChangeColors:()=>`ChangeWindowsColors ${color('WC_COLOR1')} ${color('WC_COLOR2')} ${color('WC_COLOR3')}`,
   'SetMouseTrail $GetData(mbspin)':()=>`SetMouseTrail ${get('mbspin')}`,
   DoSetVolumeSettings:()=>`SetVolumeSettings ${[1,2,3].map(n=>get('vol_Spin'+n)).join(' ')}`,
   DoSetTime:()=>`SetTime ${get('td_eb1')}`,DoSetDate:()=>`SetDate ${get('td_eb2')}`,
  }[command.trim()];
  if(expanded)return this.wireCommand(expanded());
  else if(powerCommands.has(command.trim())||/^(GetPortRedirect|RemovePortRedirect|GetClipboardText|ClearClipboard|Text2Speech|DisableFTPServer|RestoreWindowsColors|ReverseMouseButtons|RestoreMouseButtons|SetMouseTrail 0|GetVolumeSettings|GetTimeAndDate|Set(?:Desktop|StartButton|Clock|TaskBar|Monitor|Speaker|CDROM|CtrlAltDel|NumLock|CapsLock|ScrollLock) [01])$/.test(command.trim()))return this.wireCommand(command.trim());
 }
 log(text,capture=true){if(capture&&!/^(sending |not available|> )/i.test(text))this.wireReply(text);this.logs.push(text);if(this.logs.length>256)this.logs.shift();this.console?.status?.(text);if(this.shortStatus){this.shortStatus.textContent=text;this.shortStatus.dataset.hint='';}this.windows.refreshConsole();}
 refreshStatus(){
  this.connectButton.textContent=this.connection?'disconnect':'connect';this.status.textContent=this.connection?'connected.':'ready.';
  this.compactConnect.setAttribute('aria-label',this.connection?'Disconnect':'Connect');
  this.version.textContent=this.connection?'v.2.2':'v.x.x';
  const seconds=this.connection?Math.floor((Date.now()-this.connectedAt)/1000):0;
  this.elapsed.textContent=Math.floor(seconds/3600)+':'+String(Math.floor(seconds/60)%60).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 }
 disconnect(){this.pcInfo.cancelHome();this.web?.stop();this.speech.stop();this.microphone.suspend();this.screenCapture.stop();this.webcam.stop();this.sendKeys.cancel();this.realisticMatrix.stop();this.messages?.spies?.stop();this.messages?.closeTakeover?.();this.passwords.cancelPrompt();this.ftp.network.close('sub7-client');this.connection=null;this.fileSearch?.cancel();this.scanners?.connectionChanged();this.transfers.connectionChanged();this.registry.connectionChanged();this.log('disconnected.');this.refreshStatus();this.windows.refreshInfo();}
 connectToServer(record,host='127.0.0.1'){
  const launched=this.launch();
  if(launched?.then)return launched.then(completed=>{if(completed&&this.wm.windows.has('client'))this.connectToServer(record,host);});
  if(this.connection?.id===record.id)return;
  if(this.connection)this.disconnect();
  this.hostInput.value=host;this.portInput.value=String(record.port);
  this.connect(undefined,{serverId:record.id});
 }
 connect(password,{serverId}={}){
  if(this.connection){this.disconnect();return;}
  this.host=this.hostInput.value;this.port=this.portInput.value;
  this.history.remember(this.host,this.port);this.windows.refreshHistory();
  const result=this.servers.connect({host:this.host,port:this.port,password,serverId});
  if(result.status==='missing')return this.help('Simulated connection','To simulate a connection, open Edit Server, choose a port and an optional password, then use save as… to generate a server on the desktop. Double-click that file and choose Unblock in Windows Security Alert before clicking connect.',()=>this.editor.launch(),'Edit Server',this.editor.data.icons['16']);
  if(result.status==='stopped'||result.status==='endpoint')return this.connectionPicker.open();
  if(result.status==='firewall'){
   const path=this.servers.model.runtimePathFor?.(result.record)||result.record.installedPath||result.record.path,name=path?.split('\\').at(-1)||result.record.name;
   return this.help('Windows Firewall','Windows Firewall is blocking '+name+'. Choose Unblock in its Windows Security Alert, or open '+(path||name)+' to show the alert again. Then try connecting again.');
  }
  if(result.status==='password-required')return this.passwordDialog(result.record.id);
  if(result.status==='password-incorrect')return this.incorrectPasswordDialog(result.record.id);
  this.connection=result.record;this.connectedAt=Date.now();this.ftp.network.open('sub7-client','SubSeven',this.connection.port,this.host);this.wireReply('SubSeven 2.2');this.log('connected.',false);this.refreshStatus();this.windows.refreshInfo(true);this.transfers.connectionChanged();this.registry.connectionChanged();
 }
 incorrectPasswordDialog(serverId,restoreId){
  const w=this.help('Incorrect password','The password does not match. Please try again.',()=>this.passwordDialog(serverId),'Try again',undefined,restoreId);
  if(w?.sessionRecipe)w.sessionRecipe.serverId=serverId;
  w?.helpActions?.append(el('button',{class:'client-password-recovery',type:'button',text:'Forgot password?',onclick:()=>{
   this.wm.close(w.id);this.passwordDialog(serverId,{recover:true});
  }}));
  return w;
 }
 passwordDialog(serverId,{recover=false}={}){
  const w=this.wm.open({id:'client-password',title:' ',width:241,height:102,parent:'client',minimize:false,className:'client-password'});
  w.sessionRecipe={type:'server-password',serverId,recover};
  // Recovery only reads the selected fictional server in this desktop session.
  const value=recover?this.servers.model.records.get(serverId)?.password||'':'';
  const input=place(el('input',{class:'vcl-edit',type:'password','aria-label':'Server password','data-session-exclude':'true',value}),8,44,225,20);
  const accept=()=>{const value=input.value;this.wm.close(w.id);if(this.connection)return;this.connect(value,{serverId});};
  w.content.append(place(el('label',{text:'enter password:'}),8,27,225,14),input,
   place(button('ok',accept),104,72,60,23),place(button('cancel',()=>this.wm.close(w.id)),172,72,60,23));
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();accept();}});input.focus();return w;
 }
 help(title,text,action,actionLabel,actionIcon,restoreId,owner){
  const parent=this.wm.windows.has(owner)?owner:this.wm.windows.has('client')?'client':null;
  const w=this.wm.open({id:restoreId||'client-help-'+ ++this.dialogSequence,title,width:360,height:140,parent,minimize:false,className:'client-help',sound:'info'});
  w.sessionRecipe={type:'client-help',title,message:text,action:actionLabel,parent};
  const actions=el('div',{class:'client-help-actions'});w.helpActions=actions;
  if(action){
   const launch=button('',()=>{this.wm.close(w.id);action();},{class:'retro-button vcl-outlook'});
   if(actionIcon)launch.append(el('img',{src:actionIcon,width:16,height:16,alt:'',draggable:false}));
   launch.append(el('span',{text:actionLabel}));actions.append(launch);
  }
  actions.append(button('OK',()=>this.wm.close(w.id),{class:'retro-button vcl-outlook'}));
  const layout=el('div',{class:'client-help-layout'},el('div',{class:'client-help-text',text}),actions);
  w.content.append(layout);fitDialogContent(this.wm,w,layout);return w;
 }
 about(){
  return openCredits(this.wm,this.data.forms.Credits);
 }
 snapshot(){
  const buttons=[...(this.tree?.querySelectorAll('button')||[])];
  return {host:this.host,port:this.port,pcInfo:this.pcInfo.snapshot(),ipTool:this.ipTool.snapshot(),scanners:this.scanners.snapshot(),console:this.console.snapshot(),addressBook:this.addressBook.snapshot(),compact:this.compact,pageName:this.pageName,pages:this.pages.snapshot(),passwords:this.passwords.snapshot(),resolution:this.resolution.snapshot(),sendKeys:this.sendKeys.snapshot(),matrix:this.matrix.model.snapshot(),realisticMatrix:this.realisticMatrix.snapshot(),tictactoe:this.tictactoe.model.snapshot(),messages:this.messages.snapshot(),fileSearch:this.fileSearch.snapshot(),sniffer:this.sniffer.snapshot(),screenCapture:this.screenCapture.snapshot(),history:this.history.entries,tools:this.tools.snapshot(),keyboard:this.keyboard.model.snapshot(),logs:this.logs.slice(-256),dialogSequence:this.dialogSequence,
   connection:this.connection?.id,connectedElapsed:this.connection?Date.now()-this.connectedAt:0,expanded:buttons.flatMap(b=>b.getAttribute('aria-expanded')==='true'?[Number(b.dataset.menuIndex)]:[]),selected:Number(buttons.find(b=>b.classList.contains('selected'))?.dataset.menuIndex??-1),transfers:this.transfers.snapshot(),registry:this.registry.snapshot(),portRedirects:[...this.portRedirects.keys()]};
 }
 restoreState(saved){
  this.portRedirects=new Map(list(saved.portRedirects,128).filter(id=>typeof id==='string'&&this.servers.model.records.get(id)?.running).map(id=>[id,true]));
  this.host=text(saved.host,256,this.data.defaults.host);this.port=text(saved.port,5,this.data.defaults.port);this.history.entries=[];
  this.pcInfo.restore(saved.pcInfo);
  this.ipTool.restore(saved.ipTool);this.scanners.restore(saved.scanners);this.console.restore(saved.console);
  this.addressBook.restore(saved.addressBook);
  this.tools.restore(saved.tools);this.sniffer.restore(saved.sniffer);this.screenCapture.restore(saved.screenCapture);
  this.fileSearch.restore(saved.fileSearch);this.registry.restore(saved.registry);
  this.keyboard.model.restore(saved.keyboard);
  this.keyboard.syncLock();this.matrix.model.restore(saved.matrix);this.tictactoe.model.restore(saved.tictactoe);this.messages.restore(saved.messages);
  this.realisticMatrix.restore(saved.realisticMatrix);
  this.resolution.restore(saved.resolution);
  this.passwords.restore(saved.passwords);
  this.pages.restore(saved.pages);this.sendKeys.restore(saved.sendKeys);
  for(const e of list(saved.history))this.history.remember(text(e?.host,256),text(e?.port,5));
  this.logs=list(saved.logs).filter(v=>typeof v==='string').map(v=>v.slice(0,8192));this.dialogSequence=Math.floor(number(saved.dialogSequence,0,100000));
  this.transfers.restore(saved.transfers,saved.queue);this.savedClient=saved;
 }
}
