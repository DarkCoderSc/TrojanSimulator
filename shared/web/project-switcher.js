import {el} from './dom.js';
import {openDesktopMenu} from './desktop-menu.js';
import {hasProjectSession,resetAllSimulatorData,finishPendingSimulatorReset,simulatorResetKey} from './session/store.js';

const FALLBACK_ICON='/shared/assets/trojan-simulator/trojan-horse.png';
const localIcon=value=>typeof value==='string'&&value.length<=512&&/^\/(?:shared|projects)\/[a-zA-Z0-9_./-]+\.(?:png|svg|gif|jpg|jpeg|ico)$/.test(value)&&!value.split('/').includes('..')?value:null;
const label=value=>typeof value==='string'&&value.trim().length>0&&value.length<=200&&!/[\x00-\x1f\x7f]/.test(value);

// Metadata can choose known static routes and local artwork, never an arbitrary
// URL, permission, script, or a project document inside another project iframe.
export function projectEntries(data){
 if(data?.schema_version!==1||!Array.isArray(data.projects)||!data.projects.length||data.projects.length>128)throw Error('The project list is unavailable.');
 const seen=new Set();
 return data.projects.map(project=>{
  if(!project||typeof project.id!=='string'||project.id.length>128||!/^[-a-z0-9]+\/[a-zA-Z0-9._-]+$/.test(project.id)||project.id.split('/').some(part=>part==='.'||part==='..')||seen.has(project.id)||!label(project.name)||!label(project.version))throw Error('The project list is invalid.');
  const url='/projects/'+project.id+'/';
  if(project.url!==url||project.desktop_url!==url+'desktop/')throw Error('The project list contains an invalid route.');
  seen.add(project.id);
  return {id:project.id,name:project.name,version:project.version,url,desktop_url:project.desktop_url,icon:localIcon(project.icon)||localIcon(project.programs?.[0]?.icon)||FALLBACK_ICON,
   year:Number.isInteger(project.year)&&project.year>=1000&&project.year<=9999?project.year:null,
   simulation_stage:project.simulation_stage==='alpha'?'alpha':null,
   browser_permissions:['microphone','camera','geolocation'].filter(permission=>Array.isArray(project.browser_permissions)&&project.browser_permissions.includes(permission))};
 });
}

export async function loadProjects(fetcher=fetch){
 const response=await fetcher('/catalog.json',{credentials:'same-origin',cache:'no-cache'});
 if(!response.ok)throw Error('The project list is unavailable.');
 return projectEntries(await response.json());
}

// Only the outer launcher (or a standalone desktop) owns the navigation.
// Reload the chooser even when it is already open to discard in-memory drafts.
export function installSimulatorReset(){
 const embedded=window.frameElement?.dataset.settingsHost==='true';
 const generation=()=>{try{return localStorage.getItem(simulatorResetKey);}catch{return null;}};
 const initial=generation();
 let leaving=false;
 function returnToChooser(){
  if(embedded||leaving)return;
  leaving=true;
  if(location.pathname==='/'||location.pathname==='/index.html'){
   history.replaceState(null,'','/#choose');location.reload();
  }else location.replace('/#choose');
 }
 async function run(resume){
  const projectIds=(await loadProjects()).map(project=>project.id);
  if(resume)await finishPendingSimulatorReset(projectIds);
  else await resetAllSimulatorData(projectIds);
  returnToChooser();
 }
 const onReset=()=>run(false);
 if(!embedded){
  // A browser can reconstruct a history entry instead of restoring its DOM.
  // Earlier project visits must not create new checkpoints after a full reset.
  if(location.pathname.startsWith('/projects/')){
   const state=history.state;
   if(initial?.startsWith('done:')&&Object.hasOwn(state??{},'simulatorGeneration')&&state.simulatorGeneration!==initial){
    returnToChooser();
    return {onReset,recovery:Promise.resolve()};
   }
   history.replaceState({...state,simulatorGeneration:initial},'');
  }
  const completed=value=>{if(value!==initial&&value?.startsWith('done:'))returnToChooser();};
  window.addEventListener('storage',event=>{if(event.key===simulatorResetKey)completed(event.newValue);});
  window.addEventListener('pageshow',event=>{if(event.persisted)completed(generation());});
 }
 return {onReset,recovery:initial?.startsWith('pending:')?run(true):null};
}

