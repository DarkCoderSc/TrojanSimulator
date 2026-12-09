// An nc terminal exchanges bytes only with endpoints in this desktop session.
import {localAddress} from '../network-identity.js';
const LIMIT = 65536;
const ANY = '0.0.0.0';
const encoder = new TextEncoder();
const help = [
  'NC (NETCAT)          Send or receive data between simulated endpoints.',
  'Usage: nc [-4dnNuvz] [-s address] [-p source_port] [-w seconds] host port',
  '       nc -l [-4dknuv] [address] port   or   nc -lvp port',
  '  -l  listen                 -k  listen again after each connection',
  '  -p  local port             -s  local source address',
  '  -u  use UDP                -4  use IPv4',
  '  -v  show connections       -n  numeric addresses only',
  '  -z  test a single port     -w  idle timeout in seconds (client)',
  '  -d  ignore keyboard input  -N  close the write side at EOF',
  '  -h  show help',
  'Use < file for input and > file for output. Quote paths containing spaces.',
  'Example: run nc -l 8000 in one Command Prompt and nc localhost 8000 in a second.',
  'Type a line and press Enter to send it to the other prompt.',
  'Ctrl+Z sends EOF. Ctrl+C cancels.'
].join('\n');

function argumentsOf(line) {
  const tokens = [];
  let word = '', started = false, quoted = false;
  function flush() {
    if (started) tokens.push({word});
    word = ''; started = false;
  }
  for (const char of line) {
    if (char === '"') { quoted = !quoted; started = true; }
    else if (!quoted && /\s/.test(char)) flush();
    else if (!quoted && (char === '<' || char === '>')) { flush(); tokens.push({redirect: char}); }
    else if (!quoted && /[|&]/.test(char)) throw Error('Unexpected command separator.');
    else { word += char; started = true; }
  }
  if (quoted) throw Error('Unclosed quote.');
  flush();
  return tokens;
}

function numberOf(text, maximum, field) {
  if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > maximum) throw Error('Invalid ' + field + '.');
  return Number(text);
}

function parse(line) {
  const options = {}, args = [], tokens = argumentsOf(line);
  let flags = true;
  while (tokens.length) {
    const {word, redirect} = tokens.shift();
    if (redirect) {
      const field = redirect === '<' ? 'input' : 'output';
      const path = tokens.shift()?.word;
      if (!path || options[field]) throw Error('Expected one filename after ' + redirect + '.');
      options[field] = path;
    } else if (flags && word === '--') flags = false;
    else if (flags && /^-./.test(word)) {
      for (let i = 1; i < word.length; i++) {
        const flag = word[i];
        if ('psw'.includes(flag)) {
          const value = word.slice(i + 1) || tokens.shift()?.word;
          if (!value) throw Error('Missing argument for -' + flag + '.');
          options[flag] = flag === 's' ? value : numberOf(value, flag === 'w' ? 86400 : 65535, flag === 'w' ? 'timeout' : 'port');
          break;
        }
        if (!'4dhklnNuvz'.includes(flag)) throw Error('Unknown option: -' + flag);
        options[flag] = true;
      }
    } else args.push(word);
  }
  if (options.h) return options;
  if (options.k && !options.l) throw Error('-k requires -l.');
  if (options.z && options.l) throw Error('-z cannot be used with -l.');
  if (options.l && options.s) throw Error('Use the listen address after -l.');
  if (options.d && options.input) throw Error('-d cannot be used with redirected input.');
  if (options.l && options.p) {
    if (args.length > 1) throw Error('Too many arguments for listen mode.');
    options.port = options.p;
    options.host = args[0] || ANY;
  } else {
    if (args.length !== 2 && !(options.l && args.length === 1)) throw Error('Missing host or port. Use nc -h for help.');
    options.port = numberOf(args.pop(), 65535, 'port');
    options.host = args[0] || ANY;
  }
  options.protocol = options.u ? 'UDP' : 'TCP';
  return options;
}

function bytesOf(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length > LIMIT) throw Error('Virtual transfer exceeds 65536 bytes.');
  return bytes;
}

