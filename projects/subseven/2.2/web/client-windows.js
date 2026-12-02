import {el,button,renderForm,fillList,menu,setHint,surface} from './controls.js';
import {attachFileManager} from './file-manager.js';
import {attachWindowControl} from './client-window-control.js';
import {attachProcesses} from './client-processes.js';
import {attachNetstat} from './client-netstat.js';
import {attachRecordedPasswords} from './client-recorded-passwords.js';
import {createClientAppearance,openColorPreferences} from './client-preferences.js';

function* walk(node){yield node;for(const child of node.children)yield* walk(child);}
const panelClasses=new Set(['TFlatTabControl','TTreeView','TfcTreeView','TSplitter','TRxSplitter']);
// Container intent is independent from TPanel's historical blue fill. Keep
// this small map for structural/status containers; configuration panels use
// page and actual toolbar panels are identified by their command controls.
const panelSurfaces={
 AddressBook:{Panel1:'results'},CommandsCFG:{Panel1:'chrome',Panel2:'console'},ConHist:{Panel1:'separator'},
 FileM:{Panel4:'status'},icqtakeover:{Panel2:'results'},keylogger:{Panel2:'results'},
 LoggedKeys:{Panel4:'separator',Panel2:'results',Panel3:'results'},
 network:{Panel2:'results'},Processes:{Panel2:'results'},
 Queue:{Panel1:'status',Panel2:'status',Panel3:'status',Panel4:'status'},
 Recorded:{Panel5:'separator',Panel2:'separator',Panel3:'results',Panel4:'results'},
 regedit:{Panel2:'results'},TransferForm:{Panel1:'results'}
};
// Only structural pane layouts expose the separator between their content
// blocks. A configuration dialog may contain a memo or a partial panel while
// its labels and action row still belong on the ordinary page backdrop.
const paneForms=new Set([
 'AddressBook','Capture','CommandsCFG','ConHist','Console','FileM','icqtakeover','keylogger',
 'LoggedKeys','NetStat','network','PCInfo','Plugins','Processes','Queue',
 'Recorded','regedit','RegSearch','Sniffer','Spies','TransferForm','Webcam','WinM'
]);

// Live menu/page controls also supply the display text. A configLine preserves
// original spacing when the navigation parser trimmed a label or action.
function menuLines(items,indent=''){
 return items.flatMap(item=>{
  const line=item.configLine??(item.label+(item.action?'='+item.action:''));
  return [indent+line,...menuLines(item.children,indent+'.')];
 });
}
function configSections(data){
 return {
  OnConnect:{button:'OutlookBtn1',title:'OnConnect commands',text:['refreshfiles c:\\','refreshdrives','refreshwindows 0','listplugins','GetConnection','Password '].join('\n')},
  commands:{button:'OutlookBtn2',title:'commands.cfg',text:data.commandReference},
  menu:{button:'OutlookBtn3',title:'menu.cfg',text:menuLines(data.menu).join('\n')+'\n\n'},
  pages:{button:'OutlookBtn4',title:'pages.cfg',text:Object.entries(data.pages).flatMap(([name,controls])=>[
   'newpage '+name,...controls.map(control=>' '+control.type+'('+[...control.rect,...control.args].join(',')+')'),'end'
  ]).join('\n')+'\n\n'}
 };
}

