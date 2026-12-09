import {createDesktop} from '/shared/desktop.js';
import {showDesktopLoadError} from '/shared/desktop-lifecycle.js';
import {showMessageBox} from '/shared/message-box.js';
import {DESKTOP_PATH} from '/shared/filesystem/model.js';
import {createRuntime} from './runtime.js';
import {createGui} from './gui.js';
import {createCompanions} from './companions.js';

const projectId = 'back-orifice/1.20';
const base = '/projects/' + projectId + '/';
const title = 'Back Orifice 1.20';
const root = document.querySelector('#app');

async function resource(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('A Back Orifice resource could not be opened.');
  return response;
}

async function start() {
  const [catalog, bytes] = await Promise.all([
    resource('/catalog.json').then(response => response.json()),
    resource(base + 'simulation-help.txt').then(response => response.arrayBuffer())
  ]);
  const metadata = catalog.projects.find(project => project.id === projectId);
  if (!metadata) throw Error('Back Orifice is missing from the project catalog.');
  const manual = {
    id: 'bo-manual', name: 'BO.txt', file: 'BO.txt', icon: '/shared/windows-xp/hires/txt.png',
    content: new TextDecoder('utf-8', {fatal: true}).decode(bytes), bytes: bytes.byteLength,
    startPinned: false, allPrograms: false
  };
  const programs = [...metadata.programs, manual].map((program, row) => ({
    ...program, icon: program.icon.startsWith('/') ? program.icon : base + program.icon,
    desktopPath: DESKTOP_PATH + '\\' + program.file, desktopCell: {column: 1, row},
    immutable: true, readOnly: true
  }));
  const files = programs.map(program => ({
    path: program.desktopPath, kind: 'file', source: 'desktop', programId: program.id,
    size: program.bytes, icon: program.icon, executable: program.id !== manual.id,
    content: program.content, readOnly: true, immutable: true
  }));
  files.push({
    path: 'C:\\WINDOWS\\Media\\Windows XP Ding.wav', kind: 'file', source: 'xp-simulation',
    sourceUrl: '/shared/assets/external/windows-xp/dialogs/modal-attention.wav', size: 17132, readOnly: true
  });

  let machineState;
  let alphaNoticeShown = false;
  const desktop = createDesktop({
    root, title, projectId, projectIcon: metadata.icon, programs, projectFiles: files,
    netcatOptions: {firstSourcePort: 1036},
    createSession(services) {
      const {netcat, transferFiles} = services.desktopServices;
      const runtime = createRuntime(services, {netcat, transferFiles});
      runtime.restore(machineState);
      let resetting = false;
      const artBase = new URL('.', new URL(metadata.icon, location.href)).href;
      const gui = createGui({...services, runtime, artBase});
      const companions = createCompanions({...services, runtime});
      const apps = {
        'bo-gui': gui, 'bo-client-console': companions.client,
        'bo-config-console': companions.config, 'bo-server': companions.server,
        'bo-manual': {launch: () => services.desktopServices.openFile(DESKTOP_PATH + '\\BO.txt')}
      };
      return {
        apps,
        desktopEntered() {
          if (alphaNoticeShown) return;
          alphaNoticeShown = true;
          showMessageBox(services.wm, {id: 'bo-alpha-notice', title, processId: 'explorer', kind: 'info',
            message: 'The Back Orifice simulation is in alpha. Some features are still missing and will be added very soon.'});
        },
        suspend() { runtime.cancelClientWork(); runtime.suspendAudio(); runtime.setTypingSuspended(true); gui.suspend(); },
        resume() { runtime.setTypingSuspended(false); runtime.resumeAudio(); gui.resume(); },
        cancelRecordings: () => runtime.cancelCapture(),
        reset: () => { resetting = true; machineState = undefined; alphaNoticeShown = false; },
        processes: () => runtime.processes(),
        openFile(path) {
          const file = services.fileSystem.stat(path);
          return file && apps[file.programId]?.launch();
        },
        snapshot: () => ({alphaNoticeShown, runtime: runtime.snapshot(), gui: gui.snapshot(), companions: companions.snapshot()}),
        restore(state) {
          alphaNoticeShown = state?.alphaNoticeShown === true;
          runtime.restore(state?.runtime);
          gui.restore(state?.gui);
          companions.restore(state?.companions);
        },
        restoreWindow(saved) {
          // Consume old lockup recipes so the desktop always reopens responsive.
          if (saved.id === 'bo-lockup-exhibit' || saved.id === 'bo-guest-lockup') return true;
          if (saved.id === 'bo-system-dialog' && saved.recipe?.type === 'message') {
            // Migrate the first release's message recipe before the shared restorer fits its saved window.
            Object.assign(saved.recipe, {kind: '[none]', captionIcon: null, literalText: true});
            return false;
          }
          return Boolean(gui.restoreWindow(saved) || companions.restoreWindow(saved));
        },
        dispose() {
          if (!resetting) {
            const {version, name, port, running, aliases, exports, withdrawnShares, keys, values, registry} = runtime.snapshot();
            machineState = {version, name, port, running, aliases, exports, withdrawnShares, keys, values, registry};
          }
          gui.dispose();
          companions.dispose();
          runtime.dispose();
        }
      };
    }
  });
  await desktop.ready;
}

try { await start(); }
catch (error) { showDesktopLoadError(root, title, error); }
