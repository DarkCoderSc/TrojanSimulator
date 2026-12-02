import {el} from './dom.js';
import {normalizePath,parentPath} from './filesystem/model.js';
import {fileIcon} from './windows-xp/file-icons.js';

const place=(node,x,y,width,height)=>{Object.assign(node.style,{position:'absolute',left:x+'px',top:y+'px',width:width+'px',height:height+'px'});return node;};

// A modeled-file picker. Optional navigation stays beneath its trusted folder;
// no saved selection or editable field can turn it into a host file chooser.
export function virtualFilePicker(wm,{id,parent,modalScope='application',fileSystem,folder,folderLabel,allowNavigation=false,acceptFile=()=>true,typeLabel='All files (*.*)',mode='open',initialName='',initialFolder,extension='',onAccept}){
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 folder=normalizePath(folder);
 const saving=mode==='save';
 const w=wm.open({id,parent,modalScope,title:saving?'Save As':'Open',width:508,height:305,minimize:false,processId:false,className:'xp-dialog'});
 let selected=null,current=folder,accepting=false;
 const list=place(el('div',{class:'xp-files',role:'listbox','aria-label':folderLabel+' files'}),8,64,484,144);
 const name=place(el('input',{id:id+'-filename','aria-label':'File name',readOnly:!saving,maxLength:255,value:saving?String(initialName).slice(0,255):''}),95,220,304,23);
 const error=place(el('div',{role:'alert'}),10,277,482,20);
 const lookup=path=>{try{return typeof path==='string'?fileSystem.stat(path):null;}catch{return null;}};
 const within=path=>{try{const value=normalizePath(path).toLowerCase(),root=folder.toLowerCase();return value===root||value.startsWith(root.endsWith('\\')?root:root+'\\');}catch{return false;}};
 const valid=entry=>entry?.kind==='file'&&parentPath(entry.path)?.toLowerCase()===current.toLowerCase()&&within(entry.path)&&acceptFile(entry);
 const directory=entry=>allowNavigation&&entry?.kind==='directory'&&within(entry.path)&&parentPath(entry.path)?.toLowerCase()===current.toLowerCase();
 const updateButton=()=>{open.disabled=accepting||!(selected||(saving&&name.value.trim()));};
 const submit=()=>{
  if(accepting||wm.windows.get(id)!==w)return;
  const entry=lookup(selected);
  if(directory(entry)){navigate(entry.path);return;}
  if(saving){
   try{
    let filename=name.value.trim();if(!filename)throw Error('Enter a filename.');if(extension&&!filename.toLowerCase().endsWith(extension.toLowerCase()))filename+=extension;
    if(!filename||/[\\/]/.test(filename))throw Error('Enter a filename without a folder path.');
    const path=fileSystem.destination(current+(current.endsWith('\\')?'':'\\')+filename);
    if(!within(path))throw Error('Choose a file in this simulated folder.');
    const result=onAccept(path);
    if(result&&typeof result.then==='function'){
     accepting=true;updateButton();
     Promise.resolve(result).then(value=>{if(value!==false&&wm.windows.get(id)===w)wm.close(id);},
      e=>{if(wm.windows.get(id)===w)error.textContent=e.message;}).finally(()=>{
      if(wm.windows.get(id)===w){accepting=false;updateButton();}
     });
    }
    else if(result!==false)wm.close(id);
   }catch(e){error.textContent=e.message;}
   return;
  }
  if(!valid(entry)){error.textContent='Select an available file from this folder.';return;}
  try{if(onAccept(entry.path)!==false)wm.close(id);}catch(e){error.textContent=e.message;}
 };
 const open=place(el('button',{class:'xp-button',text:saving?'Save':'Open',disabled:saving?!name.value:true,onclick:submit}),417,220,75,23);
 const select=path=>{
  const entry=lookup(path);selected=valid(entry)||directory(entry)?entry.path:null;if(!saving||!directory(entry))name.value=selected?entry.name:'';updateButton();
  for(const row of list.children){const active=row.dataset.path===selected;row.classList.toggle('selected',active);row.setAttribute('aria-selected',String(active));}
 };
 const location=place(el('input',{'aria-label':'Look in',value:folderLabel,readOnly:true}),76,32,allowNavigation?366:416,23);
 const up=allowNavigation?place(el('button',{class:'xp-button',text:'Up','aria-label':'Up one level',disabled:true,onclick:()=>navigate(parentPath(current))}),450,32,42,23):null;
 const render=()=>{
 if(list.replaceChildren)list.replaceChildren();else list.textContent='';
 for(const entry of fileSystem.list(current).filter(entry=>entry.kind==='file'||allowNavigation&&entry.kind==='directory')){
  const row=el('button',{class:'xp-file',role:'option','aria-selected':'false','data-path':entry.path,disabled:!valid(entry),
   onclick:()=>{error.textContent='';select(entry.path);},ondblclick:()=>{select(entry.path);submit();},
   onkeydown:event=>{if(event.key==='Enter'){event.preventDefault();select(entry.path);submit();}}},
   el('img',{src:fileIcon(entry),alt:'',draggable:false}),el('span',{class:'shell-file-label',text:entry.name}));
  if(directory(entry))row.disabled=false;list.append(row);
 }};
 const navigate=path=>{
  const entry=lookup(path);if(!allowNavigation||entry?.kind!=='directory'||!within(entry.path))return false;
  current=entry.path;selected=null;if(!saving)name.value='';updateButton();error.textContent='';
  location.value=current.toLowerCase()===folder.toLowerCase()?folderLabel:folderLabel+current.slice(folder.length);
  up.disabled=current.toLowerCase()===folder.toLowerCase();render();return true;
 };
 render();if(initialFolder)navigate(initialFolder);
 if(saving){name.addEventListener('input',()=>{selected=null;updateButton();error.textContent='';});name.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();submit();}});}
 w.content.append(place(el('label',{text:'Look in:'}),10,35,60,20),
  location,...(up?[up]:[]),list,
  place(el('label',{text:'File name:'}),10,223,80,20),name,open,
  place(el('label',{text:'Files of type:'}),10,251,80,20),
  place(el('select',{'aria-label':'Files of type'},el('option',{text:typeLabel})),95,248,304,23),
  place(el('button',{class:'xp-button',text:'Cancel',onclick:()=>wm.close(id)}),417,248,75,23),error);
 w.sessionCapture=()=>({...(allowNavigation?{selected,folder:current}:{selected}),...(saving?{filename:name.value.slice(0,255)}:{})});
 w.sessionRestore=data=>{if(allowNavigation)navigate(within(data?.folder)?data.folder:folder);select(data?.selected);if(saving&&typeof data?.filename==='string'){name.value=data.filename.slice(0,255);updateButton();}};
 return w;
}
