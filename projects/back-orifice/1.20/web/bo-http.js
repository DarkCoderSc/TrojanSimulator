// BO's HTTP routes read one fictional disk and render through the offline IE.
const encoder = new TextEncoder();
const plainName = value => value && value.length <= 255 && !/[\\/:*?"<>|\x00-\x1f\x7f]/.test(value) && value !== '.' && value !== '..';
const textName = /\.(?:txt|log|ini|inf|cfg|bak|bat|cmd|csv|htm|html|xml|md)$/i;
const heading = '    ' + 'Name'.padEnd(27) + 'Last modified'.padEnd(32) + 'Size';
function linkText(row) {
  if (row.driveType) return row.label;
  return row.directory ? row.label.slice(0, -1).padEnd(30) + '\\' : row.label.padEnd(30);
}
function columns(row) {
  if (row.driveType) return '  ' + row.driveType;
  return row.directory ? ' Dir' : ' ' + row.modified.padEnd(30) + '  ' + row.size;
}
const driveTypes = new Map([['fixed','Fixed'], ['optical','CD-ROM'], ['network','Remote']]);

function renderPage(page, open) {
  const box = document.createElement('section');
  box.className = 'bo-http-page';
  const append = (tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    box.append(element);
    return element;
  };
  if (page.kind === 'text') {
    append('pre', page.text);
    return box;
  }
  append('h1', page.title);
  if (!page.rows) {
    append('p', page.message);
    return box;
  }
  if (page.footer) {
    append('pre', heading);
    append('hr', '');
  }
  const list = append('pre', '');
  for (const row of page.rows) {
    const line = document.createElement('span');
    line.className = 'bo-http-row';
    const link = document.createElement('a');
    link.href = '#';
    link.textContent = linkText(row);
    link.setAttribute('aria-label', row.label);
    link.addEventListener('click', event => { event.preventDefault(); open(page.origin + row.href); });
    line.append(link, columns(row));
    list.append(line);
  }
  if (page.truncated) list.append('Listing truncated.');
  if (page.footer) {
    append('pre', page.footer);
    append('hr', '');
  }
  return box;
}

export function createBoHTTP({peer, disk, http, browser, ports, available, occupied, escapeHTML}) {
  const owner = 'bo-http:xp';
  const baseline = '2004-08-04T12:00:00Z';
  let active;
  function errorPage(status, target) {
    const title = status === 403 ? 'Access denied' : 'File Not Found';
    const message = status === 403 ? 'Unable to access file ' + target + '.' : 'The requested URL ' + target + ' was not found on this server.';
    return {status, page: {kind: 'error', title, message}, body: '<title>' + title + '</title><h1>' + title + '</h1><p>' + escapeHTML(message) + '</p>'};
  }
  function index(origin, title, rows, footer) {
    const page = {kind: 'directory', title, origin, rows: [], footer};
    const caption = escapeHTML(title);
    const lines = ['<html><head><title>' + caption + '</title></head><body><h1>' + caption + '</h1><p><pre>' + (footer ? heading + '<hr>' : '')];
    let remaining = 255 * 1024 - encoder.encode(lines[0]).length;
    for (const row of rows) {
      const line = '<a href="' + escapeHTML(row.href) + '">' + escapeHTML(linkText(row)) + '</a>' + columns(row) + '<p>\n';
      remaining -= encoder.encode(line).length;
      if (remaining < 0) { page.truncated = true; lines.push('Listing truncated.'); break; }
      page.rows.push(row);
      lines.push(line);
    }
    lines.push('</pre>' + (footer ? '<p>' + footer + '<p><hr>' : '') + '</body></html>');
    return {status: 200, page, body: lines.join('')};
  }
  function serve({target, headers = {}}) {
    if (!active || (available && !available())) return {status: 503, body: 'Service unavailable'};
    const origin = 'http://' + (headers.host || active.authority);
    const path = String(target || '/').split('?')[0];
    if (!path.startsWith('/') || path.length > 4096) return errorPage(404, path);
    let parts;
    try { parts = path.slice(1).replace(/\/$/, '').split('/').map(decodeURIComponent); }
    catch { return errorPage(404, path); }
    if (path === '/') parts = [];
    let root = active.root;
    const urlParts = [];
    if (root) {
      try {
        root = disk.resolveRoot(root);
        const directory = disk.stat(root);
        if (directory?.kind !== 'directory') return errorPage(404, path);
        if (directory.locked) return errorPage(403, path);
      } catch { return errorPage(404, path); }
    } else {
      const drives = disk.drives();
      if (!parts.length) return index(origin, 'Index of \\\\' + peer().name, drives.map(drive => ({
        label: drive.path, href: '/' + drive.path.slice(0, 2) + '/', driveType: driveTypes.get(drive.kind) || 'Unknown drive type!'
      })));
      const drive = parts.shift();
      root = drives.find(value => value.path.slice(0, 2).toLowerCase() === drive.toLowerCase())?.path;
      if (!root) return errorPage(404, path);
      urlParts.push(root.slice(0, 2));
    }
    if (parts.some(part => !plainName(part))) return errorPage(404, path);
    const relative = parts.join('\\');
    const diskPath = relative ? root.replace(/\\$/, '') + '\\' + relative : root;
    let entry;
    try { entry = disk.stat(diskPath); } catch { return errorPage(404, path); }
    if (!entry || (entry.kind !== 'directory' && path.endsWith('/'))) return errorPage(404, path);
    if (entry.locked) return errorPage(403, path);
    urlParts.push(...parts);
    if (entry.kind === 'directory') {
      const prefix = '/' + (urlParts.length ? urlParts.map(encodeURIComponent).join('/') + '/' : '');
      const rows = [];
      let files = 0, directories = 0, bytes = 0;
      if (urlParts.length) {
        const parent = urlParts.slice(0, -1).map(encodeURIComponent).join('/');
        rows.push({label: '..\\', href: parent ? '/' + parent + '/' : '/', directory: true});
      }
      for (const item of disk.entries(diskPath)) {
        if (!plainName(item.name)) continue;
        const href = prefix + encodeURIComponent(item.name);
        if (item.kind === 'directory') {
          directories++;
          rows.push({label: item.name + '\\', href: href + '/', directory: true});
        } else {
          const time = Date.parse(item.modified);
          const size = Number.isSafeInteger(item.size) && item.size >= 0 ? item.size : 0;
          const modified = new Date(Number.isFinite(time) ? time : baseline).toUTCString();
          files++;
          bytes += size;
          rows.push({label: item.name, href, modified, size});
        }
      }
      return index(origin, 'Index of \\' + urlParts.join('\\'), rows, bytes + ' bytes in ' + files + ' files and ' + directories + ' dirs');
    }
    if ((entry.encoding === 'windows-1252' || textName.test(entry.name)) && !entry.executable && Number(entry.size || 0) <= 65536) {
      try {
        const bytes = disk.read(diskPath);
        if (!bytes.includes(0)) {
          const text = new TextDecoder(entry.encoding === 'windows-1252' ? 'windows-1252' : 'utf-8').decode(bytes);
          return {status: 200, headers: {'Content-Type':'text/plain; charset=utf-8'}, page: {kind:'text', title: entry.name, text}, body: text};
        }
      } catch { return errorPage(403, path); }
    }
    const message = String(entry.size || 0) + ' bytes';
    return {status: 200, page: {kind:'file', title:entry.name, message}, body:'<h1>' + escapeHTML(entry.name) + '</h1><p>' + message + '</p>'};
  }
  function clear() {
    if (!active) return;
    const service = active;
    active = null;
    service.unbrowser?.();
    service.unroute?.();
    ports?.release(owner);
  }
  function enable(portText, root = '') {
    if (active) return ['HTTP server already active on port ' + active.requestedPort];
    const requestedPort = Number.parseInt(portText, 10);
    if (!requestedPort || requestedPort < -2147483648 || requestedPort > 2147483647) return ['Must suply port'];
    const port = requestedPort & 65535, {name, ip} = peer();
    const acknowledgment = ['HTTP server listening on port ' + requestedPort];
    // The acknowledgment precedes the outcome of binding. A failed
    // registration leaves any existing virtual service and its owner intact.
    if (!port || occupied?.(port) || http?.resolve(ip, port) || ports?.lookup(port)) return acknowledgment;
    if (root) {
      try { root = disk.resolveRoot(root); } catch { /* An unavailable drive is checked again when browsed. */ }
    }
    const authority = ip + (port === 80 ? '' : ':' + port);
    const title = name + ' HTTP';
    active = {port, requestedPort, root, authority};
    try {
      ports?.claim(owner, {port, protocol: 'TCP', name:'BOSERVE.EXE', address:ip});
      active.unroute = http?.registerSite({id:owner, host:ip, address:ip, port, title, handle:serve});
      if (http && browser) active.unbrowser = browser.registerSite({id:owner, title, http:true,
        matches(address) {
          try { const url = new URL(address); return url.protocol === 'http:' && http.resolve(url.hostname, Number(url.port || 80))?.id === owner; }
          catch { return false; }
        },
        rendersError: response => response?.page?.kind === 'error',
        pageTitle: page => page?.title,
        render: page => renderPage(page, address => browser.open(address, {editable:true}))
      });
    } catch (error) { clear(); throw error; }
    return acknowledgment;
  }
  function disable() {
    if (!active) return ['Server not active'];
    clear();
    return ['Server disabled'];
  }
  function restore(saved) {
    clear();
    if (Number.isInteger(saved?.port) && typeof saved.root === 'string' && saved.root.length <= 512) {
      try { enable(saved.port, saved.root); } catch { clear(); }
    }
  }
  return {actions: {'HTTP Enable':enable, 'HTTP Disable':disable}, clear, restore,
    hasPort: port => active?.port === port, snapshot: () => active ? {port: active.requestedPort, root: active.root} : null};
}
