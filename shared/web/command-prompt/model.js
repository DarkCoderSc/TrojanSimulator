import {DESKTOP_ACCOUNT} from '../desktop-account.js';
import {resolveCommandPath,rootPath,PROFILE_PATH} from '../filesystem/model.js';
import {storedSharePath,displayedSharePath} from '../filesystem/network-shares.js';
import {netstatRows,formatCommandNetstat} from '../network-status.js';
import {formatIpconfig} from '../network-identity.js';
import {runTaskCommand,TASK_HELP} from './task-commands.js';

export const CMD_VERSION='Microsoft Windows XP [Version 5.1.2600]\n(C) Copyright 1985-2001 Microsoft Corp.';
const DEFAULT_COLOR='07';
const COLOR_PALETTE=['#000000','#000080','#008000','#008080','#800000','#800080','#808000','#c0c0c0','#808080','#0000ff','#00ff00','#00ffff','#ff0000','#ff00ff','#ffff00','#ffffff'];
const savedColor=value=>typeof value==='string'&&/^[0-9a-f]{2}$/i.test(value)&&value[0].toUpperCase()!==value[1].toUpperCase()?value.toUpperCase():DEFAULT_COLOR;
const HELP={
 ...TASK_HELP,
 ipconfig:'IPCONFIG [/ALL]       Show the simulated LAN adapter and IP address.',
 help:'HELP [command]        Show this list, or help for one command.',
 debug:'DEBUG                Open the desktop Component Tester for message boxes, tray balloons and progress bars.',
 cd:'CD [/D] [path]        Show or change directory. CD . stays here; CD .. goes up.\n                     CD \\ returns to the current drive or share root.\n                     Quotes allow spaces in paths; Z: switches to a mapped drive.',
 dir:'DIR [path or mask]    List files (for example DIR *.txt or DIR "My Documents").\n  /B names only   /W columns   /S include subfolders   /P pause each page\n  /A all entries  /A:D folders /A:-D files  /O:N name  /O:-N reverse name\n  /O:S size       /O:E type    /O:D date   /O:G folders first   /L lowercase',
 ftp:'FTP [host]           Enter the simulated FTP client; type HELP there for commands.\n                     Enable FTP in SubSeven, then OPEN localhost <port>.',
 telnet:'TELNET [host] [port]  Connect to a simulated TCP service (default: 23).\n                     Speak FTP or HTTP on their ports, or use App Redirect\n                     for a remote shell. CTRL+] opens the Telnet control prompt.',
 nc:null, // The local desktop's service supplies its command summary and option list.
 netstat:'NETSTAT [-a] [-n] [-p TCP|UDP]  Show simulated connections and listening ports.\n                     Results are a snapshot; run again to refresh. All entries\n                     are numeric; -a and -n are accepted for XP compatibility.',
 type:'TYPE filename        Display the contents of a text file. Quote paths with spaces.',
 cls:'CLS                  Clear the screen.',
 color:'COLOR [BF]           Set this console\'s background (B) and foreground (F).\n                     Use one hexadecimal digit for foreground on black.\n                     COLOR without arguments restores black and white (07).\n\n0 Black       8 Gray\n1 Blue        9 Light blue\n2 Green       A Light green\n3 Aqua        B Light aqua\n4 Red         C Light red\n5 Purple      D Light purple\n6 Yellow      E Light yellow\n7 White       F Bright white\n\nExamples: COLOR 1F, COLOR A, COLOR\nInvalid or matching colors leave the display unchanged and set ERRORLEVEL\nto 1. A successful change sets it to 0; ECHO %ERRORLEVEL% shows the result.',
 ver:'VER                  Show the Windows version.',
 echo:'ECHO [text]          Display a line of text.',
 exit:'EXIT                 Close this Command Prompt window.'
};
const localDesktopCommands=['debug','ftp','telnet'];
const FTP_HELP='Commands available in this simulated FTP client:\n\nopen <host> [port]  Connect to localhost, loopback or the IPCONFIG LAN address (default port: 21).\nuser <name>        Log in with any username and the SubSeven FTP password.\npwd                Show the remote directory.\ncd <folder>        Change remote directory; cd .. goes up.\ndir [path/mask]    List remote files; ls lists names only.\nlcd [folder]       Show or change the local directory.\nstatus             Show connection status.\nclose              Disconnect, staying in FTP.\nbye / quit         Leave FTP and return to Command Prompt.\nhelp / ?           Show this help.\n\nFirst enable FTP in SubSeven. Its folder becomes the FTP root (/).\nAfter OPEN, enter a username (for example anonymous), then the configured\nFTP password. If no password was set, just press Enter at Password:.\n';
const tokens=text=>text.match(/"[^"]*"|[^\s]+/g)?.map(s=>s.replace(/^"|"$/g,''))||[];
const taskUtility=name=>/^(?:(?:c:\\windows|%systemroot%|%windir%)\\system32\\)?(tasklist|taskkill)(?:\.exe)?$/i.exec(name)?.[1].toLowerCase();
const ncName = /^(?:nc|netcat)(?:\.exe)?$/i;
const ncInvocation = /^\s*(?:"(?:nc|netcat)(?:\.exe)?"|(?:nc|netcat)(?:\.exe)?)(?=$|\s|[<>])(.*)$/i;
export function wildcard(mask){
 if(mask==='*.*')mask='*';
 mask=mask.toLowerCase();
 // Match literal DOS names without compiling user-controlled regular expressions.
 return {test(value){
  value=value.toLowerCase();let i=0,j=0,star=-1,retry=0;
  while(i<value.length){
   if(mask[j]==='?'||mask[j]===value[i]){i++;j++;}
   else if(mask[j]==='*'){star=j++;retry=i;}
   else if(star>=0){j=star+1;i=++retry;}else return false;
  }
  while(mask[j]==='*')j++;return j===mask.length;
 }};
}
const bytes=n=>Math.max(0,Number(n)||0).toLocaleString('en-US');
const date=e=>{const d=new Date(e.modified||'2004-08-04T12:00:00Z');return Number.isFinite(d.getTime())?d:new Date('2004-08-04T12:00:00Z');};
const stamp=e=>{const d=date(e);return `${String(d.getUTCMonth()+1).padStart(2,'0')}/${String(d.getUTCDate()).padStart(2,'0')}/${d.getUTCFullYear()}  ${String(d.getUTCHours()%12||12).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')} ${d.getUTCHours()<12?'AM':'PM'}`;};
const bounded=s=>typeof s==='string'?s.slice(0,1024):'';
const STARTUP=CMD_VERSION+'\n\nType HELP for available commands, or HELP <command> for specific help.\n\n';
const TELNET_HELP='open <host> [port]  Connect to a local listener or registered simulated website (default: 23).\nclose              Close the current connection.\nquit / q           Return to Command Prompt.\nstatus             Show connection status.\nhelp / ?           Show this help.\n\nCTRL+] returns here from a connection; Enter resumes it.\nFTP: USER, PASS, PWD, STAT, HELP. PASV/EPSV opens a separate data port.\nHTTP: GET /path HTTP/1.0 followed by an empty line.\nSubSeven and binary system services do not answer text commands.';

