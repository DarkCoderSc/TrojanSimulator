import {el} from '/shared/dom.js';
import {installSimulatorReset,loadProjects} from '/shared/project-switcher.js';
import {createSettingsButton,installSettingsHost} from '/shared/host-settings.js';
import {hasProjectSession,projectToResume,sessionKey} from '/shared/session/store.js';
import {createProjectChooser} from './project-chooser.js';

// The launcher frames each project and hosts simulator-wide preferences.
const root=document.querySelector('#app');
const simulatorReset=installSimulatorReset();
function openDesktop(project){
 const frame=el('iframe',{class:'project-desktop',src:project.desktop_url,title:project.name+' '+project.version+' desktop',
  allow:['fullscreen',...project.browser_permissions].join('; '),allowFullscreen:true});
 installSettingsHost(frame,simulatorReset);
 root.replaceChildren(frame);
}

function showChooser(projects){
 const settings=createSettingsButton(root,simulatorReset);
 const chooser=createProjectChooser({projects,hasSession:hasProjectSession,settingsButton:settings.button,
  choose:project=>{
   // Keep Back on the chooser even when the browser recreates its document.
   history.replaceState({...history.state,simulationChooser:true},'');
   location.assign(project.url);
  }});
 root.replaceChildren(chooser.node);
 const sessions=new Map(projects.map(project=>[sessionKey(project.id),project.id]));
 const update=event=>{
  if(event.key===null)chooser.refresh();
  else if(sessions.has(event.key))chooser.refresh(sessions.get(event.key));
 };
 const show=event=>{if(event.persisted)chooser.refresh();};
 window.addEventListener('storage',update);
 window.addEventListener('pageshow',show);
 window.addEventListener('pagehide',function leave(event){
  if(event.persisted)return;
  settings.dispose();
  window.removeEventListener('storage',update);
  window.removeEventListener('pageshow',show);
  window.removeEventListener('pagehide',leave);
 });
}

async function openRoute(){
 const projects=await loadProjects(),pathname=location.pathname.replace(/index\.html$/,'');
 if(pathname==='/'){
  const showAll=location.hash==='#choose'||location.hash==='#overview'||history.state?.simulationChooser===true;
  const resume=showAll?null:projectToResume(projects);
  if(resume)location.replace(resume.url);
  else showChooser(projects);
 }else{
  const project=projects.find(candidate=>candidate.url===pathname);
  if(!project)throw Error('This project is unavailable.');
  openDesktop(project);
 }
}

try{
 if(simulatorReset.recovery)await simulatorReset.recovery;
 else await openRoute();
}catch(error){
 root.replaceChildren(el('section',{class:'shell-error'},el('p',{role:'alert',text:error.message||'The project could not be opened.'}),
  el('a',{class:'recovery-link',href:'/#choose',target:'_top',text:'Choose a simulation'}),
  el('button',{type:'button',text:'Try again',onclick:()=>location.reload()})));
}
