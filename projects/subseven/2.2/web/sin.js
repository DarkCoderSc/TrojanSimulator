import {renderForm,fillList,menu} from './controls.js';
import {validPort} from './state.js';
import {SinNotifications} from './sin-model.js';
import {showMessageBox} from '/shared/message-box.js';
export class Sin{
 constructor(wm,data,state,notify,{servers,onConnect}={}){
  Object.assign(this,{wm,data,state,notify,servers,onConnect});
  this.notifications=new SinNotifications(state,servers.model,()=>{this.refresh();wm.changed();},{isOpen:()=>wm.windows.has('sin')});
 }
 launch(){
  if(this.wm.windows.has('sin')){this.wm.restore('sin');return this.wm.windows.get('sin');}
  const form=this.data.forms.sinfrm;
  const w=this.wm.open({id:'sin',title:'SIN',width:299,height:156,icon:this.data.icons['16'],resizable:true});
  renderForm(w,form,this.data,n=>{if(n.name==='ToolbarButton972')this.help();},(n,w,v)=>{
   if(n.name==='FlatEdit1'){
    if(this.state.sin.port!==v){this.state.sin.rows=[];this.state.sin.port=v;if(this.state.sin.listening)this.listen(true);else this.notifications.sync();}
   }
   if(n.name==='FlatCheckBox1'){
    if(v&&!validPort(w.get('FlatEdit1').value)){w.get('FlatCheckBox1').input.checked=false;w.get('FlatEdit1').focus();this.notify('S.I.N: enter a port from 1 to 65535.');return;}
    this.listen(v);
   }
  });
  w.get('FlatEdit1').value=this.state.sin.port||'2801';this.state.sin.port=w.get('FlatEdit1').value;
  w.get('FlatCheckBox1').classList.add('sin-listen');w.get('ToolbarButton972').classList.add('sin-help-button');w.get('ToolbarButton972').setAttribute('aria-label','S.I.N help');
  w.get('ListView1').addEventListener('contextmenu',e=>{e.preventDefault();menu([
   {label:'copy all',action:()=>this.copy(this.state.sin.rows.map(r=>`${r.ip}\t${r.port}\t${r.info}`).join('\n'))},
   {label:'copy ip',action:()=>this.copy(this.selected?.ip)},{label:'copy info',action:()=>this.copy(this.selected?.info)}
  ],w.get('ListView1'),{theme:'xp',point:{x:e.clientX,y:e.clientY}});});
  // The shared renderer preserves the list's four anchors and frame spacing.
  w.onClose=()=>this.notifications.setListening(false);
  this.signature=null;this.notifications.sync();if(this.notifications.listenError)this.listenError(this.notifications.listenError);return w;
 }
 refresh(){
  const w=this.wm.windows.get('sin');if(!w?.get)return;
  w.get('FlatCheckBox1').input.checked=this.state.sin.listening;
  const signature=JSON.stringify(this.state.sin.rows);if(signature===this.signature)return;this.signature=signature;
  const rows=this.state.sin.rows,selectedId=this.selected?.serverId;
  fillList(w.get('ListView1'),rows.map(r=>[r.ip,r.port,r.info]),{columns:true,
   onSelect:i=>this.selected=rows[i],onDouble:i=>{const r=this.servers.model.records.get(rows[i]?.serverId);if(r?.running)this.onConnect?.(r,rows[i].ip);}});
  const imgs=this.data.lists['sinfrm.ImageList1'];
  this.selected=rows.find(r=>r.serverId===selectedId);
  w.get('ListView1').querySelectorAll('.list-row').forEach((row,i)=>{
   const dot=document.createElement('img');dot.src=imgs[0]?.url;dot.className='sin-status-icon';dot.alt='online';row.firstChild.prepend(dot);
   if(rows[i].serverId===selectedId)row.click();
  });
 }
 copy(text){this.clipboard=text||'';this.notify(text?'Simulated clipboard:\n'+text:'No row selected');}
 listenError(error){showMessageBox(this.wm,{id:'sin-listen-error',title:'S.I.N.',message:error.message,kind:'error',buttons:['OK']});}
 listen(enabled){try{this.notifications.setListening(enabled);}catch(error){this.listenError(error);}this.refresh();}
 receive(){
  try{const entry=this.notifications.scenario();if(!entry)return;this.refresh();this.notify((entry.label||entry.name)+' · 127.0.0.1:'+entry.port+' is now visible in S.I.N. Double-click it to connect.');}
  catch(error){this.refresh();this.listenError(error);}
 }
 sync(){this.notifications.sync();}
 dispose(){this.notifications.dispose();}
 help(){const f=this.data.forms.help;const w=this.wm.open({id:'sin-help',title:' ',width:550,height:318,parent:'sin',minimize:false,resizable:true,minWidth:300,minHeight:160});renderForm(w,f,this.data,()=>this.wm.close(w.id));const memo=w.get('Memo1');memo.readOnly=true;memo.style.lineHeight='15px';return w;}
}
