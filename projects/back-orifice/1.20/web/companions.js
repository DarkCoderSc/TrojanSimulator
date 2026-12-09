import {el, setSimulatedPassword} from '/shared/dom.js';
import {showMessageBox} from '/shared/message-box.js';
import {MESSAGE_BOX_ICONS} from '/shared/windows-xp/file-icons.js';
import {boClientSensitiveInput, createBoClientCommands, inlineDiagnostics, missingPassword, redactBoClientInput, unavailableCommand} from './bo-client-commands.js';
import {createBoClientPing} from './bo-client-ping.js';

const icon = '/shared/windows-xp/png/executable-16.png';
const clientId = 'bo-client-console';
const configWarningId = 'bo-config-warning';
const historyLimit = 64;
const lineLimit = 256;
const inputLimit = 256;
const fieldIsSecret = caption => /password|passphrase/i.test(caption);
const inlineKey = value => typeof value === 'string' && /^\s*key\s+\S/i.test(value);
const clean = (value, limit) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, limit) : '';
const strings = (list, count, limit) => Array.isArray(list) ? list.slice(-count).filter(value => typeof value === 'string').map(value => clean(value, limit)) : [];

// Earlier checkpoints could include an unrecognized inline command in all
// three places: the prompt echo, a numbered HISTORY entry and the diagnostic.
function restoreClientLine(line) {
  const prefix = [...inlineDiagnostics].find(text => line.startsWith(text + 'BO')) || '';
  if (/^Directory> .*,/.test(line)) return 'Directory> ••••';
  const echo = /^(BO(?::[\d.]+)?>\s*|\d+\. )(.+)$/.exec(line.slice(prefix.length));
  if (echo) return prefix + echo[1] + redactBoClientInput(echo[2]);
  return line.replace(/^(Unknown command: ')(.*)('  \(Type 'help' for assistance\))$/,
    (_, prefix, input, suffix) => prefix + redactBoClientInput(input) + suffix);
}

// BOCLIENT's help headings frame the numbered choices from the shared catalog.
const sections = [
  ['BO commands', /^Ping /],
  ['Console application commands', /^Apps? /],
  ['Directory commands', /^Directory /],
  ['File commands', /^File /],
  ['Multimedia commands', /^MM /],
  ['Network commands', /^(?:Net|Exports?|HTTP|TCP|Resolve) /],
  ['Plugin commands', /^Plugins? /],
  ['Process commands', /^Process /],
  ['Redir commands', /^Redirs? /],
  ['Registry commands', /^Reg /],
  ['System commands', /^(?:System|Keylog) /]
];

function actionList(commands) {
  const groups = new Map(sections.map(([heading]) => [heading, []]));
  commands.forEach((action, index) => {
    const heading = sections.find(([, match]) => match.test(action.label))?.[0] || 'BO commands';
    groups.get(heading).push(String(index + 1).padStart(2) + '  ' + action.label);
  });
  return [...groups].flatMap(([heading, rows]) => rows.length ? [heading + ':', ...rows] : []);
}

