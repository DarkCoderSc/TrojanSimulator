import {el} from '/shared/dom.js';
import {loadProjects} from '/shared/project-switcher.js';
import {installSettingsHost} from '/shared/host-settings.js';

// The launcher frames each project and hosts simulator-wide preferences.
const root=document.querySelector('#app');
try{
 const projects=await loadProjects(),pathname=location.pathname.replace(/index\.html$/,'');
 const project=pathname==='/'?projects[0]:projects.find(project=>project.url===pathname);
 if(!project)throw Error('This project is unavailable.');
 document.title=project.name+' '+project.version+' · Trojan Simulator';
 const frame=el('iframe',{class:'project-desktop',src:project.desktop_url,title:project.name+' '+project.version+' desktop',
  allow:['fullscreen',...project.browser_permissions].join('; '),allowFullscreen:true});
 installSettingsHost(frame);
 root.replaceChildren(frame);
}catch(error){
 root.replaceChildren(el('section',{class:'shell-error'},el('p',{role:'alert',text:error.message||'The project could not be opened.'}),
  el('a',{class:'recovery-link',href:'/',target:'_top',text:'Open the first project'}),
  el('button',{type:'button',text:'Try again',onclick:()=>location.reload()})));
}
