import {el,button} from './controls.js';
import {DOCUMENTS_PATH,parentPath,normalizePath} from '/shared/filesystem/model.js';
import {fileIcon} from '/shared/windows-xp/file-icons.js';
import {fileSize} from './file-manager-model.js';

// This picker browses the shared fictional library, never the host's files.
export function openUploadPicker(client,destination,parent='client-window-FileM'){
 const {wm,fileSystem:fs}=client,id='client-file-upload-picker';
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 const w=wm.open({id,title:'Upload file',width:430,height:310,parent,minimize:false,className:'xp-dialog file-upload-picker',icon:'/shared/windows-xp/hires/folder.png'});
 let path=DOCUMENTS_PATH,selected=null,signature='';
 const within=value=>value.toLowerCase()===DOCUMENTS_PATH.toLowerCase()||value.toLowerCase().startsWith(DOCUMENTS_PATH.toLowerCase()+'\\');
 const location=el('span',{class:'file-upload-location'}),list=el('div',{class:'file-upload-list',role:'listbox','aria-label':'My Documents files',tabIndex:0});
 const up=button('Up',()=>visit(parentPath(path)),{class:'xp-button','aria-label':'Up one folder'});
 const name=el('input',{readOnly:true,'aria-label':'File name'});
 const accept=()=>{
  const source=selected&&fs.stat(selected);
  if(!source||source.kind!=='file')return;
  if(!client.connection)return client.help('SubSeven','Connect to the server before uploading a file.');
  wm.close(id);client.transfers.upload(source.path,destination.replace(/\\$/,'')+'\\'+source.name,parent);
 };
 const submit=button('Open',accept,{class:'xp-button',disabled:true});
 const choose=file=>{selected=file.path;name.value=file.kind==='file'?file.name:'';submit.disabled=file.kind!=='file';for(const row of list.children)row.classList.toggle('selected',row.dataset.path===selected);};
 const render=()=>{
  if(fs.stat(path)?.kind!=='directory')path=DOCUMENTS_PATH;
  location.textContent=path===DOCUMENTS_PATH?'My Documents':'My Documents'+path.slice(DOCUMENTS_PATH.length);
  up.disabled=path===DOCUMENTS_PATH;
  const files=fs.list(path),next=JSON.stringify([path,...files.map(f=>[f.path,f.kind,f.size,f.image,f.locked])]);
  if(next===signature)return;signature=next;
  const focused=list.contains(document.activeElement)?document.activeElement.dataset.path:null;
  list.replaceChildren(...files.map(file=>{
   const row=el('button',{class:'file-upload-row',role:'option','data-path':file.path,onclick:()=>choose(file),ondblclick:()=>{choose(file);file.kind==='directory'?visit(file.path):accept();}},
    el('img',{src:fileIcon(file,16),alt:'',draggable:false}),el('span',{text:file.name}),el('small',{text:file.kind==='directory'?'File Folder':fileSize(file)+' bytes'}));
   return row;
  }));
  const file=selected&&fs.stat(selected);if(file&&file.parent===path)choose(file);else{selected=null;name.value='';submit.disabled=true;}
  if(focused)[...list.children].find(row=>row.dataset.path===focused)?.focus({preventScroll:true});
 };
 const visit=value=>{try{value=normalizePath(value);if(within(value)&&fs.stat(value)?.kind==='directory'){path=value;selected=null;render();wm.changed();}}catch{}};
 list.addEventListener('keydown',event=>{if(event.key==='Backspace'){event.preventDefault();if(path!==DOCUMENTS_PATH)visit(parentPath(path));}if(event.key==='Enter'&&selected){event.preventDefault();const file=fs.stat(selected);file?.kind==='directory'?visit(selected):accept();}});
 w.content.append(el('div',{class:'file-upload-layout'},el('div',{class:'file-upload-toolbar'},el('span',{text:'Look in:'}),location,up),list,
  el('div',{class:'file-upload-footer'},el('label',{text:'File name:'}),name,submit,button('Cancel',()=>wm.close(id),{class:'xp-button'}))));
 w.sessionRecipe={type:'file-upload-picker',destination,parent};
 w.sessionCapture=()=>({path,selected});w.sessionRestore=s=>{visit(s.path);if(typeof s.selected==='string'){selected=s.selected;signature='';render();}};
 w.disposers=[fs.subscribe(render)];render();return w;
}
