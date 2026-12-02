import {el,button,place} from './controls.js';
import {PLUGINS_PATH,PLUGIN_CATALOG} from './project-package.js';
import {pluginSize} from './plugin-selection.js';

// This is a picker for the bundled simulated catalog, with no filesystem upload
// or arbitrary path field. The same entries back Explorer and both editor modes.
export function pluginFilePicker(wm,fileSystem,plugins,accept,parent='editor',replaceIndex){
 const w=wm.open({id:'virtual-plugin-picker',title:'Open',width:508,height:346,parent,minimize:false,className:'xp-dialog'});
 let selected=null;
 const installed=new Set(plugins.filter((_,index)=>index!==replaceIndex).map(file=>file.name.toLowerCase()));
 const location=place(el('input',{'aria-label':'Look in',readOnly:true,value:'SubSeven 2.2\\plugins','data-hint':PLUGINS_PATH}),70,32,423,22);
 const list=place(el('div',{class:'xp-files details',role:'listbox','aria-label':'SubSeven plugins'}),6,63,487,178);
 const name=place(el('input',{'aria-label':'File name',readOnly:true}),95,253,300,21);
 const error=place(el('div',{role:'alert',class:'server-save-error'}),10,311,482,28);
 const submit=()=>{if(!selected)return;try{if(accept(selected)!==false)wm.close(w.id);}catch(e){error.textContent=e.message;}};
 for(const entry of PLUGIN_CATALOG){
  const unavailable=installed.has(entry.name.toLowerCase())||(fileSystem&&!fileSystem.stat(entry.path));
  const row=button('',()=>{
   selected=entry.path;name.value=entry.name;error.textContent='';
   list.querySelectorAll('button').forEach(n=>{const active=n===row;n.classList.toggle('selected',active);n.setAttribute('aria-selected',String(active));});
  },{class:'xp-file',role:'option','aria-selected':'false',disabled:unavailable,
   title:installed.has(entry.name.toLowerCase())?'Already added':pluginSize(entry.size)+' bytes'});
  row.prepend(el('img',{src:'/shared/windows-xp/hires/dll.png',alt:'',draggable:false}));row.append(el('span',{class:'shell-file-label',text:entry.name}));
  row.ondblclick=submit;row.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();submit();}};list.append(row);
 }
 w.content.append(place(el('label',{text:'Look in:'}),9,35,60,20),location,list,
  place(el('label',{text:'File name:'}),9,256,85,20),name,
  place(el('span',{text:'Files of type: SubSeven plugins (*.dll)'}),9,282,383,20),
  place(button('Open',submit,{class:'xp-button'}),418,253,75,23),
  place(button('Cancel',()=>wm.close(w.id),{class:'xp-button'}),418,280,75,23),error);
 return w;
}