export class CommandModel {
 constructor(fs,ftp,id,telnet=null,remoteShell=false,networkStatus=()=>({}),processCommands=null,netcat=null){this.processCommands=processCommands;this.networkStatus=networkStatus;this.fs=fs;this.ftp=ftp;this.id=id;this.telnet=telnet;this.remoteShell=remoteShell;this.telnetShell=null;this.telnetConnected=false;this.telnetControl=false;this.cwd=PROFILE_PATH;this.mode='cmd';this.login=null;this.host='';this.username='';this.output=STARTUP;this.history=[];this.pages=[];this.color=DEFAULT_COLOR;this.errorLevel=0;this.netcat=remoteShell?null:netcat;this.ncJob=null;}
 write(text){this.output=(this.output+text+'\n').slice(-65536);}
 get colors(){const color=this.mode==='telnet'&&this.telnetShell&&!this.telnetControl?this.telnetShell.color:this.color;return {background:COLOR_PALETTE[parseInt(color[0],16)],foreground:COLOR_PALETTE[parseInt(color[1],16)]};}
 get cwd(){return displayedSharePath(this.workingDirectory);}
 set cwd(path){this.workingDirectory=storedSharePath(path);}
 get prompt(){if(this.ncJob)return '';if(this.mode==='telnet')return this.telnetConnected&&!this.telnetControl?(this.telnetShell?.prompt||this.telnet?.programPrompt?.(this.id)||''):'Microsoft Telnet> ';return this.pages.length?'Press any key to continue . . .':this.login==='user'?`User (${this.host}:(none)): `:this.login==='password'?'Password:':this.mode==='ftp'?'ftp> ':this.cwd+'>';}
 get secret(){return this.login==='password';}
 get paging(){return this.mode==='telnet'&&this.telnetShell&&!this.telnetControl?this.telnetShell.pages.length:this.pages.length;}
 resolve(path){return resolveCommandPath(path,this.cwd);}
 directory(path){const entry=this.fs.stat(this.resolve(path));if(entry?.kind!=='directory')throw Error('The system cannot find the path specified.');return entry.path;}
 displayLine(line){
  if(this.mode!=='cmd'&&!(this.mode==='telnet'&&!this.telnetControl&&(this.telnetShell||this.telnet?.sessions.get(this.id)?.kind==='text-program')))return line;
  const [name,...args]=tokens(line);
  // Remote credentials are unsupported. Keep them out of echoes, history,
  // simulated traffic and saved console drafts.
  return taskUtility(name)&&args.some(arg=>arg.toLowerCase()==='/p')?name+' /P ********':line;
 }
 submit(line){
  line=String(line).slice(0,4096);this.checkConnection();if(this.paging){this.nextPage();return;}
  if(this.ncJob){this.write(line);this.ncJob.stream?.input(line);return;}
  line=this.displayLine(line);
  if(this.mode==='telnet'&&this.telnetConnected&&!this.telnetControl){
   if(this.telnetShell){if(line.trim())this.history=[...this.history,line].slice(-64);return this.remoteCommand(line);}
   return this.rawCommand(line);
  }
  this.write(this.prompt+(this.secret?'':line));
  if(!this.secret&&line.trim()){this.history.push(line);this.history=this.history.slice(-64);}
  let result;
  try{result=this.mode==='telnet'?this.telnetCommand(line):this.mode==='ftp'?this.ftpCommand(line):this.command(line);}catch(e){this.write(e.message);}
  if(this.mode==='cmd'&&!this.pages.length)this.write('');return result;
 }
 command(line){
  // Expand only the modeled XP environment. User-controlled values stay text
  // inside this simulated command interpreter.
  const environment={USERNAME:DESKTOP_ACCOUNT.name,COMPUTERNAME:DESKTOP_ACCOUNT.machineName,USERDOMAIN:DESKTOP_ACCOUNT.machineName,
   USERPROFILE:PROFILE_PATH,HOMEPATH:PROFILE_PATH.slice(2),HOMEDRIVE:PROFILE_PATH.slice(0,2),ERRORLEVEL:String(this.errorLevel)};
  const expand=value=>value.replace(/%(USERNAME|COMPUTERNAME|USERDOMAIN|USERPROFILE|HOMEPATH|HOMEDRIVE|ERRORLEVEL)%/gi,(_,name)=>environment[name.toUpperCase()]);
  const parsed=/^\s*(cd|chdir)(?=\s|\.|\\|\/|$)(.*)$/i.exec(line),[verb='',...args]=tokens(line);
  const name=(parsed?parsed[1]:verb).toLowerCase(),t=args.map(expand),rest=parsed?expand(parsed[2].trim()):t.join(' ');
  if(!name)return;
  const task=taskUtility(name);
  if(task){
   const result=runTaskCommand(task,t,this.processCommands);
   this.errorLevel=result.errorLevel;this.write(result.lines.join('\n'));return;
  }
  const nc=this.netcat&&ncInvocation.exec(line);
  if(nc&&nc[1].trim()!=='/?'){this.startNetcat(line,expand(nc[1].trimStart()));return;}
  if(name==='help'||rest==='/?'){
   const subject=(name==='help'?t[0]:name)?.toLowerCase();
   const available=Object.fromEntries(Object.entries(HELP).filter(([key])=>!this.remoteShell||!localDesktopCommands.includes(key)));
   if(this.netcat)available.nc=this.netcat.help;else delete available.nc;
   this.write(subject?available[taskUtility(subject)||(ncName.test(subject)?'nc':subject==='chdir'?'cd':subject)]||'This command is not simulated.':Object.values(available).map(value=>value.split('\n')[0]).join('\n'));return;
  }
  if(name==='cd'||name==='chdir'){if(!rest)this.write(this.cwd);else this.cwd=this.directory(rest.replace(/^\/d(?:\s+|$)/i,''));return;}
  if(/^[a-z]:$/.test(name)){this.cwd=this.directory(name+'\\');return;}
  if(name==='dir'){this.dir(t);return;}
  if(name==='ipconfig'){if(t.length>1||t.length===1&&t[0].toLowerCase()!=='/all')throw Error('Usage: IPCONFIG [/ALL]');this.write(formatIpconfig(t.length===1));return;}
  if(name==='netstat'){
   let protocol=null;
   for(let index=0;index<t.length;index++){
    const arg=t[index].toLowerCase();
    if(arg==='-p'&&/^(tcp|udp)$/i.test(t[index+1]||'')){protocol=t[++index].toUpperCase();continue;}
    if(!/^-[an]+$/.test(arg))throw Error('Invalid option. Type NETSTAT /? for supported options.');
   }
   const state=typeof this.networkStatus==='function'?this.networkStatus():{};
   this.write(formatCommandNetstat(netstatRows(state),{protocol}));return;
  }
  if(name==='type'){if(!rest)throw Error('The syntax of the command is incorrect.');const file=this.fs.stat(this.resolve(rest));if(!file)throw Error('The system cannot find the file specified.');if(file.kind==='directory'||file.locked)throw Error('Access is denied.');this.write(typeof file.content==='string'?file.content.slice(0,60000):'[No text content is available for this simulated file.]');return;}
  if(name==='cls'){this.output='';return;}
  if(name==='color'){
   if(t.length>1||t.length===1&&!/^[0-9a-f]{1,2}$/i.test(t[0])){this.errorLevel=1;this.write('Invalid color attribute. Use COLOR /? for the hexadecimal palette.');return;}
   const color=t.length?t[0].padStart(2,'0').toUpperCase():DEFAULT_COLOR;
   if(color[0]===color[1]){this.errorLevel=1;this.write('The background and foreground colors must be different.');return;}
   this.color=color;this.errorLevel=0;return;
  }
  if(name==='ver'){this.write(CMD_VERSION.split('\n')[0]);return;}
  if(name==='echo'){this.write(rest||'ECHO is on.');return;}
  if(name==='exit'){this.close();return 'exit';}
  if(this.remoteShell&&localDesktopCommands.includes(name)){this.write('This command is not available in the simulated remote shell. Type HELP for available commands.');return;}
  if(name==='debug'){
   if(t.length){this.errorLevel=1;this.write('Usage: DEBUG');return;}
   this.errorLevel=0;return 'debug';
  }
  if(name==='telnet'){
   if(!this.telnet){this.write('The simulated Telnet service is unavailable.');return;}
   if(t.length>2||t.some(s=>s.startsWith('-'))){this.write('Usage: telnet [host] [port]');return;}
   this.mode='telnet';this.telnetControl=true;this.write('Welcome to Microsoft Telnet Client\n\nEscape Character is CTRL+]\nType HELP for available commands.\n');if(t.length)this.connectTelnet(t[0],t[1]);return;
  }
  if(name==='ftp'){
   if(t.some(s=>s.startsWith('-'))){this.write('Usage: ftp [host]\nStart FTP without a host, then use open <host> [port].');return;}
   this.mode='ftp';this.write(FTP_HELP);if(t.length)this.connect(t[0],t[1]);return;
  }
  this.write(`'${name}' is not recognized as an internal or external command,\noperable program or batch file. Type HELP for simulated commands.`);
 }
 startNetcat(command,args){
  const job={command,stream:null};
  this.ncJob=job;this.mode='nc';
  const write=chunk=>{
   if(this.ncJob!==job)return;
   this.output=(this.output+chunk).slice(-65536);
   this.onTerminalChange?.();
  };
  const done=(code=0)=>{
   if(this.ncJob!==job)return;
   this.ncJob=null;this.mode='cmd';this.errorLevel=code?1:0;
   if(!this.output.endsWith('\n'))this.write('');
   this.onTerminalChange?.();
  };
  try{
   job.stream=this.netcat.start(args,{id:this.id,cwd:this.cwd,write,done});
   if(!job.stream)done();
  }catch(error){write((error.message||'nc: command failed')+'\n');done(1);}
 }
 endInput(){
  if(!this.ncJob)return false;
  this.ncJob.stream?.eof();
  return true;
 }
 cancelNetcat(){
  const job=this.ncJob;
  if(!job)return;
  this.ncJob=null;this.mode='cmd';
  job.stream?.cancel();
 }
 dir(args){
  const options=args.filter(a=>a.startsWith('/')).map(a=>a.toLowerCase()),paths=args.filter(a=>!a.startsWith('/'));
  if(paths.length>1)throw Error('The syntax of the command is incorrect. Put paths containing spaces in quotes.');
  if(options.some(o=>!/^\/(b|w|s|p|l|a(?::?-?d)?|o(?::?-?[nesdg]+)?|t:[wca])$/.test(o)))throw Error('Invalid switch. Type DIR /? for supported options.');
  const path=paths[0]||'.',split=Math.max(path.lastIndexOf('\\'),path.lastIndexOf('/'));let folder,mask='*';
  if(/[?*]/.test(path)){folder=this.directory(split<0?'.':path.slice(0,split+1));mask=path.slice(split+1);}
  else{const entry=this.fs.stat(this.resolve(path));if(entry?.kind==='directory')folder=entry.path;else{folder=this.directory(split<0?'.':path.slice(0,split+1));mask=path.slice(split+1);}}
  const match=wildcard(mask),bare=options.includes('/b'),wide=options.includes('/w'),recursive=options.includes('/s'),lines=[];
  const order=options.find(o=>o.startsWith('/o'))?.replace(/^\/o:?/,'')||'gn',reverse=order.startsWith('-'),sort=order.replace('-','');
  const queue=[folder];let count=0;
  if(!bare)lines.push(folder.startsWith('\\\\')?' Volume on '+rootPath(folder):' Volume in drive '+folder[0]+' has no label.',' Volume Serial Number is 7C3A-2001','');
  while(queue.length&&count<3000&&lines.length<1800){
   const current=queue.shift(),all=this.fs.list(current);count+=all.length;
   if(recursive)queue.push(...all.filter(e=>e.kind==='directory').map(e=>e.path));
   const entries=all.filter(e=>match.test(e.name)&&(!options.some(o=>/^\/a:?-d$/.test(o))||e.kind!=='directory')&&(!options.some(o=>/^\/a:?d$/.test(o))||e.kind==='directory'));
   entries.sort((a,b)=>{
    let result=sort.includes('g')?Number(b.kind==='directory')-Number(a.kind==='directory'):0;
    if(!result)result=sort.includes('s')?(a.size||0)-(b.size||0):sort.includes('d')?date(a)-date(b):sort.includes('e')?a.name.split('.').at(-1).localeCompare(b.name.split('.').at(-1)):0;
    return (result||a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'}))*(reverse?-1:1);
   });
   const name=e=>{const s=bare&&recursive?e.path:e.name;return options.includes('/l')?s.toLowerCase():s;};
   if(!bare)lines.push(' Directory of '+current,'');
   if(!entries.length&&!recursive)lines.push('File Not Found');
   if(bare)lines.push(...entries.map(name));
   else if(wide){for(let i=0;i<entries.length;i+=3)lines.push(entries.slice(i,i+3).map(e=>(e.kind==='directory'?'['+name(e)+']':name(e)).padEnd(26)).join(' '));}
   else lines.push(...entries.map(e=>stamp(e)+'  '+(e.kind==='directory'?'<DIR>':bytes(e.size)).padStart(14)+' '+name(e)));
   if(!bare){const files=entries.filter(e=>e.kind!=='directory');lines.push(`             ${files.length} File(s) ${bytes(files.reduce((n,e)=>n+(e.size||0),0))} bytes`,`             ${entries.length-files.length} Dir(s)  32,212,254,720 bytes free`,'');}
  }
  if(queue.length)lines.push('[Listing limited to keep the simulated console responsive.]');
  const result=lines.join('\n').slice(0,60000);
  if(options.includes('/p')){const rows=result.split('\n');this.pages=[];for(let i=0;i<rows.length;i+=20)this.pages.push(rows.slice(i,i+20).join('\n'));this.nextPage();}
  else this.write(result);
 }
 nextPage(){if(this.mode==='telnet'&&this.telnetShell&&!this.telnetControl){this.remoteCommand(null);return;}this.write(this.pages.shift()||'');}
 connect(host,port=21){
  if(this.ftp.sessions.has(this.id)){this.write('Already connected to '+this.host+', use disconnect first.');return;}
  const result=this.ftp.open(this.id,host,port||21);
  if(result.error){this.write(result.error);return;}
  this.host=host;this.login='user';this.write('Connected to '+host+'.\n220 SubSeven FTP Server ready.');
 }
 checkConnection(){
  if(this.receiving)return;
  if(this.telnetConnected){
   const reply=this.telnet?.read(this.id);if(reply)this.output=(this.output+reply.replaceAll('\r\n','\n')).slice(-65536);
   if(!this.telnet?.config(this.telnet.sessions.get(this.id)))this.endTelnet();
  }
  if(!this.host)return;
  const s=this.ftp.sessions.get(this.id);if(s&&this.ftp.config(s))return;
  this.host='';this.login=null;this.ftp.close(this.id);this.write('421 Service not available, closing control connection.');
 }
 connectTelnet(host,port=23){
  if(this.telnetConnected){this.write('Already connected. Close the current connection first.');return;}
  const result=this.telnet?.open(this.id,host,port);
  if(!result||result.error){this.write(result?.error||'The simulated Telnet service is unavailable.');return;}
  this.telnetConnected=true;this.telnetControl=false;
  this.write('Connected to '+result.session.host+'.\n');
  if(!result.session.kind||result.session.kind==='shell'){
   this.telnetShell=new CommandModel(this.fs,this.ftp,this.id+'-remote',null,true,this.networkStatus,this.processCommands);
   this.output=(this.output+this.telnetShell.output).slice(-65536);
   this.telnet.exchange(this.id,null,this.telnetShell.output+this.telnetShell.prompt);
  }else if(result.session.kind==='text-program'){
   this.appendProgramReply(result.reply);
   if(result.closed)this.endTelnet();
  }else if(result.reply)this.write(result.reply);
 }
 escapeTelnet(){
  if(this.mode!=='telnet'||this.telnetControl)return false;
  this.telnetControl=true;this.write('\n');return true;
 }
 telnetCommand(line){
  const args=tokens(line),name=(args.shift()||'').toLowerCase();
  if(!name||name==='resume'){if(this.telnetConnected)this.telnetControl=false;else if(name)this.write('Not connected.');return;}
  if(name==='help'||name==='?'){this.write(TELNET_HELP);return;}
  if(name==='status'){const s=this.telnet?.sessions.get(this.id);this.write(s?'Connected to '+s.host+' on port '+s.port+'.\nEscape Character is CTRL+]':'Not connected.');return;}
  if(name==='open'||name==='o'){if(!args.length||args.length>2)this.write('Usage: open <host> [port]');else this.connectTelnet(args[0],args[1]);return;}
  if(['close','c','quit','q'].includes(name)){
   if(this.telnetConnected)this.endTelnet();
   else if(name==='close'||name==='c')this.write('Not connected.');
   if(name==='quit'||name==='q'){this.mode='cmd';this.telnetControl=false;}return;
  }
  this.write('Invalid command. Type HELP for available Telnet commands.');
 }
 remoteCommand(line){
  const shell=this.telnetShell;if(!shell)return;
  let reply='',result;const write=shell.write;
  // Collect only this response, independently of the bounded console history.
  shell.write=function(text){reply+=text+'\n';write.call(this,text);};
  try{this.telnet.exchange(this.id,line,null);result=line===null?shell.nextPage():shell.submit(line);}finally{shell.write=write;}
  if(line?.trim().toLowerCase()==='cls')this.output='';else this.output=(this.output+reply).slice(-65536);
  this.telnet.exchange(this.id,null,(line?.trim().toLowerCase()==='cls'?'\u001b[2J\u001b[H':reply)+(result==='exit'?'':shell.prompt));
  if(result==='exit'){this.endTelnet();this.telnetControl=false;this.mode='cmd';this.write('');}
 }
 endTelnet(){this.telnetConnected=false;this.telnetShell?.close();this.telnetShell=null;this.telnetControl=true;this.telnet?.close(this.id);this.write('Connection to host lost.');}
 appendProgramReply(reply){
  const prompt=this.telnet.programPrompt(this.id);
  if(prompt&&reply.endsWith(prompt))reply=reply.slice(0,-prompt.length);
  this.output=(this.output+reply.replaceAll('\r\n','\n')).slice(-65536);
 }
 rawCommand(line){
  // Local echo is display-only. Raw FTP credentials are deliberately omitted
  // from console history, just like the dedicated FTP password prompt.
  const program=this.telnet.sessions.get(this.id)?.kind==='text-program';
  const echo=/^PASS(?:\s|$)/i.test(line)?'PASS ********':line;
  if(program){
   line=echo.slice(0,512);
   this.output+=this.prompt;
  }else this.write(echo);
  let result;this.receiving=true;
  try{result=this.telnet.receive(this.id,line);}finally{this.receiving=false;}
  if(program)this.appendProgramReply(result.reply??(line+'\r\n'));
  else if(result.reply)this.write(result.reply.replaceAll('\r\n','\n').replace(/\n$/,''));
  if(result.closed&&this.telnetConnected)this.endTelnet();
 }
 interrupt(draft=''){
  if(this.ncJob){this.cancelNetcat();this.write(String(draft).slice(0,4096)+'^C');this.errorLevel=1;return;}
  if(this.mode==='telnet'&&this.telnetConnected&&!this.telnetControl&&!this.telnetShell){this.rawCommand(String(draft).slice(0,4095)+'\u0003');return;}
  const shell=this.mode==='telnet'&&!this.telnetControl?this.telnetShell:null;
  if(shell){shell.pages=[];this.telnet.exchange(this.id,draft+'\u0003','^C\r\n'+shell.prompt);}
  this.write(this.prompt+(this.secret?'':String(draft).slice(0,4096))+'^C');this.login=null;this.pages=[];
 }
 close(){this.cancelNetcat();this.ftp?.close(this.id);this.telnetShell?.close();this.telnetShell=null;this.telnetConnected=false;this.telnet?.close(this.id);}
 ftpCommand(line){
  this.checkConnection();
  if(this.login==='user'){this.username=line.trim()||'anonymous';this.ftp.user(this.id,this.username);this.login='password';this.write('331 Password required for '+this.username+'.');return;}
  if(this.login==='password'){this.login=null;this.write(this.ftp.login(this.id,this.username,line)?'230 User logged in.':'530 Login incorrect.');return;}
  const t=tokens(line),name=(t.shift()||'').toLowerCase();if(!name)return;
  if(['help','?'].includes(name)){this.write(FTP_HELP);return;}
  if(name==='open'){if(!t[0])this.write('Usage: open <host> [port]');else this.connect(t[0],t[1]);return;}
  if(['close','disconnect','bye','quit'].includes(name)){
   if(this.host)this.write('221 Goodbye.');else if(name==='close'||name==='disconnect')this.write('Not connected.');
   this.ftp.close(this.id,true);this.host='';this.login=null;if(name==='bye'||name==='quit')this.mode='cmd';return;
  }
  if(name==='lcd'){if(t.length)this.cwd=this.directory(t.join(' '));this.write('Local directory now '+this.cwd+'.');return;}
  if(name==='status'){this.write(this.host?'Connected to '+this.host+'.':'Not connected.');return;}
  if(!this.host){this.write('Not connected.');return;}
  if(name==='user'){
   if(!t.length){this.login='user';return;}
   this.username=t[0];this.ftp.user(this.id,this.username);if(t.length>1)this.write(this.ftp.login(this.id,this.username,t[1])?'230 User logged in.':'530 Login incorrect.');
   else{this.login='password';this.write('331 Password required for '+this.username+'.');}return;
  }
  const wire={pwd:'PWD',cd:'CWD',dir:'LIST',ls:'NLST'}[name],command=wire+(t.length?' '+t.join(' '):'');
  const s=this.ftp.sessions.get(this.id);if(!s?.authenticated){if(wire)this.ftp.exchange(this.id,command,'530 Please login with USER and PASS.');this.write('530 Please login with USER and PASS.');return;}
  if(name==='pwd'){const reply='257 "'+s.cwd+'" is current directory.';this.ftp.exchange(this.id,'PWD',reply);this.write(reply);return;}
  if(name==='cd'){
   try{const path=this.ftp.cd(this.id,t.join(' ')||'/'),reply='250 CWD command successful. "'+path+'" is current directory.';this.ftp.exchange(this.id,'CWD '+(t.join(' ')||'/'),reply);this.write(reply);}
   catch(error){this.ftp.exchange(this.id,command,error.message);throw error;}return;
  }
  if(name==='dir'||name==='ls'){
   let path=t.join(' ')||'.',mask='*';if(/[?*]/.test(path)){const index=Math.max(path.lastIndexOf('/'),path.lastIndexOf('\\'));mask=path.slice(index+1);path=index<0?'.':path.slice(0,index+1);}
   let entries;
   try{entries=this.ftp.list(this.id,path).filter(e=>wildcard(mask).test(e.name)).slice(0,1000);}
   catch(error){this.ftp.exchange(this.id,command,error.message);throw error;}
   const listing=entries.map(e=>name==='ls'?e.name:stamp(e)+' '+(e.kind==='directory'?'<DIR>':String(e.size||0)).padStart(14)+' '+e.name).join('\n');
   this.ftp.listing(this.id,command,listing);
   this.write('200 PORT command successful.\n150 Opening ASCII mode data connection for file list.');
   this.write(listing);
   this.write('226 Transfer complete.\nftp: '+entries.length+' entries received.');return;
  }
  this.write('Invalid command. Type HELP for the commands available here.');
 }
 snapshot(){return {cwd:this.workingDirectory,mode:this.mode,login:this.login,host:this.host,username:this.username,output:this.output,history:this.history,pages:this.pages,color:this.color,errorLevel:this.errorLevel,connection:this.ftp.sessions.get(this.id),telnetConnection:this.telnet?.snapshotSession(this.id),telnetControl:this.telnetControl,telnetShell:this.telnetShell?.snapshot()};}
 restore(s){
  this.cancelNetcat();
  try{this.cwd=this.directory(bounded(s?.cwd));}catch{}
  this.color=savedColor(s?.color);this.errorLevel=s?.errorLevel===1?1:0;
  this.mode=s?.mode==='telnet'&&this.telnet?'telnet':s?.mode==='ftp'&&!this.remoteShell?'ftp':'cmd';this.login=this.mode==='ftp'&&['user','password'].includes(s?.login)?s.login:null;
  this.output=typeof s?.output==='string'?s.output.slice(-65536):this.output;
  if(s?.mode==='nc')this.write('nc: session ended when the desktop reloaded.');
  this.history=(Array.isArray(s?.history)?s.history:[]).slice(-64).filter(s=>typeof s==='string').map(s=>s.slice(0,4096));
  this.pages=(Array.isArray(s?.pages)?s.pages:[]).slice(0,100).filter(s=>typeof s==='string').map(s=>s.slice(0,6000));
  this.username=bounded(s?.username);this.host='';
  if(this.mode==='ftp'&&this.ftp.restoreSession(this.id,s?.connection))this.host=bounded(s.host);
  else{this.login=null;if(this.mode==='ftp'&&s?.host)this.write('421 Connection closed. Use OPEN to reconnect.');}
  this.telnetShell=null;this.telnetConnected=false;this.telnetControl=this.mode==='telnet';
  if(this.mode==='telnet'){
   const connection=s?.telnetConnection;
   if(connection&&(connection.kind&&connection.kind!=='shell'||s?.telnetShell)&&this.telnet.restoreSession(this.id,connection)){
    this.telnetConnected=true;this.telnetControl=!!s.telnetControl;
    if(!connection.kind||connection.kind==='shell'){this.telnetShell=new CommandModel(this.fs,this.ftp,this.id+'-remote',null,true,this.networkStatus,this.processCommands);this.telnetShell.restore(s.telnetShell);}
   }else if(s?.telnetConnection)this.write('Connection to host lost. Use OPEN to reconnect.');
  }
  if(!this.telnetConnected)this.telnet?.discardRestoredSession(this.id);
 }
}
