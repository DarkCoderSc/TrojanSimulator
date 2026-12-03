import {el} from '../dom.js';
import {openDesktopMenu} from '../desktop-menu.js';
import {FolderHistory} from './history.js';

export function createExplorerWindowIds(wm, base) {
 let sequence = 0;
 return {
  matches(id) {
   return id === base || (typeof id === 'string' && id.startsWith(base) &&
    /^-(?:[2-9]\d*|1\d+)$/.test(id.slice(base.length)));
  },
  next() {
   let id;
   do {
    sequence++;
    id = sequence === 1 ? base : base + '-' + sequence;
   } while (wm.windows.has(id));
   return id;
  }
 };
}

export function explorerFileItem(name, icon, detail, open, key){
 return el('button',{
  class:'document-file', 'data-file':key, 'aria-label':name,
  'data-help-style':'file', 'data-help':[name, detail].filter(Boolean).join('\n'),
  ondblclick:open,
  onkeydown(event){
   if(event.key==='Enter'&&!event.repeat){event.preventDefault();open();}
  }
 }, icon, el('span',{},el('span',{class:'document-filename',text:name}),el('small',{text:detail})));
}

export function explorerAddressBar(icon, address){
 return el('div',{class:'bonus-address'},el('span',{text:'Address'}),el('div',{},icon,address));
}

export function explorerWindowKeydown(openWindow, navigate){
 return event=>{
  if(event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key.toLowerCase()==='n'){
   event.preventDefault();event.stopPropagation();
   if(!event.repeat)openWindow();
  }else navigate?.(event);
 };
}

export function createExplorerNavigation({initialFolder,getFolder,onNavigate}){
 const history=new FolderHistory(initialFolder);
 let popup;
 const dismiss=()=>{popup?.dismiss();popup=null;};
 const changed=()=>{dismiss();refresh();onNavigate(history.current);};
 const go=index=>{if(history.go(index))changed();};
 const visit=folder=>{if(getFolder(folder)&&history.visit(folder))changed();};
 const openHistory=(direction,anchor)=>{
  popup=openDesktopMenu(anchor,history.entries(direction).map(({folder,index})=>el('button',{
   role:'menuitem',text:getFolder(folder).name,onclick:()=>go(index)
  })),'tray-menu explorer-history-menu');
 };
 const group=(direction,label,showLabel)=>{
  const button=el('button',{class:'explorer-nav-button',type:'button','aria-label':label,onclick:()=>go(history.index+direction)},
   el('span',{class:'explorer-nav-orb '+(direction<0?'back':'forward'),'aria-hidden':'true'}),showLabel?el('span',{text:label}):null);
  const menu=el('button',{class:'explorer-nav-history',type:'button','aria-label':label+' history','aria-haspopup':'menu','aria-expanded':'false',onclick:()=>openHistory(direction,menu)},el('span',{'aria-hidden':'true'}));
  return {button,menu,node:el('div',{class:'explorer-nav-group'},button,menu)};
 };
 const back=group(-1,'Back',true),forward=group(1,'Forward',false);
 const node=el('nav',{class:'explorer-navigation','aria-label':'Folder navigation'},back.node,forward.node);
 const refresh=()=>{
  const current=history.current,visits=history.visits.filter(folder=>getFolder(folder));
  if(visits.length!==history.visits.length){const before=history.visits.slice(0,history.index+1).filter(folder=>getFolder(folder)).length;history.visits=visits.length?visits:[initialFolder];history.index=Math.max(0,before-1);if(current&&getFolder(current))history.index=Math.max(0,history.visits.lastIndexOf(current,history.index));}
  back.button.disabled=back.menu.disabled=!history.canBack;
  forward.button.disabled=forward.menu.disabled=!history.canForward;
  back.button.dataset.hint=history.canBack?'Back to '+getFolder(history.visits[history.index-1]).name:'Back';
  forward.button.dataset.hint=history.canForward?'Forward to '+getFolder(history.visits[history.index+1]).name:'Forward';
 };
 const keydown=event=>{
  if(!event.altKey||event.ctrlKey||event.metaKey)return;
  if(!['ArrowLeft','ArrowRight','ArrowUp'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  if(event.key==='ArrowUp')visit(getFolder(history.current)?.parent);else go(history.index+(event.key==='ArrowLeft'?-1:1));
 };
 refresh();
 return {node,visit,keydown,dispose:dismiss,reconcile:refresh,snapshot:()=>({visits:[...history.visits],index:history.index}),
  restore(saved){if(!Array.isArray(saved?.visits))return;const visits=saved.visits.slice(0,256).filter(f=>typeof f==='string'&&getFolder(f));if(!visits.length)return;history.visits=visits;history.index=Number.isInteger(saved.index)?Math.max(0,Math.min(visits.length-1,saved.index)):0;changed();},
  reset(folder){history.reset(folder);changed();}};
}
