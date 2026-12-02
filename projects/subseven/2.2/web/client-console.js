import {el,menu,place,surface,frameArea} from './controls.js';
import {ConsoleModel,maskConsoleCommand,splitConsoleCommands,unquote} from './console-model.js';

const id='client-window-Console';
const parameterCommands={
 setclipboardtext:['Clipboard','DoSetClipboard','CLIPBRD'],settime:['TimeDate','DoSetTime','td_eb1'],setdate:['TimeDate','DoSetDate','td_eb2'],
 openbrowser:['Browser','DoOpenBrowser','URL'],rmdisplay:['rmpage','rmmessage','rmmsg'],
};
const directCommands=['GetResolutions','RestoreWindowsColors','ReverseMouseButtons','RestoreMouseButtons','GetPortRedirect','RemovePortRedirect','DisableFTPServer','ClearClipboard','GetScreenSaverPassword','GetCachedPasswords','GetRASPasswords','GetICQPasswords','GetAIMPasswords','rmclose','rmstop','rmstart'];
const helpText='Local: connect [host] [port], disconnect, open <window>, clear, help\n'+
 'Information: GetPCInfo, GetMorePCInfo, GetHomeInfo, RefreshWindows, RefreshProcesses, RefreshFiles [path], NetStat\n'+
 'Data: GetClipboardText, SetClipboardText <text>, GetTimeAndDate, SetTime HH:MM, SetDate YYYY:MM:DD, GetVolumeSettings, SetVolumeSettings <wave> <synth> <cd>\n'+
 'Services: OpenBrowser <url>, StartAppRedirect <port>, StopAppRedirect, EnableFTPServer <port> <users> <folder>?<password>, DisableFTPServer\n'+
 'Server: ChangePort <port>, ChangePass [password], RestartServer, CloseServer, RemoveServer\n'+
 'Matrix: StartMatrix <0|1> <background> <text color> <message>, AddToMatrix <text>, GetMatrixData, rmopen, rmdisplay <text>, rmclose\n'+
 'Other: ListPlugins, GetPluginCommands, GetDownloadStatus, DoWebDownload, StartScanner, StopScan\n'+
 'The commands on implemented SubSeven pages also work here. Up/Down recalls command history.';

