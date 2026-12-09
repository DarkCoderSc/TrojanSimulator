import {DESKTOP_ACCOUNT} from '/shared/desktop-account.js';
import {NETWORK_IDENTITY, isLocalHost, localAddress} from '/shared/network-identity.js';
import {escapeHTML} from '/shared/virtual-http.js';
import {SHARED_APPLICATION_FILES, resolveApplicationFile} from '/shared/application-paths.js';
import {DESKTOP_PATH, DOCUMENTS_PATH, normalizePath, parentPath, resolveCommandPath, validFileName} from '/shared/filesystem/model.js';
import {CMD_VERSION, CommandModel, wildcard} from '/shared/command-prompt/model.js';
import {bitmapSize} from '/shared/filesystem/bitmap.js';
import * as aviCodec from '/shared/filesystem/desktop-avi.js';
import {NETWORK_SHARES, publishedNetworkShares} from '/shared/filesystem/network-shares.js';
import {deleteDesktopFiles, desktopDeletionPlan} from '/shared/desktop-files.js';
import {showMessageBox} from '/shared/message-box.js';
import {playDialogSound} from '/shared/dialog-sound.js';
import {WaveFixturePlayer} from '/shared/wave-fixture.js';
import {captureSimulatedDesktop, capturePNG} from '/shared/desktop-capture.js';
import {commands} from './commands.js';
import {createBoDialogs} from './bo-dialog.js';
import {createFrameCommands} from './bo-frame.js';
import {createFileCompression} from './bo-compression.js';
import {createBoKeylog} from './bo-keylog.js';
import {aviSettings, recordDesktopAvi} from './bo-avi.js';
import {createBoRegistry} from './bo-registry.js';
import {createBoShares} from './bo-shares.js';
import {createBoApps, openBoTextProgram} from './bo-apps.js';
import {createBoDirectories} from './bo-directories.js';
import {createBoHTTP} from './bo-http.js';
import {boFileView} from './bo-file-view.js';
import {resolveHost, systemInfo, systemPasswords, pong, processBody, missingProcess, missingProgram, spawned} from './bo-reports.js';
import {createRedirectList} from './bo-redirects.js';
import {screenBitmap} from './bo-screen-bitmap.js';

const DEFAULT_NAME = 'Back Orifice 1.20';
const DEFAULT_PORT = 31337;
const SERVER_ID = 'bo-server-process';
const ACCESSORIES = new Map([
  ['notepad', 'launchNotepad'], ['calculator', 'launchCalculator'], ['wordpad', 'launchWordPad']
]);
const fold = value => value.toLowerCase();
const validPart = value => typeof value === 'string' && /^[a-z0-9][a-z0-9 ._-]{0,62}$/i.test(value) && !/[. ]$/.test(value);
const validPort = value => /^\d{1,5}$/.test(String(value)) && Number(value) > 0 && Number(value) <= 65535;
const printable = (value, limit) => typeof value === 'string' && value.length <= limit && !/[\x00-\x1f\x7f]/.test(value);
const required = (value, label) => {
  if (!value) throw Error('Enter ' + label + '.');
  return value;
};
const linesOr = (rows, message) => rows.length ? rows : [message];
const nameOf = value => {
  if (!validPart(value)) throw Error('Enter a short name using letters, numbers, spaces, dots, underscores or hyphens.');
  return value;
};
function virtualPath(value, fallback = '') {
  const path = required(value || fallback, 'a virtual file or folder name');
  if (path.length > 512 || /[\x00-\x1f\x7f]/.test(path)) throw Error('Invalid virtual path.');
  return normalizePath(/^(?:[a-z]:|\\\\)/i.test(path) ? path : DOCUMENTS_PATH + '\\' + path);
}

// Case-insensitive display tables keep window input out of object properties.
class DisplayTable {
  constructor(validate, limit = 32) { this.rows = new Map(); this.validate = validate; this.limit = limit; }
  set(name, value) {
    if (!this.validate(name, value)) throw Error('Invalid demonstration entry.');
    const key = fold(name);
    if (!this.rows.has(key) && this.rows.size >= this.limit) throw Error('This demonstration list is full.');
    this.rows.set(key, [name, value]);
  }
  remove(name) {
    if (!this.rows.delete(fold(name))) throw Error('No matching demonstration entry.');
  }
  get(name) { return this.rows.get(fold(name))?.[1]; }
  all() { return [...this.rows.values()].map(row => [...row]); }
  load(rows) {
    this.rows.clear();
    if (!Array.isArray(rows)) return;
    for (const row of rows.slice(0, this.limit)) {
      if (Array.isArray(row) && row.length === 2 && this.validate(...row)) this.set(...row);
    }
  }
}

const validKey = key => typeof key === 'string' && key.length <= 255 &&
  /^Demo(?:\\[^\\]+)*$/i.test(key) && key.split('\\').every(validPart);
const parentKey = path => path.slice(0, path.lastIndexOf('\\'));
const childOf = (path, parent) => fold(path).startsWith(fold(parent) + '\\');
const validPathText = path => {
  if (typeof path !== 'string' || path.length > 512) return false;
  try { return normalizePath(path) === path; } catch { return false; }
};

