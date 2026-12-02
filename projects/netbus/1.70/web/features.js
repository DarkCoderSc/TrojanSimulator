import {el} from '/shared/dom.js';
import {showMessageBox} from '/shared/message-box.js';
import {showInputDialog} from '/shared/input-dialog.js';
import {openDesktopMenu} from '/shared/desktop-menu.js';
import {KeyboardModel} from '/shared/keyboard-model.js';
import {installDesktopKeyboard} from '/shared/desktop-keyboard.js';
import {WaveFixturePlayer} from '/shared/wave-fixture.js';
import {NetBusInputController} from './input-controller.js';
import {NetBusScreenDump} from './screen-dump.js';
import {NetBusWaveRecording} from './wave-recording.js';
import {NetBusFileManager} from './file-manager.js';
import {NetBusPortScan} from './port-scan.js';
import {NetBusCommandTiming} from './command-timing.js';
import {DOCUMENTS_PATH,normalizePath} from '/shared/filesystem/model.js';
import {createSystemSound} from '/shared/system-sound.js';
import {MAX_SAVED_WINDOWS} from '/shared/session/windows.js';

const PICTURES_PATH=DOCUMENTS_PATH+'\\My Pictures';
const DEFAULT_IMAGE_PATH=PICTURES_PATH+'\\Frank - notebook sketch.gif';
const ANSWER_ID='netbus-message-answer';
const APPLICATION_CAPTION='/shared/windows-xp/hires/application-window.png';
const remoteId=/^netbus-(?:remote-message|answer)(?:-([2-9]\d*|1\d+))?$/;

