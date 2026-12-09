import {el,placeControl,setSimulatedPassword} from '/shared/dom.js';
import {focusSimulatedControl,openDesktopMenu} from '/shared/desktop-menu.js';
import {watchDesktopFocus} from '/shared/desktop-lifecycle.js';
import {DESKTOP_PATH,DOCUMENTS_PATH,parentPath,resolveCommandPath} from '/shared/filesystem/model.js';
import {NETWORK_IDENTITY} from '/shared/network-identity.js';
import {showMessageBox} from '/shared/message-box.js';
import {Notepad} from '/shared/notepad.js';
import {list,record,text} from '/shared/session/data.js';
import {virtualFilePicker} from '/shared/virtual-file-picker.js';
import {createPingListRun,packetRows,targetSweepRows} from './bo-ping.js';
import {redactShareArgument} from './commands.js';
import {createGuiArtwork} from './gui-art.js';
import {typingKeys,typingTextLimit} from './bo-keylog.js';

const MAIN='bo-gui', ABOUT='bo-gui-about', PING='bo-gui-ping', PICKER='bo-gui-ping-file';
const TYPING='bo-gui-typing';
const PING_EDITOR='bo-gui-ping-editor', PING_CONFIRM='bo-gui-ping-editor-confirm';
const PING_MEMORY_FILE='<in_memory_file>';
const memoryLimit=65536;
const pingMemory=value=>typeof value==='string'?value.slice(0,memoryLimit):null;
const TITLE='cDc Back Orifice Win32 GUI Client';
const maxRows=256,maxLine=2304;
const push=(label,action,attrs={})=>el('button',{type:'button',class:'xp-button',text:label,onclick:action,...attrs});
const edit=(id,label,value,maxLength=256,attrs={})=>el('input',{id, 'aria-label':label,value,maxLength,...attrs});
const group=(label,cls='')=>el('fieldset',{class:'bo-group '+cls,'aria-hidden':'true'},el('legend',{text:label}));
const option=label=>el('option',{text:label,value:label});

function safeSecondArgument(command,value,mask=''){
 if(command==='Net use'&&value)return mask;
 if(command==='Export add')return redactShareArgument(value,mask);
 return value;
}

