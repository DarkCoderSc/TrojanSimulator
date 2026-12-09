import {el} from './dom.js';
import {fitDialogContent} from './dialog-layout.js';
import {focusSimulatedControl} from './desktop-menu.js';
import {showMessageBox} from './message-box.js';
import {createProgressTest} from './component-tester-progress.js';

const testerId = 'shared-component-tester';
const messageId = testerId + '-message';
const icon = '/shared/windows-xp/hires/application-window.png';
const isTerminalId = value => typeof value === 'string' && /^shared-command-prompt-\d{1,6}$/.test(value);
const icons = [
  ['info', 'Information'], ['warning', 'Warning'], ['error', 'Error'],
  ['question', 'Question'], ['none', 'None']
];
const buttonSets = [
  ['OK'], ['OK', 'Cancel'], ['Yes', 'No'], ['Yes', 'No', 'Cancel'],
  ['Retry', 'Cancel'], ['Abort', 'Retry', 'Ignore'], ['Cancel', 'Try Again', 'Continue']
];

function dropdown(id, options) {
  return el('select', {id}, ...options.map(([value, text]) => el('option', {value, text})));
}

function field(caption, control) {
  return el('label', {class: 'component-tester-field'}, el('span', {text: caption}), control);
}

export function createComponentTester({wm, balloons}) {
  let suspended = false;
  function launch(sourceId) {
    const existing = wm.windows.get(testerId);
    if (existing) {
      if (isTerminalId(sourceId)) existing.callerId = sourceId;
      wm.restore(testerId);
      const active = wm.modalBlocker(existing) || existing;
      const last = active.lastFocusedControl;
      if (!active.inputDisabled) focusSimulatedControl(
        last && active.content.contains(last) && !last.disabled ? last : active.content.querySelector('select, button'),
        wm.stage
      );
      return existing;
    }

    const w = wm.open({
      id: testerId, title: 'Component Tester', icon, captionIcon: icon,
      width: 326, height: 255, className: 'xp-dialog component-tester', processName: 'debug.exe'
    });
    if (isTerminalId(sourceId)) w.callerId = sourceId;
    w.onRequestClose = () => {
      const caller = wm.windows.get(w.callerId);
      const returnFocus = wm.active === testerId && caller && !caller.minimized &&
        !caller.inputDisabled && !wm.isHidden(caller) && !wm.modalBlocker(caller);
      wm.close(testerId);
      if (returnFocus) focusSimulatedControl(caller.content.querySelector('.command-input'), wm.stage);
    };
    const messageIcon = dropdown('component-tester-message-icon', icons);
    const buttons = dropdown('component-tester-buttons', buttonSets.map(set => [set.join(', '), set.join(', ')]));
    const balloonIcon = dropdown('component-tester-balloon-icon', icons);
    const response = el('output', {'aria-label': 'Last response', text: '—'});
    const showDialog = el('button', {class: 'xp-button', type: 'button', text: 'Show dialog',
      onclick: () => w.openTestMessage()});

    function setResponse(value) {
      response.textContent = value;
      wm.changed();
    }

    w.openTestMessage = (restoring = false) => {
      const labels = buttonSets.find(set => set.join(', ') === buttons.value) || buttonSets[0];
      // Windows maps Escape and the title-bar close button to Cancel, or OK
      // for a single acknowledgement. Other combinations require a choice.
      const dismissChoice = labels.includes('Cancel') ? 'Cancel' : labels.length === 1 ? 'OK' : null;
      return showMessageBox(wm, {
        id: messageId, parent: testerId, modalScope: 'application', opener: showDialog,
        title: 'Message box test', message: 'Choose a button to return to the Component Tester.',
        kind: messageIcon.value === 'none' ? '[none]' : messageIcon.value, buttons: labels,
        captionIcon: null, closable: Boolean(dismissChoice), onChoice: setResponse,
        onRequestClose() {
          if (!dismissChoice) return;
          wm.close(messageId);
          setResponse(dismissChoice);
        },
        ...(restoring ? {sound: false} : {})
      });
    };

    const showBalloon = el('button', {class: 'xp-button', type: 'button', text: 'Show balloon',
      onclick: () => balloons.show({
        kind: balloonIcon.value, title: 'Balloon notification test',
        message: 'This is a test notification from the Component Tester.'
      })});
    const messageGroup = el('fieldset', {}, el('legend', {text: 'Message box'}),
      field('Icon', messageIcon), field('Buttons', buttons),
      el('div', {class: 'component-tester-action'},
        el('span', {class: 'component-tester-response'}, 'Last response', response), showDialog));
    const balloonGroup = el('fieldset', {}, el('legend', {text: 'Tray balloon'}),
      field('Icon', balloonIcon), el('div', {class: 'component-tester-action'}, showBalloon));
    const progress = createProgressTest({isSuspended: () => suspended, changed: () => wm.changed()});
    w.testProgress = progress;
    (w.disposers ??= []).push(progress.dispose);
    const layout = el('div', {class: 'component-tester-layout'}, messageGroup, balloonGroup, progress.node);
    w.content.append(layout);
    fitDialogContent(wm, w, layout, {preferredWidth: 326});

    w.sessionCapture = () => ({response: response.textContent, callerId: w.callerId, progress: progress.snapshot()});
    w.sessionRestore = data => {
      response.textContent = buttonSets.some(set => set.includes(data.response)) ? data.response : '—';
      w.callerId = isTerminalId(data.callerId) ? data.callerId : undefined;
      progress.restore(data.progress);
    };
    focusSimulatedControl(messageIcon, wm.stage);
    return w;
  }

  function restoreWindow(saved) {
    if (saved.id === testerId) return launch();
    if (saved.id === messageId && saved.parent === testerId) {
      return wm.windows.get(testerId)?.openTestMessage(true);
    }
  }

  return {launch, restoreWindow,
    suspend() { suspended = true; wm.windows.get(testerId)?.testProgress.suspend(); },
    resume() { suspended = false; wm.windows.get(testerId)?.testProgress.resume(); }
  };
}