export function createCompanions({wm, runtime, fileSystem, notify}) {
  let history = [];
  const byLabel = new Map(runtime.commands.map(action => [action.label.toUpperCase(), action]));
  const findAction = value => typeof value === 'string' && (/^[1-9]\d{0,2}$/.test(value)
    ? runtime.commands[Number(value) - 1] : byLabel.get(value.toUpperCase()));

  function launchClient() {
    const id = clientId;
    if (wm.windows.has(id)) {
      wm.restore(id);
      return wm.windows.get(id);
    }

    const title = 'BOCLIENT.EXE';
    let lines = ['Back Orifice console client version 1.20', " (Type 'help' for assistance)"];
    let pending = null;
    let inlineOutput = '';
    let historyIndex = history.length;
    let recallDraft = '';
    const w = wm.open({id, title, processName: title, icon, captionIcon: icon, width: 680, height: 410,
      minWidth: 310, minHeight: 180, resizable: true, maximize: true, className: 'xp-dialog command-prompt bo-console'});
    w.sessionRecipe = {type: 'bo-console', role: 'client'};
    const output = el('pre', {class: 'command-output', 'aria-label': title + ' output'});
    const prefix = el('span', {class: 'bo-inline-output'});
    const prompt = el('span', {class: 'command-prompt-text'});
    const input = el('input', {class: 'command-input', type: 'text', maxLength: inputLimit, 'aria-label': title + ' command line', spellcheck: false});
    // The recipe restores a draft together with its prompt and omits secret input.
    input.dataset.sessionExclude = 'true';
    const screen = el('div', {class: 'command-screen'}, output, el('div', {class: 'command-line'}, prefix, prompt, input));
    w.content.append(screen);
    const waitForEnter = () => {
      const wait = {waitForEnter: true};
      pending = wait;
      return () => { if (pending === wait) pending = null; };
    };
    const nativeClient = createBoClientCommands({runtime, owner:id, print:receive, printInline: text => { inlineOutput = text; }, waitForEnter,
      quit:() => wm.close(id), runPingCommand:createBoClientPing({runtime, fileSystem, print:receive, waitForEnter})});

    function currentField() {
      if (pending?.action) return findAction(pending.action).fields[pending.values.length];
      return pending?.setting === 'key' ? 'Fictional passphrase' : undefined;
    }

    function print(...messages) {
      for (const message of messages) {
        for (const line of String(message).split(/\r?\n/)) {
          lines.push(clean(inlineOutput + line, 1024));
          inlineOutput = '';
        }
      }
      lines = lines.slice(-lineLimit);
    }

    function receive(...messages) {
      if (wm.windows.get(id) !== w) return;
      print(...messages);
      render();
      wm.changed();
    }

    function secretField(value) {
      return fieldIsSecret(currentField() || '') ||
        (pending?.action === 'Export add' && pending.values.length === 1 && value.includes(','));
    }

    function protectInput() {
      setSimulatedPassword(input, currentField() ? secretField(input.value) : boClientSensitiveInput(input.value));
    }

    function render(scroll = true) {
      const field = currentField();
      if (lines.includes(unavailableCommand)) {
        const content = document.createDocumentFragment();
        lines.forEach((line, index) => {
          if (index) content.append('\n');
          content.append(line === unavailableCommand ? el('span', {class:'bo-command-warning'},
            el('img', {src:MESSAGE_BOX_ICONS.warning, alt:'', draggable:false}), line) : line);
        });
        output.replaceChildren(content);
      } else output.textContent = lines.join('\n');
      prefix.textContent = inlineOutput;
      prompt.textContent = pending?.waitForEnter ? '' : field ? field + '> ' : nativeClient.prompt();
      input.setAttribute('aria-label', pending?.waitForEnter ? 'Waiting for a reply. Press Enter to return to the prompt.' : field || title + ' command line');
      protectInput();
      if (scroll) screen.scrollTop = screen.scrollHeight;
    }

    function execute(action, args) {
      const target = nativeClient.target();
      const {host, port} = target.host && target.host !== '0.0.0.0' ? target : runtime.status();
      const request = {host, port, password: target.password};
      if (!runtime.replyHost(request)) { waitForEnter(); return; }
      const response = rows => receive(...rows);
      const reply = runtime.execute({...request, label: action.label, args, owner: id,
        onProgress: response, onReply: response});
      if (reply) print(...reply);
    }

    function answer(value) {
      const field = currentField();
      print(field + '> ' + (secretField(value) ? '••••' : value));
      if (pending.action) {
        const action = findAction(pending.action);
        pending.values.push(value);
        if (pending.values.length < action.fields.length) return;
        const args = pending.values;
        pending = null;
        execute(action, args);
      } else {
        if (value.length > 64) throw Error('Use up to 64 characters.');
        if (value) {
          nativeClient.setPassword(value);
          print('Client passphrase set for this window.');
        } else print(missingPassword);
        pending = null;
      }
    }

    function command(value) {
      const word = value.trim().toUpperCase();
      if (inlineKey(value)) {
        print('Type KEY by itself. Enter the fictional passphrase at the masked prompt.');
        return;
      }
      print(nativeClient.prompt() + redactBoClientInput(value));
      if (!word) return;
      if (!boClientSensitiveInput(value) && history.at(-1) !== value) history.push(value);
      if (history.length > historyLimit) history.shift();
      if (word === 'HISTORY') print(...history.map((line, i) => (i + 1) + '. ' + line));
      else if (word === 'CLEAR') lines = [];
      else if (word === 'EXIT') wm.close(id);
      else if (word === 'KEY') {
        pending = {setting: 'key'};
        print('Use a fictional passphrase. Esc cancels.');
      } else if (word === 'ACTIONS') {
        print('Enter a number to choose an action.', ...actionList(runtime.commands));
      } else if (/^HELP(?:\s|$)/.test(word)) {
        const topic = value.trim().slice(4).trim();
        const action = findAction(topic);
        if (action) print(action.label + ' — ' + (action.fields.join(', ') || 'No fields required.'));
        else nativeClient.dispatch(value);
      } else {
        const action = findAction(word);
        if (!action) {
          if (!nativeClient.dispatch(value)) {
            const name = value.split(' ', 1)[0];
            if (name) print("Unknown command: '" + redactBoClientInput(name) + "'  (Type 'help' for assistance)");
          }
          return;
        }
        print(action.label);
        if (action.fields.length) {
          pending = {action: action.label, values: []};
          print('Esc cancels.');
        } else execute(action, []);
      }
    }

    function submit() {
      const value = input.value.slice(0, inputLimit);
      input.value = '';
      try {
        if (pending?.waitForEnter) {
          pending = null;
          print(nativeClient.prompt());
        }
        else if (pending) answer(value);
        else command(value);
      } catch (error) {
        print(error.message || 'The simulated action could not be completed.');
      }
      historyIndex = history.length;
      recallDraft = '';
      render();
      wm.changed();
    }

    // Keep an editable, focused control for the native blinking caret. During
    // a silent wait no text, paste or history recall belongs to a command.
    input.addEventListener('beforeinput', event => { if (pending?.waitForEnter) event.preventDefault(); });
    input.addEventListener('input', () => {
      if (pending?.waitForEnter) input.value = '';
      else protectInput();
    });
    input.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Enter') { event.preventDefault(); submit(); }
      else if (pending?.waitForEnter) return;
      else if (event.key === 'F2' && pending?.action && !fieldIsSecret(currentField())) {
        event.preventDefault();
        const clipboard = runtime.paste();
        if (clipboard) {
          const start = input.selectionStart ?? input.value.length;
          const end = input.selectionEnd ?? start;
          const available = inputLimit - (input.value.length - end + start);
          const insert = clipboard.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, available);
          input.setRangeText(insert, start, end, 'end');
        } else {
          print('The simulated clipboard is empty.');
          render();
        }
        wm.changed();
      }
      else if (event.key === 'Escape') {
        event.preventDefault();
        if (pending) print('Cancelled.');
        pending = null;
        input.value = '';
        render();
        wm.changed();
      } else if (!pending && ['ArrowUp', 'ArrowDown', 'F3'].includes(event.key)) {
        event.preventDefault();
        if (historyIndex === history.length) recallDraft = boClientSensitiveInput(input.value) ? '' : input.value;
        historyIndex = event.key === 'F3' ? Math.max(history.length - 1, 0) :
          Math.max(0, Math.min(history.length, historyIndex + (event.key === 'ArrowUp' ? -1 : 1)));
        input.value = history[historyIndex] ?? recallDraft;
        protectInput();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    screen.addEventListener('click', () => { if (!getSelection()?.toString()) input.focus(); });

    w.sessionCapture = () => {
      // Discard the whole partial action if it has already collected a secret.
      const collectedSecret = pending?.action && findAction(pending.action).fields.slice(0, pending.values.length).some(fieldIsSecret);
      const canSaveDraft = !pending?.waitForEnter && !collectedSecret && !secretField(input.value) && (pending || !boClientSensitiveInput(input.value));
      return {lines: [...lines], pending: collectedSecret ? null : pending && {...pending, ...(pending.values && {values: [...pending.values]})},
        draft: canSaveDraft ? input.value.slice(0, inputLimit) : '', historyIndex,
        nativeClient:nativeClient.snapshot(), inlineOutput,
        recallDraft: !pending && !boClientSensitiveInput(recallDraft) ? recallDraft.slice(0, inputLimit) : ''};
    };
    w.sessionRestore = data => {
      if (!data || !Array.isArray(data.lines)) return;
      lines = strings(data.lines, lineLimit, 1024).map(restoreClientLine);
      pending = null;
      nativeClient.restore(data.nativeClient);
      inlineOutput = inlineDiagnostics.has(data.inlineOutput) ? data.inlineOutput : '';
      const saved = data.pending;
      if (saved?.waitForEnter === true) waitForEnter();
      else if (saved?.setting === 'key') pending = {setting: 'key'};
      else if (typeof saved?.action === 'string') {
        const action = findAction(saved.action);
        const values = saved.values;
        if (action && Array.isArray(values) && values.length < action.fields.length && values.every(v => typeof v === 'string') &&
            !action.fields.slice(0, values.length).some(fieldIsSecret)) pending = {action: action.label, values: strings(values, values.length, inputLimit)};
      }
      render(false);
      const draft = clean(data.draft, inputLimit);
      input.value = pending?.waitForEnter || secretField(draft) || (!pending && boClientSensitiveInput(draft)) ? '' : draft;
      historyIndex = Number.isInteger(data.historyIndex) ? Math.max(0, Math.min(data.historyIndex, history.length)) : history.length;
      const recall = clean(data.recallDraft, inputLimit);
      recallDraft = !pending && !boClientSensitiveInput(recall) ? recall : '';
    };
    w.onClose = () => {
      runtime.cancelClientWork(id);
      nativeClient.setPassword('');
      pending = null;
      input.value = '';
      setSimulatedPassword(input, false);
    };
    render();
    input.focus();
    return w;
  }

  return {
    client: {launch: launchClient},
    config: {launch() {
      if (wm.windows.has(configWarningId)) return wm.restore(configWarningId);
      return showMessageBox(wm, {id: configWarningId, title: 'BOCONFIG.EXE', kind: 'warning',
        message: 'BOCONFIG.EXE is not yet implemented in this simulation.'});
    }},
    server: {launch() {
      const wasRunning = runtime.status().running;
      try {
        const peer = runtime.startServer();
        notify('BOSERVE.EXE ' + (wasRunning ? 'is already running' : 'started') + ' on the simulated desktop (' + peer.host + ':' + peer.port + ').');
        return peer;
      } catch (error) {
        notify('BOSERVE.EXE could not start. ' + error.message);
      }
    }},
    restoreWindow(saved) {
      if (saved?.id === clientId) return launchClient();
      // Earlier checkpoints can contain the retired console and its owned dialog.
      if (saved?.id === 'bo-config-console' || (saved?.id === configWarningId && saved.parent === 'bo-config-console')) return true;
    },
    snapshot: () => ({clientHistory: [...history]}),
    restore(data) {
      history = strings(data?.clientHistory, historyLimit, inputLimit).filter(value => !boClientSensitiveInput(value));
    },
    dispose() {
      wm.close(clientId);
      wm.close(configWarningId);
      history = [];
    }
  };
}
