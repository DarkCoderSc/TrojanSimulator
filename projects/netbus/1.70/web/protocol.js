// Display-only historical command syntax. These strings travel exclusively
// through the in-memory network model and are never sent to a native server.
const field=value=>String(value??'').replace(/[\r\n\x00]/g,' ').slice(0,4096);
const flag=value=>value?1:0;
const virtualKeys={Backspace:8,Tab:9,Enter:13,Shift:16,Control:17,Alt:18,Pause:19,CapsLock:20,Escape:27,' ':32,Space:32,PageUp:33,PageDown:34,End:35,Home:36,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,PrintScreen:44,Insert:45,Delete:46,MetaLeft:91,MetaRight:92,ContextMenu:93,NumLock:144,ScrollLock:145,Semicolon:186,Equal:187,Comma:188,Minus:189,Period:190,Slash:191,Backquote:192,BracketLeft:219,Backslash:220,BracketRight:221,Quote:222,NumpadMultiply:106,NumpadAdd:107,NumpadSubtract:109,NumpadDecimal:110,NumpadDivide:111,NumpadEnter:13};
function virtualKey(p){
 const code=String(p.code||'');
 if(/^Key[A-Z]$/.test(code))return code.charCodeAt(3);
 if(/^Digit[0-9]$/.test(code))return code.charCodeAt(5);
 if(/^Numpad[0-9]$/.test(code))return 96+Number(code.slice(-1));
 if(/^F(?:[1-9]|1\d|2[0-4])$/.test(code))return 111+Number(code.slice(1));
 if(Object.hasOwn(virtualKeys,code))return virtualKeys[code];
 if(Number.isInteger(p.virtualKey)&&p.virtualKey>0&&p.virtualKey<=255)return p.virtualKey;
 if(Object.hasOwn(virtualKeys,p.key))return virtualKeys[p.key];
 if(/^[a-z0-9]$/i.test(p.key||''))return p.key.toUpperCase().charCodeAt(0);
 return null;
}
function encodeKey(p){
 const send=(mode,key)=>'SendKeys;'+mode+';'+key+'\r';
 const count=Number.isFinite(+p.count)?Math.max(0,Math.min(100,Math.trunc(+p.count))):1;
 if(p.key==='AltTab')return send(2,18)+send(1,9).repeat(count)+send(3,18);
 if(p.key==='Start')return send(2,17)+send(1,27)+send(3,17);
 if(p.key==='Tab'&&p.count!==undefined)return send(1,9).repeat(count);
 const key=virtualKey(p);if(key===null)return '';
 // A simulated stroke includes key-down/key-up; the native client emits the
 // same two commands from its paired keyboard events.
 const modifiers=[[p.ctrlKey,17],[p.altKey,18],[p.shiftKey,16],[p.metaKey,91]].filter(([active])=>active).map(([,value])=>value);
 return modifiers.map(value=>send(2,value)).join('')+send(2,key)+send(3,key)+modifiers.reverse().map(value=>send(3,value)).join('');
}
const aliases={'CD-ROM':'Eject','Swap mouse':'SwapButton','Screendump':'CaptureScreen','Show image':'ShowImage','Remove image':'ShowImage','Start program':'StartApp','Go to URL':'URL','Play sound':'PlaySound','Get info':'GetInfo','Active windows':'GetApps','Kill window':'KillApp','Focus window':'FocusApp','Close server':'RemoveServer','Remove server':'RemoveServer','Stop listen':'Listen','Set mouse position':'SetMousePos','Sound balance':'SetVolume'};
export function netBusCommandName(name){return aliases[name]||String(name);}
export function encodeNetBusCommand(name,payload,windowTitle=id=>id){
 const command=netBusCommandName(name),p=payload&&typeof payload==='object'?payload:{},scalar=payload!==null&&typeof payload!=='object'?payload:undefined;
 let args=[];
 switch(command){
  case 'Password':args=[0,scalar??p.password];break;
  case 'NewSetup':args=[p.port,flag(p.logTraffic),p.password,p.notifyTo,p.notifyFrom,p.smtpServer];break;
  case 'Delay':args=[scalar??p.seconds??p.value??0];break;
  case 'Eject':args=[scalar==='?'||p.toggle===true||p.open==='toggle'?'?':flag(p.open??scalar)];break;
  case 'SwapButton':args=[flag(p.reversed??scalar)];break;
  case 'ShowImage':args=[name==='Remove image'?'':p.path??scalar];break;
  case 'StartApp':case 'PlaySound':case 'GetFiles':case 'DelFile':args=[p.path??scalar];break;
  case 'URL':args=[p.url??scalar];break;
  case 'RemoveServer':args=[name==='Remove server'?1:name==='Close server'?0:scalar??flag(p.remove)];break;
  case 'Listen':args=[name==='Stop listen'?0:scalar??1];break;
  case 'KeyClick':args=[flag(p.enabled??scalar)];break;
  case 'DisableKeys':args=[flag(p.all||p.keys),p.all?'abcdefghijklmnopqrstuvwxyzåäö':p.keys||''];break;
  case 'SetMousePos':args=[p.x,p.y];break;
  case 'SetVolume':args=[{wave:0,synth:1,cd:2}[p.channel]??0,p.value];break;
  case 'KillApp':case 'FocusApp':args=[p.title??windowTitle(p.id)??scalar];break;
  case 'Record':args=[p.seconds??scalar];break;
  case 'PortRedir':args=p.enabled===false?['']:[p.listenPort,p.host,p.targetPort];break;
  case 'AppRedir':args=p.enabled===false?['']:[p.application,p.port];break;
  case 'SetACL':args=[Array.isArray(payload)&&payload.length?payload.map(field).join('|')+'|':''];break;
  case 'UploadFile':args=[p.source,p.destination];break;
  case 'DownloadFile':args=[p.source??p.path??scalar];break;
  case 'Message':{
   if(typeof payload==='string'){args=[0,payload,'Information',64,''];break;}
   const kind={info:['Information',64],question:['Question',32],warning:['Warning',48],error:['Stop',16]}[p.Type]||['Information',64];
   args=p.AnswerBox?[1,p.MessageEdit]:[0,p.MessageEdit,kind[0],kind[1]+({'OK':0,'OK, Cancel':1,'Retry, Cancel':5,'Yes, No':4,'Yes, No, Cancel':3}[p.Buttons]||0),''];break;
  }
  default:
   if(['Logoff','Power off','Reboot','Shutdown'].includes(name))return 'ExitWin;'+({'Logoff':1,'Power off':2,'Reboot':3,'Shutdown':4}[name])+'\r';
   if(name==='Send text')return 'SendKeys;0;'+field(p.text)+'\r';
   if(name==='Send key')return encodeKey(p);
   // Unmodeled trace names retain bounded scalar fields without JSON syntax.
   if(scalar!==undefined)args=[scalar];else if(Array.isArray(payload))args=payload;else args=Object.values(p).filter(v=>v===null||['string','number','boolean'].includes(typeof v));
 }
 return field(command).slice(0,80)+(args.length?';'+args.map(field).join(';'):'')+'\r';
}
export function netBusLogTimestamp(value){
 const date=new Date(value),pad=n=>String(n).padStart(2,'0');
 return pad(date.getDate())+'/'+pad(date.getMonth()+1)+'/'+date.getFullYear()+' '+pad(date.getHours())+':'+pad(date.getMinutes())+':'+pad(date.getSeconds());
}
