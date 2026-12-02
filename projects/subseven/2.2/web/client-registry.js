import {el,button,place,renderForm,surface,frameArea} from './controls.js';
import {RegistryModel,registryWirePath} from './registry-model.js';
import {listingRequest,valueRequest,createKeyRequest,deleteKeyRequest,deleteValueRequest,createValueRequest} from './registry-wire.js';
import {RegistrySearchModel,cleanRegistryQuery} from './registry-search-model.js';

const parentPath=path=>path.includes('\\')?path.slice(0,path.lastIndexOf('\\')):null;
const same=(a,b)=>a?.toLowerCase()===b?.toLowerCase();
const identity=item=>JSON.stringify([item.path.toLowerCase(),item.kind,item.kind==='value'?item.name?.toLowerCase()??'':'']);

// A small in-memory registry, using the original DFM and extracted image lists.
// Only simulator state is read or changed; the host registry is never accessed.
export class ClientRegistry {
 constructor(client){this.client=client;this.model=client.registryModel??new RegistryModel();this.searchText='';this.searchResult='';this.searchModel=new RegistrySearchModel();this.suspended=false;this.searchTimer=null;}
 snapshot(){return {registry:this.model.snapshot(),searchText:this.searchText,searchResult:this.searchResult,search:this.searchModel.snapshot()};}
 restore(saved){this.stopSearchTimer();this.model.restore(saved?.registry);this.searchText=typeof saved?.searchText==='string'?saved.searchText.slice(0,256):'';this.searchResult=typeof saved?.searchResult==='string'?saved.searchResult.slice(0,65536):'';this.searchModel.restore(saved?.search);if(saved?.search)this.searchResult=this.searchModel.text;}
 ready(){if(this.client.connection)return true;this.client.connect();return false;}
 help(message,owner='client-window-regedit'){this.client.help('SubSeven',message,undefined,undefined,undefined,undefined,owner);}
 command(command,reply){for(const request of command.split('\r\n'))if(this.client.wireCommand(request)===false)return false;this.client.wireReply(reply);}
 attach(w){
  const {client,model}=this,tree=w.get('tree'),panel=w.get('Panel2');
  w.node.classList.add('client-registry');surface(panel,'results','page');surface(tree,'results','page');
  tree.classList.add('registry-tree','xp-scrollable');tree.setAttribute('role','tree');tree.setAttribute('aria-label','Registry');tree.tabIndex=0;
  const visibleModel=new RegistryModel();if(client.plugins?.canRun?.('GetRegistryValues')!==false)visibleModel.restore(model.snapshot());
  let expanded=new Set(),selected={kind:'key',path:model.roots[0].path},rows=[];
  const icons=client.data.lists['regedit.ImageList1'];
  const selectedKey=()=>model.getKey(selected.path);
  const select=item=>{selected={kind:item.kind,path:item.path,...(item.kind==='value'?{name:item.name}:{})};paintSelection();client.wm.changed();};
  const paintSelection=()=>{for(const row of rows){const active=identity(row.item)===identity(selected);row.node.setAttribute('aria-selected',String(active));if(active)tree.setAttribute('aria-activedescendant',row.node.id);}};
  const refresh=(path=selected.path)=>{
   if(!this.ready()||client.authorize?.(listingRequest(path))===false)return;
   if(client.plugins?.require?.(listingRequest(path),()=>refresh(path),{owner:w})===false)return;
   let key=model.getKey(path);
   // A remote key can disappear between requests. Refresh its nearest surviving
   // parent so a stale selected branch does not remain permanently unrefreshable.
   while(!key&&path){path=parentPath(path);key=path?model.getKey(path):null;}
   key??=model.roots[0];
   const entries=model.list(key.path);
   if(this.command(listingRequest(key.path),['RGV '+registryWirePath(key.path),...entries.keys.map(k=>'['+k.name),...entries.values.map(v=>(v.type==='string'?'S':v.type==='integer'?'I':'O')+v.name)].join('\r\n'))===false)return;
   if(!model.getKey(selected.path)||(selected.kind==='value'&&!model.getValue(selected.path,selected.name)))selected={kind:'key',path:key.path};
   visibleModel.restore(model.snapshot());expanded.add(key.path);render();
   client.log('registry key refreshed.');client.wm.changed();
  };
  const toggle=item=>{if(expanded.has(item.path)){expanded.delete(item.path);render();client.wm.changed();}else refresh(item.path);};
  const activate=item=>{select(item);if(item.kind==='key')refresh(item.path);else this.openValue(item.path,item.name);};
  const render=()=>{
   const scroll=tree.scrollTop,hadFocus=document.activeElement===tree;rows=[];
   const branch=(items,level=0)=>{
    const list=el('ul',{role:level?'group':'presentation'});
    for(const item of items){
     const contents=item.kind==='key'?visibleModel.list(item.path):null,children=contents?[...contents.keys.map(k=>({...k,kind:'key'})),...contents.values.map(v=>({...v,path:item.path,kind:'value'}))]:[];
     const open=expanded.has(item.path),hasChildren=children.length>0;
     const li=el('li',{role:'none'}),row=el('div',{class:'registry-row',role:'treeitem',id:w.id+'-registry-'+rows.length,'aria-level':String(level+1),'aria-label':item.name||'(Default)','aria-expanded':item.kind==='key'&&hasChildren?String(open):null});
     const expander=el('span',{class:'registry-expander'+(hasChildren?' has-children':''),'aria-hidden':'true',text:hasChildren?(open?'−':'+'):''});
     expander.addEventListener('click',event=>{event.stopPropagation();tree.focus({preventScroll:true});select(item);if(hasChildren)toggle(item);});
     expander.addEventListener('dblclick',event=>event.stopPropagation());
     const icon=icons[item.kind==='key'?(open?1:0):item.type==='string'?2:item.type==='integer'?3:4];
     row.append(expander,el('img',{src:icon.url,alt:'',width:16,height:16,draggable:false}),el('span',{class:'registry-name',text:item.name||'(Default)'}));
     row.addEventListener('click',()=>{tree.focus({preventScroll:true});select(item);});
     row.addEventListener('dblclick',()=>activate(item));li.append(row);list.append(li);rows.push({item,node:row});
     if(open&&hasChildren)li.append(branch(children,level+1));
    }return list;
   };
   tree.replaceChildren(branch(model.roots.map(r=>({...r,kind:'key'}))));paintSelection();tree.scrollTop=scroll;if(hadFocus)tree.focus({preventScroll:true});
  };
  tree.addEventListener('keydown',event=>{
   const index=rows.findIndex(r=>identity(r.item)===identity(selected)),current=rows[index];if(!current)return;
   const keys=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Enter','Delete','F5'];if(!keys.includes(event.key))return;
   event.preventDefault();event.stopPropagation();let next;
   if(event.key==='ArrowDown')next=rows[Math.min(rows.length-1,index+1)];if(event.key==='ArrowUp')next=rows[Math.max(0,index-1)];
   if(event.key==='Home')next=rows[0];if(event.key==='End')next=rows.at(-1);
   if(event.key==='ArrowRight'&&current.item.kind==='key'){if(!expanded.has(current.item.path))refresh();else if(Number(rows[index+1]?.node.getAttribute('aria-level'))>Number(current.node.getAttribute('aria-level')))next=rows[index+1];}
   if(event.key==='ArrowLeft'){if(current.item.kind==='key'&&expanded.has(current.item.path))toggle(current.item);else{const path=current.item.kind==='value'?current.item.path:parentPath(current.item.path);next=rows.find(r=>r.item.kind==='key'&&same(r.item.path,path));}}
   if(event.key==='Enter')activate(current.item);if(event.key==='F5')activate(current.item);if(event.key==='Delete')this.confirmDelete(selected);
   if(next){select(next.item);next.node.scrollIntoView({block:'nearest'});}
  });
  w.registrySelect=item=>{if(client.plugins?.canRun?.('GetRegistryValues')===false)return;visibleModel.restore(model.snapshot());selected=item;let path=item.path;while(path){expanded.add(path);path=parentPath(path);}render();rows.find(r=>identity(r.item)===identity(selected))?.node.scrollIntoView({block:'nearest'});};
  w.registryAction=name=>{
   if(!this.ready())return;
   if(name==='ToolbarButton973')activate(selected);
   if(name==='ToolbarButton971')this.confirmDelete(selected);
   if(name==='ToolbarButton972'&&selected.kind==='key')this.newKey(selectedKey()?.path);
   if(name==='ToolbarButton974'&&selected.kind==='key')this.openValue(selectedKey()?.path);
   if(name==='ToolbarButton975')this.searchPrompt();
  };
  w.sessionCapture=()=>({expanded:[...expanded],selected});
  w.sessionRestore=s=>{
   if(client.plugins?.canRun?.('GetRegistryValues')===false)return;
   expanded=new Set((Array.isArray(s?.expanded)?s.expanded:[]).slice(0,512).map(p=>{try{return model.getKey(p)?.path;}catch{return null;}}).filter(Boolean));
   try{const key=model.getKey(s?.selected?.path);if(key&&['key','value'].includes(s.selected.kind)&&(s.selected.kind==='key'||model.getValue(key.path,s.selected.name)))selected={kind:s.selected.kind,path:key.path,...(s.selected.kind==='value'?{name:s.selected.name}:{})};}catch{}
   render();
  };
  const anchors=w.onResize;w.onResize=()=>{anchors?.(w.width,w.height);const frame=frameArea(w.width,w.height);place(tree,0,0,frame.width,w.height-frame.bodyTop-frame.bottom);place(w.get('Label1'),Math.max(146,w.width-246),6,Math.min(w.width-154,236),13);};
  w.refreshRegistry=()=>{
   if(client.plugins?.canRun?.('GetRegistryValues')===false)return;
   visibleModel.restore(model.snapshot());
   for(const path of expanded)if(!model.getKey(path))expanded.delete(path);
   if(!model.getKey(selected.path))selected={kind:'key',path:model.roots[0].path};
   else if(selected.kind==='value'&&!model.getValue(selected.path,selected.name))selected={kind:'key',path:selected.path};
   render();client.wm.changed();
  };w.onResize();render();
 }
 mutate(command,operation,status,owner,resume){
  if(!this.ready()||command.split('\r\n').some(request=>this.client.authorize?.(request)===false))return false;
  if(this.client.plugins?.require?.(command.split('\r\n')[0],resume||(()=>this.mutate(command,operation,status,owner)),{owner:this.client.wm.windows.get(owner)})===false)return false;
  try{const result=operation();this.client.wm.windows.get('client-window-regedit')?.refreshRegistry();this.command(command,status);this.client.log(status);this.client.wm.changed();return result||true;}
  catch(error){this.help(error.message,owner);return false;}
 }
 newKey(path){
  if(!path||!this.model.getKey(path)||!this.ready())return;
  const {client}=this;
  if(client.plugins?.require?.('CreateRegistryKey',()=>this.newKey(path),{preflight:true,owner:client.wm.windows.get('client-window-regedit')})===false)return;
  const commit=name=>{
   const result=this.mutate(createKeyRequest(path,name),()=>this.model.createKey(path,name),'registry key created.',w.id,()=>{if(commit(name)!==false)client.wm.close(w.id);});
   if(result===false)return false;this.client.wm.windows.get('client-window-regedit')?.registrySelect({kind:'key',path:result.path});
  };
  const w=client.editor.prompt('new registry key:','',commit,'client-window-regedit',{width:241});w.sessionRecipe={type:'registry-new-key',path};return w;
 }
 openValue(path,name){
  const {client,model}=this,key=model.getKey(path);if(!key||!this.ready())return;
  if(name!==undefined&&client.authorize?.(valueRequest(key.path,name))===false)return;
  if(client.plugins?.require?.(name===undefined?'CreateRegistryValue':valueRequest(key.path,name),()=>this.openValue(path,name),{preflight:name===undefined,owner:client.wm.windows.get('client-window-regedit')})===false)return;
  const value=name===undefined?null:model.getValue(key.path,name);if(name!==undefined&&!value)return;
  const other=value?.type==='other',w=client.wm.open({id:'client-registry-value',title:' ',width:396,height:206,minimize:false,parent:'client-window-regedit',className:'client-registry-value'});
  renderForm(w,client.data.forms.RegistryValue,client.data,()=>{});
  w.sessionRecipe={type:'registry-value',path:key.path,...(value?{name:value.name}:{})};
  for(const panel of ['Panel1','Panel2'])surface(w.get(panel),'page');
  w.get('Panel1').append(el('div',{class:'registry-value-heading',text:'registry value'}));
  const pathEdit=w.get('FlatEdit1'),nameEdit=w.get('FlatEdit2'),dataEdit=w.get('FlatEdit3'),type=w.get('FlatComboBox1'),commit=w.get('OutlookBtn1'),cancel=w.get('OutlookBtn2');
  for(const [control,label] of [[pathEdit,'Registry path'],[nameEdit,'Value name'],[dataEdit,'Value data'],[type,'Value type']])control.setAttribute('aria-label',label);
  pathEdit.value=registryWirePath(key.path);nameEdit.value=value?.name??'new value';dataEdit.value=value?String(value.data??''):'';
  if(!other)type.querySelector('option:last-child').remove();type.value=value?.type??'string';
  if(value){type.disabled=true;this.command(valueRequest(key.path,value.name),'RGK '+registryWirePath(key.path)+'\\'+value.name+'\r\nType: '+value.type+'\r\nData: '+String(value.data??''));}
  commit.textContent=value?'modify':'create value';cancel.onclick=()=>client.wm.close(w.id);
  if(other){nameEdit.disabled=dataEdit.disabled=type.disabled=true;commit.hidden=true;cancel.textContent='ok';}
  else{const save=()=>{
   const input={name:nameEdit.value,type:value?.type??type.value,data:dataEdit.value},command=createValueRequest(key.path,input,value?.name);
   const result=this.mutate(command,()=>value?model.modifyValue(key.path,value.name,input):model.createValue(key.path,input),value?'registry value modified.':'registry value created.',w.id,save);
   if(result!==false){client.wm.windows.get('client-window-regedit')?.registrySelect({kind:'value',path:key.path,name:result.name});client.wm.close(w.id);}
  };commit.onclick=save;}
  for(const field of [nameEdit,dataEdit])field.addEventListener('keydown',event=>{if(event.key==='Enter'&&!other){event.preventDefault();commit.click();}});
  if(!other){nameEdit.focus();nameEdit.select();}return w;
 }
 confirmDelete(item){
  if(!item||!this.ready())return;
  const key=this.model.getKey(item.path);if(!key)return;
  if(item.kind==='key'&&!parentPath(key.path))return this.help('Root registry keys cannot be deleted.');
  if(item.kind==='value'&&!this.model.getValue(key.path,item.name))return;
  const {client}=this,w=client.wm.open({id:'client-registry-delete',title:'SubSeven',width:241,height:102,minimize:false,parent:'client-window-regedit',sound:'question'});
  const commit=()=>{
   const result=this.mutate(item.kind==='key'?deleteKeyRequest(key.path):deleteValueRequest(key.path,item.name),()=>item.kind==='key'?this.model.deleteKey(key.path):this.model.deleteValue(key.path,item.name),'registry '+item.kind+' deleted.',w.id,commit);
   if(result!==false)client.wm.close(w.id);
  };
  w.content.append(place(el('span',{text:item.kind==='key'?'delete registry key?':'delete registry value?'}),8,30,225,20),place(button('yes',commit,{class:'retro-button vcl-outlook'}),116,68,57,25),place(button('no',()=>client.wm.close(w.id),{class:'retro-button vcl-outlook'}),176,68,57,25));
  w.sessionRecipe={type:'registry-delete',item};return w;
 }
 searchPrompt(){
  if(!this.ready())return;
  const w=this.client.editor.prompt('search string:','',query=>{if(!query.trim())return false;this.search(query);},'client-window-regedit',{width:241});w.sessionRecipe={type:'registry-search-prompt'};return w;
 }
 search(query){
  if(!this.ready())return;
  query=cleanRegistryQuery(query);if(!query)return;
  if(this.client.authorize?.('SearchRegistry '+query)===false)return;
  if(this.client.plugins?.require?.('SearchRegistry '+query,()=>this.search(query),{owner:this.client.wm.windows.get('client-window-regedit')})===false)return;
  if(this.client.wireCommand('SearchRegistry '+query)===false)return;
  this.stopSearchTimer();if(!this.searchModel.start(query))return;
  this.searchText=this.searchModel.query;this.searchResult=this.searchModel.text;this.searchServer=this.client.connection.id;
  this.client.windows.open('RegSearch');this.paintSearch();
  this.client.log('searching...');this.scheduleSearch(650);this.client.wm.changed();
 }
 attachSearch(w){
  const memo=w.get('Memo1');w.node.classList.add('client-registry-search');memo.value=this.searchResult;surface(memo,'results');memo.classList.add('xp-scrollable');memo.wrap='off';memo.setAttribute('aria-label','Registry search results');
  if(w.registrySearchAttached)return;w.registrySearchAttached=true;
  memo.addEventListener('pointerdown',()=>{w.readingSearch=true;});
  const release=()=>{if(w.readingSearch){w.readingSearch=false;this.paintSearch();}};
  document.addEventListener('pointerup',release,true);document.addEventListener('pointercancel',release,true);window.addEventListener('blur',release);
  w.disposers??=[];w.disposers.push(()=>{document.removeEventListener('pointerup',release,true);document.removeEventListener('pointercancel',release,true);window.removeEventListener('blur',release);this.stopSearchTimer();this.searchModel.cancel();});
  this.scheduleSearch();
 }
 paintSearch(){
  const w=this.client.wm.windows.get('client-window-RegSearch');if(!w||w.readingSearch)return;const memo=w.get('Memo1');if(memo.value===this.searchResult)return;
  const start=memo.selectionStart,end=memo.selectionEnd,direction=memo.selectionDirection,top=memo.scrollTop,left=memo.scrollLeft;
  const follow=start===end&&top+memo.clientHeight>=memo.scrollHeight-8;
  memo.value=this.searchResult;memo.setSelectionRange(Math.min(start,memo.value.length),Math.min(end,memo.value.length),direction);memo.scrollTop=follow?memo.scrollHeight:top;memo.scrollLeft=left;
 }
 stopSearchTimer(){clearTimeout(this.searchTimer);this.searchTimer=null;}
 scheduleSearch(delay=120){
  this.stopSearchTimer();if(!this.searchModel.active||this.suspended||this.client.wm.stage.inert||!this.client.wm.windows.has('client-window-RegSearch'))return;
  if(this.client.plugins?.canRun?.('SearchRegistry')===false){this.searchModel.cancel();return;}
  if(!this.client.connection||(this.searchServer&&this.client.connection.id!==this.searchServer)){this.searchModel.cancel();return;}
  this.searchTimer=setTimeout(()=>{
   this.searchTimer=null;
   if(this.suspended||this.client.wm.stage.inert||!this.client.wm.windows.has('client-window-RegSearch'))return;
   if(this.client.plugins?.canRun?.('SearchRegistry')===false){this.searchModel.cancel();return;}
   if(!this.client.connection||(this.searchServer&&this.client.connection.id!==this.searchServer)){this.searchModel.cancel();return;}
   this.searchModel.advance();this.searchResult=this.searchModel.text;this.paintSearch();
   if(this.searchModel.active)this.scheduleSearch();
   else{this.client.wireReply('RGS\r\n'+this.searchResult);this.client.log('registry search results received.');}
   this.client.wm.changed();
  },delay);
 }
 suspend(){this.suspended=true;this.stopSearchTimer();}
 resume(){this.suspended=false;this.searchServer=this.client.connection?.id;this.scheduleSearch();}
 connectionChanged(){if(!this.client.connection||(this.searchServer&&this.searchServer!==this.client.connection.id)){this.stopSearchTimer();this.searchModel.cancel();}}
 dispose(){this.stopSearchTimer();this.searchModel.cancel();}
}
