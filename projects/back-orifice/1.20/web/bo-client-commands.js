import {clientHelp} from './bo-client-help.js';
import {clientAction} from './bo-client-native.js';
import {localAddress} from '../../../../shared/network-identity.js';

export const unavailableCommand = 'This command is not yet implemented in the simulation.';
export const missingPassword = 'Must supply new password';

// BOCLIENT splits once at a literal space for the command, and once more
// for the first operand. The second operand is the rest of the line.
function fields(input) {
  const split = input.indexOf(' ');
  const command = split < 0 ? input : input.slice(0, split);
  const rest = split < 0 ? '' : input.slice(split + 1);
  const next = rest.indexOf(' ');
  return [command.toLowerCase(), next < 0 ? rest : rest.slice(0, next), next < 0 ? '' : rest.slice(next + 1)];
}

function secretArgument(input) {
  if (typeof input !== 'string') return null;
  // Include older checkpoints, whose parser accepted whitespace and quoted
  // command names. Mask the entire composite share field if it has a password.
  const prefix = /^\s*"?(passwd|key|netconnect|shareadd)"?\s/i.exec(input);
  if (!prefix) return null;
  const start = prefix[0].length, word = prefix[1].toLowerCase();
  const rest = input.slice(start);
  if (word === 'passwd' || word === 'key') return rest.trim() ? {start} : null;
  const split = rest.search(/\s/);
  if (split < 0 || !rest.slice(split + 1).trim()) return null;
  if (word === 'shareadd' && !rest.includes(',')) return null;
  return {start: start + split + 1};
}
export const boClientSensitiveInput = input => Boolean(secretArgument(input));
export function redactBoClientInput(input) {
  if (typeof input !== 'string') return '';
  const sensitive = secretArgument(input);
  return sensitive ? input.slice(0, sensitive.start) + '••••' : input;
}

export function boClientReply(sender, port, lines, isPong = false) {
  return ['------- ' + (isPong ? 'Pong' : 'Packet') + ' received from ' + sender + ' port ' + port + ' -------',
    ...lines, '------- End of data -------'];
}

export const inlineDiagnostics = new Set([missingPassword, 'Must supply resource name', 'Must supply share name and path',
  'Must supply share name', 'Must supply log filename']);

function decimal(value) {
  const digits = /^[\t ]*[+-]?\d+/.exec(value ?? '');
  return digits ? Number(BigInt.asIntN(32, BigInt(digits[0].trim()))) : 0;
}

export function boClientAddress(value, count) {
  const local = localAddress(value);
  if (local) return local.split('.').slice(0, count).map(Number);
  const parts = (value || '').split('.', count);
  if (parts.length < count) return null;
  // The console reads decimal prefixes and displays the resulting bytes.
  let packed = 0;
  for (let index = count - 1; index >= 0; index--) {
    packed = ((packed << 8) + decimal(parts[index])) >>> 0;
  }
  return packed ? parts.map((_, index) => (packed >>> (index * 8)) & 255) : null;
}

const isHost = value => typeof value === 'string' && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(value) &&
  value.split('.').every(n => Number(n) <= 255);
export function createBoClientCommands({runtime, print, printInline = print, quit, runPingCommand, waitForEnter, owner}) {
  let host = '0.0.0.0', port = 31337, password = '', directory = 'c:\\';
  const target = () => ({host, port, password});
  const prompt = () => host === '0.0.0.0' ? 'BO>' : 'BO:' + host + '>';
  function setPassword(value) {
    if (typeof value !== 'string' || value.length > 64 || /[\x00-\x1f\x7f]/.test(value)) throw Error('Use up to 64 characters.');
    password = value;
  }
  function restore(saved) {
    host = isHost(saved?.host) ? saved.host : '0.0.0.0';
    port = Number.isInteger(saved?.port) && saved.port !== 0 && (saved.port | 0) === saved.port ? saved.port : 31337;
    password = '';
    directory = typeof saved?.directory === 'string' && saved.directory.length <= 512 &&
      saved.directory.endsWith('\\') && !/[\x00-\x1f\x7f]/.test(saved.directory) ? saved.directory : 'c:\\';
  }
  function dispatch(input) {
    const [word, first, second] = fields(String(input));
    if (word === 'help' || word === '?') { print(...clientHelp(first)); return true; }
    if (word === 'quit') { quit(); return true; }
    if (word === 'host') {
      const address = first, portText = second;
      const octets = boClientAddress(address, 4);
      if (!octets) print("Bad IP: '" + address + "'.  (Type 'help' for assistance')");
      else {
        host = octets.join('.');
        port = decimal(portText) || port;
        print('New host: ' + host + ':' + port);
      }
      return true;
    }
    if (word === 'passwd') {
      if (!first) printInline(missingPassword);
      else { setPassword(first); print("New encryption password set to '••••'"); }
      return true;
    }
    if (word === 'status') {
      print('Current Back Orifice Console Client status:', ' Host: ' + host + ' port ' + port, ' Remote dir: ' + directory);
      return true;
    }
    if (word === 'cd') {
      directory = first + '\\';
      print('New directory on host is ' + directory);
      return true;
    }
    if (['pinglist', 'sweeplist', 'sweep'].includes(word)) {
      // The simulator also accepts quoted local Desktop list filenames.
      const quotedFile = word !== 'sweep' && /^\S+ "([^"]+)"(?: |$)/.exec(input);
      if (runPingCommand?.(word, [quotedFile ? quotedFile[1] : first], target())) return true;
    }
    const action = clientAction(word, first, second, directory, decimal);
    if (!action) return false;
    if (action.diagnostic) {
      (inlineDiagnostics.has(action.diagnostic) ? printInline : print)(action.diagnostic);
      return true;
    }
    if (host === '0.0.0.0') { print("Set a target host with the 'host' command.  (Type 'help' for assistance)"); return true; }
    const request = target(), address = runtime.replyHost(request);
    if (!address) { waitForEnter?.(); return true; }
    let releaseWait, replied = false;
    const packet = lines => print(...boClientReply(address, request.port, lines));
    const receive = lines => {
      replied = true;
      releaseWait?.();
      packet(lines);
    };
    if (word === 'ren') {
      try { receive([runtime.renameClientFile(request, ...action.args)]); }
      catch (error) { receive([error.message]); }
    } else {
      const rows = runtime.execute({...request, label: action.label, args: action.args, nativeClient: true, owner, onProgress: packet, onReply: receive});
      if (rows) receive(rows);
      else if (!replied) releaseWait = waitForEnter?.();
    }
    return true;
  }
  return {dispatch, target, prompt, setPassword, restore,
    snapshot: () => ({host, port, directory})};
}
