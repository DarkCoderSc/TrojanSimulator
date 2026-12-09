import {el} from './dom.js';
import {focusSimulatedControl,openDesktopMenu} from './desktop-menu.js';
import {DESKTOP_ACCOUNT} from './desktop-account.js';
import {fitDialogContent} from './dialog-layout.js';
import {showMessageBox} from './message-box.js';
import {DESKTOP_PATH,isNotepadTextFile,validFileName} from './filesystem/model.js';
import {virtualFilePicker} from './virtual-file-picker.js';

const notepadIcon='/shared/windows-xp/hires/notepad.png';
const menuItem=(text,action)=>el('button',{role:'menuitem',text,onclick:()=>action()});
function menuButton(label,items){
 const button=el('button',{type:'button',text:label,'aria-haspopup':'menu','aria-expanded':'false',
  onclick:()=>openDesktopMenu(button,items(),'tray-menu',{placement:'menubar'})});
 return button;
}

function aboutNotepad(wm,owner){
 const id=owner.id+'-about';
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 const w=wm.open({id,parent:owner.id,modalScope:'application',title:'About Notepad',width:432,height:365,
  minimize:false,processId:false,taskbar:false,icon:notepadIcon,captionIcon:null,className:'xp-dialog notepad-about'});
 const banner=el('div',{class:'notepad-about-banner','aria-hidden':'true'},
  el('small',{class:'notepad-about-banner-copyright',text:'Copyright © 1985–2001\nMicrosoft Corporation'}),
  el('div',{class:'notepad-about-brand','aria-hidden':'true'},
   el('img',{src:'/shared/windows-xp/png/windows-flag.png',alt:'',width:60,height:53,draggable:false}),
   el('div',{},el('small',{text:'Microsoft®'}),el('b',{},'Windows',el('sup',{text:'xp'})),el('span',{text:'Professional'}))),
  el('i',{text:'Microsoft'}));
 const eula=el('button',{class:'notepad-about-eula',type:'button',role:'link',text:'End-User License Agreement',
  onclick:()=>showMessageBox(wm,{id:id+'-eula',parent:id,modalScope:'application',title:'End-User License Agreement',
   captionIcon:null,kind:'[none]',message:'The Windows XP End-User License Agreement is supplied with the original Windows installation media.'})});
 const info=el('div',{class:'notepad-about-info'},
  el('div',{text:'Microsoft ® Notepad'}),
  el('div',{text:'Version 5.1 (Build 2600.xpsp_sp3_qfe.130704-0421 : Service Pack 3)'}),
  el('div',{text:'Copyright © 2007 Microsoft Corporation'}),
  el('div',{class:'notepad-about-license'},
   el('div',{},'This product is licensed under the terms of the ',eula,' to:'),
   el('div',{class:'notepad-about-account',text:DESKTOP_ACCOUNT.name})),
  el('div',{class:'notepad-about-memory'},'Physical memory available to Windows: ',
   el('span',{text:wm.availablePhysicalMemoryKB().toLocaleString('en-US')+' KB'})));
 const ok=el('button',{class:'xp-button',text:'OK',onclick:()=>wm.close(id)});
 const layout=el('div',{class:'notepad-about-layout'},banner,
  el('div',{class:'notepad-about-body'},el('img',{src:notepadIcon,alt:'',width:32,height:32,draggable:false}),info),
  el('div',{class:'notepad-about-actions'},ok));
 w.content.append(layout);
 w.sessionRecipe={type:'notepad-about'};
 fitDialogContent(wm,w,layout,{preferredWidth:432});
 focusSimulatedControl(ok,wm.stage);
 return w;
}