const defaults=()=>({
 port:{PortEdit:'120',HostEdit:'localhost',PortEdit2:'80'},app:{AppEdit:'c:\\Winnt\\System32\\Cmd.exe',PortEdit:'100'},
 message:{MessageEdit:'Surprise!',AnswerBox:false,Type:'info',Buttons:'OK'},listen:{NumEdit:'1'},
 scan:{StartEdit:'127.0.0.1',EndEdit:'127.0.0.1',PortEdit:'12345',SocketEdit:'255',IPMemo:''},
 sound:{LengthEdit:'10'},answer:{Message:'',Memo1:''},image:{path:'',active:false},input:{application:'c:\\windows\\calc.exe',image:DEFAULT_IMAGE_PATH,imageSave:'',text:'',url:'http://www.casino.com',sound:'',keys:'',ip:'',save:DOCUMENTS_PATH+'\\NetBus keys.txt',upload:'',download:''}
});
const flagNames=['port','app','click','keys','allKeys','eject','swap'];
const clean=(value,max=4096)=>typeof value==='string'?value.slice(0,max):'';
const safePath=(value,fallback='C:\\')=>{try{return typeof value==='string'&&value.length<=4096?normalizePath(value):fallback;}catch{return fallback;}};
const portNumber=value=>/^\d{1,5}$/.test(String(value))&&+value>0&&+value<65536?+value:null;
export function restoreFeatureState(value){
 const forms=defaults(),input=value&&typeof value==='object'?value:{};
 for(const [form,fields]of Object.entries(forms))for(const [key,fallback]of Object.entries(fields)){
  const saved=input.forms?.[form]?.[key];fields[key]=typeof fallback==='boolean'?saved===true:typeof saved==='string'?saved.slice(0,key==='IPMemo'?16384:4096):fallback;
 }
 if(forms.input.url==='http://')forms.input.url='http://www.casino.com';
 if(!['info','question','warning','error'].includes(forms.message.Type))forms.message.Type='info';
 if(!['OK','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'].includes(forms.message.Buttons))forms.message.Buttons='OK';
 // Older image-window snapshots predate the explicit server-effect flag.
 if(input.forms?.image?.active===undefined&&forms.image.path)forms.image.active=true;
 return {forms,flags:Object.fromEntries(flagNames.map(name=>[name,input.flags?.[name]===true])),
  keyboard:input.keyboard&&typeof input.keyboard==='object'?input.keyboard:null,
  filePath:safePath(input.filePath),
  adminIPs:Array.isArray(input.adminIPs)?input.adminIPs.slice(0,128).filter(ip=>typeof ip==='string').map(ip=>clean(ip,255)):null,
  activeRows:(Array.isArray(input.activeRows)?input.activeRows:[]).slice(0,256).filter(row=>typeof row?.id==='string'&&typeof row?.title==='string').map(row=>({id:clean(row.id,200),title:clean(row.title,200)})),
  fileRows:(Array.isArray(input.fileRows)?input.fileRows:[]).slice(0,1024).filter(row=>safePath(row?.path,'')&&['file','directory'].includes(row?.kind)).map(row=>({path:safePath(row.path),name:clean(row.name,255),kind:row.kind})),
  appliedClick:input.appliedClick===true,appliedEject:input.appliedEject===true,listenText:clean(input.listenText,32768),
  messageSequence:Number.isSafeInteger(input.messageSequence)?Math.max(0,Math.min(1e9,input.messageSequence)):0,
  receivedAnswers:(Array.isArray(input.receivedAnswers)?input.receivedAnswers:[]).slice(0,MAX_SAVED_WINDOWS).filter(item=>typeof item?.answer==='string'&&item.respond===true&&Number.isSafeInteger(item.generation)).map(item=>({answer:clean(item.answer),respond:true,generation:item.generation}))};
}
const place=(node,x,y,width,height)=>{Object.assign(node.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'});return node;};
const routes={AdminButton:'admin',PortRedirBtn:'port',AppRedirBtn:'app',MessageButton:'message',ExitButton:'shutdown',ActiveButton:'active',KeyButton:'keyboard',ListenButton:'listen',SoundButton:'sound',FileMgrButton:'files',ScanButton:'scan'};
const inputActions={StartAppButton:'application',TextButton:'text',URLButton:'url',PlayButton:'sound'};

export function imageFrameBounds(imageWidth,imageHeight,stageWidth,stageHeight){
 const availableWidth=Math.max(1,stageWidth-20),availableHeight=Math.max(1,stageHeight-20);
 const ratio=Math.min(1,Math.max(1,availableWidth-4)/imageWidth,Math.max(1,availableHeight-4)/imageHeight);
 const width=Math.min(availableWidth,Math.round(imageWidth*ratio)+4),height=Math.min(availableHeight,Math.round(imageHeight*ratio)+4);
 return {width,height,x:Math.max(0,Math.round((stageWidth-width)/2)),y:Math.max(0,Math.round((stageHeight-height)/2))};
}

export class NetBusFeatures{
 constructor({wm,runtime,services,frameSize,keepClientSize,clientId='netbus-client',clientIcon='/projects/netbus/1.70/assets/cf/netbus.png'}){
  Object.assign(this,{wm,runtime,services,frameSize,keepClientSize,clientId,clientIcon});this.state=restoreFeatureState();this.keyboardModel=new KeyboardModel();this.disposers=[];this.remoteTarget=null;this.answerQueue=[];this.pendingRestoreAnswers=false;this.answerTick=false;this.disposed=false;
  this.inputController=new NetBusInputController(this);
  this.commandTiming=new NetBusCommandTiming({runtime,execute:(name,payload)=>this.executeDelayed(name,payload),onChange:()=>this.changed()});
  this.fileManager=new NetBusFileManager(this);this.portScan=new NetBusPortScan(this);
  this.screenDump=new NetBusScreenDump({wm,documents:services.desktopServices.documents,canShow:()=>runtime.connected&&!this.suspended,onProgress:value=>this.client?.setTransferStatus(value),onError:error=>this.error(error),onSaved:()=>this.changed(),onClose:()=>this.changed()});
  this.wavePlayer=new WaveFixturePlayer(services.fileSystem,{recordings:services.desktopServices.recordings,onChange:()=>this.changed(),onError:error=>this.error(error)});
  this.waveRecording=new NetBusWaveRecording({audio:services.desktopServices.audio,recordings:services.desktopServices.recordings,
   onChange:()=>{if(!this.disposed){this.paintRecording();this.changed();}},onError:error=>{if(!this.disposed)this.error(error);else services.notify?.(error.message);},
   onSaved:file=>{runtime.reply?.('RecordResponse',{file:file.path},this.recordingConnection);services.notify?.('Recording saved: '+file.name);}});
  this.keySound=createSystemSound('/shared/assets/external/windows-xp/dialogs/default.mp3',{resumable:true});
  this.disposers.push(installDesktopKeyboard({wm,model:this.keyboardModel,active:()=>runtime.running&&!this.suspended,onKey:(key,event)=>{if(this.state.appliedClick&&event.isTrusted&&!event.target.closest('.netbus-feature,.netbus-window')){this.keySound.prepare();void this.keySound.play();}this.inputController.recordKey(key,event);}}));
  const focus=event=>{const target=event.target;if(target instanceof Element&&wm.stage.contains(target)&&!target.closest('.netbus-feature,.netbus-window')&&target.matches('input,textarea,button,[tabindex]'))this.remoteTarget=target;};
  wm.stage.addEventListener('focusin',focus);
  this.disposers.push(()=>wm.stage.removeEventListener('focusin',focus));
  this.lastConnected=runtime.connected;this.lastConnection=runtime.connection;this.lastRunning=runtime.running;
  this.disposers.push(runtime.subscribe?.(()=>{
   const connected=runtime.connected;
   if(this.waveRecording.active&&this.recordingConnection!==runtime.connection)void this.waveRecording.stop();
   if(connected!==this.lastConnected){this.lastConnected=connected;this.refreshRemoteLists();}
   if(!connected||this.answerQueue.some(item=>item.context.connection!==runtime.connection))this.clearAnswers();
   if(!connected||this.lastConnection!==runtime.connection)this.commandTiming.clear();
   if(!connected){void this.waveRecording.stop();this.wavePlayer.stop();this.screenDump.close();}
   this.lastConnection=runtime.connection;
   if(this.lastRunning&&!runtime.running){this.keyboardModel.restore(null);this.state.appliedClick=false;this.keySound.stop();this.removeImage();this.closeRemoteMessages();}
   this.lastRunning=runtime.running;
  })||(()=>{}));
  this.disposers.push(wm.subscribe?.(()=>this.scheduleAnswers())||(()=>{}));
 }
 changed(){this.wm.changed();}
 hasDisruptiveEffects(){
  const keyboard=this.keyboardModel;
  return (this.state.appliedEject&&this.services.fileSystem.opticalInserted===false)||Boolean(this.runtime.running&&
   (this.commandTiming.jobs.length||this.client?.intervalActive||this.wavePlayer.active||this.screenDump.root||this.state.appliedClick||keyboard.allDisabled||keyboard.disabled||keyboard.replacements||this.state.forms.image.active));
 }
 recoverEffects(){
  // Clear applied remote effects without resetting the connection, recordings,
  // forms, files, or the user's ordinary desktop preferences.
  this.commandTiming.clear();this.client?.stopInterval();this.state.appliedClick=false;this.keySound.stop();this.wavePlayer.stop();this.screenDump.close();this.inputController.recover();
  this.keyboardModel.allDisabled=false;this.keyboardModel.configure('disabled','');this.keyboardModel.configure('replacements','');
  if(this.state.appliedEject&&this.services.fileSystem.opticalInserted===false)this.services.fileSystem.setOpticalInserted(true);
  this.state.appliedEject=false;
  for(const flag of ['click','keys','allKeys','eject','swap'])this.state.flags[flag]=false;
  for(const [name,caption]of [['ClickButton','Key click'],['DisableKeysBtn','Disable keys'],['DisableAllBtn','Disable all keys']]){
   const button=this.wm.windows.get('netbus-keyboard')?.refs.get(name);if(button)button.textContent=caption;
  }
  this.removeImage();this.paintMainCaption('SwapButton');this.paintMainCaption('EjectButton');this.changed();
 }
 snapshot(){this.readForms();return {...restoreFeatureState(this.state),keyboard:this.keyboardModel.snapshot(),input:this.inputController.snapshot(),wave:this.wavePlayer.snapshot(),fileManager:this.fileManager.snapshot(),scan:this.portScan.snapshot(),commands:this.commandTiming.snapshot(),receivedAnswers:this.pendingRestoreAnswers?this.state.receivedAnswers:this.answerQueue.filter(item=>this.validReply(item.context)).map(item=>({answer:item.answer,...this.captureReply(item.context)}))};}
 restore(value){this.state=restoreFeatureState(value);this.answerQueue=[];this.restoringWindows=true;this.pendingRestoreAnswers=this.state.receivedAnswers.length>0;this.keyboardModel.restore(this.state.keyboard);this.inputController.restore(value?.input);this.fileManager.restore(value?.fileManager);this.portScan.restore(value?.scan);this.commandTiming.restore(value?.commands);if(this.runtime.running)this.wavePlayer.restore(value?.wave);if(!this.runtime.running){this.keyboardModel.restore(null);this.state.appliedClick=false;this.state.forms.image.active=false;this.pendingRestoreAnswers=false;this.state.receivedAnswers=[];}}
 afterRestore(){this.restoringWindows=false;if(!this.suspended){this.portScan.resume();this.fileManager.resume();this.commandTiming.resume();}if(!this.wm.windows.has(this.clientId))this.clearAnswers();else this.showNextAnswer();}
 suspend(){this.suspended=true;this.commandTiming.suspend();this.waveRecording.pause();this.inputController.suspend();this.wavePlayer.suspend();this.screenDump.close();this.fileManager.suspend();this.portScan.suspend();this.keySound.stop();}
 resume(){this.suspended=false;this.commandTiming.resume();this.waveRecording.resume();this.inputController.resume();this.wavePlayer.resume();this.fileManager.resume();this.portScan.resume();this.scheduleAnswers();}
 dispose(){this.disposed=true;this.commandTiming.dispose();void this.waveRecording.dispose();this.inputController.dispose();this.wavePlayer.dispose();this.screenDump.dispose();this.fileManager.dispose();this.portScan.dispose();this.clearAnswers();this.closeRemoteMessages();this.keySound.stop();this.removeImage();for(const dispose of this.disposers)dispose();this.disposers=[];}
 readForms(){for(const [name,fields]of Object.entries(this.state.forms)){const w=this.wm.windows.get('netbus-'+name);if(!w)continue;for(const key of Object.keys(fields)){const field=w.refs.get(key);if(field)fields[key]=field.type==='checkbox'?field.checked:clean(field.value,key==='IPMemo'?16384:4096);}}}
 command(name,payload,action){if(this.disposed||this.suspended||this.restoring||!this.runtime.connected)return false;try{if(this.commandTiming.enqueue(name,payload))return true;if(this.runtime.command(name,payload)===false)return false;action?.();this.changed();return true;}catch(error){this.error(error);return false;}}
 executeDelayed(name,p){
  if(!this.runtime.connected||this.disposed)return;
  try{
   if(this.runtime.command(name,p)===false)return;
   switch(name){
    case 'CD-ROM':{const open=p.open==='toggle'?this.services.fileSystem.opticalInserted!==false:p.open===true,wasInserted=this.services.fileSystem.opticalInserted;this.services.desktopServices.setCDTrayOpen(open);this.state.appliedEject=open&&(this.state.appliedEject||wasInserted===true);break;}
    case 'Swap mouse':this.services.effects.mouse.reverse(p.reversed===true);break;
    case 'Message':if(p.AnswerBox)this.answer(p.MessageEdit||'');else this.remoteMessage(p.MessageEdit||'',p.Type,['OK','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'].includes(p.Buttons)?p.Buttons.split(', '):['OK']);break;
    case 'Kill window':if(this.wm.windows.get(p.id)?.closable!==false){this.wm.close(p.id);this.state.activeRows=this.state.activeRows.filter(row=>row.id!==p.id);this.paintActive();}break;
    case 'Focus window':this.inputController.focusWindow(p.id);break;
    case 'KeyClick':this.state.appliedClick=p.enabled===true;break;
    case 'DisableKeys':this.keyboardModel.allDisabled=p.all===true;this.keyboardModel.configure('disabled',typeof p.keys==='string'?p.keys:'');break;
    case 'Start program':this.services.desktopServices.launchApplication(p.path);break;
    case 'Show image':{const file=this.imageFile(p.path);this.removeImage();this.state.forms.image={path:file.path,active:true};this.image();this.paintMainCaption('ImageButton');break;}
    case 'Remove image':this.removeImage();break;
    case 'Go to URL':this.services.desktopServices.browser.open(p.url);break;
    case 'Play sound':this.wavePlayer.play(p.path);break;
    case 'Send text':for(const key of p.text||'')this.inputController.deliver({key:key==='|'?'Enter':key});break;
    case 'Send key':this.inputController.applyKey(p);break;
    case 'Logoff':this.services.powerActions.logoff();break;
    case 'Power off':this.services.powerActions.poweroff();break;
    case 'Shutdown':this.services.powerActions.shutdown();break;
    case 'Reboot':this.services.powerActions.reboot();break;
    case 'Record':this.recordingConnection=this.runtime.connection;this.waveRecording.start(String(p.seconds));break;
    case 'Close server':this.runtime.stop();break;
   }
   this.changed();
  }catch(error){this.error(error);}
 }
 error(error){return showMessageBox(this.wm,{id:'netbus-feature-error',parent:this.clientId,modalScope:'application',title:'NetBus',icon:this.clientIcon,contentTheme:'classic',kind:'error',message:error?.message||String(error)});}
 form(name,title,width,height,build,options={}){
  const id='netbus-'+name;if(this.wm.windows.has(id)){this.wm.restore(id);return this.wm.windows.get(id);}
  const w=this.wm.open({id,title,...this.frameSize(width,height),icon:this.clientIcon,className:'xp-dialog netbus-feature',contentTheme:'classic',owner:this.clientId,minimize:false,taskbar:false,processId:false,...options,
   onClose:()=>{this.readWindow(w,name);if(name==='scan')this.portScan.stop();if(name==='admin')this.applyAdmin(w);if(name==='listen')this.inputController.closeListen();if(name==='sound')void this.waveRecording.stop();}});
  this.keepClientSize(this.wm,w,width,height);
  const body=el('div',{class:'netbus-feature-body',style:{width:width+'px',height:height+'px'}});w.content.append(body);w.body=body;build(w);return w;
 }
 readWindow(w,name){for(const [key,field]of w.refs){if(!Object.hasOwn(this.state.forms[name]||{},key))continue;this.state.forms[name][key]=field.type==='checkbox'?field.checked:clean(field.value,key==='IPMemo'?16384:4096);}}
 label(w,text,x,y,width,height=14){const node=place(el('label',{text}),x,y,width,height);w.body.append(node);return node;}
 field(w,name,label,x,y,width,height,initial='',type='text',extra={}){
  const form=w.id.slice(7),saved=this.state.forms[form]?.[name],value=saved??initial;
  const node=place(el(type==='textarea'?'textarea':'input',{id:w.id+'-'+name,'data-field':name,'aria-label':label,...(type==='textarea'?{}:{type}),...(type==='checkbox'?{checked:value===true}:{value}),maxLength:name==='IPMemo'?16384:4096,
   oninput:()=>{this.readWindow(w,form);this.changed();},onchange:()=>{this.readWindow(w,form);this.changed();},...extra}),x,y,width,height);
  w.refs.set(name,node);w.body.append(node);return node;
 }
 button(w,name,text,x,y,width,height,action){const node=place(el('button',{type:'button',class:'xp-button',text,'data-control':name,onclick:()=>{this.readWindow(w,w.id.slice(7));action?.(node);}}),x,y,width,height);w.body.append(node);w.refs.set(name,node);return node;}
 close(w,x,y,width=75,height=25){return this.button(w,'CloseButton','Close',x,y,width,height,()=>this.wm.close(w.id));}
 mainCaption(name,fallback){if(name==='EjectButton')return this.client?.intervalActive?'Stop CD timer':this.state.flags.eject?'Close CD-ROM':'Open CD-ROM';if(name==='SwapButton')return this.state.flags.swap?'Restore mouse':'Swap mouse';if(name==='ImageButton')return this.state.forms.image.active?'Remove image':'Show image';return this.inputController.mainCaption(name,fallback);}
 paintMainCaption(name){const button=this.wm.windows.get(this.clientId)?.node.querySelector?.('[data-control="'+name+'"]');if(button)button.textContent=this.mainCaption(name,button.textContent);}
 action(name,caption){
  if(name==='ScreenButton'){this.command('Screendump',{},()=>{void this.screenDump.show().then(()=>this.changed());});return true;}
  if(name==='ListenButton'){this.inputController.toggleListen();return true;}
  if(name==='MouseButton'){this.inputController.setMousePosition();return true;}
  if(name==='ControlButton'){this.inputController.toggleMouseControl();return true;}
  if(routes[name]){this[routes[name]]();return true;}
  if(inputActions[name]){this.input(inputActions[name]);return true;}
  if(name==='EjectButton'){this.state.flags.eject=!this.state.flags.eject;this.paintMainCaption(name);this.command('CD-ROM',{open:this.state.flags.eject},()=>{
   const open=this.state.flags.eject,wasInserted=this.services.fileSystem.opticalInserted;
   this.services.desktopServices.setCDTrayOpen(open);
   this.state.appliedEject=open&&(this.state.appliedEject||wasInserted===true);
  });this.changed();return true;}
  if(name==='SwapButton'){this.state.flags.swap=!this.state.flags.swap;this.paintMainCaption(name);this.command('Swap mouse',{reversed:this.state.flags.swap},()=>this.services.effects.mouse.reverse(this.state.flags.swap));this.changed();return true;}
  if(name==='UserButton'){this.info();return true;}
  if(name==='ImageButton'){if(this.state.forms.image.active)this.command('Remove image',{},()=>this.removeImage());else this.imagePicker();return true;}
  return false;
 }
 port(){return this.form('port','Port Redirect',363,138,w=>{
  this.label(w,'Listen TCP-port:',21,20,90);this.label(w,'Redirect host:',34,45,77);this.label(w,'Redirect TCP-port:',10,71,101);
  this.field(w,'PortEdit','Listen TCP-port',117,16,52,22);this.field(w,'HostEdit','Redirect host',117,41,234,22);this.field(w,'PortEdit2','Redirect TCP-port',117,68,52,22);
  this.button(w,'RedirectBtn',this.state.flags.port?'Disable':'Enable',192,103,75,25,button=>{
   const data=this.state.forms.port,enabled=!this.state.flags.port;
   if(enabled&&(!portNumber(data.PortEdit)||!portNumber(data.PortEdit2)||!data.HostEdit.trim()))return this.error(Error('Enter a host and TCP ports from 1 to 65535.'));
   try{if(this.runtime.connected)this.runtime.setPortRedirect({enabled,listenPort:+data.PortEdit,host:data.HostEdit,targetPort:+data.PortEdit2});this.state.flags.port=enabled;button.textContent=enabled?'Disable':'Enable';this.changed();}catch(error){this.error(error);}
  });this.close(w,274,103);
 });}
 app(){return this.form('app','Application Redirect',282,136,w=>{
  this.label(w,'Application to redirect:',12,11,160);this.label(w,'I/O at port:',12,59,100);
  this.field(w,'AppEdit','Application to redirect',12,27,261,21);this.field(w,'PortEdit','I/O at port',12,75,73,21);
  this.button(w,'RedirectBtn',this.state.flags.app?'Stop':'Start',128,104,73,25,button=>{
   const data=this.state.forms.app,enabled=!this.state.flags.app;if(enabled&&(!portNumber(data.PortEdit)||!data.AppEdit.trim()))return this.error(Error('Enter an application and a TCP port from 1 to 65535.'));
   try{if(this.runtime.connected)this.runtime.setAppRedirect({enabled,port:+data.PortEdit,application:data.AppEdit});this.state.flags.app=enabled;button.textContent=enabled?'Stop':'Start';this.changed();}catch(error){this.error(error);}
  });this.close(w,208,104,65);
 });}
 shutdown(){return this.form('shutdown','Shutdown',177,75,w=>{
  for(const [name,title,x,y,action]of [['LogoffBtn','Logoff',10,10,'logoff'],['PoweroffBtn','Power off',92,10,'poweroff'],['RebootBtn','Reboot',10,42,'reboot'],['ShutdownBtn','Shutdown',92,42,'shutdown']])this.button(w,name,title,x,y,75,25,()=>this.command(title,{},()=>this.services.powerActions[action]()));
 });}
 message(){return this.form('message','Message manager',317,279,w=>{
  const state=this.state.forms.message;
  const group=(title,x,width,key,options)=>{
   const box=place(el('fieldset',{},el('legend',{text:title})),x,16,width,141);w.body.append(box);
   for(const [i,[value,text]]of options.entries()){
    const radio=el('input',{type:'radio',name:w.id+'-'+key,'data-field':key+'-'+value,'aria-label':text,checked:state[key]===value,onchange:()=>{if(radio.checked){state[key]=value;this.changed();}}});
    box.append(place(el('label',{class:'netbus-feature-choice'},radio,el('span',{text})),key==='Type'?8:16,19+i*22,113,17));
   }
  };
  group('Type',16,129,'Type',[['info','Information'],['question','Question'],['warning','Warning'],['error','Stop']]);
  group('Buttons',160,145,'Buttons',[['OK','OK'],['OK, Cancel','OK/Cancel'],['Retry, Cancel','Retry/Cancel'],['Yes, No','Yes/No'],['Yes, No, Cancel','Yes/No/Cancel']]);
  this.field(w,'AnswerBox','Let the user answer the message',16,169,13,13,false,'checkbox');this.label(w,'Let the user answer the message',34,167,260,17);
  this.label(w,'Message:',16,194,60);this.field(w,'MessageEdit','Message',16,209,289,22);
  this.button(w,'SendButton','Send msg',149,244,75,25,()=>this.remoteCapacity()&&this.command('Message',{...state},()=>{
   if(state.AnswerBox)this.answer(state.MessageEdit);
   else this.remoteMessage(state.MessageEdit,state.Type,state.Buttons.split(', '));
  }));this.close(w,230,244);
 });}
 replyContext(saved){
  const connection=this.runtime.connection,client=this.wm.windows.get(this.clientId);
  const valid=this.runtime.connected&&!!connection&&!!client&&(!saved||(saved.respond===true&&saved.generation===connection.generation));
  return {connection:valid?connection:null,client:valid?client:null};
 }
 validReply(context){return !this.disposed&&!!context?.connection&&this.runtime.connected&&this.runtime.connection===context.connection&&this.wm.windows.get(this.clientId)===context.client;}
 canReply(context){return !this.suspended&&this.validReply(context);}
 captureReply(context){return {respond:this.validReply(context),generation:context.connection?.generation};}
 remoteCapacity(){
  if(this.wm.windows.size<MAX_SAVED_WINDOWS)return true;
  this.services.notify?.('Close a window before sending another message. The desktop can save up to '+MAX_SAVED_WINDOWS+' open windows.');return false;
 }
 messageId(prefix,savedId){
  if(savedId){const match=remoteId.exec(savedId),sequence=Number(match?.[1]||1);if(!match||!Number.isSafeInteger(sequence)||sequence>1e9)return null;this.state.messageSequence=Math.max(this.state.messageSequence,sequence);return savedId;}
  let id;do{this.state.messageSequence=this.state.messageSequence>=1e9?1:this.state.messageSequence+1;id=prefix+(this.state.messageSequence===1?'':'-'+this.state.messageSequence);}while(this.wm.windows.has(id));return id;
 }
 closeRemoteMessages(){for(const id of [...this.wm.windows.keys()])if(remoteId.test(id))this.wm.close(id);}
 clearAnswers(){this.answerQueue=[];this.pendingRestoreAnswers=false;this.state.receivedAnswers=[];this.wm.close(ANSWER_ID);}
 scheduleAnswers(){
  if(this.answerTick||this.disposed)return;this.answerTick=true;
  queueMicrotask(()=>{this.answerTick=false;if(this.disposed||this.suspended||this.restoringWindows)return;this.showNextAnswer();});
 }
 showNextAnswer(restoreExisting=false){
  if(this.disposed||((this.suspended||this.restoringWindows)&&!(restoreExisting&&this.restoring)))return;
  if(this.pendingRestoreAnswers){
   if(!this.wm.windows.has(this.clientId))return;
   this.answerQueue=this.state.receivedAnswers.map(item=>({answer:item.answer,context:this.replyContext(item)})).filter(item=>this.validReply(item.context));
   this.pendingRestoreAnswers=false;this.state.receivedAnswers=[];
  }
  if(this.answerQueue.some(item=>!this.validReply(item.context))){this.clearAnswers();return;}
  if(this.wm.windows.has(ANSWER_ID)||!this.answerQueue.length||this.wm.windows.size>=MAX_SAVED_WINDOWS)return;
  const item=this.answerQueue[0];
  const w=showMessageBox(this.wm,{id:ANSWER_ID,parent:this.clientId,modalScope:'application',title:'Answer',captionIcon:null,contentTheme:'classic',kind:'warning',message:'Person answered: '+item.answer,
   onClose:()=>{if(this.answerQueue[0]===item)this.answerQueue.shift();this.scheduleAnswers();}});
  w.sessionCapture=()=>this.captureReply(item.context);return w;
 }
 receiveAnswer(answer,context){
  if(!this.canReply(context))return false;
  answer=clean(answer);
  try{
   if(this.answerQueue.length>=MAX_SAVED_WINDOWS){this.services.notify?.('Dismiss the pending answers before receiving another reply.');return false;}
   if(this.runtime.reply('Message answer',{answer},context.connection)===false)return false;
   this.answerQueue.push({answer,context});this.showNextAnswer();
   this.changed();return true;
  }catch(error){this.error(error);return false;}
 }
 remoteMessage(message,kind,buttons,context=this.replyContext(),savedId){
  if(!savedId&&!this.remoteCapacity())return;
  const id=this.messageId('netbus-remote-message',savedId);if(!id)return;
  if(this.wm.windows.has(id))return this.wm.windows.get(id);
  kind=['info','question','warning','error'].includes(kind)?kind:'info';
  buttons=Array.isArray(buttons)&&['OK','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'].includes(buttons.join(', '))?buttons:['OK'];
  const title={info:'Information',question:'Question',warning:'Warning',error:'Stop'}[kind];
  const w=showMessageBox(this.wm,{id,title,message:clean(message),captionIcon:APPLICATION_CAPTION,contentTheme:'classic',buttonFocus:'classic',kind,buttons,onChoice:choice=>this.receiveAnswer(choice,context)});
  w.sessionCapture=()=>this.captureReply(context);return w;
 }
 answer(message=this.state.forms.answer.Message,context=this.replyContext(),savedId){
  if(!savedId&&!this.remoteCapacity())return;
  const id=this.messageId('netbus-answer',savedId);if(!id)return;
  message=clean(message);return this.form(id.slice(7),'Question',427,164,w=>{
  w.sessionRecipe={type:'netbus-question',message};
  w.sessionCapture=()=>this.captureReply(context);
  this.label(w,message,12,10,405,31);this.field(w,'Memo1','Answer',8,48,411,73,'','textarea',{value:''});
  this.button(w,'OKButton','OK',330,131,90,25,()=>{const answer=w.refs.get('Memo1').value;this.wm.close(w.id);this.receiveAnswer(answer,context);});
 },{owner:null,captionIcon:APPLICATION_CAPTION,buttonFocus:'classic'});}
 active(){return this.form('active','Active windows',371,188,w=>{
  const list=place(el('select',{size:8,'aria-label':'Active windows','data-field':'AppList'}),12,13,349,129);w.refs.set('AppList',list);w.body.append(list);
  this.button(w,'RefreshBtn','Refresh',13,152,75,25,()=>this.refreshActive());
  this.button(w,'KillButton','Kill wnd',93,152,75,25,()=>this.command('Kill window',{id:list.value},()=>{const id=list.value;if(this.wm.windows.get(id)?.closable===false)return;this.wm.close(id);this.state.activeRows=this.state.activeRows.filter(row=>row.id!==id);this.paintActive();}));
  this.button(w,'FocusButton','Focus wnd',173,152,75,25,()=>this.command('Focus window',{id:list.value},()=>this.inputController.focusWindow(list.value)));this.close(w,253,152);
  this.refreshActive();
 });}
 paintActive(){const list=this.wm.windows.get('netbus-active')?.refs.get('AppList');if(!list)return;const value=list.value;list.replaceChildren(...this.state.activeRows.map(row=>el('option',{value:row.id,text:row.title})));if(this.state.activeRows.some(row=>row.id===value))list.value=value;}
 refreshActive(){if(this.restoring){this.paintActive();return;}if(this.runtime.connected){this.runtime.command('Active windows',{});this.state.activeRows=[...this.wm.windows.values()].filter(w=>w.id!=='netbus-active'&&w.title&&w.taskbar!==false&&!w.remoteHidden).slice(0,256).map(w=>({id:w.id,title:w.title}));}else this.state.activeRows=[];this.paintActive();this.changed();}
 admin(){return this.form('admin','Server admin',260,184,w=>{
  this.label(w,'Allow connections only from these IP:',13,7,235);
  const list=place(el('select',{size:5,'aria-label':'Allowed IP addresses','data-field':'IPList'}),13,22,237,89);w.refs.set('IPList',list);w.body.append(list);
  w.adminConnection=this.runtime.connection;
  if(!this.restoring||!this.state.adminIPs)this.state.adminIPs=[...(this.runtime.allowedIPs||[])];
  this.paintAdmin();
  this.button(w,'AddIPBtn','Add IP',15,120,112,25,()=>this.input('ip'));
  this.button(w,'RemIPBtn','Remove IP',136,120,113,25,()=>{if(list.selectedIndex<0)return;this.state.adminIPs.splice(list.selectedIndex,1);this.paintAdmin();this.changed();});
  this.button(w,'CloseSvrBtn','Close server',15,151,112,25,()=>this.confirmServer(false));
  this.button(w,'RemoveSvrBtn','Remove server',136,150,113,25,()=>this.confirmServer(true));
 });}
 paintAdmin(){const list=this.wm.windows.get('netbus-admin')?.refs.get('IPList');list?.replaceChildren(...(this.state.adminIPs||[]).map(ip=>el('option',{value:ip,text:ip})));}
 applyAdmin(w){
  if(!this.disposed&&this.runtime.connected&&w.adminConnection===this.runtime.connection&&this.state.adminIPs){
   try{this.runtime.setAllowedIPs(this.state.adminIPs);}catch(error){this.error(error);}
  }
  this.state.adminIPs=null;
 }
 confirmServer(remove){
  if(!this.runtime.connected)return;
  const connection=this.runtime.connection;
  const dialog=showMessageBox(this.wm,{id:'netbus-server-confirm',parent:'netbus-admin',modalScope:'application',title:'Question',captionIcon:null,contentTheme:'classic',kind:'warning',message:'Are you sure?',buttons:['Yes','No'],closable:false,
   onChoice:answer=>{if(answer==='Yes'&&this.runtime.connected&&this.runtime.connection===connection)this.command(remove?'Remove server':'Close server',{},()=>remove?this.runtime.removeServer():this.runtime.stop());}});
  dialog.sessionRecipe={type:'netbus-server-confirm',remove};
 }
 keyboard(){return this.form('keyboard','Keyboard',124,113,w=>{
  w.body.dataset.keyboardConfig='true';
  this.button(w,'ClickButton',this.state.flags.click?'Restore click':'Key click',15,14,97,25,button=>{
   this.state.flags.click=!this.state.flags.click;button.textContent=this.state.flags.click?'Restore click':'Key click';this.command('KeyClick',{enabled:this.state.flags.click},()=>{this.state.appliedClick=this.state.flags.click;});this.changed();
  });
  this.button(w,'DisableKeysBtn',this.state.flags.keys||this.state.flags.allKeys?'Restore keys':'Disable keys',15,46,97,25,button=>{
   if(this.state.flags.keys||this.state.flags.allKeys){this.state.flags.keys=false;this.state.flags.allKeys=false;button.textContent='Disable keys';this.command('DisableKeys',{keys:'',all:false},()=>{this.keyboardModel.allDisabled=false;this.keyboardModel.configure('disabled','');});this.changed();}
   else this.input('keys');
  });
  this.button(w,'DisableAllBtn','Disable all keys',15,78,97,25,()=>{
   this.state.flags.allKeys=true;this.state.flags.keys=true;w.refs.get('DisableKeysBtn').textContent='Restore keys';
   this.command('DisableKeys',{all:true},()=>{this.keyboardModel.allDisabled=true;this.keyboardModel.configure('disabled','');});this.changed();
  });
 });}
 listen(){return this.form('listen','Listen (and send)...',417,167,w=>{
  this.field(w,'ListenMemo','Received keystrokes',8,8,401,121,this.state.listenText,'textarea',{readOnly:true,maxLength:32768});
  this.button(w,'ClearButton','Clear',8,137,75,23,()=>this.inputController.clearListen());
  this.button(w,'SaveButton','Save text',88,137,75,23,()=>this.input('save'));
  this.field(w,'NumEdit','Number of ALT-TAB or TAB repetitions',242,133,25,19,'1');
  this.button(w,'SendButton1','ALT-TAB',271,132,73,17,()=>this.sendSpecial('AltTab'));this.button(w,'SendButton2','CTRL-ESC',344,132,65,17,()=>this.sendSpecial('Start'));this.button(w,'SendButton3','TAB',271,149,73,17,()=>this.sendSpecial('Tab'));
  this.inputController.installListen(w);
 });}
 paintListen(){const field=this.wm.windows.get('netbus-listen')?.refs.get('ListenMemo');if(field){field.value=this.state.listenText;field.scrollTop=field.scrollHeight;}}
 sendSpecial(key){return this.inputController.sendSpecial(key);}
 input(kind,callback){
  const definitions={application:['Application','Application to start (whole path including program-name):'],image:['Image','Which BMP/JPG-file (whole path including filename):'],imageSave:['Save image','File name:'],text:['Text','Text to send ("|" represents Enter):'],url:['URL','URL to go to:'],sound:['Sound','WAV-file (whole path including filename):'],keys:['Keys','Disable which keys (type all in sequence)?'],ip:['IP','Add IP:'],save:['Save text','File name:'],upload:['Upload','Local file to copy to the remote folder:'],download:['Download','Save the remote file as:']};
  const definition=definitions[kind];if(!definition)return;
  const id=kind==='image'?'netbus-image-picker':'netbus-input-'+kind,maxLength=kind==='text'?4096:1024;
  const w=showInputDialog(this.wm,{id,parent:kind==='imageSave'?'netbus-image':this.clientId,title:definition[0],prompt:definition[1],value:this.state.forms.input[kind],maxLength,
   contentTheme:'classic',className:'netbus-feature',icon:this.clientIcon,fieldId:id+'-Value',...(kind==='text'?this.inputController.textInputOptions():{}),
   onChange:value=>{this.state.forms.input[kind]=clean(value,maxLength);this.changed();},
   onSubmit:value=>{value=clean(value,maxLength);this.state.forms.input[kind]=value;if(callback)callback(value);else this.runInput(kind,value);this.changed();}});
  if(kind==='text'&&this.suspended)w.inputCountdown?.suspend();
  return w;
 }
 runInput(kind,value){
  if(kind==='application')return this.command('Start program',{path:value},()=>this.services.desktopServices.launchApplication(value));
  if(kind==='image')return this.command('Show image',{path:value},()=>{const file=this.imageFile(value);this.removeImage();this.state.forms.image={path:file.path,active:true};this.image();this.paintMainCaption('ImageButton');});
  if(kind==='imageSave')return this.saveImage(value);
  if(kind==='url')return this.command('Go to URL',{url:value},()=>this.services.desktopServices.browser.open(value));
  if(kind==='text')return this.inputController.sendText(value);
  if(kind==='sound')return this.command('Play sound',{path:value},()=>this.wavePlayer.play(value));
  if(kind==='keys'){this.state.flags.keys=!!value;this.state.flags.allKeys=false;const button=this.wm.windows.get('netbus-keyboard')?.refs.get('DisableKeysBtn');if(button)button.textContent=value?'Restore keys':'Disable keys';this.command('DisableKeys',{keys:value},()=>{this.keyboardModel.allDisabled=false;this.keyboardModel.configure('disabled',value);});return;}
  if(kind==='ip'){if(this.state.adminIPs&&this.state.adminIPs.length<128&&value.trim()){this.state.adminIPs.push(value.trim().slice(0,255));this.paintAdmin();}return;}
  if(kind==='save'){try{const fs=this.services.fileSystem,file=fs.stat(value);if(file)fs.writeText(value,this.state.listenText);else fs.commit({type:'put',path:fs.destination(value),entry:{kind:'file',source:'session',content:this.state.listenText,size:new TextEncoder().encode(this.state.listenText).length}});this.changed();}catch(error){this.error(error);}return;}
  if(kind==='upload'||kind==='download')return this.transferFile(kind==='upload',value);
 }
 info(){this.command('Get info',{},()=>{
  const process=this.runtime.processes().find(item=>item.id==='netbus-patch-process');
  return showMessageBox(this.wm,{id:'netbus-info',parent:this.clientId,modalScope:'application',title:'Info',icon:this.clientIcon,captionIcon:null,contentTheme:'classic',kind:'warning',
   message:'Program Path: '+(process?.path||'')+'\nRestart persistent: '+(this.runtime.restartPersistent===true?'Yes':'No')+'\nLogin ID: Administrator\nClients connected to this host: '+(this.runtime.connected&&this.runtime.connection?1:0)});
 });}
 sound(){return this.form('sound','Remote Sound System',252,181,w=>{
  const audio=this.services.desktopServices.audio,mixer=audio.snapshot();
  if(!this.restoring&&this.runtime.connected)this.runtime.command('GetVolume',{});
  for(const [key,name,title,x,y,labelX,labelY,labelWidth]of [['wave','WaveBar','Wave balance:',92,5,10,11,77],['synth','SynthBar','Synth balance:',92,30,8,35,79],['cd','CDBar','CD balance:',92,56,24,61,63]]){
   this.label(w,title,labelX,labelY,labelWidth);this.field(w,name,title,x,y,157,25,mixer[key],'range',{min:0,max:255,oninput:event=>{if(event.isTrusted===false)return;this.command('Sound balance',{channel:key,value:+event.target.value},()=>audio.set({[key]:+event.target.value}));}});
  }
  this.label(w,'Record WAVE in',10,94,87);this.field(w,'LengthEdit','Record duration in seconds',100,90,33,20);this.label(w,'seconds.',138,94,51);
  this.label(w,'Record progress:',10,120,97);w.refs.set('RecordProgress',this.label(w,'Idle',112,120,130));
  this.button(w,'RecordButton','Record now!',74,148,81,25,()=>{if(this.waveRecording.active){void this.waveRecording.stop();return;}this.command('Record',{seconds:w.refs.get('LengthEdit').value},()=>{this.recordingConnection=this.runtime.connection;this.waveRecording.start(w.refs.get('LengthEdit').value);});});this.close(w,162,148,81);this.paintRecording();
 });}
 paintRecording(){const w=this.wm.windows.get('netbus-sound');if(!w)return;const button=w.refs.get('RecordButton'),progress=w.refs.get('RecordProgress'),length=w.refs.get('LengthEdit');if(button){button.textContent=this.waveRecording.handle?'Stop':'Record now!';button.disabled=Boolean(this.waveRecording.pending);}if(progress)progress.textContent=this.waveRecording.status;if(length)length.disabled=this.waveRecording.active;}
 files(){return this.fileManager.open();}
 refreshFiles(){return this.fileManager.refresh();}
 paintFiles(){return this.fileManager.paint();}
 transferFile(upload,path){return this.fileManager.transfer(upload,path);}
 scan(){return this.form('scan','Port Scan',310,276,w=>{
  const intro=this.label(w,'This Port scanner is ultra-fast. Search for anyone, anytime, anywhere!',13,12,287,29);intro.classList.add('netbus-scan-intro');
  this.label(w,'Scan:',14,57,29);this.label(w,'to',160,59,11);this.field(w,'StartEdit','First IP address',48,54,105,22);this.field(w,'EndEdit','Last IP address',176,54,105,22);
  this.label(w,'Port:',12,88,26);this.field(w,'PortEdit','Port',47,86,57,22);this.label(w,'Max sockets:',122,91,73);this.field(w,'SocketEdit','Max sockets',200,88,41,22);
  this.label(w,'Found IP-numbers:',12,119,105);this.label(w,'Current IP:',239,113,59);const current=this.label(w,'0.0.0.0',215,128,83);current.style.textAlign='right';w.refs.set('IPLabel',current);
  this.field(w,'IPMemo','Found IP numbers',12,135,195,94,'','textarea',{readOnly:true});
  this.button(w,'StartButton','Start',221,151,75,23,button=>this.startScan(w,button));this.button(w,'ClearButton','Clear',221,181,75,20,()=>{this.state.forms.scan.IPMemo='';w.refs.get('IPMemo').value='';this.changed();});this.close(w,221,205,75,23);
  const progress=place(el('progress',{class:'xp-progress',value:0,max:100,'aria-label':'Scan progress'}),12,244,289,22);w.refs.set('ProgressBar1',progress);w.body.append(progress);this.portScan.paint(w);
 });}
 startScan(w,button){return this.portScan.start(w,button);}
 refreshRemoteLists(){if(this.wm.windows.has('netbus-active'))this.refreshActive();this.inputController.sync();}
 imagePicker(){return this.input('image');}
 imageFile(path){const file=this.services.fileSystem.stat(normalizePath(path.trim()));if(file?.kind!=='file'||!file.image||file.locked)throw Error('The specified image cannot be opened.');return file;}
 removeImage(){this.wm.close('netbus-image');this.state.forms.image.active=false;this.paintMainCaption('ImageButton');this.changed();}
 saveImage(destination){
  if(!this.state.forms.image.active||!this.runtime.running)return false;
  try{this.services.fileSystem.copyFile(this.state.forms.image.path,normalizePath(destination.trim()));this.changed();return true;}
  catch(error){return showMessageBox(this.wm,{id:'netbus-image-save-error',parent:'netbus-image',title:'Save image',kind:'error',message:error.message,contentTheme:'classic',icon:this.clientIcon});}
 }
 imageMenu(w,event){
  event.preventDefault();event.stopPropagation();
  const items=[el('button',{type:'button',role:'menuitem',text:'Close',onclick:()=>this.removeImage()}),el('button',{type:'button',role:'menuitem',text:'Save',onclick:()=>{
   const fs=this.services.fileSystem,file=fs.stat(this.state.forms.image.path);if(!file)return;
   const name=file.name.replace(/(\.[^.]+)?$/, ' - copy$1');let destination=PICTURES_PATH+'\\'+name,index=2;
   while(fs.stat(destination)&&index<10000)destination=PICTURES_PATH+'\\'+file.name.replace(/(\.[^.]+)?$/, ' - copy ('+(index++)+')$1');
   this.state.forms.input.imageSave=destination;this.input('imageSave');
  }})];
  w.imageMenu=openDesktopMenu(w.node,items,'tray-menu',{point:{x:event.clientX,y:event.clientY},onDismiss:()=>{w.imageMenu=null;}});
 }
 image(){
  if(!this.state.forms.image.active||!this.runtime.running)return;
  let file;try{file=this.imageFile(this.state.forms.image.path);}catch{this.state.forms.image.active=false;this.paintMainCaption('ImageButton');return;}
  const id='netbus-image';if(this.wm.windows.has(id))return this.wm.windows.get(id);
  const bounds=imageFrameBounds(640,640,this.wm.stage.clientWidth,this.wm.stage.clientHeight);
  const w=this.wm.open({id,title:'Image',...bounds,className:'netbus-feature netbus-image-frame',icon:this.clientIcon,minimize:false,taskbar:false,processId:false,
   onClose:()=>{w.imageMenu?.dismiss();this.state.forms.image.active=false;this.paintMainCaption('ImageButton');this.changed();}});
  w.sessionRecipe={type:'netbus-image',path:file.path};
  const picture=el('img',{alt:file.name,draggable:false});let ready,finished=false;
  w.ready=new Promise(resolve=>{ready=resolve;});
  const fit=()=>{if(this.wm.windows.get(id)!==w||!picture.naturalWidth||!picture.naturalHeight)return;this.wm.setBounds(w,imageFrameBounds(picture.naturalWidth,picture.naturalHeight,this.wm.stage.clientWidth,this.wm.stage.clientHeight));};
  const loaded=()=>{if(finished)return;finished=true;fit();ready();this.changed();};
  const failed=()=>{if(finished)return;finished=true;ready();if(this.wm.windows.get(id)===w)this.removeImage();};
  picture.addEventListener('load',loaded);picture.addEventListener('error',failed);w.content.append(picture);picture.src=file.image;
  if(picture.complete&&picture.naturalWidth)loaded();
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(fit):null;observer?.observe(this.wm.stage);
  w.node.addEventListener('contextmenu',event=>this.imageMenu(w,event));
  (w.disposers??=[]).push(()=>{finished=true;ready();picture.removeEventListener('load',loaded);picture.removeEventListener('error',failed);observer?.disconnect();w.imageMenu?.dismiss();});
  return w;
 }
 restoreWindow(saved){this.restoring=true;try{
  const name=saved.id?.slice(7);
  if(name==='server-confirm'){if(this.wm.windows.has('netbus-admin'))this.confirmServer(saved.recipe?.remove===true);return true;}
  if(this.fileManager.restoreWindow(saved))return true;
  if(saved.id===ANSWER_ID){
   if(!this.pendingRestoreAnswers&&!this.answerQueue.length&&saved.recipe?.type==='message'&&typeof saved.recipe.message==='string'&&saved.recipe.message.startsWith('Person answered: ')){
    const context=this.replyContext(saved.data);if(this.validReply(context))this.answerQueue.push({answer:clean(saved.recipe.message.slice(17)),context});
   }
   this.showNextAnswer(true);return true;
  }
  if(name==='remote-message'||name?.startsWith('remote-message-')){
   if(this.runtime.running&&saved.recipe?.type==='message')this.remoteMessage(saved.recipe.message,saved.recipe.kind,saved.recipe.buttons,this.replyContext(saved.data||{}),saved.id);
   return true;
  }
  if(name==='answer'||name?.startsWith('answer-')){
   if(this.runtime.running)this.answer(saved.recipe?.type==='netbus-question'?saved.recipe.message:this.state.forms.answer.Message,this.replyContext(saved.data||{}),saved.id);
   return true;
  }
  if(Object.values(routes).includes(name)||name==='image'){this[name]();return true;}
  if(name==='image-picker'){this.imagePicker();return true;}
  if(name?.startsWith('input-')){const kind=name.slice(6);if(Object.hasOwn(defaults().input,kind)){this.input(kind);return true;}}
  return false;
 }finally{this.restoring=false;}}
}
