import {el} from '/shared/dom.js';
import {BUILD} from '/shared/build-info.js';
import {SOURCE_CODE_URL} from '/shared/desktop-menu.js';

export function createProjectChooser({projects, hasSession, choose, settingsButton}) {
 const grid = el('div', {class: 'project-chooser-grid', role: 'group', 'aria-label': 'Simulations'});
 const cards = projects.map(project => {
  const isAlpha = project.simulation_stage === 'alpha';
  const version = 'Version ' + project.version + (project.year ? ' · ' + project.year : '');
  const state = el('span', {class: 'project-chooser-state', hidden: true},
   el('i', {class: 'fa-regular fa-wave-pulse', 'aria-hidden': 'true'}),
   el('span', {text: 'Active Session'}));
  const button = el('button', {
   type: 'button', class: 'project-chooser-card', 'data-project-id': project.id,
   onclick: () => choose(project)
  },
  el('span', {class: 'project-chooser-art', 'aria-hidden': 'true'},
   el('img', {class: 'project-chooser-icon', src: project.icon, alt: '', width: 32, height: 32, draggable: false})),
  el('span', {class: 'project-chooser-caption'},
   el('span', {class: 'project-chooser-name', text: project.name}),
   el('span', {class: 'project-chooser-detail'},
    el('span', {text: version}), state)));
  if (isAlpha) button.append(el('span', {class: 'project-chooser-ribbon', text: 'Alpha', 'aria-hidden': 'true'}));
  grid.append(button);
  const title = project.name + ', version ' + project.version + (project.year ? ', released ' + project.year : '') + (isAlpha ? ', Alpha' : '');
  return {project, button, state, title};
 });

 settingsButton.append(el('span', {text: 'Settings'}));
 const sourceLink = el('a', {class: 'project-chooser-source', href: SOURCE_CODE_URL, target: '_blank', rel: 'noopener noreferrer'},
  el('img', {class: 'desktop-control-icon', src: '/shared/assets/fontawesome-free/brands/github.svg', alt: '', draggable: false}),
  el('span', {text: 'Source Code'}));
 const panel = el('section', {class: 'desktop-host-dialog project-chooser', 'aria-labelledby': 'project-chooser-title'},
  el('header', {class: 'project-chooser-brand'},
   el('img', {class: 'project-chooser-emblem', src: '/favicon-96.png', width: 84, height: 84, alt: '', draggable: false}),
   el('h2', {id: 'project-chooser-title', text: 'Trojan '}, el('em', {text: 'Simulator'})),
   el('div', {class: 'project-chooser-release', text: BUILD.version + ' · Build ' + BUILD.number})),
  el('div', {class: 'project-chooser-library'}, grid),
  el('div', {class: 'desktop-host-dialog-actions project-chooser-actions'}, sourceLink, settingsButton));
 const node = el('div', {class: 'project-chooser-stage'}, panel);

 function refresh(projectId) {
  for (const {project, button, state, title} of cards) {
   if (projectId !== undefined && project.id !== projectId) continue;
   const saved = Boolean(hasSession(project.id));
   if (button.dataset.saved === String(saved)) continue;
   state.hidden = !saved;
   button.dataset.saved = String(saved);
   button.setAttribute('aria-label', saved ? 'Resume ' + title + ', Active Session' : 'Launch ' + title);
  }
 }
 refresh();
 return {node, refresh};
}
