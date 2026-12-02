import {el} from '/shared/dom.js';
import {fitDialogContent} from '/shared/dialog-layout.js';

// Generated servers belong to the shared desktop. Do not present locations
// which the simulator cannot actually save into.
export function saveServerDialog(wm,submit,parent='editor'){
 const w=wm.open({id:'virtual-file-picker',title:'Save As',width:360,height:180,parent,minimize:false,className:'xp-dialog server-save-dialog'});
 const name=el('input',{id:'server-save-name',value:'server.exe','aria-label':'File name'});
 const error=el('div',{class:'server-save-error',role:'alert',hidden:true});
 const accept=()=>{
  const value=name.value.trim();
  if(!value||/[\\/<>:"|?*\x00-\x1f]/.test(value)||/^[. ]+$/.test(value)){
   error.textContent='Enter a file name without a folder path.';error.hidden=false;name.focus();return;
  }
  if(submit(value)!==false)wm.close(w.id);
 };
 const layout=el('div',{class:'server-save-layout'},
  el('div',{class:'server-save-fields'},
   el('span',{text:'Save in:'}),el('div',{class:'server-save-location','aria-label':'Save location'},
    el('img',{src:'/shared/windows-xp/hires/my-computer.png',alt:'',draggable:false}),el('span',{text:'Desktop'})),
   el('label',{htmlFor:name.id,text:'File name:'}),name,
   el('span',{text:'Files of type:'}),el('span',{text:'Application (*.exe)'})),error,
  el('div',{class:'server-save-actions'},el('button',{class:'xp-button',text:'Save',onclick:accept}),
   el('button',{class:'xp-button',text:'Cancel',onclick:()=>wm.close(w.id)})));
 w.content.append(layout);fitDialogContent(wm,w,layout);
 name.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();accept();}});
 name.focus();name.setSelectionRange(0,6);return w;
}