// Original DFM geometry supplies the secondary windows. Custom Delphi widgets
// are adapted to inert DOM containers; no original event-handler code is run.
export class ClientWindows {
 constructor(client){this.client=client;this.appearance=createClientAppearance();}
 open(name,{renderFoundRows}={}){
  const {wm,data}=this.client,id='client-window-'+name;
  if(name==='ScriptTester')return;
  if(name==='Preferences')return openColorPreferences(this.client,this.appearance);
  if(wm.windows.has(id)){
   wm.restore(id);const w=wm.windows.get(id);
   if(name==='NetStat')w.refreshNetstat?.();
   if(name==='FoundFiles'&&renderFoundRows)w.refreshMachine(renderFoundRows);
   return w;
  }
  const original=data.forms[name];if(!original)return;
  const form=structuredClone(original);
  for(const n of walk(form)){
   if(panelClasses.has(n.class))n.class='TPanel';
   else if(n.class==='TMd4TabbedList')n.class='TListBox';
   else if(name==='CommandsCFG'&&n.name==='Memo1'){n.class='TMemo';n.p.ReadOnly=true;n.p.ScrollBars='ssBoth';}
  }
  const title=original.children.find(n=>n.class==='TSubForm')?.p.Title||original.p.Caption;
  const w=wm.open({id,title,width:name==='Capture'?425:original.p.ClientWidth,height:name==='Capture'?390:original.p.ClientHeight,icon:data.icons['16'],
   className:'client-secondary',minimize:!['TransferForm','CommandsCFG','Console','Scanner','IPTool','AddressBook','EditAB','proxies','regedit','RegistryValue','RegSearch','network','Processes','NetStat','PCInfo','ConHist','FileM','Queue','Upload','FindFiles','FoundFiles','WinM','Recorded','LoggedKeys','MsgManager','Matrix','icqtakeover','TTT','PacketSniffer','Sniffer','Capture','Webcam','Plugins','Spies'].includes(name),form:name,
   resizable:['CommandsCFG','Console','AddressBook','PCInfo','network','Processes','NetStat','regedit','RegSearch','FileM','Queue','FoundFiles','WinM','Recorded','keylogger','LoggedKeys','Sniffer','Capture','Plugins','Spies'].includes(name),minWidth:name==='Capture'?325:name==='FileM'?249:['FoundFiles','WinM','Recorded'].includes(name)?300:original.p.ClientWidth,minHeight:name==='Capture'?170:name==='FileM'?381:['FoundFiles','WinM','Recorded'].includes(name)?180:original.p.ClientHeight});
  // These forms expose their frame through the existing gaps around panes.
  // The marker changes paint only, including hand-built capture/webcam views.
  if(paneForms.has(name))w.node.dataset.sub7Layout='panes';
  if(name==='Capture')return this.client.screenCapture.attach(w);
  if(name==='Webcam')return this.client.webcam.attach(w);
  renderForm(w,form,data,(n,owner)=>this.action(n,owner));
  for(const n of walk(original)){
   const element=w.get(n.name);if(!element)continue;
   if(n.class==='TPanel')surface(element,panelSurfaces[name]?.[n.name]||(n.children.some(child=>child.class==='TToolbarButton97')?'chrome':'page'),'status');
   if(n.class==='TTreeView'||n.class==='TfcTreeView')surface(element,'results');
   if(n.class==='TRxSplitter'||n.class==='TSplitter')surface(element,'splitter');
   if(n.class==='TFlatTabControl'){
    element.classList.add('client-tabs');surface(element,'chrome','page');const notebook=element.querySelector('.vcl-notebook');
    const tabs=el('div',{class:'client-tab-strip',role:'tablist'});
    const select=index=>{notebook&&[...notebook.children].forEach((p,i)=>{p.hidden=i!==index;});[...tabs.children].forEach((b,i)=>{b.classList.toggle('selected',i===index);b.setAttribute('aria-selected',String(i===index));});};
    (n.p['Tabs.Strings']||[]).forEach((text,index)=>tabs.append(button(text,()=>select(index),{role:'tab'})));
    element.append(tabs);select(n.p.ActiveTab||0);
   }
   if(n.class==='TMd4TabbedList')surface(element,'results','page');
   if(n.class==='TToolbarButton97'){element.setAttribute('aria-label',n.p.Hint||n.name);element.classList.add('client-tool');}
   if(n.class==='TListView'&&n.p.ShowColumnHeaders===false)element.querySelector('.list-head').hidden=true;
  }
  if(['PacketSniffer','Sniffer'].includes(name))this.client.sniffer.attach(w);
  if(name==='TTT')this.client.tictactoe.attach(w);
  if(name==='ConHist')this.attachHistory(w);
  if(name==='CommandsCFG')this.attachCommands(w);
  if(name==='PCInfo')this.client.pcInfo.attach(w);
  if(name==='proxies')this.client.proxy.attach(w);
  if(name==='IPTool')this.client.ipTool.attach(w);
  if(name==='Scanner')this.client.scanners.attach(w);
  if(name==='AddressBook')this.client.addressBook.attach(w);
  if(name==='keylogger'||name==='LoggedKeys')this.client.keyboard.attach(w);
  if(name==='Matrix')this.client.matrix.attachChat(w);
  if(['MsgManager','Spies','icqtakeover'].includes(name))this.client.messages.attach(w);
  if(['FindFiles','FoundFiles'].includes(name))this.client.fileSearch.attach(w,renderFoundRows);
  if(name==='WinM')attachWindowControl(this.client,w);
  if(name==='network')this.client.networkBrowser.attach(w);
  if(name==='regedit')this.client.registry.attach(w);
  if(name==='RegSearch')this.client.registry.attachSearch(w);
  if(name==='Recorded'){attachRecordedPasswords(this.client,w);this.client.passwords.render();}
  if(name==='Console')this.client.console.attach(w);
  if(name==='FileM')attachFileManager(this.client,w);
  if(name==='Processes')attachProcesses(this.client,w);
  if(name==='NetStat')attachNetstat(this.client,w);
  if(name==='Plugins')this.client.plugins.attach(w);
  if(name==='Queue')this.client.transfers.attachQueue(w);
  if(name==='Upload')this.client.transfers.attachUpload(w);
  if(name==='TransferForm')this.client.transfers.attachTransfer(w);
  return w;
 }
 attachCommands(w){
  const sections=configSections(this.client.data),memo=w.get('Memo1');
  surface(memo,'console');memo.wrap='off';memo.style.whiteSpace='pre';
  memo.dataset.sessionExclude='true';
  w.get('Label1').hidden=true;
  w.get('OutlookBtn5').disabled=true;w.get('OutlookBtn6').disabled=true;
  let selected='menu';
  const select=name=>{
   if(!Object.hasOwn(sections,name))return;
   selected=name;const section=sections[name];
   memo.value=section.text;memo.setAttribute('aria-label',section.title);
   memo.scrollTop=0;memo.scrollLeft=0;
   for(const [key,item] of Object.entries(sections))w.get(item.button).setAttribute('aria-pressed',String(key===name));
   this.client.wm.setTitle(w.id,'commands   [editing '+section.title+']');
  };
  w.showCommandSection=buttonName=>{
   const entry=Object.entries(sections).find(([,section])=>section.button===buttonName);
   if(entry)select(entry[0]);
  };
  w.sessionCapture=()=>({section:selected});
  w.sessionRestore=s=>select(s.section);
  select(selected);
 }
 attachHistory(w){
  const list=w.get('ListView1');surface(w.get('Panel1'),'separator','page');
  surface(w.get('Label1'),'status','page');w.selectedHistory=-1;
  w.sessionCapture=()=>({selected:w.selectedHistory});
  w.sessionRestore=s=>{w.selectedHistory=Number.isInteger(s.selected)&&this.client.history.entries[s.selected]?s.selected:-1;};
  list.addEventListener('contextmenu',event=>{
   event.preventDefault();const entry=this.client.history.entries[w.selectedHistory];
   menu([{label:'delete selected entry',disabled:!entry,action:()=>{this.client.history.remove(w.selectedHistory);w.selectedHistory=-1;this.refreshHistory();}},'-',
    {label:'copy ip to clipboard',disabled:!entry,action:()=>navigator.clipboard?.writeText(entry.host).catch(()=>{})},
    {label:'copy ip:port to clipboard',disabled:!entry,action:()=>navigator.clipboard?.writeText(entry.host+':'+entry.port).catch(()=>{})}],list,{point:{x:event.clientX,y:event.clientY}});
  });
  this.refreshHistory();
 }
 refreshHistory(){
  const w=this.client.wm.windows.get('client-window-ConHist');if(!w)return;
  fillList(w.get('ListView1'),this.client.history.entries.map(e=>[e.host,e.port]),{columns:true,onSelect:index=>{
   w.selectedHistory=index;const entry=this.client.history.entries[index];
   this.client.host=this.client.hostInput.value=entry.host;this.client.port=this.client.portInput.value=entry.port;
  }});
 }
 action(n,w){
  const label=(n.p.Caption||n.p.Hint||'').replaceAll('&','');
  if(w.form==='CommandsCFG'){
   if(n.name==='OutlookBtn7')return this.client.wm.close(w.id);
   return w.showCommandSection(n.name);
  }
  if(w.form==='proxies')return this.client.proxy.action(n.name,w);
  if(w.form==='IPTool')return this.client.ipTool.action(n.name,w);
  if(w.form==='Scanner')return this.client.scanners.localAction(n.name);
  if(w.form==='AddressBook')return this.client.addressBook.action(n.name);
  if(['PacketSniffer','Sniffer'].includes(w.form))return this.client.sniffer.action(n.name,w);
  if(w.form==='TTT'){if(n.name==='OutlookBtn1')this.client.tictactoe.start();if(n.name==='OutlookBtn2'&&this.client.authorize?.('TTTClose')!==false)this.client.tictactoe.stop();return;}
  if(w.form==='regedit')return w.registryAction(n.name);
  if(w.form==='WinM')return w.windowAction(n.name);
  if(w.form==='Recorded')return w.recordedAction(n.name);
  if(['Queue','Upload'].includes(w.form))return this.client.transfers.action(n.name,w);
  if(['ok','cancel','close'].includes(label.toLowerCase())){this.client.wm.close(w.id);return;}
  if(label==='apply')return;
  if(w.form==='keylogger'||w.form==='LoggedKeys')return this.client.keyboard.action(n,w);
  if(w.form==='Matrix'){if(n.name==='OutlookBtn1'&&this.client.authorize?.('StopMatrix')!==false)this.client.matrix.stop();if(n.name==='OutlookBtn2')this.client.matrix.send();return;}
  if(['MsgManager','Spies','icqtakeover'].includes(w.form))return this.client.messages.action(n,w);
  if(w.form==='network')return this.client.networkBrowser.action(n.name,w);
  if(w.form==='FileM'&&w.fileActions?.[n.name])return w.fileActions[n.name]();
  if(w.form==='FindFiles'&&n.name==='OutlookBtn1')return this.client.fileSearch.search();
  if(w.form==='FoundFiles'&&n.name==='OutlookBtn1')return this.client.fileSearch.move();
  if(w.form==='Processes')return w.processAction(n.name);
  if(w.form==='Plugins')return this.client.plugins.action(n.name,w);
  this.client.pageAction(n.p.OnClick||n.name,label||w.title);
 }
 refreshConsole(){this.client.console?.render?.();}
 refreshInfo(capture=false){
  const {connection,wm}=this.client;
  this.client.passwords?.render();
  for(const window of wm.windows.values()){
   window.refreshMachine?.();
   if(capture&&connection){window.captureWindows?.();window.captureFiles?.();window.captureProcesses?.({background:true});}
  }
 }
}