export function createRuntime(
  {wm, fileSystem: fs, processes: taskManager, servers, desktopServices = {}, powerActions = {}, notify = () => {}},
  {capture = captureSimulatedDesktop, encode = capturePNG, recordVideo = recordDesktopAvi, transformFile, netcat, transferFiles} = {}
) {
  let name = DEFAULT_NAME, port = DEFAULT_PORT, password = '', running = true, disposed = false;
  let captureJob = null;
  const ports = desktopServices.ports;
  let clipboard = '', transfer = null;
  const pluginSlots = new Set(), pluginLimit = 32;
  const aliases = new DisplayTable((key, value) => validPart(key) && ACCESSORIES.has(value));
  const validShare = key => typeof key === 'string' && key.length <= 63 && /^[\w$][\w .$-]*$/.test(key);
  const exports = new DisplayTable((key, value) => validShare(key) && value && validPathText(value.folder) &&
    printable(value.remark, 512) && typeof value.passwordSet === 'boolean');
  const withdrawn = new Set();
  let published = NETWORK_SHARES;
  if (fs && fs.networkShares !== published) fs.setNetworkShares(published);
  const publishShares = () => {
    published = publishedNetworkShares(exports.all(), withdrawn);
    fs?.setNetworkShares(published);
  };
  const localExport = label => published.find(share => share.local && fold(share.name) === fold(label));
  const redirects = createRedirectList(localAddress), registry = createBoRegistry();
  const {showDialog, showLockup} = createBoDialogs(wm, showMessageBox);
  let paused = false;
  const shares = createBoShares({fileSystem: fs, publishedShares: () => published,
    localName: () => NETWORK_IDENTITY.host, localAddress});
  const transferSessions = new Map();
  const wave = new WaveFixturePlayer(fs, {recordings: desktopServices.recordings, onError: error => notify(error.message)});
  const compression = createFileCompression(transformFile);
  const xpFiles = {
    stat(value) {
      const path = fs.resolvePath(virtualPath(value)), file = fs.stat(path);
      return file && {...file, path};
    },
    destination: value => fs.destination(virtualPath(value)),
    read: path => fs.readBytes(path),
    write: (path, bytes) => fs.writeBytes(path, bytes)
  };
  function cancelTransfers() {
    compression.cancel();
    for (const controller of transferSessions.keys()) controller.abort();
    transferSessions.clear();
  }
  const xpIdentity = () => ({name: NETWORK_IDENTITY.host, user: DESKTOP_ACCOUNT.name, ip: NETWORK_IDENTITY.ip});
  const httpServer = createBoHTTP({http: desktopServices.http, browser: desktopServices.browser, escapeHTML, peer: xpIdentity,
    ports, available: () => !paused,
    disk: {resolveRoot: value => fs.resolvePath(resolveCommandPath(value, DOCUMENTS_PATH)), stat: path => fs.stat(path),
      entries: path => fs.list(path), read: path => fs.readBytes(path),
      drives: () => fs.drives()}, occupied: port => appSlots.hasPort(port)});
  const directories = createBoDirectories({resolve: virtualPath, parentPath, stat: path => fs.stat(path),
    entries: path => fs.list(path), create: path => fs.createFolder(path), remove: path => deleteDesktopFiles(fs, [path], servers),
    wildcard, currentDirectory: DOCUMENTS_PATH, baseline: '2004-08-04T12:00:00'});
  const appSlots = createBoApps({netcat, telnet: desktopServices.telnet, ports, occupied: httpServer.hasPort, available: () => !paused,
    openProgram: (command, saved) => openBoTextProgram(command, {
      version: CMD_VERSION.replaceAll('\n', '\r\n'),
      createShell: () => new CommandModel(fs, null, 'bo-app', null, true,
        () => ({ports, flows: desktopServices.telnet?.network.flows})),
      isShell(exe) {
        const path = /^(cmd|cmd\.exe)$/i.test(exe) ? 'C:\\WINDOWS\\system32\\cmd.exe' : exe;
        return /^C:\\WINDOWS\\system32\\cmd\.exe$/i.test(path) && fs.stat(path)?.programId === 'shared-command-prompt';
      }
    }, saved)});
  // Old snapshots contain named exhibit rows. Keep them readable and removable.
  const legacyRedirects = new DisplayTable((key, value) => validPart(key) && validPart(value));
  const detached = new Map();
  let detachedSerial = 0;
  const keys = new DisplayTable((key, value) => validKey(key) && value === '', 64);
  const values = new DisplayTable((key, value) => validKey(key) && key.includes('\\') && printable(value, 256), 128);
  keys.set('Demo', '');
  values.set('Demo\\Greeting', 'Welcome to the simulated desktop.');

  const changed = () => wm?.changed?.();
  const keylog = createBoKeylog(xpFiles, changed);
  let typingSuspended = false;
  function setTypingSuspended(value) {
    typingSuspended = value;
    if (typingSuspended || paused) keylog.suspend();
    else keylog.resume();
  }
  const status = () => ({running: running && !disposed, name, port, host: NETWORK_IDENTITY.ip, passwordConfigured: !!password});
  const hosts = () => !disposed && running && !paused ? [{host: NETWORK_IDENTITY.ip, port, name}] : [];
  const portMatches = (value, expected) => value === '' || value == null || (validPort(value) && Number(value) === expected);
  function replyHost({host, port: targetPort, password: token = ''} = {}) {
    if (disposed || paused || !running || !portMatches(targetPort, port) || token !== password) return '';
    return localAddress(host || NETWORK_IDENTITY.ip) || '';
  }
  // This local dialog represents a fictional user at the selected machine.
  // Its submissions are tied to the same logging session even if clients switch.
  function virtualTypingTarget(request) {
    const address = replyHost(request);
    if (!address) return null;
    const id = keylog.typingSession();
    if (!id) return null;
    const active = () => keylog.typingSession() === id && replyHost(request) === address;
    return {id, machine: 'xp', address, active, send: (kind, value) => active() && keylog.send(id, kind, value)};
  }
  const claimPort = value => ports?.claim(SERVER_ID, {port: value, protocol: 'UDP', name: 'BOSERVE.EXE', address: NETWORK_IDENTITY.ip});
  function lockMachine() {
    const reply = showLockup(() => {
      if (!paused) return;
      paused = false;
      setTypingSuspended(typingSuspended);
      changed();
    });
    paused = true;
    keylog.suspend();
    appSlots.disconnect();
    cancelCapture();
    cancelTransfers();
    return reply;
  }
  function clearLockup() {
    paused = false;
    if (wm?.windows?.has('bo-lockup-exhibit')) wm.close('bo-lockup-exhibit');
  }
  function configure(settings = {}) {
    if (disposed) throw Error('This desktop has closed.');
    const next = {name, port, password, ...settings};
    if (!printable(next.name, 64) || !next.name.trim()) throw Error('Enter a server name of 1–64 characters.');
    if (!validPort(next.port)) throw Error('Enter a port between 1 and 65535.');
    if (!printable(next.password, 64)) throw Error('The fictional password must fit in 64 characters.');
    if (running) claimPort(Number(next.port));
    else ports?.assertAvailable(SERVER_ID, Number(next.port), 'UDP');
    if (Number(next.port) !== port || next.password !== password) { cancelCapture(); cancelTransfers(); }
    name = next.name.trim(); port = Number(next.port); password = next.password;
    changed();
    return status();
  }
  function stopServer() {
    if (running) {
      running = false; httpServer.clear(); keylog.reset(); pluginSlots.clear();
      appSlots.clear(); ports?.release(SERVER_ID); cancelCapture(); cancelTransfers(); wave.stop(); taskManager?.sync?.(); changed();
    }
    return status();
  }
  function startServer() {
    if (!disposed && !running) { claimPort(port); running = true; changed(); }
    return status();
  }
  function processes() {
    if (disposed) return [];
    const rows = running ? [{id: SERVER_ID, name: 'BOSERVE.EXE', path: DESKTOP_PATH + '\\BOSERVE.EXE', memory: 1536, stop: stopServer}] : [];
    for (const [seq, path] of detached) rows.push({id: 'bo-accessory-' + seq, name: path.slice(path.lastIndexOf('\\') + 1), path,
      stop() { detached.delete(seq); changed(); }});
    return rows;
  }
  function entry(value, kind, fallback) {
    const path = virtualPath(value, fallback), file = fs.stat(path);
    if (file?.kind !== kind) throw Error((kind === 'directory' ? 'Directory' : 'File') + ' not found: ' + path);
    if (file.locked) throw Error('The simulated file is locked.');
    return file;
  }
  function writeText(path, content) {
    if (content.length > 32768) throw Error('The virtual text file is too large.');
    path = fs.destination(path);
    if (fs.stat(path)) throw Error('Choose a new virtual text file.');
    fs.commit({type: 'put', path, entry: {kind: 'file', source: 'session', content, size: new TextEncoder().encode(content).length}});
    return path;
  }
  function copy(text) { clipboard = !disposed && typeof text === 'string' ? text.slice(0, 16384) : ''; return clipboard; }
  function paste() { return clipboard; }
  function log(filename, lines) {
    const failure = (code, message) => Object.assign(Error(message), {code});
    if (disposed) throw failure('ACCESS_DENIED', 'This desktop has closed.');
    const invalid = () => failure('INVALID_NAME', 'The log filename is not valid.');
    if (typeof filename !== 'string' || !filename.length || filename.length > 512 || /[\x00-\x1f\x7f"]/.test(filename)) throw invalid();
    const input = filename.replaceAll('/', '\\');
    let path, folder;
    try {
      // The client launches from the XP desktop. A drive-relative C:name
      // uses that working directory, whereas a single leading slash uses C:\.
      if (/^[a-z]:/i.test(input)) {
        path = /^c:[^\\]/i.test(input) ? DESKTOP_PATH + '\\' + input.slice(2) : input;
      } else if (input.startsWith('\\\\')) path = input;
      else path = input.startsWith('\\') ? DESKTOP_PATH.slice(0, 2) + input : DESKTOP_PATH + '\\' + input;
      if (!validFileName(input.slice(input.lastIndexOf('\\') + 1).replace(/^[a-z]:/i, ''))) throw invalid();
      path = normalizePath(path);
      folder = parentPath(path);
    } catch { throw invalid(); }
    let parent;
    try { parent = folder && fs.stat(folder); } catch { /* The virtual volume is unavailable. */ }
    if (parent?.kind !== 'directory') throw failure('PATH_NOT_FOUND', 'The log directory does not exist.');
    const rows = Array.isArray(lines) ? lines : [lines];
    if (!rows.length) return path;
    const records = rows.map(row => {
      if (typeof row !== 'string') throw TypeError('Expected a transcript row.');
      return row.replaceAll('\n', '\r\n') + '\r\n';
    });
    try { fs.appendAnsiText(path, records.join('')); }
    catch (error) {
      if (error.code === 'DISK_FULL') {
        // The original closes each receipt separately. Keep the complete
        // receipts that still fit before the first unsuccessful write.
        error.loggedCount = 0;
        if (records.length > 1) for (const record of records) {
          try { fs.appendAnsiText(path, record); } catch { break; }
          error.loggedCount++;
        }
        if (error.loggedCount) changed();
        throw error;
      }
      throw failure('ACCESS_DENIED', error.message || 'The log file could not be written.');
    }
    changed(); return path;
  }
  function accessory(value) {
    const key = fold(value || 'Notepad').replace(/\.exe$/, '');
    const selected = aliases.get(key) || key;
    if (!ACCESSORIES.has(selected)) throw Error('Choose Notepad, Calculator or WordPad.');
    return selected;
  }
  function localProcessList() {
    const rows = taskManager.listProcesses().slice(0, 256).map(row => {
      const file = SHARED_APPLICATION_FILES.find(entry => entry.path.toLowerCase().endsWith('\\' + fold(row.name)));
      return [row.pid, row.path || file?.path || row.name];
    });
    return processBody(rows);
  }
  function localSpawn(command, viewable) {
    if (!command) return ['Missing data'];
    const key = fold(command).replace(/\.exe$/, '');
    const alias = aliases.get(key) || key;
    const known = SHARED_APPLICATION_FILES.find(entry => entry.programId === 'shared-' + alias);
    const match = /^"([^"]+)"|^(\S+)/.exec(command);
    let file;
    const input = known?.path || match?.[1] || match?.[2] || command;
    try { file = resolveApplicationFile(fs, fold(input) === 'calc' ? 'calc.exe' : input); }
    catch { return missingProgram(command); }
    const app = file.programId.slice('shared-'.length);
    if (!ACCESSORIES.has(app)) return missingProgram(command);
    let id;
    if (viewable) {
      const window = desktopServices[ACCESSORIES.get(app)]();
      id = window?.processId || (window?.id && 'window:' + window.id);
    } else {
      if (detached.size >= 128) return ['Error 8:Not enough memory spawning program ' + command];
      detachedSerial++;
      detached.set(detachedSerial, file.path);
      id = 'bo-accessory-' + detachedSerial;
    }
    const row = taskManager.listProcesses().find(item => item.id === id);
    return row ? spawned(command, row.pid) : missingProgram(command);
  }
  function localKill(value) {
    if (!value) return ['Missing data'];
    const pid = Number.parseInt(value, 10) >>> 0;
    const row = taskManager.listProcesses().find(item => Number(item.pid) === pid);
    if (!pid || !row) return missingProcess(pid);
    if (row.id === SERVER_ID) { stopServer(); return ['Process terminated']; }
    if (!['notepad.exe', 'wordpad.exe', 'calc.exe'].includes(fold(row.name))) return ['Error 5:Access is denied opening process ' + pid];
    return taskManager.endProcess(row, {force: true}) === 'terminated' ? ['Process terminated'] :
      ['Error 5:Access is denied terminating process ' + pid];
  }
  function deleteFile(filename) {
    if (!filename) return ['Must supply a filename'];
    const context = " removing file '" + filename + "'";
    try {
      const file = fs.stat(virtualPath(filename));
      if (!file) return ['Error 2:No such file or directory' + context];
      if (file.kind !== 'file' || file.readOnly || file.locked) return ['Error 13:Permission denied' + context];
      deleteDesktopFiles(fs, [file.path], servers);
      return ["File '" + filename + "' successfully removed"];
    } catch { return ['Error 13:Permission denied' + context]; }
  }
  function copyFile(source, destination) {
    if (!source || !destination) return ['Missing data'];
    const context = " copying file '" + source + "' to '" + destination + "'";
    try {
      const from = fs.resolvePath(virtualPath(source)), to = fs.resolvePath(virtualPath(destination));
      const file = fs.stat(from);
      if (fs.stat(parentPath(from))?.kind !== 'directory' || fs.stat(parentPath(to))?.kind !== 'directory')
        return ['Error 3:The system cannot find the path specified' + context];
      if (!file) return ['Error 2:The system cannot find the file specified' + context];
      if (file.kind !== 'file' || file.immutable || file.executable || file.locked || fold(from) === fold(to))
        return ['Error 5:Access is denied' + context];
      const target = fs.stat(to);
      if (target && !target.userGenerated) return ['Error 5:Access is denied' + context];
      if (target) fs.writeBytes(to, fs.readBytes(from));
      else fs.copyFile(from, to);
      return ["File '" + source + "' successfully coppied to '" + destination + "'"];
    } catch (error) {
      if (error.code === 'DISK_FULL') return ['Error 112:There is not enough space on the disk' + context];
      return ['Error 5:Access is denied' + context];
    }
  }
  function renameClientFile(request, from, to) {
    if (!replyHost(request)) throw Error('No reply from this simulated host.');
    if (!from || !to) return 'Must supply source and destination filenames';
    const context = " copying file '" + from + "' to '" + to + "'";
    const denied = 'Error 5:Access is denied' + context;
    try {
      const source = normalizePath(from), parent = parentPath(source);
      if (!parent || source.startsWith('\\\\') || fs.resolvePath(source).startsWith('\\\\')) return denied;
      const destination = resolveCommandPath(to, parent), folder = parentPath(destination);
      if (!folder || destination.startsWith('\\\\') || fs.resolvePath(destination).startsWith('\\\\')) return denied;
      if (fs.stat(parent)?.kind !== 'directory' || fs.stat(folder)?.kind !== 'directory')
        return 'Error 3:The system cannot find the path specified' + context;
      const missing = 'Error 2:The system cannot find the file specified' + context;
      if (!fs.stat(source)) return missing;
      const leaf = destination.slice(destination.lastIndexOf('\\') + 1);
      if (!validFileName(leaf) || fold(folder) !== fold(parent) || fold(source) === fold(destination)) return denied;
      desktopDeletionPlan(fs, [source], servers);
      // The native handler falls through to CopyFile. Retain both existing
      // entries on a collision rather than overwriting a virtual destination.
      if (fs.stat(destination)) return 'Error 80:The file exists' + context;
      fs.rename(source, leaf);
      changed();
      // Its final copy report references the old name after the rename succeeded.
      return missing;
    } catch (error) {
      return error.code === 'DISK_FULL' ? 'Error 112:There is not enough space on the disk' + context : denied;
    }
  }
  function resolveKey(input, exists = true) {
    const key = input || 'Demo';
    if (!validKey(key)) throw Error('Choose a key inside the Demo registry.');
    if (exists && keys.get(key) === undefined) throw Error('Demo key not found.');
    return key;
  }
  function valuePath(input) {
    required(input, 'a value path inside Demo');
    const path = resolveKey(input.includes('\\') ? input : 'Demo\\' + input, false);
    if (!path.includes('\\')) throw Error('Choose a named value inside Demo.');
    resolveKey(parentKey(path));
    return path;
  }
  function addRow(table, key, value, label) {
    table.set(nameOf(key), value);
    return [label + ': ' + key];
  }
  function removeRow(table, key) { table.remove(required(key, 'a name')); return ['Removed ' + key]; }
  // The original client sends the edits literally. The server uppercases
  // the export path on add and the share name on delete before reporting them.
  const exportUpper = input => input.replace(/[a-z]/g, letter => letter.toUpperCase());
  function exportFolder(label, specification) {
    if (!label || !specification) return ['Missing data'];
    const [enteredFolder, secret = '', ...remarkParts] = specification.split(',');
    const folder = exportUpper(enteredFolder);
    const remark = remarkParts.join(','), passwordSet = !!secret;
    const detail = folder + " as '" + label + "' with password '" + (passwordSet ? '••••' : '') + "' and remark '" + remark + "'";
    const failure = code => ['Error ' + code + ' exporting ' + detail];
    if (!validShare(label) || !printable(remark, 512)) return failure(87);
    if (localExport(label)) return failure(2118);
    let path;
    try {
      path = virtualPath(folder);
      if (fs.stat(path)?.kind !== 'directory') return failure(2116);
    } catch { return failure(2116); }
    if (exports.rows.size >= exports.limit) return failure(8);
    exports.set(label, {folder:path, passwordSet, remark});
    publishShares();
    return ['Exported ' + detail];
  }
  function listExports() {
    const rows = published.filter(share => share.local).map(share =>
      "'" + share.name + "'-" + exportUpper(share.folder || share.path) + " '" + share.description +
      "' RO:'' RW:'" + (share.passwordSet ? '••••' : '') + "' " + (share.kind === 'printer' ? 'Printer' : 'Disk') + ' PERSISTANT SYSTEM FULL');
    return ['Shares as returned by system:', ...rows, 'End of shares'];
  }
  function cancelCapture(owner) {
    const job = captureJob;
    if (!job || (owner && job.owner !== owner)) return;
    captureJob = null;
    clearTimeout(job.timer);
    job.abort.abort();
  }
  function captureExclusions() {
    const hiddenTasks = new Set([...(wm.windows?.values() || [])].filter(w => w.id.startsWith('bo-')).map(w => w.task).filter(Boolean));
    return node => hiddenTasks.has(node) || Boolean(node.matches?.('[data-window^="bo-"],[data-simulated-password="true"],input[type="password"]'));
  }
  function captureVideo(filename, format, owner, onReply) {
    const settings = aviSettings(format);
    if (!filename || !settings) return ['Missing data'];
    const {seconds, device, width, height, bits} = settings;
    if (device !== 0) return ['Unable to connect to driver #' + device + ' '];
    const receipt = seconds + ' seconds of video captured from dev#0 to ' + filename + ' (' + [width, height, bits].join('x') + ')';
    if (captureJob) return ['A simulated desktop capture is already in progress.'];
    if (!wm?.stage) return ['Error creating capture window'];
    if (seconds < 0 || width < 1 || height < 1 || width > 4096 || height > 4096 || ![8, 16, 24, 32].includes(bits)) return [receipt];
    const recording = {...settings, seconds: Math.min(seconds, 10)};
    let path;
    try { path = fs.destination(virtualPath(filename)); }
    catch { return [receipt]; }
    const job = {abort: new AbortController(), owner};
    captureJob = job;
    const signal = job.abort.signal;
    job.timer = setTimeout(() => {
      if (captureJob === job) { cancelCapture(); onReply?.(['The simulated video capture timed out.']); }
    }, recording.seconds * 1000 + 10000);
    async function record() {
      let reply;
      try {
        const source = async () => (await capture(wm.stage, {signal, exclude: captureExclusions()})).canvas;
        const bytes = await recordVideo(recording, {source, signal, codec: aviCodec});
        if (signal.aborted) return;
        try {
          fs.writeBytes(path, bytes);
          changed();
        } catch { /* The server's receipt does not depend on the driver's save result. */ }
        reply = receipt;
      } catch (error) {
        reply = error.message || 'Unable to capture video.';
      } finally {
        if (captureJob === job) { clearTimeout(job.timer); captureJob = null; }
      }
      if (!signal.aborted) onReply?.([reply]);
    }
    void record();
    return null;
  }
  function captureScreen(filename, owner, onReply) {
    if (captureJob) return ['A simulated desktop capture is already in progress.'];
    if (!wm?.stage || (!filename && !desktopServices.documents?.saveCapture)) return ['Unable to get desktop handle'];
    const job = {owner, abort: new AbortController()};
    captureJob = job;
    const signal = job.abort.signal;
    job.timer = setTimeout(() => {
      if (captureJob === job) {
        cancelCapture();
        if (filename) onReply?.(['Unable to copy bitmap']);
        else notify('The simulated desktop capture timed out.');
      }
    }, 15000);
    const exclude = captureExclusions();
    async function saveFrame() {
      try {
        const frame = await capture(wm.stage, {signal, exclude});
        if (signal.aborted) return;
        if (filename) {
          const bitmap = screenBitmap(frame.canvas);
          let reply;
          let path;
          try {
            path = virtualPath(filename);
            fs.writeBytes(path, bitmap.bytes);
            changed();
            reply = 'Bitmap (' + bitmap.width + 'x' + bitmap.height + 'x24) captured to ' + filename;
          } catch (error) {
            const missingFolder = path && fs.stat(parentPath(path))?.kind !== 'directory';
            const code = error.code === 'DISK_FULL' ? 28 : missingFolder ? 2 : 13;
            reply = 'Error ' + code + ' opening target bmp: ' + filename;
          }
          onReply?.([reply]);
          return;
        }
        const blob = await encode(frame.canvas, {signal});
        if (signal.aborted) return;
        const saved = await desktopServices.documents.saveCapture({blob, name: 'BO Screen.png', destination: 'pictures', numbered: true, capturedAt: frame.capturedAt, signal});
        if (signal.aborted) return;
        desktopServices.openFile(DOCUMENTS_PATH + '\\My Pictures\\' + saved.name);
        notify('Saved ' + saved.name + ' in My Pictures.');
      } catch (error) {
        if (!signal.aborted) {
          if (filename) onReply?.(['Unable to copy bitmap']);
          else notify(error?.message || 'The simulated desktop capture failed.');
        }
      } finally {
        if (captureJob === job) { clearTimeout(job.timer); captureJob = null; }
      }
    }
    void saveFrame();
    return filename ? null : ['Capturing the simulated desktop to My Pictures…'];
  }

  // XP snapshots from earlier builds include an untyped registry under Demo.
  const demoActions = {
    'Reg create key': input => {
      const key = resolveKey(required(input, 'a key under Demo'), false);
      if (keys.get(key) !== undefined) throw Error('The key already exists.');
      resolveKey(parentKey(key)); keys.set(key, ''); return ['Created ' + key];
    },
    'Reg delete key': input => {
      const key = resolveKey(input);
      if (fold(key) === 'demo') throw Error('The Demo root is read-only.');
      for (const [path] of values.all()) if (childOf(path, key)) values.remove(path);
      for (const [path] of keys.all()) if (path.toLowerCase() === fold(key) || childOf(path, key)) keys.remove(path);
      return ['Removed ' + key];
    },
    'Reg delete value': input => removeRow(values, valuePath(input)),
    'Reg list keys': input => {
      const key = resolveKey(input);
      return linesOr(keys.all().filter(([path]) => path.includes('\\') && fold(parentKey(path)) === fold(key)).map(([path]) => path), '(No child keys under ' + key + ')');
    },
    'Reg list values': input => {
      const key = resolveKey(input);
      return linesOr(values.all().filter(([path]) => fold(parentKey(path)) === fold(key)).map(([path, text]) => path.slice(path.lastIndexOf('\\') + 1) + '  ' + text), '(No values in ' + key + ')');
    },
    'Reg set value': (input, value) => {
      const path = valuePath(input); values.set(path, value); return ['Stored ' + path];
    }
  };

  // The guided ACTIONS menu and older model callers can manage named entries
  // from saved desktops. The two original client interfaces use numbered slots.
  const compatibilityActions = {
    'App add': (command, portText) => validPart(command) && ACCESSORIES.has(fold(portText).replace(/\.exe$/, ''))
      ? addRow(aliases, command, accessory(portText), 'Accessory alias') : appSlots.actions['App add'](command, portText),
    'App del': id => !/^\d+$/.test(id) && aliases.get(id) !== undefined ? removeRow(aliases, id) : appSlots.actions['App del'](id),
    'Redir del': id => legacyRedirects.get(id) !== undefined ? removeRow(legacyRedirects, id) : redirects.remove(id),
    'Redirs list': () => [...redirects.list(), ...legacyRedirects.all().map(([key, target]) => key + '  ' + target)]
  };
  const actions = {
    ...appSlots.actions,
    ...directories.actions,
    'Export add': exportFolder,
    'Export delete': label => {
      if (!label) return ['Missing data'];
      const displayed = exportUpper(label);
      const share = localExport(label);
      if (!share) return ['Error 2392 deleting share ' + displayed];
      if (exports.get(label)) exports.remove(label);
      if (NETWORK_SHARES.some(seed => seed.local && fold(seed.name) === fold(label))) withdrawn.add(fold(label));
      shares.forgetExport(share.id);
      publishShares();
      return ['Deleted share ' + displayed];
    },
    'Exports list': listExports,
    'File copy': copyFile,
    'File delete': deleteFile,
    'File view': path => boFileView(path, () => fs.stat(virtualPath(path))),
    ...httpServer.actions,
    ...keylog.actions,
    ...createFrameCommands((filename, frame) => fs.writeBitmap(virtualPath(filename), frame), bitmapSize),
    'MM Play sound': filename => {
      if (!filename) return ['Missing data'];
      if (fold(filename) === 'chime') {
        playDialogSound(wm, 'info');
        return [filename + ' played.'];
      }
      const failure = ['Unable to play sound: ' + filename];
      try { return wave.play(virtualPath(filename)) ? [filename + ' played.'] : failure; }
      catch { return failure; }
    },
    ...shares.actions,
    'Ping host': () => pong(name === DEFAULT_NAME ? NETWORK_IDENTITY.host : name),
    'Plugin execute': fixture => {
      const exhibit = fold(fixture) === 'arcade lights';
      if (!exhibit && !fixture.includes(':')) return ['Missing data'];
      if (pluginSlots.size === pluginLimit) return ['Max Plugins reached'];
      if (!exhibit) return ['Error 126:The specified module could not be found loading dll'];
      let id = 0;
      while (pluginSlots.has(id)) id++;
      pluginSlots.add(id);
      return ['Plugin ' + id + ' loaded'];
    },
    'Plugin kill': fixture => {
      if (!fixture) return ['Missing data'];
      const id = Number.parseInt(fixture, 10) || 0;
      return [pluginSlots.delete(id) ? 'Sent terminate command to plugin ' + id : 'Plugin ' + id + ' not active'];
    },
    'Plugins list': () => ['Plugins:', ...[...pluginSlots].sort((a, b) => a - b).map(id =>
      String(id).padStart(2, '0') + ' Arcade lights:marquee()'), 'End of plugins'],
    'Process kill': localKill,
    'Process list': localProcessList,
    'Process spawn': localSpawn,
    'Redir add': redirects.add,
    'Redir del': redirects.remove,
    'Redirs list': redirects.list,
    ...registry.actions,
    'Resolve host': host => resolveHost(host, localAddress),
    'System dialogbox': showDialog,
    'System info': () => systemInfo(xpIdentity(), taskManager?.stats, fs.drives()),
    'System lockup': lockMachine,
    'System passwords': systemPasswords,
    'System reboot': () => { powerActions.reboot(); return null; },
    'TCP file receive': path => {
      if (!transfer) throw Error('The fictional transfer tray is empty.');
      const target = virtualPath(path || transfer.name);
      if (!/\.(?:txt|log)$/i.test(target)) throw Error('Choose a virtual .txt or .log destination.');
      writeText(target, transfer.content); return ['Copied from the fictional tray: ' + target];
    },
    'TCP file send': path => {
      const file = entry(path, 'file');
      if (!/\.(?:txt|log)$/i.test(file.name) || typeof file.content !== 'string' || file.content.length > 8192) throw Error('Choose a virtual text file of up to 8192 characters.');
      transfer = {name: file.name, content: file.content}; return ['Placed in the fictional transfer tray: ' + file.name];
    }
  };

  function fileTransfer(label, filename, endpoint, owner, onReply, onProgress) {
    const match = /^(\[[^\]]+\]|[^:\s]+):([0-9]+)$/.exec(endpoint);
    if (!filename || !match || !validPort(match[2])) return ['Missing data'];
    if (/^\d+(?:\.\d+){3}$/.test(match[1]) && match[1].split('.').some(part => part.length > 3 || Number(part) > 255)) return ['Missing data'];
    const refused = 'Error connecting to ' + endpoint, inaccessible = 'Error accessing ' + filename;
    const address = localAddress(match[1]), socketPort = Number(match[2]);
    const peer = xpIdentity();
    if (label === 'TCP file send') {
      let bytes;
      try { bytes = transferFiles.read(virtualPath(filename)); }
      catch { return [inaccessible]; }
      if (!address || !netcat) return [refused];
      try { netcat.sendFile(address, socketPort, peer, bytes); }
      catch (error) { return [error.code === 'ECONNREFUSED' ? refused : error.message]; }
      return [filename + ' sent to ' + endpoint];
    }
    let path;
    try { path = virtualPath(filename); }
    catch { return [inaccessible]; }
    if (!address || !netcat) return [refused];
    const controller = new AbortController();
    const success = filename + ' received from ' + endpoint;
    function write(bytes) {
      if (controller.signal.aborted || disposed) throw Error('Transfer cancelled.');
      try {
        transferFiles.write(path, undefined, bytes);
      } catch { throw Error(inaccessible); }
      changed();
    }
    function completed(error) {
      transferSessions.delete(controller);
      if (!controller.signal.aborted && !disposed) onReply?.([error ? (error.message === inaccessible ? inaccessible : 'Socket error') : success]);
    }
    try {
      if (netcat.receiveFile(address, socketPort, peer, write, completed, controller.signal)) return [success];
      transferSessions.set(controller, owner);
      onProgress?.(['Receiving ' + filename + ' from ' + endpoint]);
      return null;
    } catch (error) { return [error.code === 'ECONNREFUSED' ? refused : error.message]; }
  }

  function execute({label, host, port: targetPort, password: token = '', args = [], owner, onReply, onProgress, nativeClient = false} = {}) {
    if (!commands.some(command => command.label === label)) return ['Unknown command.'];
    if (!replyHost({host, port: targetPort, password: token})) {
      if (!disposed && !paused && running && (!host || isLocalHost(host)) && portMatches(targetPort, port) && password && token !== password) return ['The fictional server password does not match.'];
      return ['No reply from this simulated host.'];
    }
    try {
      const input = Array.isArray(args) ? args : [];
      const field = index => typeof input[index] === 'string' ? input[index].slice(0, 512) : '';
      const first = field(0), second = field(1);
      if (label === 'MM Capture screen') {
        if (input.length && !first) return ['Missing data'];
        return captureScreen(first, owner, onReply);
      }
      if (label === 'File freeze' || label === 'File melt') return compression.run({
        decompress: label === 'File melt', disk: xpFiles, owner,
        input: first, output: second, changed, reply: onReply
      });
      if (label === 'MM Capture avi') return captureVideo(first, second, owner, onReply);
      if ((label === 'Directory list' || label === 'File view') && /^[\\/]{2}/.test(first)) {
        if (label === 'Directory list') return directories.list(first, shares.browse);
        return boFileView(first, () => fs.stat(shares.browse(first)));
      }
      // Older one-field XP calls use the saved text tray. Both historical UI
      // clients supply two fields, including when a field is empty.
      if ((label === 'TCP file send' || label === 'TCP file receive') && input.length !== 1) {
        return fileTransfer(label, first, second, owner, onReply, onProgress);
      }
      const demoPath = first.trim();
      const legacyDemo = Object.hasOwn(demoActions, label) && (
        /^Demo(?:\\|$)/i.test(demoPath) ||
        (['Reg set value', 'Reg delete value'].includes(label) && values.get('Demo\\' + demoPath) !== undefined)
      );
      const action = legacyDemo ? demoActions[label] : (!nativeClient && compatibilityActions[label]) || actions[label];
      // Native handlers distinguish an empty edit from one containing spaces.
      // Only the legacy Demo tree interpreted both inputs as trimmed text.
      const result = legacyDemo ? action(first.trim(), second.trim()) : action(first, second);
      changed(); return result;
    } catch (error) {
      return [error.message || 'The simulated action could not be completed.'];
    }
  }
  function snapshot() {
    return {version: 1, name, port, running, httpServer: httpServer.snapshot(), pluginSlots: [...pluginSlots],
      keylogs: {xp: keylog.snapshot()},
      aliases: aliases.all(), appSlots: appSlots.snapshot(),
      exports: exports.all().map(([label, item]) => [label, {...item}]), withdrawnShares: [...withdrawn], netConnections: shares.snapshot(),
      redirects: legacyRedirects.all(), redirSlots: redirects.snapshot(),
      detached: [...detached], detachedSerial,
      keys: keys.all(), values: values.all(), registry: registry.snapshot(), transfer: transfer && {...transfer}};
  }
  function restore(data) {
    if (disposed) return;
    cancelTransfers();
    if (!data || data.version !== 1) return;
    name = printable(data.name, 64) && data.name.trim() ? data.name.trim() : DEFAULT_NAME;
    port = validPort(data.port) ? Number(data.port) : DEFAULT_PORT;
    password = ''; clipboard = ''; cancelCapture(); clearLockup(); wave.stop();
    const previousRunning = running;
    running = data.running !== false;
    if (running) {
      try { claimPort(port); }
      catch (error) { running = false; notify(error.message); }
    }
    if (!running) { ports?.release(SERVER_ID); if (previousRunning) taskManager?.sync?.(); }
    pluginSlots.clear();
    if (running) {
      const slots = Array.isArray(data.pluginSlots) ? data.pluginSlots.slice(0, pluginLimit) : data.pluginActive === true ? [0] : [];
      for (const id of slots) if (Number.isInteger(id) && id >= 0 && id < pluginLimit) pluginSlots.add(id);
    }
    httpServer.clear();
    appSlots.restore(running ? data.appSlots : null);
    if (running) httpServer.restore(data.httpServer === undefined && validPathText(data.httpFolder) ? {port:80, root:data.httpFolder} : data.httpServer);
    aliases.load(data.aliases);
    const savedExports = Array.isArray(data.exports) ? data.exports.slice(0, 32) : [];
    exports.load(savedExports.map(row => {
      if (!Array.isArray(row) || row.length !== 2) return null;
      const [label, item] = row;
      if (typeof item === 'string') return [label, {folder:item, passwordSet:false, remark:''}];
      return item && [label, {folder:item.folder, passwordSet:item.passwordSet, remark:item.remark}];
    }));
    withdrawn.clear();
    if (Array.isArray(data.withdrawnShares)) {
      for (const share of NETWORK_SHARES) if (share.local && data.withdrawnShares.includes(fold(share.name))) withdrawn.add(fold(share.name));
    }
    publishShares();
    legacyRedirects.load(data.redirects);
    redirects.restore(data.redirSlots); registry.restore(data.registry); shares.restore(data.netConnections);
    const legacyLog = data.sampleKeys === true ? {path: '', next: 0} : null;
    keylog.restore(running ? data.keylogs?.xp ?? legacyLog : null);
    setTypingSuspended(typingSuspended);
    detached.clear();
    detachedSerial = Number.isSafeInteger(data.detachedSerial) && data.detachedSerial >= 0 && data.detachedSerial < 1e9 ? data.detachedSerial : 0;
    for (const row of Array.isArray(data.detached) ? data.detached.slice(0, 128) : []) {
      if (!Array.isArray(row)) continue;
      const [seq, path] = row;
      if (Number.isSafeInteger(seq) && seq > 0 && seq <= detachedSerial && SHARED_APPLICATION_FILES.some(file =>
        file.path === path && ACCESSORIES.has(file.programId.slice('shared-'.length)))) detached.set(seq, path);
    }
    keys.load([]); keys.set('Demo', '');
    if (Array.isArray(data.keys)) {
      const saved = data.keys.slice(0, 64).filter(row => Array.isArray(row) && validKey(row[0]) && row[1] === '');
      saved.sort((a, b) => a[0].length - b[0].length);
      for (const [key] of saved) if (keys.get(parentKey(key)) !== undefined && keys.rows.size < keys.limit) keys.set(key, '');
    }
    values.load(data.values);
    for (const [path] of values.all()) if (keys.get(parentKey(path)) === undefined) values.remove(path);
    const file = data.transfer;
    transfer = file && validPart(file.name) && /\.(?:txt|log)$/i.test(file.name) && typeof file.content === 'string' && file.content.length <= 8192
      ? {name: file.name, content: file.content} : null;
  }
  function dispose() {
    if (disposed) return;
    disposed = true; httpServer.clear(); appSlots.clear(); cancelCapture(); cancelTransfers(); wave.dispose(); clearLockup(); ports?.release(SERVER_ID); running = false;
    keylog.reset();
    password = ''; clipboard = ''; transfer = null;
  }
  try { claimPort(port); }
  catch (error) { running = false; notify(error.message); }
  function cancelClientWork(owner) {
    cancelCapture(owner);
    compression.cancel(owner);
    for (const [controller, client] of transferSessions) if (!owner || client === owner) {
      transferSessions.delete(controller);
      controller.abort();
    }
  }
  return {commands, execute, hosts, replyHost, renameClientFile, virtualTypingTarget, copy, paste, log, startServer, stopServer, configure, status, snapshot, restore, dispose, processes, cancelCapture, cancelClientWork, setTypingSuspended,
    suspendAudio: () => wave.suspend(), resumeAudio: () => wave.resume()};
}