function joined(left, right) {
  if (left.length + right.length > LIMIT) throw Error('Virtual transfer exceeds 65536 bytes.');
  const result = new Uint8Array(left.length + right.length);
  result.set(left); result.set(right, left.length);
  return result;
}

function refused() {
  const error = Error('Connection refused');
  error.code = 'ECONNREFUSED';
  return error;
}

function displayBytes(bytes) {
  let text;
  try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
  catch { text = new TextDecoder('windows-1252').decode(bytes); }
  return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, c => String.fromCodePoint(c === '\x7f' ? 0x2421 : 0x2400 + c.charCodeAt(0)));
}

export function createNetcat({ports, files, identity, firstSourcePort = 49152, network}) {
  const listeners = new Map(), sessions = new Set(), textServices = new Set();
  let serial = 0, ephemeral = firstSourcePort, closed = false;
  const keyOf = (protocol, port) => protocol + ':' + port;
  function nextPort() {
    const port = ephemeral;
    ephemeral = ephemeral === 65535 ? firstSourcePort : ephemeral + 1;
    return port;
  }
  function addressOf(input, numeric = false) {
    const host = String(input).toLowerCase().replace(/\.$/, '');
    if (numeric && (host === 'localhost' || host === identity.host.toLowerCase())) return null;
    return localAddress(input, identity);
  }
  function findListener(host, port, protocol, peer) {
    const ip = addressOf(host), listener = listeners.get(keyOf(protocol, port));
    if (!ip || !listener || listener.link || !sessions.has(listener) ||
        (listener.address !== ANY && listener.address !== ip) ||
        !addressOf(peer.ip)) throw refused();
    return {listener, ip};
  }
  // Project-owned text programs answer entirely inside this desktop.
  function registerTextService({owner, processName, port, open, available, onClose}) {
    if (closed) throw Error('This desktop has closed.');
    if (textServices.size >= 64) throw Error('Too many virtual text programs.');
    if ([...textServices].some(s => s.port === port) || listeners.has(keyOf('TCP', port))) {
      throw Object.assign(Error('Address already in use.'), {code: 'PORT_IN_USE'});
    }
    ports?.claim(owner, {port, protocol: 'TCP', name: processName, address: ANY});
    const service = {port, open, available, links: new Set(), close};
    textServices.add(service);
    function disconnect() {
      for (const link of [...service.links]) link.end(Error('Application closed.'));
    }
    function close() {
      if (!textServices.delete(service)) return;
      ports?.release(owner);
      disconnect();
      onClose();
    }
    return {close, disconnect};
  }
  function programListener(service) {
    const program = service.open();
    return {
      options: {},
      takeInput: () => ({bytes: encoder.encode(program.welcome), eof: !program.input}),
      receive(bytes) {
        const lines = displayBytes(bytes).split(/\r\n|\n|\r/);
        if (lines.at(-1) === '') lines.pop();
        for (const line of lines.slice(0, 256)) {
          if (!this.link || !program.input) break;
          const output = program.input(line.slice(0, 512));
          if (output === null) this.link.end();
          else this.link.send(0, encoder.encode(output));
        }
      }
    };
  }
  function finish(session, status = 0) {
    if (!sessions.delete(session)) return;
    if (session.options.l) {
      listeners.delete(keyOf(session.options.protocol, session.options.port));
      ports?.release(session.owner);
    }
    session.io.done(status);
  }

  // Link ends are [listener, caller]. Callers include a second nc terminal
  // and a one-shot virtual file transfer. Each endpoint owns its output destination.
  function attach(listener, caller, ip, peer, sourcePort) {
    const terminals = [listener, caller.terminal];
    const flow = 'ephemeral:nc-' + ++serial;
    let ended = false, timer;
    function armTimeout() {
      const seconds = caller.terminal?.options.w;
      if (!seconds) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        caller.terminal.io.write('nc: connection timed out\n');
        end(Error('Connection timed out.'));
      }, seconds * 1000);
    }
    function end(error, cancelled) {
      if (ended) return;
      ended = true; clearTimeout(timer);
      if (!listener.options.u) network?.close(flow, Boolean(error));
      for (const terminal of terminals) if (terminal) terminal.link = null;
      let completionError = error;
      try { caller.closed?.(error); } catch (e) { completionError = e; }
      for (const terminal of terminals) {
        if (!terminal) continue;
        if (terminal === listener && listener.options.k && !closed && terminal !== cancelled) {
          terminal.writeEnded = false;
        } else finish(terminal, completionError ? 1 : 0);
      }
      if (!error && completionError) throw completionError;
    }
    function send(side, bytes) {
      if (ended) return;
      bytesOf(bytes);
      try {
        armTimeout();
        if (!listener.options.u) network?.send(flow, side, bytes, {binary: bytes.some(byte => byte === 0 || byte > 127)});
        if (side === 0) caller.receive(bytes);
        else listener.receive(bytes);
      } catch (error) {
        end(error);
        throw error;
      }
    }
    function eof(side) {
      if (ended) return;
      const terminal = terminals[side];
      if (terminal) terminal.writeEnded = true;
      const other = terminals[1 - side];
      if (!terminal?.options.N || !other || other.writeEnded || other.options.output || other.options.d) end();
    }
    const link = {send, end, eof};
    for (const terminal of terminals) if (terminal) terminal.link = link;
    try {
      if (!listener.options.u) network?.open(flow, 'TCP', sourcePort, peer.ip, {clientPort: listener.options.port, clientHost: ip, serverFirst: true});
      if (listener.options.v) {
        const remote = listener.options.n ? '[' + peer.ip + ']' : peer.name + ' [' + peer.ip + ']';
        listener.io.write('connect to [' + ip + '] from ' + remote + ' ' + sourcePort + '\n');
      }
      armTimeout();
    } catch (error) { end(error); throw error; }
    return link;
  }

  function terminalFor(options, io) {
    const terminal = {options, io, owner: 'nc:' + ++serial, link: null, writeEnded: false};
    let outgoing = options.input ? bytesOf(files.read(options.input, io.cwd)).slice() : new Uint8Array();
    let pendingEOF = Boolean(options.input), output = new Uint8Array();
    if (options.output) files.write(options.output, io.cwd, output);
    terminal.receive = bytes => {
      if (options.output) {
        const updated = joined(output, bytes);
        files.write(options.output, io.cwd, updated);
        output = updated;
      } else if (bytes.length) io.write(displayBytes(bytes));
    };
    terminal.takeInput = () => {
      const input = {bytes: outgoing, eof: pendingEOF};
      outgoing = new Uint8Array(); pendingEOF = false;
      return input;
    };
    terminal.queue = bytes => { if (!pendingEOF) outgoing = joined(outgoing, bytes); };
    terminal.queueEOF = () => { pendingEOF = true; };
    terminal.cancel = () => {
      if (terminal.link) terminal.link.end(Error('Transfer cancelled.'), terminal);
      else finish(terminal, 1);
    };
    sessions.add(terminal);
    return terminal;
  }

  function start(rawArgs, io) {
    let terminal;
    try {
      const options = parse(rawArgs);
      if (options.h) { io.write(help + '\n'); io.done(0); return null; }
      if (closed) throw Error('This desktop has closed.');
      if (sessions.size >= 64) throw Error('Too many open netcat sessions.');
      const localIP = addressOf(options.host, options.n);
      const service = localIP && !options.l && !options.u
        ? [...textServices].find(row => row.port === options.port) : undefined;
      if (service && !service.available()) throw refused();
      const ip = options.l && options.host === ANY ? ANY : localIP;
      if (!ip) throw Error(options.l ? 'Cannot bind that address.' : 'Unknown simulated host.');
      const source = options.s ? addressOf(options.s, options.n) : (ip === '127.0.0.1' ? ip : identity.ip);
      if (!source) throw Error('Cannot bind that source address.');
      const key = keyOf(options.protocol, options.port);
      if (options.z) {
        const record = service ? {address: ip} : ports?.lookup(options.port, options.protocol) || listeners.get(key);
        if (!record || (record.address && record.address !== ANY && record.address !== ip)) throw refused();
        if (options.v) io.write('Connection to ' + ip + ' ' + options.port + ' succeeded!\n');
        io.done(0); return null;
      }
      if (options.l && listeners.has(key)) throw Error('Address already in use.');
      const peer = {ip: source, name: identity.host};
      const found = options.l || service ? null : findListener(ip, options.port, options.protocol, peer);
      terminal = terminalFor(options, io);
      if (options.l) {
        ports?.claim(terminal.owner, {protocol: options.protocol, port: options.port, address: ip, name: 'nc.exe'});
        terminal.address = ip;
        listeners.set(key, terminal);
        if (options.v) io.write('listening on [' + (ip === ANY ? 'any' : ip) + '] ' + options.port + ' ...\n');
      } else {
        const listener = service ? programListener(service) : found.listener;
        let link;
        link = attach(listener, {terminal, receive: terminal.receive, closed: () => service?.links.delete(link)}, ip, peer, options.p || nextPort());
        service?.links.add(link);
        if (options.v) io.write('Connection to ' + ip + ' ' + options.port + ' succeeded!\n');
        const reply = listener.takeInput(), request = terminal.takeInput();
        if (reply.bytes.length) link.send(0, reply.bytes);
        if (request.bytes.length) link.send(1, request.bytes);
        if (reply.eof) link.eof(0);
        if (request.eof) link.eof(1);
      }
      if (!sessions.has(terminal)) return null;
      const side = options.l ? 0 : 1;
      return {
        input(line) {
          if (!sessions.has(terminal) || terminal.writeEnded || options.d) return;
          try {
            const bytes = encoder.encode(line + '\r\n');
            if (terminal.link) terminal.link.send(side, bytes);
            else terminal.queue(bytes);
          }
          catch (error) { io.write('nc: ' + error.message + '\n'); }
        },
        eof() {
          try { if (terminal.link) terminal.link.eof(side); else terminal.queueEOF(); }
          catch (error) { io.write('nc: ' + error.message + '\n'); }
        },
        cancel: terminal.cancel
      };
    } catch (error) {
      io.write('nc: ' + error.message + '\n');
      if (terminal) {
        if (terminal.link) terminal.link.end(error, terminal);
        else if (sessions.has(terminal)) finish(terminal, 1);
      } else io.done(1);
      return null;
    }
  }

  function sendFile(address, port, peer, bytes) {
    bytesOf(bytes);
    const {listener, ip} = findListener(address, port, 'TCP', peer);
    const link = attach(listener, {receive() {}}, ip, peer, nextPort());
    listener.takeInput();
    link.send(1, bytes);
    link.end();
  }
  function receiveFile(address, port, peer, write, onComplete, signal) {
    if (signal?.aborted) throw Error('Transfer cancelled.');
    const {listener, ip} = findListener(address, port, 'TCP', peer);
    let received = new Uint8Array(), waiting = false;
    const link = attach(listener, {
      receive(bytes) { received = joined(received, bytes); },
      closed(error) {
        signal?.removeEventListener('abort', abort);
        if (!error) {
          try { write(received); } catch (e) { if (waiting) onComplete?.(e); throw e; }
        }
        if (waiting) onComplete?.(error);
      }
    }, ip, peer, nextPort());
    function abort() { link.end(Error('Transfer cancelled.')); }
    const input = listener.takeInput();
    if (input.bytes.length) link.send(0, input.bytes);
    if (input.eof) {
      link.end();
      return true;
    }
    waiting = true;
    signal?.addEventListener('abort', abort, {once: true});
    return false;
  }
  function reset() {
    for (const service of [...textServices]) service.close();
    for (const terminal of [...sessions]) terminal.cancel();
    ephemeral = firstSourcePort;
  }
  function dispose() { closed = true; reset(); }
  function processes() {
    return [...sessions].map(terminal => ({id: terminal.owner, name: 'nc.exe', memory: 896, stop: terminal.cancel}));
  }
  return {help, start, sendFile, receiveFile, registerTextService, reset, dispose, processes};
}