export class ClientConsole{
 constructor(client){this.client=client;this.reset();}
 attach(w){
  w.node.classList.add('sub7-console');const old=w.get('con'),input=w.get('FlatEdit1');
  const output=el('div',{class:'sub7-console-output xp-scrollable',role:'log','aria-label':'SubSeven console output','aria-live':'off',tabIndex:0});
  output.style.cssText=old.style.cssText;output.dataset.control='con';surface(output,'console');surface(input,'console-input');old.replaceWith(output);w.refs.set('con',output);
  input.setAttribute('aria-label','Console command');input.maxLength=4096;input.autocomplete='off';input.spellcheck=false;
  w.onResize=(width,height)=>{const frame=frameArea(width,height),inputTop=height-frame.bottom-18;place(output,frame.left,frame.top,frame.width,inputTop-frame.border-frame.top);place(input,frame.left,inputTop,frame.width,18);};w.onResize(w.width,w.height);
  output.addEventListener('contextmenu',event=>{event.preventDefault();const selection=String(window.getSelection()||'');menu([
   {label:'copy',disabled:!selection,action:()=>this.copy(selection)},
   {label:'copy everything',action:()=>this.copy(this.model.text())},'-',
   {label:'clear console',action:()=>this.clear()},'-',
   {label:'logging...',action:()=>{const preferences=this.client.windows.open('Preferences');preferences?.get('TabControl')?.querySelectorAll('[role="tab"]')[3]?.click();}}
  ],output,{point:{x:event.clientX,y:event.clientY},theme:'sub7'});});
  input.addEventListener('keydown',event=>{
   if(event.key==='Enter'){event.preventDefault();const value=input.value;input.value='';this.dispatch(value);}
   if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();input.value=event.key==='ArrowUp'?this.model.previous(input.value):this.model.next();input.setSelectionRange(input.value.length,input.value.length);}
  });
  w.sessionCapture=()=>({draft:input.value,scrollTop:output.scrollTop});w.sessionRestore=s=>{input.value=typeof s?.draft==='string'?s.draft.slice(0,4096):'';this.render();if(Number.isFinite(s?.scrollTop))output.scrollTop=s.scrollTop;};
  this.render();input.focus();return w;
 }
 copy(text){navigator.clipboard?.writeText(text).catch(()=>{});}
 append(text,kind){this.model.add(text,kind);this.render();}
 sent(command){for(const line of String(command).split(/\r?\n/).filter(Boolean))this.append('sending command "'+maskConsoleCommand(line)+'"...','command');}
 received(text){this.append(text,'reply');}
 status(text){
  text=String(text).replace(/\r\n?/g,'\n');const last=this.model.rows.at(-1);if(last?.kind==='reply'&&last.text===text.slice(0,32768))return;
  // Existing controllers sometimes log the same outgoing command themselves.
  if(/^sending command "/.test(text)&&last?.kind==='command'&&last.text.replace(/\.\.\.$/,'')===String(text).replace(/\.\.\.$/,''))return;
  this.append(text,/^(no file specified|starting remote scanner\.{0,3}|remote scanner results received)$/.test(text)?'script':'status');
 }
 macro(command){if(/^Do[A-Z]|^FTP_ON$|^START_PR$|^StartScanner$/.test(command))this.append('sending "'+command+'" commands...','command');}
 render(){
  const w=this.client.wm.windows.get(id),output=w?.get('con');if(!output||output.tagName==='TEXTAREA')return;
  const atBottom=output.scrollHeight-output.clientHeight-output.scrollTop<24,selected=typeof window!=='undefined'?window.getSelection():null;
  const hasSelection=selected&&!selected.isCollapsed&&output.contains(selected.anchorNode);
  const rows=this.model.rows,lastId=Number(output.lastElementChild?.dataset.row||0),firstId=rows[0]?.id||0;
  for(const child of [...output.children])if(Number(child.dataset.row)<firstId||!rows.length)child.remove();
  for(const row of rows)if(row.id>lastId)output.append(el('div',{class:'sub7-console-line console-'+row.kind,'data-row':row.id,text:row.text}));
  if(atBottom&&!hasSelection)output.scrollTop=output.scrollHeight;
 }
 clear(){this.model.clear();this.render();this.client.wm.changed();}
 reset(){this.model=new ConsoleModel();this.model.add('SubSeven 2.2 console');this.model.add(new Date().toLocaleString()+', local ip: 127.0.0.1');}
 snapshot(){return this.model.snapshot();}
 restore(saved){if(saved&&typeof saved==='object')this.model.restore(saved);else this.reset();}
 routeAction(command){if(!/^(?:ListPlugins|GetPluginCommands|DoInstallClientPlugin)(?:\s|;|$)/i.test(command))return false;this.dispatch(command);return true;}
 values(page,fields){const values=this.client.pages.get(page)?.values||new Map();for(const [name,value] of Object.entries(fields||{}))if(values.has(name))values.get(name).value=String(value);return values;}
 page(command,page,fields){return this.client.pageAction(command,command,this.values(page,fields));}
 dispatch(value){
  if(this.client.wm.stage.inert)return;
  let commands;try{commands=splitConsoleCommands(value);}catch(error){this.append(error.message,'script');return;}
  if(!commands.length)return;this.model.remember(String(value).trim());
  for(const command of commands){try{this.execute(command);}catch(error){this.append('error: '+error.message,'script');}}
  this.client.wm.changed();
 }
 execute(command){
  const c=this.client,match=/^(\S+)(?:\s+([\s\S]*))?$/.exec(command),name=match[1].toLowerCase(),arg=unquote((match[2]||'').trim());
  if(name==='clear'||name==='cls'){this.clear();return;}
  if(name==='help'||name==='?'){this.append(helpText,'script');return;}
  if(name==='connect'){
   if(c.connection){this.status('already connected.');return;}
   const parts=arg.split(/\s+/).filter(Boolean);if(parts.length>2||parts[1]&&!/^\d{1,5}$/.test(parts[1]))throw Error('Usage: connect [host] [port]');
   if(parts[0])c.host=c.hostInput.value=parts[0];if(parts[1])c.port=c.portInput.value=parts[1];c.connect();return;
  }
  if(name==='disconnect'){if(c.connection)c.disconnect();else this.status('disconnected.');return;}
  if(name==='open'){c.action(command,command);return;}
  if(!c.connection){this.status("not connected, can't send command.");return;}
  if(!['getplugincommands','doinstallclientplugin'].includes(name)&&c.authorize?.(command,{preflight:true})===false)return;
  if(Object.hasOwn(parameterCommands,name)){const [page,action,field]=parameterCommands[name];return this.page(action,page,{[field]:arg});}
  if(name==='text2speech')return this.page(arg?'DoT2S':'Text2Speech','Text2SpeechManager',{t2s_memo:arg});
  const queryPages={getclipboardtext:'Clipboard',gettimeanddate:'TimeDate',getvolumesettings:'VolumeSettings'};
  if(Object.hasOwn(queryPages,name))return this.page({getclipboardtext:'GetClipboardText',gettimeanddate:'GetTimeAndDate',getvolumesettings:'GetVolumeSettings'}[name],queryPages[name]);
  if(name==='setvolumesettings'){
   const levels=arg.split(/\s+/);if(levels.length!==3||levels.some(n=>!/^\d{1,3}$/.test(n)||Number(n)>255))throw Error('Usage: SetVolumeSettings <0..255> <0..255> <0..255>');
   return this.page('DoSetVolumeSettings','VolumeSettings',Object.fromEntries(levels.map((n,i)=>['vol_Spin'+(i+1),n])));
  }
  const information={getpcinfo:'GetPCInfo',pcinfo:'pcinfo',getmorepcinfo:'GetMorePCInfo',gethomeinfo:'GetHomeInfo',netstat:'NetStat',getdownloadstatus:'GetDownloadStatus'};
  if(Object.hasOwn(information,name))return c.action(information[name],command);
  if(name==='dowebdownload')return this.page('DoWebDownload','WebDownload');
  if(name==='downloadfilefromweb'){if(arg)throw Error('This demonstration uses the fixed URL and destination on the web download page. Use DoWebDownload.');return this.page('DoWebDownload','WebDownload');}
  if(name==='startscan'){
   const fields=arg.split(/\s+/);if(fields.length!==4)throw Error('Usage: StartScan <start IP> <end IP> <port> <delay>');
   return this.page('StartScanner','RemoteScanner',Object.fromEntries(fields.map((value,i)=>[['scan_ip1','scan_ip2','scan_port','scan_delay'][i],value])));
  }
  const refresh={refreshwindows:['WinM','captureWindows'],refreshprocesses:['Processes','captureProcesses'],refreshfiles:['FileM','captureFiles']}[name];
  if(refresh){const existed=c.wm.windows.has('client-window-'+refresh[0]),w=c.windows.open(refresh[0]);if(name==='refreshfiles'&&arg)return w.visitPath(arg);if(existed){w.refreshMachine?.();w[refresh[1]]?.();}return;}
  if(name==='startappredirect'){if(!/^\d{1,5}$/.test(arg)||+arg<1||+arg>65535)throw Error('Usage: StartAppRedirect <1..65535>');return this.page('AppRedirectEnable','AppRedirect',{AppRedirectPort:arg});}
  if(name==='stopappredirect')return this.page('AppRedirectDisable','AppRedirect');
  if(name==='enableftpserver'){
   const ftp=/^(\d{1,5})\s+(\d{1,3})\s+(.+?)(?:\?([^?]*))?$/.exec(arg);if(!ftp)throw Error('Usage: EnableFTPServer <port> <users> <folder>?<password>');
   return this.page('FTP_ON','FTPServer',{ftp_port:ftp[1],ftp_users:ftp[2],ftp_folder:unquote(ftp[3]),ftp_password:ftp[4]||''});
  }
  if(name==='changeport'){
   const port=c.serverOptions.validatePort(c.connection.id,arg),server=c.connection.id;if(c.wireCommand('ChangePort '+port)===false)return;c.wireReply('server port changed to '+port+'.');c.disconnect();c.servers.changePort(server,port);c.log('server port changed to '+port+'.',false);return;
  }
  if(name==='changepass'){if(arg.length>1024)throw Error('Password is too long.');if(c.wireCommand('ChangePass '+arg)===false)return;c.servers.setPassword(c.connection.id,arg);c.log(arg?'server password changed.':'server password removed.');return;}
  if(name==='restartserver')return c.serverOptions.action('RestartServer');
  if(name==='closeserver'||name==='removeserver')return c.serverOptions.action(name==='closeserver'?'DoCloseServer':'DoRemoveServer');
  if(name==='listplugins')return c.plugins.list();
  if(name==='loadplugin')return c.plugins.add(arg);
  if(name==='unloadplugin'){if(!/^\d+$/.test(arg))throw Error('Usage: UnLoadPlugin <index>');const plugin=c.plugins.rows()[Number(arg)];return plugin&&c.plugins.remove([plugin.name]);}
  if(name==='doinstallclientplugin'){this.macro('DoInstallClientPlugin');this.append('no file specified','script');return;}
  if(name==='getplugincommands'){
   this.append('"SubSeven fun1 plugin v.1.0" commands:\r\nStartMatrix [0/1] [background] [text] [start_text]\r\nAddToMatrix [text]\r\nGetMatrixData');return;
  }
  if(name==='startmatrix'){
   const matrix=/^([01])\s+(\d+)\s+(\d+)\s+([\s\S]+)$/.exec(arg);if(!matrix)throw Error('Usage: StartMatrix <0|1> <background> <text color> <message>');
   if(+matrix[2]>0xffffff||+matrix[3]>0xffffff)throw Error('Matrix colors must be decimal values from 0 to 16777215.');
   const intent=c.matrix?.intent;
   if(c.plugins?.require(command,()=>{if(c.matrix?.intent===intent)this.execute(command);})===false)return;
   const color=n=>'#'+[n&255,n>>8&255,n>>16&255].map(v=>v.toString(16).padStart(2,'0')).join('');
   // The first flag marks the original localhost connection; both 0 and 1
   // start Matrix. StopMatrix is its separate command.
   if(c.wireCommand(command)===false)return;return c.matrix.start(this.values('TheMatrix',{MX_COL2:color(+matrix[2]),MX_COL1:color(+matrix[3]),MX_MEMO:matrix[4]}));
  }
  if(name==='stopmatrix'){if(c.authorize?.('StopMatrix')===false)return;return c.matrix.stop();}
  if(name==='addtomatrix'){c.matrix.model.clientDraft=arg;return c.matrix.send();}
  if(name==='getmatrixdata'){if(c.plugins?.require('GetMatrixData',()=>this.execute(command))===false)return;if(c.wireCommand('GetMatrixData')===false)return;c.wireReply('Matrix '+(c.matrix.model.draft||''));return;}
  if(name==='rmopen')return c.realisticMatrix.start();
  if(name==='setmousetrail'){if(!/^\d{1,2}$/.test(arg)||+arg>16)throw Error('Usage: SetMouseTrail <0..16>');return this.page('SetMouseTrail $GetData(mbspin)','Mouse',{mbspin:arg});}
  if(/^(setdesktop|setstartbutton|setclock|settaskbar|setmonitor|setspeaker|setcdrom|setctrlaltdel|setnumlock|setcapslock|setscrolllock)$/.test(name)){
   if(!/^[01]$/.test(arg))throw Error('Use 0 or 1 for this command.');const canonical=['SetDesktop','SetStartButton','SetClock','SetTaskBar','SetMonitor','SetSpeaker','SetCDROM','SetCtrlAltDel','SetNumLock','SetCapsLock','SetScrollLock'].find(x=>x.toLowerCase()===name);return c.pageAction(canonical+' '+arg,command);
  }
  if(name==='restartcomputer'){if(!/^[1-5]$/.test(arg))throw Error('Usage: RestartComputer <1..5>');return c.pageAction('RestartComputer '+arg,command);}
  const direct=directCommands.find(x=>x.toLowerCase()===name);if(direct&&!arg)return c.pageAction(direct,direct);
  // Resolve the archived button macros to their own page controls; never eval CFG.
  for(const [page,controls]of Object.entries(c.data.pages))for(const control of controls)if(control.type==='Button'&&control.args.at(-1).trim().toLowerCase()===command.toLowerCase())return this.page(control.args.at(-1),page);
  if(c.wireCommand(command)===false)return;c.wireReply('unknown command: '+match[1]);
 }
}