export function createProjectSwitcher({projectId,title=projectId,icon,beforeNavigate=async()=>true,load=loadProjects,navigate=url=>window.top.location.assign(url)}={}){
 const image=el('img',{class:'project-switcher-icon',src:localIcon(icon)||FALLBACK_ICON,alt:'',width:20,height:20,draggable:false}),caption=el('span',{class:'project-switcher-label',text:title});
 const node=el('button',{type:'button',class:'project-switcher','aria-label':'Switch project: '+title,'aria-haspopup':'menu','aria-expanded':'false','data-help':'Switch between saved desktops or choose a simulation to launch.'},image,caption,el('span',{class:'project-switcher-arrow','aria-hidden':'true'}));
 let projects=null,error='',pending=null,menu=null,disposed=false,navigating=false;
 const updateCaption=()=>{const current=projects?.find(project=>project.id===projectId);if(!current)return;const text=current.name+' '+current.version;caption.textContent=text;image.src=current.icon;node.setAttribute('aria-label','Switch project: '+text);};
 const choose=async project=>{
  if(disposed||navigating||project?.id===projectId)return;
  menu?.dismiss();
  navigating=true;node.disabled=true;node.setAttribute('aria-busy','true');
  try{if(await beforeNavigate(project)===false||disposed)return;await navigate(project?.url??'/#choose');}
  catch{if(!disposed){error='The project could not be opened. Try again.';open();}}
  finally{navigating=false;if(!disposed){node.disabled=false;node.setAttribute('aria-busy','false');}}
 };
 const openChooser=()=>choose(null);
 const rows=()=>{
  const content=[];
  if(error)content.push(el('p',{class:'project-switcher-status',role:'status',text:error}));
  if(projects){
   for(const project of projects){
    const current=project.id===projectId;
    if(current||hasProjectSession(project.id))content.push(el('button',{type:'button',role:'menuitemradio','aria-checked':String(current),onclick:()=>choose(project)},
     el('img',{src:project.icon,alt:'',width:24,height:24,draggable:false}),el('span',{class:'project-switcher-name',text:project.name+' '+project.version}),el('span',{class:'project-switcher-current','aria-hidden':'true',text:current?'✓':''})));
   }
  }
  else if(pending)content.push(el('p',{class:'project-switcher-status',role:'status',text:'Loading projects…'}));
  else content.push(el('button',{type:'button',role:'menuitem','data-keep-open':'true',text:'Try again',onclick:()=>refresh()}));
  content.push(el('hr'),el('button',{type:'button',role:'menuitem',class:'project-switcher-chooser',onclick:openChooser},
   el('img',{src:FALLBACK_ICON,alt:'',width:24,height:24,draggable:false}),el('span',{text:'Choose a simulation…'})));
  return content;
 };
 const paint=()=>{if(!disposed)menu?.replaceChildren(...rows());};
 const refresh=()=>{
  if(disposed||pending)return pending;
  error='';
  pending=Promise.resolve().then(()=>load()).then(data=>{if(disposed)return;projects=data;updateCaption();},()=>{if(!disposed)error='The project list is unavailable.';}).finally(()=>{pending=null;paint();});
  paint();return pending;
 };
 function open({positionAnchor,placement}={}){
  if(disposed||navigating&&!error)return;
  menu=openDesktopMenu(node,rows(),'simulator-menu project-switcher-menu',{positionAnchor,placement,onDismiss:()=>{menu=null;}})||null;
  return menu;
 }
 node.addEventListener('click',open);
 node.addEventListener('keydown',event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();if(!menu)open();if(menu){menu.dataset.navigation='keyboard';const buttons=[...menu.querySelectorAll('button:not(:disabled)')];(event.key==='ArrowUp'?buttons.at(-1):buttons[0])?.focus({preventScroll:true});}}});
 const ready=refresh();
 return {node,ready,open,openChooser,dispose(){disposed=true;menu?.dismiss();menu=null;}};
}
