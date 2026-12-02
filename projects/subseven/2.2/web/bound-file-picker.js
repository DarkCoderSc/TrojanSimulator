import {el,button,place} from './controls.js';
import {DOCUMENTS_PATH,normalizePath,parentPath} from '/shared/filesystem/model.js';
import {fileIcon} from '/shared/windows-xp/file-icons.js';

export function boundFilePicker(wm,fileSystem,accept,parent='editor'){
 const w=wm.open({id:'virtual-file-picker',title:'Open',width:508,height:318,parent,minimize:false,className:'xp-dialog'});
 let folder=DOCUMENTS_PATH,selected=null;
 const within=path=>path.toLowerCase()===DOCUMENTS_PATH.toLowerCase()||path.toLowerCase().startsWith(DOCUMENTS_PATH.toLowerCase()+'\\');
 const location=place(el('input',{'aria-label':'Look in',readOnly:true}),70,32,370,22);
 const list=place(el('div',{class:'xp-files',role:'listbox','aria-label':'My Documents files and folders'}),6,63,487,151);
 const name=place(el('input',{'aria-label':'File name',readOnly:true}),95,226,300,21);
 const error=place(el('div',{role:'alert',class:'server-save-error'}),10,285,482,28);
 const up=place(button('↑',()=>open(parentPath(folder)),{class:'xp-tool',title:'Up one level','aria-label':'Up one level'}),449,32,25,22);
 const submit=()=>{if(!selected)return;try{if(accept(selected)!==false)wm.close(w.id);}catch(e){error.textContent=e.message;}};
 const draw=()=>{
  location.value=folder===DOCUMENTS_PATH?'My Documents':'My Documents'+folder.slice(DOCUMENTS_PATH.length);
  selected=null;name.value='';error.textContent='';up.disabled=folder===DOCUMENTS_PATH;list.replaceChildren();
  for(const entry of fileSystem.list(folder)){
   const row=button('',()=>{
    selected=entry.path;name.value=entry.name;
    list.querySelectorAll('button').forEach(n=>{const active=n===row;n.classList.toggle('selected',active);n.setAttribute('aria-selected',String(active));});
   },{class:'xp-file',role:'option','aria-selected':'false'});
   row.prepend(el('img',{src:entry.kind==='directory'?'/shared/windows-xp/hires/folder.png':fileIcon(entry),alt:'',draggable:false}));row.append(el('span',{class:'shell-file-label',text:entry.name}));
   row.ondblclick=()=>entry.kind==='directory'?open(entry.path):submit();
   row.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();entry.kind==='directory'?open(entry.path):submit();}};
   list.append(row);
  }
 };
 const open=path=>{if(!path)return;path=normalizePath(path);if(!within(path)||fileSystem.stat(path)?.kind!=='directory')return;folder=path;draw();};
 w.content.append(place(el('label',{text:'Look in:'}),9,35,60,20),location,up,list,
  place(el('label',{text:'File name:'}),9,229,85,20),name,
  place(el('span',{text:'Files of type: All files and folders (*.*)'}),9,252,383,20),
  place(button('Open',submit,{class:'xp-button'}),418,226,75,23),
  place(button('Cancel',()=>wm.close(w.id),{class:'xp-button'}),418,253,75,23),error);
 draw();return w;
}
