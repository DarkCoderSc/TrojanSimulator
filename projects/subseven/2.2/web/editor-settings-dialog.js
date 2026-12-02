import {el,button,place} from './controls.js';
import {showMessageBox} from '/shared/message-box.js';
import {SUBSEVEN_FOLDER_PATH} from './project-package.js';
import {saveSettingsFile,loadSettingsFile,settingsPath} from './editor-settings.js';

export function editorSettingsDialog(editor,mode){
 const {wm,fileSystem:fs}=editor,save=mode==='save';
 const w=wm.open({id:'editor-settings-file',title:save?'Save Settings As':'Load Settings',width:508,height:330,parent:'editor',minimize:false,className:'xp-dialog'});
 w.sessionRecipe={type:'editor-settings-file',mode};
 const location=place(el('input',{value:'SubSeven 2.2',readOnly:true,'data-hint':SUBSEVEN_FOLDER_PATH,'aria-label':save?'Save in':'Look in'}),70,32,423,22);
 const list=place(el('div',{class:'xp-files details',role:'listbox','aria-label':'Saved settings'}),6,63,487,166);
 const name=place(el('input',{value:save?'my settings.s7p':'','aria-label':'File name'}),95,241,300,21);
 const error=place(el('div',{role:'alert',class:'server-save-error'}),10,297,482,28);
 const accept=()=>{
  try{
   const path=settingsPath(name.value);
   if(!save){const settings=loadSettingsFile(fs,name.value);wm.close(w.id);editor.state.editor=settings;editor.commandExtra=settings.commands||[];editor.open(editor.mode);editor.refresh();return;}
   const write=()=>{try{saveSettingsFile(fs,name.value,editor.state.editor,{replace:true});wm.close(w.id);}catch(e){error.textContent=e.message;}};
   if(fs.stat(path))return showMessageBox(wm,{id:'editor-settings-replace',title:'Confirm Save As',parent:w.id,kind:'warning',message:name.value+' already exists.\nDo you want to replace it?',buttons:['Yes','No'],onChoice:choice=>{if(choice==='Yes')write();}});
   saveSettingsFile(fs,name.value,editor.state.editor);wm.close(w.id);
  }catch(e){error.textContent=e.message;}
 };
 for(const entry of fs.list(SUBSEVEN_FOLDER_PATH).filter(f=>f.kind==='file'&&/\.s7p$/i.test(f.name))){
  const row=button('',()=>{name.value=entry.name;error.textContent='';for(const n of list.children){const selected=n===row;n.classList.toggle('selected',selected);n.setAttribute('aria-selected',String(selected));}},{class:'xp-file',role:'option','aria-selected':'false'});
  row.prepend(el('img',{src:'/shared/windows-xp/hires/default.png',alt:''}));row.append(el('span',{class:'shell-file-label',text:entry.name}));row.ondblclick=accept;list.append(row);
 }
 w.content.append(place(el('label',{text:save?'Save in:':'Look in:'}),9,35,60,20),location,list,
  place(el('label',{text:'File name:'}),9,244,85,20),name,
  place(el('span',{text:'Files of type: EditServer settings (*.s7p)'}),9,270,383,20),
  place(button(save?'Save':'Open',accept,{class:'xp-button'}),418,241,75,23),
  place(button('Cancel',()=>wm.close(w.id),{class:'xp-button'}),418,268,75,23),error);
 name.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();accept();}};name.focus();if(save)name.setSelectionRange(0,11);return w;
}
