import {el} from '../dom.js';
import {showMessageBox} from '../message-box.js';
import {desktopClock} from '../desktop-clock.js';
import {replyDraft} from '../notifications/model.js';
const icon='/shared/notifications/assets/outlook-express.png',assets='/shared/windows-xp/hires/';
const toolbarAssets={reply:'oe-reply.png','reply-all':'oe-reply-all.png',forward:'oe-forward.png',send:'oe-send.png',print:'printer.png',delete:'delete.png',previous:'back.png',next:'forward.png'};
const modes=['reply','reply-all','forward'];
const picture=name=>el('img',{src:assets+toolbarAssets[name],alt:'',draggable:false,width:20,height:20});
const tool=(label,name,action,disabled=false)=>el('button',{type:'button',class:'oe-tool',disabled,'data-hint':label,'aria-label':label,onclick:action},picture(name),el('span',{text:label}));
const bar=children=>el('div',{class:'oe-toolbar'},children);
const separator=()=>el('span',{class:'oe-separator','aria-hidden':'true'});
export function createMailWindows({wm,model}){
 const find=id=>model.mail.find(row=>row.id===id);
 function reader(id){
  const m=find(id);if(!m)return;
  const wid='shared-mail-read-'+id;
  if(wm.windows.has(wid)){wm.restore(wid);model.read(id);return wm.windows.get(wid);}
  const w=wm.open({id:wid,title:m.subject,width:620,height:430,minWidth:390,minHeight:270,resizable:true,maximize:true,className:'xp-dialog oe-window',icon,captionIcon:icon,
   processId:'shared-outlook-express',processName:'msimn.exe',processMemory:10496,taskGroup:{id:'shared-outlook-express',label:'Outlook Express',icon}});
  w.sessionRecipe={type:'mail-read',message:id};
  const close=()=>wm.close(wid),compose=mode=>composer(id,mode);
  w.content.append(bar([tool('Reply','reply',()=>compose('reply')),tool('Reply All','reply-all',()=>compose('reply-all')),tool('Forward','forward',()=>compose('forward')),separator(),tool('Print','print',null,true),tool('Delete','delete',close),separator(),tool('Previous','previous',null,true),tool('Next','next',null,true)]));
  const headers=el('dl',{class:'oe-headers'});
  for(const [label,value]of [['From:',m.from],['Date:',new Date(m.time).toLocaleString('en-US')],['To:',m.to],...(m.cc?[['Cc:',m.cc]]:[]),['Subject:',m.subject]])headers.append(el('dt',{text:label}),el('dd',{text:value}));
  const body=el('article',{class:'oe-message-body',tabIndex:0,'aria-label':'Message body',text:m.body});
  w.content.append(headers,body,el('footer',{class:'oe-status'},el('span',{text:' '}),el('span',{class:'oe-grip','aria-hidden':'true'})));
  w.node.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();close();}
   if(event.ctrlKey&&['r','f'].includes(event.key.toLowerCase())){event.preventDefault();compose(event.key.toLowerCase()==='f'?'forward':event.shiftKey?'reply-all':'reply');}
  });
  model.read(id);return w;
 }
 function composer(id,mode='reply'){
  const original=find(id);if(!original||!modes.includes(mode))return;
  const wid='shared-mail-compose-'+id+'-'+mode;
  if(wm.windows.has(wid)){wm.restore(wid);return wm.windows.get(wid);}
  const draft=replyDraft(original,mode),w=wm.open({id:wid,title:draft.subject,width:620,height:460,minWidth:390,minHeight:290,resizable:true,maximize:true,className:'xp-dialog oe-window oe-compose',icon,captionIcon:icon,
   processId:'shared-outlook-express',processName:'msimn.exe',processMemory:10496,taskGroup:{id:'shared-outlook-express',label:'Outlook Express',icon}});
  w.sessionRecipe={type:'mail-compose',message:id,mode};
  const fields={},headers=el('div',{class:'oe-compose-headers'});
  for(const [name,label,max]of [['from','From:',1000],['to','To:',1000],['cc','Cc:',1000],['subject','Subject:',200]]){
   fields[name]=el('input',{type:'text',value:draft[name],maxLength:max,readOnly:name==='from','aria-label':label.slice(0,-1)});
   headers.append(el('label',{},el('span',{text:label}),fields[name]));
  }
  const body=el('textarea',{class:'oe-compose-body','aria-label':'Message text',value:draft.body,maxLength:16000}),status=el('span',{text:' '});
  const close=()=>wm.close(wid),send=()=>{
   try{model.send({from:fields.from.value,to:fields.to.value,cc:fields.cc.value,subject:fields.subject.value,body:body.value,time:desktopClock.now().getTime()});}
   catch(error){showMessageBox(wm,{id:wid+'-error',parent:wid,title:'Outlook Express',kind:'warning',message:error.message});return;}
   close();
  };
  w.content.append(bar([tool('Send','send',send)]),headers,
   el('div',{class:'oe-formatbar'},el('span',{text:'Plain Text'})),body,el('footer',{class:'oe-status'},status,el('span',{class:'oe-grip','aria-hidden':'true'})));
  w.node.addEventListener('keydown',event=>{if(event.ctrlKey&&event.key==='Enter'){event.preventDefault();send();}else if(event.key==='Escape'){event.preventDefault();close();}});
  body.focus();body.setSelectionRange(0,0);return w;
 }
 return {reader,composer,restoreWindow(saved){const r=saved?.recipe;if(r?.type==='mail-read'&&saved.id==='shared-mail-read-'+r.message)return reader(r.message);if(r?.type==='mail-compose'&&saved.id==='shared-mail-compose-'+r.message+'-'+r.mode)return composer(r.message,r.mode);}};
}
