import {el,button,fillList,place,menu,setHint,surface,frameArea} from './controls.js';
import {SPY_SERVICES,SpiesModel,spyCommands} from './spies-model.js';
import {DOCUMENTS_PATH} from '/shared/filesystem/model.js';
import {showMessageBox} from '/shared/message-box.js';

const windowId='client-window-Spies';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export class ClientSpies{
 constructor(client){this.client=client;this.model=new SpiesModel();this.tab=0;this.widths=[121,97,121,105];}
 attach(w){
  w.node.classList.add('client-spies');
  const tabs=w.get('TabControl').querySelector('.client-tab-strip'),notebook=w.get('Notebook');
  // The original Spies form intentionally keeps black pane surrounds and
  // headings beneath its blue tabs. Retain those original paint exceptions,
  // while all adapted palettes share the same results/toolbar surfaces.
  for(const name of ['Panel1','Panel2','TabControl'])surface(w.get(name),'chrome','status');
  surface(notebook,'page');
  for(const node of notebook.querySelectorAll('.vcl-panel'))if(node.dataset.sub7Surface!=='splitter')surface(node,'results','page');
  for(const node of notebook.querySelectorAll('.vcl-label'))surface(node,'results','page');
  tabs.setAttribute('aria-label','Messaging services');
  tabs.replaceChildren(...SPY_SERVICES.map((service,index)=>button(service.id,()=>this.selectTab(index),{role:'tab',id:'spy-tab-'+service.id,'aria-controls':'spy-page-'+service.id})));
  [...notebook.children].forEach((page,index)=>{page.id='spy-page-'+SPY_SERVICES[index].id;page.setAttribute('role','tabpanel');page.setAttribute('aria-labelledby','spy-tab-'+SPY_SERVICES[index].id);});
  tabs.addEventListener('keydown',event=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();this.selectTab(event.key==='Home'?0:event.key==='End'?3:(this.tab+(event.key==='ArrowLeft'?3:1))%4);tabs.children[this.tab].focus();
  });
  for(const service of SPY_SERVICES){
   const {id,index,button:control}=service,list=w.get('ListBox'+index),memo=w.get('Memo'+index),tool=w.get(control);
   list.setAttribute('aria-label',id==='icq'?'ICQ events':id.toUpperCase()+' instant messages');list.setAttribute('role','listbox');
   memo.readOnly=true;memo.spellcheck=false;memo.setAttribute('aria-label',id.toUpperCase()+' captured message');memo.classList.add('xp-scrollable');
   const context=event=>{event.preventDefault();this.options(id,event.currentTarget,{x:event.clientX,y:event.clientY});};
   tool.addEventListener('contextmenu',context);list.addEventListener('contextmenu',context);
   list.addEventListener('keydown',event=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const rows=this.model.records(id);if(!rows.length)return;
    event.preventDefault();event.stopPropagation();const selected=rows.findIndex(row=>row.id===this.model.services[id].selected);
    const next=event.key==='Home'?0:event.key==='End'?rows.length-1:clamp(selected+(event.key==='ArrowUp'?-1:1),0,rows.length-1);
    this.model.select(id,rows[next].id);this.paintSelection(w,service);list.children[next]?.scrollIntoView({block:'nearest'});this.changed();
   });
   this.splitter(w,service);
  }
  w.onResize=()=>this.layout(w);this.layout(w);this.syncConnection();this.paint();
  w.sessionCapture=()=>({tab:this.tab,widths:[...this.widths]});
  w.sessionRestore=s=>{if(Number.isInteger(s?.tab))this.tab=clamp(s.tab,0,3);if(Array.isArray(s?.widths))this.widths=this.widths.map((v,i)=>Number.isFinite(s.widths[i])?clamp(s.widths[i],64,1000):v);this.layout(w);this.paint();};
  // The DFM's 2-second timer exists only while the Spies form exists. Saved
  // records live in the project session, independently of closing this window.
  const timer=setInterval(()=>this.poll(),2000);w.disposers??=[];w.disposers.push(()=>clearInterval(timer));
 }
 layout(w){
  const frame=frameArea(w.width,w.height),width=frame.width,height=w.height-frame.bodyTop-frame.bottom,innerWidth=width-8,innerHeight=height-24;
  place(w.get('Panel1'),frame.left,frame.top,width,frame.toolbarBottom-frame.top);place(w.get('Panel2'),frame.left,frame.bodyTop,width,height);place(w.get('TabControl'),0,0,width,height);place(w.get('Notebook'),4,20,innerWidth,innerHeight);
  [...w.get('Notebook').children].forEach(page=>place(page,0,0,innerWidth,innerHeight));
  for(const {index}of SPY_SERVICES){
   const left=clamp(this.widths[index-1],64,Math.max(64,innerWidth-120)),right=innerWidth-left-3;
   const [leftPanel,rightPanel]=index===1?['Panel4','Panel3']:['Panel'+(index*2+1),'Panel'+(index*2+2)];
   place(w.get(leftPanel),0,0,left,innerHeight);place(w.get(rightPanel),left+3,0,right,innerHeight);
   place(w.get('RxSplitter'+index),left,0,3,innerHeight);place(w.get('Label'+(index*2-1)),0,0,left,13);place(w.get('Label'+index*2),0,0,right,13);
   place(w.get('ListBox'+index),0,13,left,Math.max(1,innerHeight-13));place(w.get('Memo'+index),0,13,right,Math.max(1,innerHeight-13));
  }
 }
 splitter(w,{id,index}){
  const grip=w.get('RxSplitter'+index);surface(grip,'splitter');grip.classList.add('spy-splitter');grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Resize '+id+' event list');
  let cancel=()=>{};
  const set=value=>{this.widths[index-1]=clamp(value,64,Math.max(64,frameArea(w.width,w.height).width-131));this.layout(w);this.changed();};
  grip.addEventListener('pointerdown',event=>{
   if(event.button!==0)return;event.preventDefault();event.stopPropagation();cancel();grip.focus();grip.setPointerCapture(event.pointerId);
   const start=event.clientX,left=parseFloat(grip.style.left),scale=w.node.getBoundingClientRect().width/w.width,pointer=event.pointerId;
   const move=next=>{if(next.pointerId===pointer)set(left+(next.clientX-start)/(scale||1));};
   cancel=()=>{grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',cancel);grip.removeEventListener('pointercancel',cancel);grip.removeEventListener('lostpointercapture',cancel);if(grip.hasPointerCapture(pointer))grip.releasePointerCapture(pointer);cancel=()=>{};};
   grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',cancel);grip.addEventListener('pointercancel',cancel);grip.addEventListener('lostpointercapture',cancel);
  });
  grip.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopPropagation();set(parseFloat(grip.style.left)+(event.key==='ArrowLeft'?-10:10));}});
  w.disposers??=[];w.disposers.push(()=>cancel());
 }
 selectTab(index){this.tab=index;this.paintTabs();this.changed();}
 paintTabs(){
  const w=this.client.wm.windows.get(windowId);if(!w)return;
  [...w.get('Notebook').children].forEach((page,index)=>{page.hidden=index!==this.tab;});
  [...w.get('TabControl').querySelector('.client-tab-strip').children].forEach((tab,index)=>{tab.classList.toggle('selected',index===this.tab);tab.setAttribute('aria-selected',String(index===this.tab));tab.tabIndex=index===this.tab?0:-1;});
 }
 changed(){this.client.wm.changed?.();}
 generation(){return Number.isSafeInteger(this.client.connection?.processGeneration)?this.client.connection.processGeneration:0;}
 syncConnection(){
  const connection=this.client.connection,server=connection?.running===false?null:connection?.id;
  if(this.model.connectionChanged(server,this.generation())){this.paint();this.changed();}
 }
 stop(){this.model.stop();this.paint();this.changed();}
 toggle(id,desired){
  const c=this.client;if(!c.connection||c.connection.running===false)return c.connect();
  this.syncConnection();
  const state=this.model.services[id];if(!state)return;
  const enabled=desired??!(state.enabled&&state.server===c.connection.id),commands=spyCommands(id,enabled);
  // Validate the whole operation first: ICQ/AIM each contain several requests.
  // A denied suffix must not leave a partly enabled local simulation behind.
  if([...commands,...(enabled?['GetSpy']:[])].some(command=>c.authorize?.(command)===false))return false;
  if(!enabled&&c.plugins?.canRun(commands[0])===false){this.model.setEnabled(id,false,c.connection.id,this.generation());this.paint();this.changed();return true;}
  if(c.plugins?.require(commands[0],()=>this.toggle(id,enabled),{owner:c.wm.windows.get(windowId)})===false)return false;
  for(const command of commands)if(c.wireCommand(command)===false)return false;
  this.model.setEnabled(id,enabled,c.connection.id,this.generation());this.selectTab(SPY_SERVICES.findIndex(service=>service.id===id));
  c.log(SPY_SERVICES.find(service=>service.id===id).name+' spy '+(enabled?'enabled':'disabled'),false);this.paint();this.changed();
  if(enabled)this.poll();return true;
 }
 poll(){
  const c=this.client;if(c.wm.stage?.inert)return;
  this.syncConnection();const server=c.connection?.id;
  if(!server)return;
  const active=Object.values(this.model.services).some(state=>state.enabled&&state.server===server);
  if(!active)return;
  if(c.plugins?.canRun('GetSpy')===false||c.authorize?.('GetSpy',{silent:true})===false){this.model.stop();this.paint();this.changed();return;}
  if(c.wireCommand('GetSpy',{silent:true})===false)return;
  const before=Object.fromEntries(SPY_SERVICES.map(({id})=>[id,this.model.services[id].captured]));
  if(this.model.poll(server,this.generation())){
   // Text-only fixture replies. Windows captions determine service routing in
   // the original client; these bytes never leave the simulated network.
   for(const {id}of SPY_SERVICES)if(this.model.services[id].captured>before[id]){const row=this.model.records(id).at(-1);c.wireReply('Spy: '+row.title+'\r\n'+row.text);}
   this.paint();this.changed();
  }
 }
 paintSelection(w,service){
  const {id,index}=service,state=this.model.services[id],rows=this.model.records(id),list=w.get('ListBox'+index),memo=w.get('Memo'+index);
  list.selection?.clear();[...list.children].forEach((node,i)=>{const selected=rows[i]?.id===state.selected;node.classList.toggle('selected',selected);node.setAttribute('aria-selected',String(selected));if(selected)list.selection?.add(i);});
  const selected=rows.find(row=>row.id===state.selected),value=(selected?.text||'').replace(/\r\n?/g,'\n');if(memo.value!==value){memo.value=value;memo.scrollTop=0;}
 }
 paint(){
  const w=this.client.wm.windows.get(windowId);if(!w)return;this.paintTabs();
  for(const service of SPY_SERVICES){
   const {id,index}=service,list=w.get('ListBox'+index),rows=this.model.records(id),tool=w.get(service.button),state=this.model.services[id],top=list.scrollTop;
   // Existing rows are not recreated on every timer poll, preserving pointer
   // selection while the user reads a captured conversation.
   const signature=rows.map(row=>row.id).join('|');
   if(list.spySignature!==signature){fillList(list,rows.map(row=>row.title),{onSelect:i=>{this.model.select(id,rows[i].id);this.paintSelection(w,service);this.changed();}});list.spySignature=signature;list.scrollTop=top;}
   this.paintSelection(w,service);tool.setAttribute('aria-pressed',String(state.enabled));
   setHint(tool,'enable/disable '+service.name+' spy\r\n[right click for more options]');
   const image=tool.querySelector('img'),asset=this.client.data.lists['Main.ImageList1'][state.enabled?service.activeIcon:service.icon];if(image&&asset)image.src=asset.url;
  }
 }
 options(id,anchor,point){menu([{label:id==='icq'?'clear all events':'clear all instant messages',action:()=>{this.model.clear(id);this.paint();this.changed();}},'-',{label:id==='icq'?'save all events to file...':'save all ims to file...',action:()=>this.save(id)}],anchor,{point});}
 save(id,content=this.model.export(id)){
  if(!SPY_SERVICES.some(service=>service.id===id))return;
  const c=this.client,wm=c.wm,w=wm.open({id:'client-spy-save',title:'Save As',width:380,height:155,parent:windowId,minimize:false,className:'xp-dialog'});
  content=String(content).slice(0,60000);w.sessionRecipe={type:'spy-save',service:id,content};
  const name=place(el('input',{value:id+'_spy.log','aria-label':'File name'}),84,74,280,22),error=place(el('div',{role:'alert'}),12,128,352,20);
  const accept=()=>{
   const filename=name.value.trim();if(!filename||/[\\/<>:"|?*\x00-\x1f]/.test(filename))return void(error.textContent='Enter a valid file name.');
   const path=DOCUMENTS_PATH+'\\'+filename,existing=c.fileSystem.stat(path);
   const write=()=>{try{if(existing)c.fileSystem.writeText(path,content);else{c.fileSystem.destination(path);c.fileSystem.commit({type:'put',path,entry:{kind:'file',source:'session',sessionId:'spy-log-'+crypto.randomUUID(),userGenerated:true,content,size:new TextEncoder().encode(content).length}});}wm.close(w.id);c.log(id+' spy log saved.',false);this.changed();}catch(e){error.textContent=e.message;}};
   if(existing)return showMessageBox(wm,{id:'client-spy-replace',title:'Confirm Save As',parent:w.id,kind:'warning',message:filename+' already exists.\nDo you want to replace it?',buttons:['Yes','No'],onChoice:choice=>{if(choice==='Yes')write();}});write();
  };
  w.content.append(place(el('span',{text:'Save in: My Documents'}),12,39,340,20),place(el('label',{text:'File name:'}),12,77,68,20),name,
   place(button('Save',accept,{class:'xp-button'}),205,104,75,23),place(button('Cancel',()=>wm.close(w.id),{class:'xp-button'}),289,104,75,23),error);
  name.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();accept();}});name.focus();name.select();return w;
 }
 snapshot(){return this.model.snapshot();}
 restore(saved){this.model.restore(saved);}
}
