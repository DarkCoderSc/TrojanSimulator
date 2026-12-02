import {FILE_WINDOW_STATUS as status} from './file-window-status.js';

export function windowRows(wm,all=false){
 return [...wm.windows.values()].filter(w=>all||!wm.isHidden(w)).map(w=>({id:w.id,title:w.title||w.form||w.id,hidden:wm.isHidden(w)}));
}
export function controlWindow(wm,id,action,value){
 const w=wm.windows.get(id);
 const fail={close:status.closeError,focus:status.focusError,disableClose:status.disableCloseError,show:status.showError,hide:status.hideError,enable:status.enableError,disable:status.disableError,rename:status.renameError};
 if(!w)return fail[action];
 switch(action){
  case 'close':if(w.closable===false)return status.closeError;wm.close(id);return status.closed;
  case 'focus':if(w.inputDisabled)return status.focusError;wm.restore(id);return status.focused;
  case 'disableClose':return wm.setCloseEnabled(id,false)?status.closeDisabled:status.noClose;
  case 'show':wm.setHidden(id,false);wm.restore(id);return status.shown;
  case 'hide':wm.setHidden(id,true);return status.hidden;
  case 'enable':wm.setEnabled(id,true);return status.enabled;
  case 'disable':wm.setEnabled(id,false);return status.disabled;
  case 'rename':
   if(typeof value!=='string')return status.renameError;
   w.captionOverride=value.replace(/[\x00-\x1f]/g,' ').slice(0,256);wm.setTitle(id,w.captionOverride);return status.renamed;
 }
}
