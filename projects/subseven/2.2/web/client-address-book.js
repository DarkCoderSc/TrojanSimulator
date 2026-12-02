import {el,button,renderForm,fillList,place,surface,frameArea} from './controls.js';
import {AddressBookModel} from './address-book-model.js';
import {DOCUMENTS_PATH,normalizePath,parentPath} from '/shared/filesystem/model.js';
import {fileIcon} from '/shared/windows-xp/file-icons.js';

const bookId='client-window-AddressBook';
const within=path=>path.toLowerCase()===DOCUMENTS_PATH.toLowerCase()||path.toLowerCase().startsWith(DOCUMENTS_PATH.toLowerCase()+'\\');

export class ClientAddressBook{
 constructor(client){this.client=client;this.model=new AddressBookModel();this.selected=null;this.editId=null;}
 attach(w){
  if(w.form!=='AddressBook')return;
  w.node.classList.add('sub7-address-book');
  const list=w.get('ab'),check=w.get('FlatCheckBox1').input;
  const resize=w.onResize;
  w.onResize=(width,height)=>{
   resize?.(width,height);
   const frame=frameArea(width,height);place(list,0,0,frame.width,height-(44+frame.border)-frame.bottom);
   w.get('FlatCheckBox1').style.left=(frame.width-48)+'px';
   list.applyColumns?.();
  };
  w.onResize(w.width,w.height);
  list.setAttribute('aria-label','Address book entries');list.setAttribute('role','listbox');
  check.checked=this.model.closeOnConnect;check.addEventListener('change',()=>{this.model.closeOnConnect=check.checked;this.client.wm.changed();});
  list.addEventListener('keydown',event=>{
   const rows=this.model.entries,index=rows.findIndex(e=>e.id===this.selected);let next;
   if(event.key==='ArrowDown')next=Math.min(rows.length-1,index+1);if(event.key==='ArrowUp')next=Math.max(0,index-1);
   if(event.key==='Home')next=0;if(event.key==='End')next=rows.length-1;
   if(next!==undefined){event.preventDefault();if(rows[next]){this.selected=rows[next].id;this.paintSelection(w);list.querySelectorAll('.list-row')[next]?.scrollIntoView({block:'nearest'});}}
   if(event.key==='Enter'){event.preventDefault();this.connect();}if(event.key==='Delete'){event.preventDefault();this.remove();}if(event.key==='F2'){event.preventDefault();if(this.selected)this.edit(this.selected);}
  });
  w.sessionCapture=()=>({selected:this.selected});w.sessionRestore=s=>{this.selected=this.model.entries.some(e=>e.id===s?.selected)?s.selected:null;this.paintSelection(w);};
  this.paint();return w;
 }
 paintSelection(w){const list=w.get('ab');list.selection.clear();[...list.querySelectorAll('.list-row')].forEach((row,index)=>{const selected=this.model.entries[index]?.id===this.selected;row.classList.toggle('selected',selected);row.setAttribute('aria-selected',String(selected));if(selected)list.selection.add(index);});}
 paint(){
  const w=this.client.wm.windows.get(bookId);if(!w?.get)return;
  const list=w.get('ab'),body=list.querySelector('.list-body'),top=body.scrollTop;
  if(!this.model.entries.some(e=>e.id===this.selected))this.selected=null;
  fillList(list,this.model.entries.map(e=>[e.host,e.port,e.comment,e.status]),{columns:true,icon:(_,index)=>this.client.data.lists['AddressBook.ImageList1'][{'n/a':0,online:1,offline:2}[this.model.entries[index].status]].url,
   onSelect:index=>{this.selected=this.model.entries[index].id;this.client.wm.changed();},onDouble:()=>this.connect()});
  this.paintSelection(w);body.scrollTop=top;w.get('FlatCheckBox1').input.checked=this.model.closeOnConnect;
 }
 changed(){this.paint();this.client.wm.changed();}
 error(message,parent=bookId){this.client.help('address book',message,undefined,undefined,undefined,undefined,parent);}
 edit(entryId=null){
  const c=this.client,existing=this.model.entries.find(e=>e.id===entryId);if(entryId&&!existing)return;
  this.editId=entryId;const form=structuredClone(c.data.forms.EditAB),title=existing?'edit entry':'add entry';
  const w=c.wm.open({id:'client-address-book-entry',title,width:form.p.ClientWidth,height:form.p.ClientHeight,parent:bookId,minimize:false,className:'client-secondary sub7-address-entry',form:'EditAB',icon:c.data.icons['16']});
  renderForm(w,form,c.data,n=>{if(n.name==='OutlookBtn2')c.wm.close(w.id);if(n.name==='OutlookBtn1')accept();});
  surface(w.get('Panel1'),'page','status');
  const fields=[['FlatEdit1','ip/uin/host',existing?.host||c.hostInput?.value||'localhost'],['FlatEdit2','port',existing?.port||c.portInput?.value||27374],['FlatEdit3','comment',existing?.comment||'']];
  for(const [name,label,value]of fields){const field=w.get(name);field.value=String(value);field.setAttribute('aria-label',label);field.maxLength=name==='FlatEdit2'?5:name==='FlatEdit3'?1024:255;}
  const accept=()=>{try{const value={host:w.get('FlatEdit1').value,port:w.get('FlatEdit2').value,comment:w.get('FlatEdit3').value};const row=existing?this.model.edit(existing.id,value):this.model.add(value);this.selected=row.id;c.wm.close(w.id);this.changed();}catch(error){this.error(error.message,w.id);}};
  w.content.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();accept();}if(event.key==='Escape'){event.preventDefault();c.wm.close(w.id);}});
  w.sessionRecipe={type:'address-book-entry',entryId};w.get('FlatEdit1').focus();w.get('FlatEdit1').select();return w;
 }
 remove(){if(this.selected){this.model.remove(this.selected);this.selected=null;this.changed();}}
 ping(all=false){const rows=all?this.model.entries:this.model.entries.filter(e=>e.id===this.selected);for(const row of rows)this.model.ping(row.id,this.client.servers.model.records.values());this.changed();}
 connect(){
  const row=this.model.entries.find(e=>e.id===this.selected);if(!row)return;const c=this.client;
  // The original checked option hides the book before starting the attempt.
  if(this.model.closeOnConnect)c.wm.close(bookId);
  if(c.connection)c.disconnect();c.host=c.hostInput.value=row.host;c.port=c.portInput.value=String(row.port);c.connect();c.wm.changed();
 }
 action(name){const actions={ToolbarButton975:()=>this.connect(),ToolbarButton971:()=>this.edit(),ToolbarButton976:()=>{if(this.selected)this.edit(this.selected);},ToolbarButton972:()=>this.remove(),ToolbarButton973:()=>this.ping(),ToolbarButton974:()=>this.ping(true),ToolbarButton977:()=>this.fileDialog('save'),ToolbarButton978:()=>this.fileDialog('load')};actions[name]?.();}
 saveFile(path){
  const fs=this.client.fileSystem,content=this.model.serialize();path=normalizePath(path);if(!within(path))throw Error('Choose a file in My Documents.');
  const existing=fs.stat(path);if(existing)fs.writeText(path,content);else{path=fs.destination(path);fs.commit({type:'put',path,entry:{kind:'file',source:'session',sessionId:'session-file-'+fs.changes.length,content,size:new TextEncoder().encode(content).length}});}
  this.client.log('address book saved.',false);this.client.wm.changed();return path;
 }
 loadFile(path){const fs=this.client.fileSystem;path=normalizePath(path);if(!within(path))throw Error('Choose a file in My Documents.');const content=fs.readText(path);if(content===null)throw Error('The selected file cannot be read as an address book.');const count=this.model.load(content);this.selected=null;this.changed();this.client.log('address book loaded.',false);return count;}
 fileDialog(mode='load'){
  const c=this.client,{wm,fileSystem:fs}=c,id='client-address-book-file',save=mode==='save';
  if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  const w=wm.open({id,title:save?'Save As':'Open',width:430,height:310,parent:bookId,minimize:false,className:'xp-dialog sub7-address-file',icon:'/shared/windows-xp/hires/folder.png'});
  let path=DOCUMENTS_PATH,selected=null;const location=el('span',{class:'sub7-address-location'}),list=el('div',{class:'sub7-address-files',role:'listbox','aria-label':'My Documents files',tabIndex:0}),name=el('input',{value:save?'ab.txt':'','aria-label':'File name'}),error=el('div',{class:'sub7-address-file-error',role:'alert',hidden:true});
  const showError=message=>{error.textContent=message;error.hidden=false;};
  const accept=()=>{
   const filename=name.value.trim();if(!filename||/[\\/<>:"|?*\x00-\x1f]/.test(filename))return showError('Enter a file name without a folder path.');
   try{const target=normalizePath(path+'\\'+filename);if(save)this.saveFile(target);else this.loadFile(target);wm.close(id);}catch(e){showError(e.message);}
  };
  const submit=button(save?'Save':'Open',accept,{class:'xp-button'}),up=button('Up',()=>visit(parentPath(path)),{class:'xp-button','aria-label':'Up one folder'});
  const choose=file=>{selected=file.path;name.value=file.kind==='file'?file.name:save?'ab.txt':'';for(const row of list.children)row.classList.toggle('selected',row.dataset.path===selected);};
  const render=()=>{
   if(fs.stat(path)?.kind!=='directory')path=DOCUMENTS_PATH;location.textContent=path===DOCUMENTS_PATH?'My Documents':'My Documents'+path.slice(DOCUMENTS_PATH.length);up.disabled=path===DOCUMENTS_PATH;
   list.replaceChildren(...fs.list(path).filter(f=>f.kind==='directory'||/\.txt$/i.test(f.name)).map(file=>el('button',{class:'sub7-address-file-row',role:'option','data-path':file.path,onclick:()=>choose(file),ondblclick:()=>{choose(file);file.kind==='directory'?visit(file.path):accept();}},el('img',{src:fileIcon(file,16),alt:'',draggable:false}),el('span',{text:file.name}))));
  };
  const visit=value=>{try{value=normalizePath(value);if(within(value)&&fs.stat(value)?.kind==='directory'){path=value;selected=null;error.hidden=true;render();wm.changed();}}catch{}};
  list.addEventListener('keydown',event=>{if(event.key==='Backspace'&&path!==DOCUMENTS_PATH){event.preventDefault();visit(parentPath(path));}if(event.key==='Enter'&&selected){event.preventDefault();fs.stat(selected)?.kind==='directory'?visit(selected):accept();}});
  name.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();accept();}});
  w.content.append(el('div',{class:'sub7-address-file-layout'},el('div',{class:'sub7-address-file-toolbar'},el('span',{text:save?'Save in:':'Look in:'}),location,up),list,error,el('div',{class:'sub7-address-file-footer'},el('label',{text:'File name:'}),name,submit,button('Cancel',()=>wm.close(id),{class:'xp-button'})),el('span',{text:'Files of type: Text files (*.txt)'})));
  w.sessionRecipe={type:'address-book-file',mode:save?'save':'load'};w.sessionCapture=()=>({path,name:name.value});w.sessionRestore=s=>{visit(s?.path);if(typeof s?.name==='string')name.value=s.name.slice(0,255);};render();name.focus();name.select();return w;
 }
 snapshot(){return this.model.snapshot();}
 restore(saved){this.model.restore(saved);this.selected=null;}
}