export function createGui({wm,runtime,fileSystem,artBase=new URL('./art/',import.meta.url).href}){
 const art=name=>new URL(name,artBase).pathname;
 const icon=art('client-icon.png'),captionIcon=art('client-icon-small.png');
 const commands=runtime.commands;
 const artwork=createGuiArtwork({art,changed:()=>wm.changed()});
 const pingLabel=commands.find(c=>c.label.toLowerCase()==='ping host')?.label||'Ping host';
 let state=readState({}),main=null,ping=null,systemMenu=null;
 let pingRun=null,pingTimer=null,pingPassword='',pingSuspended=false;

 function readState(value){
  const data=record(value),p=record(data.ping),args=list(data.args,2),rows=list(data.rows,maxRows).map(v=>
   text(v,maxLine).replace(/^(\*\* \d+:Export add packet sent \(\d+ bytes\) val1: '.*?' val2: ')(.*)'$/,
    (_,prefix,share)=>prefix+redactShareArgument(share,'••••')+"'"));
  const second=text(args[1],1024);
  return {host:text(data.host,255,'127.0.0.1'),port:text(data.port,5,'31337'),password:'',
   command:commands.some(c=>c.label===data.command)?data.command:pingLabel,
   args:[text(args[0],1024),safeSecondArgument(data.command,second)],logging:data.logging===true,logName:text(data.logName,255,'log'),
   rows,sequence:Number.isSafeInteger(data.sequence)&&data.sequence>=0?data.sequence:0,
   selected:[...new Set(list(data.selected,maxRows).filter(i=>Number.isInteger(i)&&i>=0&&i<rows.length))],
   ping:{file:text(p.file,260),column:text(p.column,2,'1'),count:text(p.count,2,'1'),sweep:p.sweep!==false,memory:pingMemory(p.memory)}};
 }
 function captureFields(){
  if(!main)return;
  const m=main;
  const command=m.command.value;
  const [first,second]=m.args.map(input=>input.value.slice(0,1024));
  Object.assign(state,{host:m.host.value.slice(0,255),port:m.port.value.slice(0,5),password:m.password.value.slice(0,128),
   command,args:[first,safeSecondArgument(command,second)],logging:m.logging.checked,logName:m.logName.value.slice(0,255),
   selected:[...m.output.selectedOptions].map(o=>o.index)});
 }
 function append(messages){
  const added=messages.flatMap(message=>message.split('\n')).slice(-maxRows).map(row=>text(row,maxLine));
  if(!added.length)return;
  state.rows.push(...added);
  const remove=Math.max(0,state.rows.length-maxRows);
  state.rows.splice(0,remove);
  if(main){
   for(let i=0;i<remove;i++)main.output.firstElementChild?.remove();
   main.output.append(...added.map(option));main.output.scrollTop=main.output.scrollHeight;
  }
  wm.changed();
 }
 function report(messages){
  if(!main||!messages.length)return;
  if(main.logging.checked){
   try{runtime.log(main.logName.value,messages);}
   catch(error){
    if(error.loggedCount)append(messages.slice(0,error.loggedCount));
    if(!wm.windows.has('bo-gui-log-error'))showMessageBox(wm,{id:'bo-gui-log-error',parent:MAIN,
     modalScope:'application',title:'BOGUI',kind:'warning',message:error.message,literalText:true,captionIcon:null});
    return;
   }
  }
  append(messages);
 }
 function run(label,host,port,args=[]){
  const [first='',second='']=args;
  const displaySecond=safeSecondArgument(label,second,'••••');
  const request={label,host,port,password:state.password,args:label==='Export add'?[first,displaySecond]:args,owner:MAIN};
  const sender=runtime.replyHost(request);
  state.sequence=state.sequence<Number.MAX_SAFE_INTEGER?state.sequence+1:1;
  // The byte count belongs to the historical display. Each edit holds ANSI text.
  const size=19+Array.from(first).length+Array.from(second).length;
  const sent=`** ${state.sequence}:${label} packet sent (${size} bytes) val1: '${first}' val2: '${displaySecond}'`;
  const client=main;
  report([sent]);
  if(!sender)return;
  function reply(lines){
   if(main===client)report(packetRows(sender,port,lines));
  }
  try{
   const lines=runtime.execute({...request,nativeClient:true,onReply:reply,onProgress:reply});
   if(lines!==null)reply(lines);
  }catch(error){if(main===client)report([error.message||'The simulated request could not be completed.']);}
 }
 function send(){
  captureFields();
  const host=state.host.trim();
  main.host.value=state.host=host;
  const command=commands.find(c=>c.label===state.command);
  if(!host||(!host.endsWith('.*')&&!command)){
   showMessageBox(wm,{id:'bo-gui-send-warning',parent:MAIN,modalScope:'application',title:'BOGUI',kind:'warning',
    message:host?'Select a command from the list':'Please fill in the host.',captionIcon:null,contentTheme:'classic'});
   return;
  }
  if(host.endsWith('.*')){
   report(targetSweepRows(runtime,host,state.port,state.password));
   return;
  }
  run(command.label,state.host,state.port,main.args.map(n=>n.value.slice(0,1024)));
 }
 function clear(){state.rows=[];state.selected=[];main.output.replaceChildren();wm.changed();}
 function copy(){
  const selected=[...main.output.selectedOptions].map(o=>o.textContent);
  if(!selected.length){
   showMessageBox(wm,{id:'bo-gui-copy-warning',parent:MAIN,modalScope:'application',title:'BOGUI',kind:'warning',
    message:'Select text to copy to clipboard',captionIcon:null,contentTheme:'classic'});
   return;
  }
  runtime.copy(selected.join('\r\n')+'\r\n');
 }
 function bindVirtualEditing(surface,selector='input[type="text"]',options){
  function editClipboard(event,action){
   const input=event.target;
   if(!input.matches?.(selector))return;
   event.preventDefault();
   if(input.dataset.simulatedPassword==='true'||(input.readOnly&&action!=='copy'))return;
   const start=input.selectionStart,end=input.selectionEnd;
   if(action==='copy'||action==='cut'){
    if(start===end)return;
    runtime.copy(input.value.slice(start,end));
    if(action==='copy')return;
   }
   const available=input.maxLength<0?16384:Math.max(0,input.maxLength-(input.value.length-end+start));
   const pasted=action==='paste'?runtime.paste().slice(0,available):'';
   const insertion=input.tagName==='TEXTAREA'?pasted.replace(/\r\n/g,'\n'):pasted.replace(/[\r\n]/g,'');
   if(action==='paste'&&!insertion)return;
   input.setRangeText(insertion,start,end,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  for(const action of ['copy','cut','paste'])surface.addEventListener(action,event=>editClipboard(event,action),options);
  surface.addEventListener('keydown',event=>{
   if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
   const action={x:'cut',c:'copy',v:'paste'}[event.key.toLowerCase()];if(action)editClipboard(event,action);
  },options);
 }
 const editing=new AbortController();
 bindVirtualEditing(wm.stage,'.xp-notepad .notepad-text',{signal:editing.signal});
 function labelArguments(){
  const command=commands.find(c=>c.label===main.command.value);
  main.args.forEach((input,i)=>{
   const caption=command?.guiFields[i]||'Unused';
   const share=command?.label==='Export add'&&i===1;
   if(input.dataset.shareArgument==='true'&&!share){
    input.value=redactShareArgument(input.value);
    setSimulatedPassword(input,false);
    delete input.dataset.shareArgument;
   }
   const secret=caption==='Password';
   if(input.dataset.simulatedPassword==='true'&&!secret&&input.dataset.shareArgument!=='true')input.value='';
   if(share)input.dataset.shareArgument='true';
   setSimulatedPassword(input,secret||(share&&redactShareArgument(input.value)!==input.value));
   if(secret||share)input.dataset.sessionExclude='true';else delete input.dataset.sessionExclude;
   main.argGroups[i].firstElementChild.textContent=caption;
   input.setAttribute('aria-label',caption==='Unused'?'Unused argument '+(i+1):caption);
  });
 }
 function openWindow(id,title,width,height,options={}){
  const w=wm.open({id,title,width:Math.min(width,wm.stage.clientWidth),height:Math.min(height,wm.stage.clientHeight),
   icon,captionIcon,contentTheme:'classic',buttonFocus:'classic',processId:MAIN,processName:'BOGUI.EXE',
   className:'xp-dialog bo-window '+(id===MAIN?'bo-gui':''),...options});
  w.sessionRecipe={type:id};w.sessionFieldsReady=true;return w;
 }
 function captionMenu(w){
  const image=w.chrome.querySelector('.window-caption-icon');
  const anchor=el('button',{class:'bo-system-menu',type:'button','aria-label':'BOGUI window menu','aria-haspopup':'menu','aria-expanded':'false'});
  image.replaceWith(anchor);anchor.append(image);
  const item=(label,action,disabled=false)=>el('button',{type:'button',role:'menuitem',text:label,disabled,onclick:action});
  const open=(point)=>{
   const typing=selectedTypingTarget();
   systemMenu=openDesktopMenu(anchor,[item('Restore',()=>wm.toggleMaximize(MAIN),!w.maximized),item('Minimize',()=>wm.minimize(MAIN)),
    item('Maximize',()=>wm.toggleMaximize(MAIN),w.maximized),el('hr'),...(typing?[item('Simulate typing...',()=>openTyping(typing))]:[]),
    item('About Back Orifice...',about),el('hr'),item('Close',()=>wm.close(MAIN))],
    'simulator-menu',{point,onDismiss:()=>{systemMenu=null;}});
   if(systemMenu)systemMenu.handleMenuKey=e=>{if(e.key.toLowerCase()!=='a'||e.ctrlKey||e.metaKey)return false;systemMenu.dismiss();about();return true;};
  };
  anchor.addEventListener('click',()=>open());
  w.chrome.addEventListener('contextmenu',e=>{if(e.target.closest('.window-controls'))return;e.preventDefault();open({x:e.clientX,y:e.clientY});});
  w.node.addEventListener('keydown',e=>{if(e.altKey&&e.code==='Space'){e.preventDefault();e.stopPropagation();open();}});
 }
 function openMain(restoring){
  if(wm.windows.has(MAIN)){wm.restore(MAIN);return wm.windows.get(MAIN);}
  if(!restoring)state.command=pingLabel;
  let stopWatchingFocus;
  const w=openWindow(MAIN,TITLE,400,400,{resizable:true,maximize:true,minWidth:Math.min(340,wm.stage.clientWidth),minHeight:Math.min(260,wm.stage.clientHeight),
   onClose:()=>{captureFields();finishPing();runtime.cancelClientWork(MAIN);stopWatchingFocus?.();artwork.close();main=null;systemMenu?.dismiss();}});
  captionMenu(w);
  const body=el('div',{class:'bo-client bo-surface'});
  bindVirtualEditing(body);
  artwork.open(body,restoring);
  body.append(el('img',{class:'bo-wordmark',src:art('wordmark.png'),alt:'',draggable:false}));
  const speech=el('img',{class:'bo-speech',src:art('speech.png'),alt:'',draggable:false});
  w.node.append(speech);
  // The window manager marks the active BO window. A restored desktop can be
  // in the foreground while keyboard focus is still in the launcher.
  stopWatchingFocus=watchDesktopFocus(focused=>{speech.hidden=!focused;});
  const host=edit('bo-host','Target host',state.host,255),port=edit('bo-port','Port',state.port,5,{inputMode:'numeric'});
  const output=el('select',{id:'bo-output',size:8,multiple:true,'aria-label':'Output','data-session-exclude':'true'},...state.rows.map(option));
  for(const i of state.selected)output.options[i].selected=true;
  // Lay out every option. A native listbox clips its last partial row even if
  // there is room for the label; an outer scrolling viewport paints that row.
  const command=el('select',{id:'bo-command',size:commands.length,'aria-label':'Command'},...commands.map(c=>option(c.label)));command.value=state.command;
  const commandViewport=el('div',{id:'bo-command-viewport','data-scrollbar-viewport':'','data-scrollbar-theme':'desktop',tabIndex:-1},command);
  const logging=el('input',{type:'checkbox',id:'bo-logging',checked:state.logging});
  const logName=edit('bo-log-name','Log file name',state.logName,255),password=edit('bo-password','Password',state.password,128,{type:'password','data-session-exclude':'true'});
  const args=state.args.map((v,i)=>edit('bo-arg-'+(i+1),'Argument '+(i+1),v,1024));
  const argGroups=args.map((_,i)=>group('Unused','bo-arg-group-'+(i+1)));
  // Source template order also determines native keyboard traversal.
  body.append(push('SEND',send,{id:'bo-send'}),push('EXIT',()=>wm.requestClose(MAIN),{id:'bo-exit'}),group('Target host:port','bo-target-group'),host,
   output,group('Command','bo-command-group'),commandViewport,el('label',{class:'bo-log-toggle'},logging,'Log to file:'),logName,
   argGroups[0],args[0],argGroups[1],args[1],push('Clear',clear,{id:'bo-clear'}),push('Ping...',()=>pingRun?cancelPing():openPing(),{id:'bo-ping'}),
   el('span',{class:'bo-colon',text:':','aria-hidden':'true'}),port,group('Password','bo-password-group'),password,push('Copy',copy,{id:'bo-copy'}));
  w.content.append(body);main={w,host,port,output,command,logging,logName,args,argGroups,password};labelArguments();
  function useProcessRow(){
   if(command.value!=='Process kill'||output.selectedOptions.length!==1)return;
   const match=/^\s*(\d+)\s+[A-Za-z]:\\/.exec(output.selectedOptions[0].textContent);
   if(match)args[0].value=match[1];
  }
  let previousCommand=command.value;
  args[1].addEventListener('input',()=>{
   if(args[1].dataset.shareArgument==='true'){
    const masked=redactShareArgument(args[1].value)!==args[1].value;
    setSimulatedPassword(args[1],masked);
   }
  });
  command.addEventListener('change',()=>{
   labelArguments();
   if(command.value!==previousCommand)useProcessRow();
   previousCommand=command.value;
   revealCommand();
  });
  command.addEventListener('keydown',event=>{
   if(event.key!=='PageDown'&&event.key!=='PageUp')return;
   event.preventDefault();
   const step=Math.max(1,Math.floor(command.parentElement.clientHeight/command.options[0].offsetHeight)-1);
   const index=Math.max(0,Math.min(command.length-1,command.selectedIndex+(event.key==='PageDown'?step:-step)));
   if(index!==command.selectedIndex){
    command.selectedIndex=index;
    command.dispatchEvent(new Event('input',{bubbles:true}));
    command.dispatchEvent(new Event('change',{bubbles:true}));
   }
  });
  output.addEventListener('change',useProcessRow);
  command.addEventListener('dblclick',send);
  body.addEventListener('focusin',event=>{
   // Grabbing the scrollbar leaves keyboard navigation on the command list.
   if(event.target===command.parentElement)command.focus({preventScroll:true});
  });
  body.addEventListener('keydown',e=>{
   if(e.target===output&&(e.ctrlKey||e.metaKey)){
    if(e.key.toLowerCase()==='c'){e.preventDefault();copy();}
    if(e.key.toLowerCase()==='a'){e.preventDefault();for(const item of output.options)item.selected=true;}
   }else if(e.key==='Enter'&&!e.isComposing&&!e.target.closest('button')){e.preventDefault();send();}
  });
  output.addEventListener('copy',e=>{e.preventDefault();copy();});
  function revealCommand(alignTop=false){
   const viewport=command.parentElement,current=command.selectedOptions[0];
   if(!current||!viewport.clientHeight)return;
   const scale=command.getBoundingClientRect().height/command.offsetHeight;
   if(!scale)return;
   const row=current.getBoundingClientRect(),top=(row.top-command.getBoundingClientRect().top)/scale;
   const bottom=top+row.height/scale;
   if(alignTop||top<viewport.scrollTop)viewport.scrollTop=top;
   else if(bottom>viewport.scrollTop+viewport.clientHeight)viewport.scrollTop=bottom-viewport.clientHeight;
  }
  revealCommand(true);
  if(pingRun){main.w.content.querySelector('#bo-ping').textContent='Stop pings';schedulePing();}
  return w;
 }
 function launch(){return openMain(false);}
 function selectedTypingTarget(){
  return main&&runtime.virtualTypingTarget({host:main.host.value,port:main.port.value,password:main.password.value});
 }
 function openTyping(target){
  if(!target||target.id!==selectedTypingTarget()?.id)return;
  if(wm.windows.has(TYPING)){wm.restore(TYPING);return wm.windows.get(TYPING);}
  let unsubscribe;
  const w=openWindow(TYPING,'Simulate typing',348,244,{parent:MAIN,modalScope:'application',minimize:false,onClose:()=>unsubscribe?.()});
  w.sessionRecipe={type:TYPING,machine:target.machine};
  w.sessionCapture=()=>({active:target.active()});
  const sample=el('textarea',{id:'bo-typing-text',maxLength:typingTextLimit,rows:3,'data-session-exclude':'true'});
  const key=el('select',{id:'bo-typing-key'},...typingKeys.map(name=>el('option',{value:name,text:'['+name+']'})));
  const status=el('div',{class:'bo-typing-status',role:'status'});
  const sendText=push('Send text',()=>submit('text'),{id:'bo-typing-send'});
  const sendKey=push('Send key',()=>submit('key'),{id:'bo-typing-send-key'});
  function updateSession(){
   const active=target.active();
   sendText.disabled=sendKey.disabled=!active;
   if(!active)status.textContent='This typing session has ended.';
   return active;
  }
  function submit(kind){
   if(!updateSession())return;
   if(target.id!==selectedTypingTarget()?.id){status.textContent='The selected target has changed.';return;}
   const value=kind==='text'?sample.value:key.value;
   if(!value){status.textContent='Enter sample text to send.';focusSimulatedControl(sample,wm.stage);return;}
   if(!target.send(kind,value)){
    if(updateSession())status.textContent='The simulated log could not accept this input.';
    return;
   }
   if(kind==='text'){sample.value='';focusSimulatedControl(sample,wm.stage);}
   status.textContent=kind==='text'?'Sample text sent.':'['+value+'] sent.';
  }
  const surface=el('div',{class:'bo-surface bo-typing'},
   el('div',{text:'Typing sample - Notepad ('+target.address+')'}),
   el('label',{htmlFor:sample.id,text:'Sample text'}),sample,sendText,
   el('label',{htmlFor:key.id,text:'Special key'}),key,sendKey,
   status,push('Close',()=>wm.close(TYPING)));
  bindVirtualEditing(surface,'#bo-typing-text');
  w.content.append(surface);unsubscribe=wm.subscribe(updateSession);focusSimulatedControl(sample,wm.stage);return w;
 }
 function about(){
  if(wm.windows.has(ABOUT)){wm.restore(ABOUT);return wm.windows.get(ABOUT);}
  const w=openWindow(ABOUT,'About Back Orifice...',468,450,{parent:MAIN,modalScope:'application',minimize:false});
  const close=push('F33R',()=>wm.close(ABOUT),{class:'xp-button bo-f33r'});
  w.content.append(el('div',{class:'bo-surface bo-about'},close,el('p',{class:'bo-credits',text:'Cult of the Dead Cow\npresents\nBack Orifice\nRemote Administration System'}),
   el('p',{class:'bo-contact',text:'www.cultdeadcow.com\nbo@cultdeadcow.com'})));
  focusSimulatedControl(close,wm.stage);return w;
 }
 function warning(message){
  const w=showMessageBox(wm,{id:'bo-gui-ping-warning',parent:PING,modalScope:'application',title:'Ping list',kind:'warning',message,icon,contentTheme:'classic'});
  w.sessionRecipe={type:'bo-ping-warning',message};
 }
 function restoreFilePicker(){
  let initialFolder=DOCUMENTS_PATH;
  if(ping.file.value){try{initialFolder=parentPath(ping.file.value)||DOCUMENTS_PATH;}catch{ /* Keep the modeled starting folder for an incomplete path. */ }}
  const w=virtualFilePicker(wm,{id:PICKER,parent:PING,fileSystem,folder:'C:\\',folderLabel:'C:',allowNavigation:true,
   initialFolder,typeLabel:'Text files',acceptFile:entry=>typeof entry.content==='string',
   onAccept:path=>{ping.file.value=path;wm.changed();return true;}});
  w.sessionRecipe={type:PICKER};return w;
 }
 function confirmList(){
  const editor=wm.windows.get(PING_EDITOR);
  if(!editor||!ping)return;
  if(wm.windows.has(PING_CONFIRM)){wm.restore(PING_CONFIRM);return wm.windows.get(PING_CONFIRM);}
  const input=editor.refs.get('hostList');
  const confirm=showMessageBox(wm,{id:PING_CONFIRM,parent:PING_EDITOR,modalScope:'application',title:'Notepad',kind:'warning',
   message:'Save this address list for the simulated Ping test?',buttons:['Yes','No','Cancel'],
   onChoice(choice){
    if(choice==='Cancel'){focusSimulatedControl(input,wm.stage);return;}
    if(choice==='Yes'){
     ping.memory=state.ping.memory=pingMemory(input.value);
     ping.file.value=PING_MEMORY_FILE;
    }
    wm.close(PING_EDITOR);
    focusSimulatedControl(ping.file,wm.stage);
    wm.changed();
   }});
  confirm.sessionRecipe={type:PING_CONFIRM};
  return confirm;
 }
 function findList(){
  if(!ping)return;
  if(wm.windows.has(PING_EDITOR)){wm.restore(PING_EDITOR);return wm.windows.get(PING_EDITOR);}
  const content=ping.memory??[NETWORK_IDENTITY.ip,'127.0.0.1','192.0.2.1','bad','---bad--','0.0.0.0'].join('\n');
  const editor=new Notepad(wm,{id:PING_EDITOR,title:'Ping list - Notepad',content,icon:'/shared/windows-xp/hires/notepad.png',
   windowOptions:{parent:PING,modalScope:'application',taskbar:false,processId:MAIN,onRequestClose:confirmList}}).launch();
  editor.sessionRecipe={type:PING_EDITOR};
  const input=editor.content.querySelector('textarea');
  input.id='bo-ping-editor-text';input.maxLength=memoryLimit;
  editor.refs.set('hostList',input);
  editor.node.addEventListener('keydown',event=>{
   if(event.altKey&&event.key==='F4'){event.preventDefault();event.stopPropagation();wm.requestClose(PING_EDITOR);}
  });
  return editor;
 }
 function pausePingTimer(){
  if(pingTimer!==null)clearTimeout(pingTimer);
  pingTimer=null;
 }
 function finishPing(){
  pausePingTimer();pingRun=null;pingPassword='';
  if(main)main.w.content.querySelector('#bo-ping').textContent='Ping...';
 }
 function cancelPing(){
  finishPing();report(['*** Ping sweep canceled.']);
 }
 function pingDescription(file,host){
  if(file===PING_MEMORY_FILE)return '';
  try{
   const folder=parentPath(resolveCommandPath(file,DESKTOP_PATH));
   const prefix=host.slice(0,host.lastIndexOf('.')+1);
   const match=fileSystem.list(folder).find(entry=>entry.kind==='file'&&entry.name.startsWith(prefix));
   return match?fileSystem.readText(match.path)?.split(/[\r\n]/,1)[0]:'';
  }catch{return '';} // A drive can disappear while a list is running.
 }
 function schedulePing(){
  if(!pingRun||pingSuspended||pingTimer!==null||!main)return;
  pingTimer=setTimeout(()=>{
   pingTimer=null;
   const rows=pingRun.advance(runtime,pingPassword,pingDescription);
   if(pingRun.finished)finishPing();
   report(rows);
   // Even a blank record advances the checkpoint.
   wm.changed();schedulePing();
  },35);
 }
 function submitPing(){
  captureFields();
  const p={file:ping.file.value,column:ping.column.value,count:ping.count.value,sweep:ping.sweep.checked,memory:ping.memory};
  const column=Number(p.column),count=Number(p.count);
  if(!/^\d+$/.test(p.column)||column<1||column>99){warning('Please enter an integer between 1 and 99.');return;}
  if(!/^\d+$/.test(p.count)||count<1||count>9){warning('Please enter an integer between 1 and 9.');return;}
  let contents;
  if(p.file===PING_MEMORY_FILE)contents=p.memory;
  else if(p.file){
   try{contents=fileSystem.readText(resolveCommandPath(p.file,DESKTOP_PATH));}catch{/* Unavailable virtual path. */}
  }
  state.ping=p;wm.close(PING);
  pingRun=createPingListRun({...p,contents,column,count,port:state.port});
  if(!pingRun){report(['*** Unable to open ip list file: '+p.file]);return;}
  pingPassword=state.password;
  main.w.content.querySelector('#bo-ping').textContent='Stop pings';
  report([pingRun.beginning]);schedulePing();
 }
 function openPing(restoring=false){
  if(wm.windows.has(PING)){wm.restore(PING);return wm.windows.get(PING);}
  const w=openWindow(PING,'Ping list',290,190,{parent:MAIN,modalScope:'application',minimize:false,onClose:()=>{ping=null;}});
  if(!restoring)state.ping={file:'',column:'1',count:'1',sweep:true,memory:state.ping.memory};
  const surface=el('div',{class:'bo-surface bo-ping-list'}),p=state.ping;
  artwork.openPing(surface,restoring===true);
  // MS Sans Serif 8-point template. Keep the original Win32 dialog-unit grid.
  const at=(node,x,y,width,height)=>placeControl(node,Math.round(x*1.5),Math.round(y*1.625),Math.round(width*1.5),Math.round(height*1.625));
  const field=(id,label,value,len,attrs)=>edit('bo-ping-'+id,label,value,len,attrs);
  const file=field('file','Host list',p.file,260),column=field('column','Col',p.column,2,{inputMode:'numeric'}),count=field('count','#Pngs',p.count,2,{inputMode:'numeric'});
  const sweep=el('input',{id:'bo-ping-sweep',type:'radio',name:'bo-ping-type',checked:p.sweep});
  const single=el('input',{id:'bo-ping-single',type:'radio',name:'bo-ping-type',checked:!p.sweep});
  const ok=push('OK',submitPing),cancel=push('Cancel',()=>wm.close(PING));
  surface.append(at(ok,130,7,50,14),at(cancel,130,24,50,14),at(group('Host list'),7,7,114,25),at(file,13,15,82,14),
   at(push('Find...',findList),96,16,22,11),at(group('Col'),7,35,27,24),at(column,13,43,18,13),at(group('#Pngs'),40,35,24,24),
   at(count,43,43,18,13),at(group('Type of ping'),70,36,69,28),at(el('label',{},sweep,'Sweep subnet'),75,45,57,8),
   at(el('label',{},single,'Single Address'),75,52,61,9));
  bindVirtualEditing(surface);w.content.append(surface);ping={file,column,count,sweep,memory:p.memory};surface.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&!e.target.closest('button')){e.preventDefault();submitPing();}});
  wm.rememberButtonFocus(w,ok);focusSimulatedControl(file,wm.stage);return w;
 }
 function restoreWindow(saved){
  if(!saved)return false;
  if(saved.id===MAIN){openMain(true);return true;}
  if(!wm.windows.has(MAIN))return false;
  if(saved.id===ABOUT){about();return true;}
  if(saved.id===TYPING){
   const target=selectedTypingTarget();
   return Boolean(saved.data?.active===true&&target&&target.machine===saved.recipe?.machine&&openTyping(target));
  }
  if(saved.id===PING){openPing(true);return true;}
  if(saved.id===PICKER&&wm.windows.has(PING)){restoreFilePicker();return true;}
  if(saved.id===PING_EDITOR&&wm.windows.has(PING)){findList();return true;}
  if(saved.id===PING_CONFIRM&&wm.windows.has(PING_EDITOR)){confirmList();return true;}
  if(saved.id==='bo-gui-ping-warning'&&wm.windows.has(PING)){warning(text(saved.recipe?.message,1024));return true;}
  return false;
 }
 return {launch,
  suspend(){artwork.suspend();pingSuspended=true;pausePingTimer();},
  resume(){artwork.resume();pingSuspended=false;schedulePing();},
  snapshot(){captureFields();const saved=readState(state);delete saved.password;return {...saved,artwork:artwork.snapshot(),pingRun:!pingPassword&&pingRun?pingRun.snapshot():undefined};},
  restore(data){finishPing();state=readState(data);pingRun=createPingListRun(data?.pingRun);artwork.restore(data?.artwork);},restoreWindow,
  dispose(){editing.abort();systemMenu?.dismiss();if(wm.windows.has(MAIN))wm.close(MAIN);}};
}
