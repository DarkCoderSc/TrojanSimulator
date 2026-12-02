import {fillList} from './controls.js';

// Resolution labels match the original list; only the shared simulated desktop
// service can choose a mode. No host display settings are read or changed.
export class ClientResolution {
 constructor(client){this.client=client;this.listed=false;this.selected=null;this.view=null;}
 modes(){return this.client.desktopServices?.resolution?.list()||[];}
 attach(view){
  this.view=view;
  const list=view.values.get('RES_LB');
  list.dataset.font='courier';list.style.font="12px/15px var(--font-courier-12,'Courier New'),monospace";
  list.addEventListener('keydown',event=>{
   if(!this.listed)return;
   const modes=this.modes(),index=modes.findIndex(mode=>mode.id===this.selected);
   let next;
   if(event.key==='ArrowDown')next=Math.min(modes.length-1,index+1);
   else if(event.key==='ArrowUp')next=Math.max(0,index-1);
   else if(event.key==='Home')next=0;
   else if(event.key==='End')next=modes.length-1;
   else if(event.key==='Enter'){event.preventDefault();this.client.pageAction('DoChangeResolution','change resolution to selected',view.values);return;}
   else return;
   event.preventDefault();if(modes[next])this.select(modes[next].id,true);
  });
  this.render();
 }
 receive(){
  if(this.client.authorize?.('GetResolutions')===false)return;
  const modes=this.modes();this.listed=true;
  const current=this.client.desktopServices?.resolution?.current();
  if(modes.some(mode=>mode.id===current))this.selected=current;
  else if(!modes.some(mode=>mode.id===this.selected))this.selected=null;
  if(this.client.wireCommand('GetResolutions')===false)return;
  this.client.wireReply('Resolutions:|'+modes.map(mode=>mode.label).join('|'));
  this.render();this.client.log('resolutions received',false);
 }
 select(id,scroll=false){
  this.selected=this.modes().some(mode=>mode.id===id)?id:null;
  const list=this.view?.values.get('RES_LB');if(!list)return;
  const modes=this.modes(),index=modes.findIndex(mode=>mode.id===this.selected);
  list.selection?.clear();list.value=index<0?'':modes[index].label;
  list.removeAttribute('aria-activedescendant');
  for(const [i,row]of [...list.children].entries()){
   const selected=i===index;row.classList.toggle('selected',selected);row.setAttribute('aria-selected',String(selected));
   if(selected){list.selection?.add(i);list.setAttribute('aria-activedescendant',row.id);if(scroll)row.scrollIntoView({block:'nearest'});}
  }
 }
 render(){
  const list=this.view?.values.get('RES_LB');if(!list)return;
  const modes=this.listed?this.modes():[];
  fillList(list,modes.map(mode=>mode.label),{onSelect:index=>this.select(modes[index]?.id)});
  [...list.children].forEach((row,index)=>{row.id='sub7-resolution-option-'+index;});
  this.select(this.selected);
 }
 apply(selected=this.selected){
  const mode=this.listed&&this.modes().find(mode=>mode.id===selected);
  if(!mode){this.client.help('Resolution','Click "get available resolutions", select a resolution in the list, then click "change resolution to selected".');return;}
  if(this.client.plugins?.require('ChangeResolution '+mode.label,()=>this.apply(mode.id))===false)return;
  if(this.client.wireCommand('ChangeResolution '+mode.label)===false)return;
  try{this.client.desktopServices.resolution.apply(mode.id);this.client.log('resolution changed to '+mode.label);}
  catch(error){this.client.wireReply('Resolution error: '+error.message);this.client.help('Resolution',error.message);}
 }
 snapshot(){return {listed:this.listed,selected:this.selected};}
 restore(saved){
  this.listed=saved?.listed===true;
  this.selected=typeof saved?.selected==='string'&&this.modes().some(mode=>mode.id===saved.selected)?saved.selected:null;
  this.render();
 }
}
