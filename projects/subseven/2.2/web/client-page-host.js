import {el,button,place,setHint,surface} from './controls.js';
import {renderClientPage} from './client-pages.js';
import {openMatrixColors} from './matrix-colors.js';
import {MEMO_LIMIT} from './client-tools.js';

// A page has one set of controls. Docking moves it instead of copying state.
export class ClientPageHost {
 constructor(client){this.client=client;this.views=new Map();}
 get(name){
  if(!Object.hasOwn(this.client.data.pages,name))return;
  if(this.views.has(name))return this.views.get(name);
  const node=surface(el('div',{class:'client-page-view','data-page':name}),'page');
  // Keep the extracted CFG intact while omitting the unused plugin About controls.
  const controls=this.client.data.pages[name].filter(control=>!(['rwrecordmic','rmpage','picqpass'].includes(name)&&control.type==='Button'&&control.args.at(-1)==='pabout'));
  const values=renderClientPage(node,controls,(command,label,values)=>this.client.pageAction(command,label,values),name);
  const view={name,node,values,detached:false};this.views.set(name,view);
  for(const [key,control] of values){
   if(control.matches('textarea,input'))control.maxLength=MEMO_LIMIT;
   if(['CLIPBRD','t2s_memo'].includes(key)){
    if(Object.hasOwn(this.client.tools.drafts,key))control.value=this.client.tools.drafts[key];
    control.addEventListener('input',()=>this.client.tools.draft(key,control.value));
   }
  }
  view.toggle=place(button('',()=>view.detached?this.dock(name):this.detach(name),{class:'client-tool client-undock','aria-label':'Undock '+name}),282,233,18,16);
  view.toggle.append(el('img',{src:this.client.data.lists['ExpandPage.ImageList1'][0].url,width:16,height:16,alt:'',draggable:false}));
  node.append(view.toggle);this.updateToggle(view);
  if(name==='SendKeys')this.client.sendKeys.attach(view);
  if(name==='TheMatrix')this.client.matrix.attachPage(view);
  if(name==='ChangeResolution')this.client.resolution.attach(view);
  if(name==='rwrecordmic')this.client.microphone.attach(view);
  this.client.passwords?.attach(view);
  if(name==='WindowsColors')for(const key of ['WC_COLOR1','WC_COLOR2','WC_COLOR3'])values.get(key).addEventListener('click',event=>{event.preventDefault();openMatrixColors(this.client,values.get(key));});
  for(const key of ['ftp_port','AppRedirectPort','pr_in','pr_out']){const port=values.get(key);if(port){port.min='1';port.max='65535';}}
  if(name==='FTPServer')values.get('ftp_users').min='1';
  this.client.web?.attach(view);
  if(name==='RemoteScanner')this.client.scanners?.attachPage(view);
  return view;
 }
 updateToggle(view){
  view.toggle.querySelector('img').src=view.detached?this.client.data.lists['ExpandPage.ImageList1'][0].url:this.client.data.lists['Main.ImageList1'][31].url;
  view.toggle.setAttribute('aria-label',(view.detached?'Dock ':'Undock ')+view.name);
  setHint(view.toggle,view.detached?'click to hide the window and display it on the main client':'click to display this page in a separate window');
 }
 home(){this.client.page.replaceChildren(el('img',{class:'client-home',src:this.client.data.bitmaps.BITMAP_2.url,alt:'SubSeven',draggable:false}));}
 show(name,label=name){
  const view=this.get(name);if(!view)return;
  this.client.pageName=name;this.client.page.setAttribute('aria-label',label);
  if(view.detached){this.home();this.client.wm.restore('client-page-'+name);}
  else this.client.page.replaceChildren(view.node);
 }
 detach(name){
  const view=this.get(name);if(!view)return;
  const {wm,data}=this.client,id='client-page-'+name;
  if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  view.detached=true;this.updateToggle(view);
  const w=wm.open({id,title:name,width:306,height:275,minimize:false,className:'client-secondary client-detached',icon:data.icons['16'],onClose:()=>{
   if(name==='rwrecordmic')this.client.microphone.suspend();
   view.detached=false;this.updateToggle(view);
   if(wm.windows.has('client'))this.show(name);else view.node.remove();
  }});
  w.sessionRecipe={type:'client-page',name};
  w.node.dataset.sub7Layout='panes';
  w.content.append(place(surface(el('div',{class:'client-page'},view.node),'page'),3,22,300,250));
  if(this.client.pageName===name)this.home();return w;
 }
 dock(name){const id='client-page-'+name;if(this.client.wm.windows.has(id))this.client.wm.close(id);else this.show(name);}
 snapshot(){
  return [...this.views.values()].map(v=>({name:v.name,detached:v.detached,fields:[...v.values].flatMap(([name,element])=>{
   const n=element.matches('label')?element.querySelector('input'):element;
   return n?.matches('input,textarea,select')?[{name,value:n.type==='checkbox'||n.type==='radio'?n.checked:String(n.value).slice(0,MEMO_LIMIT)}]:[];
  })}));
 }
 restore(saved){
  if(!Array.isArray(saved))return;
  for(const item of saved.slice(0,32)){
   const v=this.get(item?.name);if(!v)continue;v.detached=item.detached===true;this.updateToggle(v);
   for(const field of (Array.isArray(item.fields)?item.fields:[]).slice(0,128)){
    if(v.name==='WebDownload'&&['wd_url','wd_file'].includes(field?.name))continue;
    const element=v.values.get(field?.name),n=element?.matches('label')?element.querySelector('input'):element;
    if(!n?.matches('input,textarea,select'))continue;
    if(n.type==='checkbox'||n.type==='radio'){if(typeof field.value==='boolean')n.checked=field.value;}
    else if(typeof field.value==='string'&&(n.tagName!=='SELECT'||[...n.options].some(o=>o.value===field.value)))n.value=field.value.slice(0,MEMO_LIMIT);
   }
  }
 }
}