// Only the standalone desktop editor receives a filesystem. Project-specific
// editors retain their own commit behavior and file viewers retain their bindings.
function desktopEditor(wm,w,text,getFileSystem){
 const id=w.id,pickerId=id+'-save-as',confirmId=id+'-replace';
 let filename='',fileId=null;
 const filenameOf=path=>path.slice(path.lastIndexOf('\\')+1);
 const pathOf=name=>DESKTOP_PATH+'\\'+name;
 const bind=file=>{filename=file?.name||'';fileId=file?.sessionId??null;wm.setTitle(id,(filename||'Untitled')+' - Notepad');};
 const boundFile=()=>{
  if(!fileId)return null;
  const fs=getFileSystem(),entry=fs.stat(pathOf(filename));
  if(entry?.sessionId===fileId)return isNotepadTextFile(entry)?entry:null;
  return fs.list(DESKTOP_PATH).find(file=>file.sessionId===fileId&&isNotepadTextFile(file));
 };
 const error=(parent,message)=>showMessageBox(wm,{id:id+'-error',parent,modalScope:'application',title:'Notepad',kind:'error',literalText:true,message});
 function write(name,closeAfterSave,expectedId){
  if(!validFileName(name))throw Error('Enter a filename without a folder path.');
  const saved=getFileSystem().writeNotepadText(pathOf(name),text.value,expectedId);
  bind(saved);
  if(wm.windows.has(pickerId))wm.close(pickerId);
  if(closeAfterSave)wm.close(id);
  else{text.focus();wm.changed();}
 }
 function replace(name,expectedId){
  if(!validFileName(name)||!wm.windows.has(pickerId))return;
  const target=getFileSystem().stat(pathOf(name));
  if(!isNotepadTextFile(target)||target.sessionId!==expectedId)return;
  const dialog=showMessageBox(wm,{id:confirmId,parent:pickerId,modalScope:'application',title:'Save As',
   kind:'warning',literalText:true,message:name+' already exists. Do you want to replace it?',buttons:['Yes','No'],
   onChoice:answer=>{
    if(answer!=='Yes'||!wm.windows.has(pickerId))return;
    try{write(name,wm.windows.get(pickerId).sessionRecipe.closeAfterSave,expectedId);}catch(e){error(pickerId,e.message);}
   }});
  dialog.sessionRecipe={type:'notepad-replace',name,fileId:expectedId};
 }
 function saveAs(closeAfterSave=false){
  if(wm.windows.has(pickerId)){wm.restore(pickerId);return wm.windows.get(pickerId);}
  const fs=getFileSystem();
  const picker=virtualFilePicker(wm,{id:pickerId,parent:id,fileSystem:fs,folder:DESKTOP_PATH,folderLabel:'Desktop',
   mode:'save',initialName:filename,typeLabel:'Text documents (*.txt)',acceptFile:isNotepadTextFile,onAccept:path=>{
    let name=filenameOf(path);
    if(!name.includes('.'))name+='.txt';
    if(!/\.txt$/i.test(name))throw Error('Notepad can only save .txt files.');
    const target=fs.stat(pathOf(name));
    if(target){
     if(!isNotepadTextFile(target))throw Error('Choose a new name. This file was not created by Notepad or is read-only.');
     replace(name,target.sessionId);
    }else write(name,closeAfterSave,null);
    return false; // write also closes the picker when the editor has a pending close.
   }});
  picker.sessionRecipe={type:'notepad-save-as',closeAfterSave};
  picker.content.querySelector('[aria-label="File name"]').focus();
  return picker;
 }
 function save(closeAfterSave=false){
  if(!fileId)return saveAs(closeAfterSave);
  try{write(boundFile()?.name||filename,closeAfterSave,fileId);}catch(e){error(id,e.message);}
 }
 function confirmClose(){
  const dialog=showMessageBox(wm,{id:id+'-save-changes',parent:id,modalScope:'application',title:'Notepad',
   kind:'question',message:'Do you want to save the changes to '+(filename||'Untitled')+'?',buttons:['Yes','No','Cancel'],
   onChoice:answer=>{if(answer==='Yes')save(true);else if(answer==='No')wm.close(id);}});
  dialog.sessionRecipe={type:'notepad-save-changes'};
 }
 w.onRequestClose=()=>{
  const existing=boundFile()?.content;
  if((existing??'').replace(/\r\n/g,'\n')===text.value)wm.close(id);
  else confirmClose();
 };
 w.sessionCapture=()=>({filename,fileId});
 w.sessionRestore=saved=>{
  filename=validFileName(saved?.filename)?saved.filename:'';
  fileId=filename&&typeof saved?.fileId==='string'?saved.fileId:null;
  bind(boundFile());
 };
 w.notepadEditor={saveAs,replace,confirmClose};
 return {save,saveAs};
}

export class Notepad {
 constructor(wm,{id,title,source,content,icon,readOnly=false,windowOptions={},getFileSystem}) {
  Object.assign(this,{wm,id,title,source,icon,readOnly,windowOptions,getFileSystem});
  if(content!==undefined)this.contents=Promise.resolve(content);
 }
 launch() {
  if(this.wm.windows.has(this.id)){this.wm.restore(this.id);return this.wm.windows.get(this.id);}
  const w=this.wm.open({id:this.id,title:this.title,width:Math.min(760,this.wm.stage.clientWidth-24),
   height:Math.min(520,this.wm.stage.clientHeight-24),minWidth:320,minHeight:180,
   className:'xp-dialog xp-notepad',processName:'notepad.exe',processMemory:3900,icon:this.icon,captionIcon:this.icon,resizable:true,maximize:true,...this.windowOptions});
  const text=el('textarea',{class:'notepad-text','aria-label':this.title.split(' - ')[0]+' contents',wrap:'off',spellcheck:false,
   autocomplete:'off',autocapitalize:'off',readOnly:this.readOnly,'aria-readonly':String(this.readOnly),value:'Loading…'});
  const editor=this.getFileSystem&&!this.readOnly?desktopEditor(this.wm,w,text,this.getFileSystem):null;
  w.notepadAbout=()=>aboutNotepad(this.wm,w);
  const menu=el('div',{class:'notepad-menubar','aria-label':'Notepad menu'},
   editor?menuButton('File',()=>[menuItem('Save',editor.save),menuItem('Save As...',editor.saveAs)]):el('span',{text:'File'}),
   ...['Edit','Format','View'].map(label=>el('span',{text:label})),
   menuButton('Help',()=>[menuItem('About Notepad',w.notepadAbout)]));
  w.content.append(menu,text);
  w.content.addEventListener('keydown',event=>{
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
    event.preventDefault();
    if(event.shiftKey)editor?.saveAs();else editor?.save();
   }
  });
  text.addEventListener('keydown',event=>{
   if(event.key==='Tab'&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!text.readOnly){
    event.preventDefault();text.setRangeText('\t',text.selectionStart,text.selectionEnd,'end');text.dispatchEvent(new Event('input',{bubbles:true}));
   }
  });
  this.contents??=fetch(this.source).then(response=>{
   if(!response.ok)throw new Error('Document unavailable');return response.text();
  });
  w.ready=this.contents.then(value=>{if(this.wm.windows.get(this.id)===w){text.value=value;text.setSelectionRange(0,0);if(this.wm.active===w.id)text.focus();text.scrollTop=0;text.scrollLeft=0;}})
   .catch(()=>{text.value='Unable to open this local document.';this.contents=null;});
  return w;
 }
}
