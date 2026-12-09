import {el,setSimulatedPassword} from '../dom.js';
import {CommandModel} from './model.js';

const icon='/shared/windows-xp/hires/command-prompt.png',base='shared-command-prompt';
export function commandRestoreOrder(windows){
 if(!Array.isArray(windows))return windows;
 // A data terminal can have been opened before its FTP control terminal.
 // Restore the control connection first; WindowManager restores z-order later.
 const data=window=>window?.data?.telnetConnection?.kind==='ftp-data',bounded=windows.slice(0,64);
 return [...bounded.filter(window=>!data(window)),...bounded.filter(data)];
}
export function createCommandPrompt({wm,fileSystem,ftp,telnet=()=>null,networkStatus=()=>({}),processCommands,netcat=()=>null,openDebug}){
 let sequence=0;
 const entry={id:base,name:'Command Prompt',file:'cmd.exe',icon,desktop:false};
 const launch=(id=base+'-'+ ++sequence)=>{
  if(wm.windows.has(id))return wm.restore(id);
  sequence=Math.max(sequence,Number(id.slice(base.length+1))||0);
  const model=new CommandModel(fileSystem(),ftp(),id,telnet(),false,networkStatus,processCommands,netcat());
  const title='C:\\WINDOWS\\system32\\cmd.exe';
  const w=wm.open({id,title,width:660,height:410,minWidth:310,minHeight:180,
   icon,captionIcon:icon,className:'xp-dialog command-prompt',processName:'cmd.exe',processMemory:2048,
   resizable:true,maximize:true,onClose:()=>model.close()});
  w.sessionRecipe={type:'command-prompt'};w.command=model;
  const output=el('pre',{class:'command-output','aria-label':'Command output'}),prompt=el('span',{class:'command-prompt-text'});
  const input=el('input',{class:'command-input',type:'text',maxLength:4096,'aria-label':'Command line',spellcheck:false});
  const row=el('div',{class:'command-line'},prompt,input),screen=el('div',{class:'command-screen'},output,row);
  let historyIndex=0,draft='',lastJob=null;
  const refresh=(scroll=true)=>{
   output.textContent=model.output;prompt.textContent=model.prompt;
   if(lastJob!==model.ncJob){
    if(lastJob){input.value='';historyIndex=model.history.length;draft='';}
    lastJob=model.ncJob;
    wm.setTitle(id,lastJob?title+' - '+lastJob.command:title);
   }
   if(input.dataset.simulatedPassword==='true'&&!model.secret)input.value='';
   setSimulatedPassword(input,model.secret);
   input.dataset.sessionExclude=String(!!(model.secret||model.ncJob));
   input.classList.toggle('password-entry',model.secret);
   const colors=model.colors;screen.style.backgroundColor=colors.background;screen.style.color=colors.foreground;
   input.setAttribute('aria-label',model.ncJob?'Netcat input':model.secret?'FTP password':model.login==='user'?'FTP username':'Command line');
   if(scroll)screen.scrollTop=screen.scrollHeight;
  };
  model.onTerminalChange=()=>{refresh();wm.changed();};
  const submit=(line=input.value)=>{
   input.value='';const result=model.submit(line);historyIndex=model.history.length;draft='';
   if(result==='exit'){wm.close(id);return;}
   refresh();
   if(result==='debug')openDebug(id);
  };
  input.addEventListener('keydown',event=>{
   if(event.ctrlKey&&['d','z'].includes(event.key.toLowerCase())&&model.endInput()){event.preventDefault();input.value='';refresh();return;}
   if(event.ctrlKey&&(event.key===']'||event.code==='BracketRight')&&model.escapeTelnet()){event.preventDefault();input.value='';refresh();return;}
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='c'&&!getSelection()?.toString()){
    event.preventDefault();model.interrupt(input.value);input.value='';refresh();return;
   }
   if(model.paging){event.preventDefault();model.nextPage();refresh();return;}
   if(event.key==='Enter'){event.preventDefault();submit();}
   else if(event.key==='Escape'){event.preventDefault();input.value='';}
   else if(['ArrowUp','ArrowDown'].includes(event.key)&&!model.secret&&!model.login&&!model.ncJob){
    event.preventDefault();if(historyIndex===model.history.length)draft=input.value;
    historyIndex=Math.max(0,Math.min(model.history.length,historyIndex+(event.key==='ArrowUp'?-1:1)));
    input.value=model.history[historyIndex]??draft;input.setSelectionRange(input.value.length,input.value.length);
   }
  });
  // Send Keys and the desktop key-remapping adapter dispatch the same events.
  screen.addEventListener('click',()=>{if(!getSelection()?.toString())input.focus();});
  w.content.append(screen);w.sessionCapture=()=>({...model.snapshot(),draft:model.secret||model.ncJob?'':model.displayLine(input.value.slice(0,4096))});
  w.sessionRestore=s=>{model.restore(s);refresh(false);input.value=!model.secret&&s.mode!=='nc'&&typeof s.draft==='string'?s.draft.slice(0,4096):'';historyIndex=model.history.length;};
  w.disposers??=[];w.disposers.push(model.ftp.subscribe(()=>{model.checkConnection();refresh();}));
  if(model.telnet)w.disposers.push(model.telnet.subscribe(()=>{model.checkConnection();refresh();}));
  w.submitCommand=submit;
  refresh();input.focus();return w;
 };
 return {entry,launch,restoreOrder:commandRestoreOrder,launchTelnet(host='127.0.0.1',port=23){const w=launch();w.submitCommand('telnet '+String(host)+' '+String(port));return w;},restoreWindow(saved){if(/^shared-command-prompt-\d{1,6}$/.test(saved.id))return launch(saved.id);}};
}
