// Shares and mappings on the current simulated desktop.
const errors = {
  67: 'The network name cannot be found',
  1208: 'An extended error has occurred',
  2250: 'This network connection does not exist'
};
const failure = (code, context) => `Error ${code}:${errors[code]} ${context}`;
const unc = (host, name) => '\\\\' + host + '\\' + name;
const container = host => `(null) '\\\\${host}' -  - SERVER:CONTAINER`;
const domain = name => `(null) '${name}' - (null) - DOMAIN:CONTAINER`;
const resource = (share, local = '(null)') =>
  `${local} '${share.path}' -  - SHARE:${share.kind === 'printer' ? 'PRINT' : 'DISK'}`;

export function createBoShares({fileSystem, publishedShares, localName, localAddress}) {
  const attached = new Set();

  function resourceKey(path) {
    return path.replace(/^\\\\([^\\]+)/, (prefix, host) => localAddress(host) ? '\\\\' + localName() : prefix).toLowerCase();
  }

  function catalog() {
    return publishedShares().filter(share => {
      if (!share.folder) return true;
      // Publication can outlive a removed folder, ejected disc or drive mapping.
      try { return fileSystem.stat(share.folder)?.kind === 'directory'; } catch { return false; }
    });
  }

  function view() {
    const rows = ['Network resources:', "(null) '(null)' - Microsoft Network - UNKNOWN!  (Network root?):CONTAINER", domain('MSHOME')];
    const shares = catalog();
    for (const host of new Set(shares.map(share => share.host))) {
      rows.push(container(host), ...shares.filter(share => share.host === host).map(share => resource(share)));
    }
    return [...rows, 'End of resource list'];
  }

  function connections() {
    const rows = ['Current connections:'];
    for (const share of catalog()) {
      if (attached.has(share.id)) rows.push(resource(share));
    }
    const mapped = fileSystem.mappings().map(m => resource({path: m.path, kind: 'disk'}, m.drive));
    return [...rows, ...mapped, 'Persistent connections:', ...mapped, 'Incomming connections:', 'End of connections'];
  }

  function use(path, password) {
    if (!path) return ['Missing data'];
    // Older XP sessions used the two edits for drive letter and share path.
    if (/^[a-z]:$/i.test(path) && password.startsWith('\\\\')) {
      const key = resourceKey(password), share = catalog().find(share => resourceKey(share.path) === key);
      if (share?.kind === 'disk') {
        try {
          const mapping = fileSystem.mapDrive(path, share.path);
          return [mapping.drive + '  ' + mapping.path];
        } catch { /* A failed legacy mapping uses the client's ordinary attach diagnostic below. */ }
      }
    }
    const shares = catalog();
    const key = resourceKey(path);
    const share = shares.find(s => resourceKey(s.path) === key);
    if (share) {
      attached.add(share.id);
      return [`Connected to device '${path}' with password '${password ? '••••' : ''}'`];
    }
    // A known server alone and malformed nested separators produce the
    // extended provider error. Unknown names produce ERROR_BAD_NET_NAME.
    const extended = shares.some(share => key === resourceKey('\\\\' + share.host)) ||
      path.slice(2).includes('\\\\');
    return [failure(extended ? 1208 : 67, 'attaching to device ' + path + ' with password ' + (password ? '••••' : ''))];
  }

  function disconnect(path) {
    if (!path) return ['Missing data'];
    const key = resourceKey(path), share = catalog().find(s => resourceKey(s.path) === key);
    let removed = share ? attached.delete(share.id) : false;
    for (const mapping of fileSystem.mappings()) {
      if ([mapping.path, mapping.drive].some(value => resourceKey(value) === key)) {
        fileSystem.unmapDrive(mapping.drive);
        removed = true;
      }
    }
    if (removed) return [`Disconnected from device '${path}'`];
    const extended = path.slice(2).includes('\\\\') || (!path.includes('\\') && !/^[a-z]:$/i.test(path));
    return [failure(extended ? 1208 : 2250, 'detaching from device ' + path)];
  }

  const actions = {'Net view': view, 'Net connections': connections, 'Net use': use, 'Net delete': disconnect};
  function restore(saved) {
    attached.clear();
    const entries = Array.isArray(saved?.xp) ? saved.xp.slice(0, 64) : [];
    for (const share of catalog()) {
      if (entries.includes(share.id)) attached.add(share.id);
    }
  }
  function forgetExport(id) { attached.delete(id); }
  function browse(path) {
    const denied = () => Error('Error accessing ' + path);
    const parts = path.slice(2).split('\\');
    if (parts.at(-1) === '') parts.pop();
    if (!path.startsWith('\\\\') || path.length > 512 || parts.length < 2) throw denied();
    const [host, name, ...children] = parts;
    if ([name, ...children].some(part => !part || part.length > 255 || /[\/<>:"|?*\x00-\x1f\x7f]/.test(part) || /[. ]$/.test(part))) throw denied();
    const root = resourceKey(unc(host, name));
    const share = catalog().find(s => resourceKey(s.path) === root);
    if (!share || share.kind !== 'disk') throw denied();
    // Explorer's built-in shares are readable directly. User exports need a connection.
    if (share.folder && !attached.has(share.id)) throw Object.assign(denied(), {code:'ACCESS_DENIED'});
    const folder = share.folder || share.path;
    return children.length ? folder.replace(/\\$/, '') + '\\' + children.join('\\') : folder;
  }
  return {actions, browse, forgetExport, restore, snapshot: () => ({xp: [...attached]})};
}
