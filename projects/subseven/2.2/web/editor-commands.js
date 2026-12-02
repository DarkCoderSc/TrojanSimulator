// Display-only reconstruction. This module formats text; it cannot execute commands.
// Constants come from the hashed, unpacked EditServer Delphi string table.
import {normalizePlugins} from './project-package.js';
import {isPluginCommand} from './plugin-selection.js';
import {CGI_URL} from './notification-data.js';
export const argument=value=>String(value??'').replaceAll(' ','_')||'_';
const memo=value=>argument(String(value??'').replace(/\r?\n/g,'|'));
export function notificationCommand(n,c){
 const f=n.fields||{},get=(name,alias)=>f[name]??f[alias]??'';
 switch(n.kind){
  case 'ICQ':return 'uin' in f?c.icq+f.uin+c.icqDefault:c.icq+[argument(get('FlatEdit1','uin')),argument(get('FlatEdit2','victim')),argument(get('FlatEdit3','subject')),memo(f.Memo1)].join(' ');
  case 'e-mail':return 'email' in f?c.email+f.email+c.emailDefault:c.email+argument(f.FlatEdit3)+' '+memo(f.Memo1);
  case 'SIN':return 'address' in f?c.sin+f.address+c.sinDefault:c.sin+argument(get('FlatEdit1','ip'))+' '+argument(get('FlatEdit3','port'))+' '+get('FlatEdit2','victim')+' ';
  case 'CGI':return c.cgi+CGI_URL;
  case 'IRC':{
   const line=c.irc+argument(get('FlatEdit1','server'))+(get('FlatEdit2','port')?':'+argument(get('FlatEdit2','port')):'')+' '+argument(get('FlatEdit3','destination'))+' '+argument(get('FlatEdit4','nickname'))+' '+argument(get('FlatSpinEditInteger1','interval')||'10000');
   return line+('Memo1' in f?' '+memo(f.Memo1):'');
  }
  default:return n.label||n.kind;
 }
}
export function commandRows(editor,c){
 const f=editor.fields,rows=[];
 const field=(name,prefix,enabled=true)=>{if(enabled&&f[name])rows.push({kind:'field',field:name,text:prefix+f[name]});};
 rows.push({kind:'field',field:'FlatEdit1',text:c.port+(f.FlatEdit1||'')});field('FlatEdit2',c.password,f.FlatEdit2===f.FlatEdit3);
 // The original mistakenly reads password confirmation here (0x4ad6a0).
 // Preserve the intended victim field instead of reproducing that historical bug.
 field('FlatEdit4',c.victim);field('FlatEdit5',c.protect,f.FlatEdit5===f.FlatEdit6);
 for(const [check,key]of [['FlatCheckBox1','melt'],['FlatCheckBox2','reboot'],['FlatCheckBox16','randomPort']])if(f[check])rows.push({kind:'flag',field:check,text:c[key]});
 field('FlatEdit7',c.filename,f.FlatRadioButton2);
 const bits=Array.from({length:7},(_,i)=>f['FlatCheckBox'+(i+3)]?'1':'0').join('');
 if(bits!==c.emptyStartup)rows.push({kind:'startup',text:c.startup+bits+(f.FlatCheckBox3||f.FlatCheckBox4?(f.FlatEdit8||c.emptyKey):'')});
 editor.notifications.forEach((n,index)=>rows.push({kind:'notifications',index,text:notificationCommand(n,c)}));
 if(f.FlatCheckBox13)editor.restrictions.forEach((n,index)=>rows.push({kind:'restrictions',index,text:c.allowed+n}));
 for(const[check,input,key]of [['FlatCheckBox10','FlatEdit9','keys'],['FlatCheckBox11','FlatEdit10','passwords'],['FlatCheckBox12','FlatEdit11','recordedPasswords']])field(input,c[key],f[check]);
 if(f.FlatCheckBox14){
  const error=editor.error,buttons=['OK','Abort, Retry, Ignore','OK, Cancel','Retry, Cancel','Yes, No','Yes, No, Cancel'].indexOf(error.buttons||'OK'),icon=['[none]','warning','info','error','question'].indexOf(error.kind);
  rows.push({kind:'message',text:c.message+Math.max(0,buttons)+Math.max(0,icon)+error.title+c.messageSeparator+error.message});
 }
 editor.downloads.forEach((n,index)=>rows.push({kind:'downloads',index,text:c.download+n.url+' '+n.name+' '}));
 editor.bound.forEach((n,index)=>rows.push({kind:'bound',index,text:c[n.action==='executed'?'addExe':'addFile']+n.name+','+(n.extract||n.name)+']'}));
 normalizePlugins(editor.plugins).forEach((n,index)=>rows.push({kind:'plugins',index,text:c.addPlugin+n.path+']'}));
 (editor.commands||[]).forEach((text,index)=>{if(!isPluginCommand(text))rows.push({kind:'commands',index,text});});
 return rows.filter(r=>r.kind==='plugins'||!editor.removedCommands?.includes(r.text)).sort((a,b)=>{const order=editor.commandOrder||[],ai=order.indexOf(a.text),bi=order.indexOf(b.text);return(ai<0?9999:ai)-(bi<0?9999:bi);});
}
