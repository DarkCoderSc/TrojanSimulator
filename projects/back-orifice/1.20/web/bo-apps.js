// The BO server owns numbered application entries. The registered text
// programs consume only modeled terminal input and virtual directory data.
const limit = 32;
const validCommand = value => typeof value === 'string' && value.length > 0 &&
  value.length <= 512 && !/[\x00-\x1f\x7f]/.test(value);
const validRequestedPort = value => Number.isInteger(value) && value !== 0 &&
  value >= -2147483648 && value <= 2147483647;

export function createBoApps({netcat, telnet, ports, available, occupied, openProgram}) {
  const rows = new Map();
  let generation = 0;
  const hasPort = port => [...rows.values()].some(row => row.port === port);
  function bind(id, command, requestedPort, savedGeneration) {
    const port = requestedPort & 65535;
    if (!port || hasPort(port) || occupied?.(port)) return;
    const owner = 'bo-app:xp:' + id;
    const row = {command, port, requestedPort, generation: savedGeneration ?? ++generation};
    generation = Math.max(generation, row.generation);
    try {
      if (netcat) row.service = netcat.registerTextService({owner, processName: 'BOSERVE.EXE', port, available,
        open: () => openProgram(command), onClose: () => {
          row.unregister?.();
          if (rows.get(id) === row) rows.delete(id);
        }});
      else if (ports) {
        ports.claim(owner, {port, protocol: 'TCP', name: 'BOSERVE.EXE', address: '0.0.0.0'});
        row.service = {close: () => ports.release(owner)};
      }
    } catch (error) { if (error.code === 'PORT_IN_USE') return; throw error; }
    rows.set(id, row);
    row.unregister = telnet?.registerEndpoint(owner, () => available() && rows.get(id) === row ? {
      kind: 'text-program', protocol: 'TCP', owner, generation: row.generation,
      openProgram: saved => openProgram(command, saved)
    } : null);
  }
  function add(command, portText) {
    const port = Number.parseInt(portText, 10);
    if (!validCommand(command) || !validRequestedPort(port)) return ['Must suply app name and port'];
    let id = 0;
    while (rows.has(id)) id++;
    if (id === limit) return ['Max apps = ' + limit];
    // The historical acknowledgement precedes the outcome of binding. A
    // duplicate port reports the provisional slot, then leaves it reusable.
    bind(id, command, port);
    return ["App " + id + ":'" + command + "' spawned on port " + port];
  }
  function release(id) {
    const row = rows.get(id);
    rows.delete(id);
    row.service?.close();
    row.unregister?.();
  }
  function remove(text) {
    if (!text) return ['Must suply app number'];
    const id = Number.parseInt(text, 10) || 0;
    if (!rows.has(id)) return ['App ' + text + ' not active'];
    release(id);
    return ['App ' + id + ' deactivated.'];
  }
  const snapshot = () => [...rows].sort(([a],[b]) => a - b).map(([id, {command, requestedPort, generation}]) =>
    ({id, command, port: requestedPort, generation}));
  function list() {
    return ['Active apps: ', ...snapshot().map(({id, command, port}) => id + ":'" + command + "' on port " + port),
      rows.size + ' apps listed'];
  }
  function clear() { for (const id of [...rows.keys()]) release(id); }
  function disconnect() {
    for (const row of rows.values()) row.service?.disconnect?.();
    telnet?.prune();
    telnet?.changed();
  }
  function restore(saved) {
    clear();
    if (!Array.isArray(saved)) return;
    for (const row of saved.slice(0, limit)) {
      if (row && Number.isInteger(row.id) && row.id >= 0 && row.id < limit && !rows.has(row.id) &&
          validCommand(row.command) && validRequestedPort(row.port)) {
        const savedGeneration = Number.isSafeInteger(row.generation) && row.generation > 0 && row.generation < 1e12 ? row.generation : undefined;
        bind(row.id, row.command, row.port, savedGeneration);
      }
    }
  }
  return {actions: {'App add': add, 'App del': remove, 'Apps list': list}, snapshot, restore, clear, disconnect, hasPort};
}

export function openBoTextProgram(command, {isShell, createShell, version}, saved) {
  const exe = /^(?:"([^"]+)"|(\S+))/.exec(command.trim());
  if (!isShell(exe?.[1] || exe?.[2] || '')) {
    return {welcome: 'Error 2:The system cannot find the file specified spawning app ' + command + '\r\n'};
  }
  const options = command.trim().slice(exe[0].length).trim();
  const initial = options && /^\/([ck])(?:\s+(.*))?$/i.exec(options);
  if (options && !initial) return {welcome: 'Invalid command-line option: ' + options + '\r\n'};
  const shell = createShell();
  function run(line) {
    shell.output = '';
    try {
      if (shell.pages.length) shell.nextPage();
      else if (shell.command(line) === 'exit') return null;
    } catch (error) { shell.write(error.message); }
    const output = shell.output.replace(/\r?\n/g, '\r\n');
    // Leave room for the echoed input and prompt in a 64 KiB virtual transfer.
    const bytes = new TextEncoder().encode(output);
    if (bytes.length <= 58000) return output;
    return new TextDecoder().decode(bytes.subarray(0, 58000)) + '\r\n[Output truncated]\r\n';
  }
  function input(line) {
    line = shell.displayLine(line);
    const output = run(line);
    return output === null ? null : line + '\r\n' + output + shell.prompt;
  }
  function snapshot() {
    return {directory: shell.cwd, color: shell.color, errorLevel: shell.errorLevel,
      ...(shell.pages.length && {pages: shell.pages.slice()})};
  }
  const session = {input, prompt: () => shell.prompt, snapshot};
  if (saved !== undefined) {
    if (initial && initial[1].toLowerCase() !== 'k') return null;
    if (typeof saved?.directory !== 'string' || saved.directory.length > 512 ||
        !/^(?:[a-z]:\\|\\\\)/i.test(saved.directory) || /[\x00-\x1f\x7f]/.test(saved.directory)) return null;
    try {
      if (shell.resolve(saved.directory) !== saved.directory) return null;
      shell.directory(saved.directory);
    } catch { return null; }
    shell.restore({cwd: saved.directory, color: saved.color, errorLevel: saved.errorLevel, pages: saved.pages});
    return session;
  }
  let welcome = version + '\r\n\r\n';
  if (initial) {
    const output = run((initial[2] || '').replace(/^"(.*)"$/, '$1'));
    if (initial[1].toLowerCase() === 'c' || output === null) return {welcome: output || ''};
    welcome += output;
  }
  return {...session, welcome: welcome + shell.prompt};
}
