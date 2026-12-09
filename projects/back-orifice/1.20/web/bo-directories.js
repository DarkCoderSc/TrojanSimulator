// BO displays FindFirstFile-style records for a single directory or filespec.
const errorText = {
  2: 'The system cannot find the file specified',
  3: 'The system cannot find the path specified',
  5: 'Access is denied',
  145: 'The directory is not empty',
  183: 'Cannot create a file when that file already exists'
};
const failure = (code, context) => ['Error ' + code + ':' + errorText[code] + ' ' + context];
const dosChars = /^[A-Z0-9!#$%&'()@^_{}~\x60-]+$/;
function shortNames(entries) {
  const used = new Set(), aliases = new Map();
  for (const {name} of entries) {
    const upper = name.toUpperCase(), [base, extension = '', extra] = upper.split('.');
    if (extra === undefined && base.length <= 8 && extension.length <= 3 && dosChars.test(base) &&
        (!extension || dosChars.test(extension))) { aliases.set(name, upper); used.add(upper); }
  }
  for (const {name} of entries) {
    if (aliases.has(name)) continue;
    const dot = name.lastIndexOf('.');
    const clean = value => value.toUpperCase().replace(/[. ]/g, '').replace(/[^A-Z0-9!#$%&'()@^_{}~\x60-]/g, '_');
    const base = clean(dot < 1 ? name : name.slice(0, dot)) || '_';
    const extension = dot < 1 ? '' : clean(name.slice(dot + 1)).slice(0, 3);
    let alias, number = 0;
    do {
      const suffix = '~' + (++number);
      alias = base.slice(0, 8 - suffix.length) + suffix + (extension ? '.' + extension : '');
    } while (used.has(alias));
    aliases.set(name, alias); used.add(alias);
  }
  return aliases;
}

function directoryRow(entry, short, baseline, searchPrefix = '') {
  const date = new Date(entry.modified || baseline);
  const two = value => String(value).padStart(2, '0');
  const stamp = two(date.getMonth() + 1) + '-' + two(date.getDate()) + '-' + two(date.getFullYear() % 100) +
    ' ' + two(date.getHours()) + ':' + two(date.getMinutes());
  const attributes = (entry.kind === 'directory' ? 'D' : '-') + (entry.kind === 'file' ? 'A' : '-') +
    (entry.hidden ? 'H' : '-') + (entry.compressed ? 'C' : '-') + (entry.readOnly ? 'R' : '-') +
    (entry.system ? 'S' : '-') + (entry.temporary ? 'T' : '-');
  const alternate = short === entry.name ? '' : short;
  const gap = searchPrefix ? '     ' : '  ';
  return alternate.padStart(12) + gap + String(entry.size || 0).padStart(8) + ' ' + attributes + ' ' + stamp + ' ' + searchPrefix + entry.name;
}

export function createBoDirectories({resolve, parentPath, stat, entries, create, remove, wildcard, baseline, currentDirectory = 'C:\\'}) {
  function list(input, resolvePath = resolve) {
    if (!input) return ['Missing data'];
    const spec = input, path = spec.replaceAll('/', '\\');
    const slash = path.lastIndexOf('\\'), mask = path.slice(slash + 1);
    const search = !mask || /[*?]/.test(mask);
    const folder = search ? (slash < 0 ? currentDirectory : path.slice(0, slash + 1)) : path;
    let actual;
    // Keep an unattached UNC resource's own access error.
    try { actual = resolvePath(folder); }
    catch (error) {
      if (path.startsWith('\\\\')) return ['Error accessing ' + spec];
      return failure(3, 'opening file ' + spec);
    }
    let children, match;
    try {
      const item = stat(actual);
      if (search) {
        if (item?.kind !== 'directory') return failure(3, 'opening file ' + spec);
        children = entries(actual);
        match = wildcard(mask || '*');
      } else {
        const parent = parentPath(actual);
        if (parent && stat(parent)?.kind !== 'directory') return failure(3, 'opening file ' + spec);
        children = parent ? entries(parent) : item ? [item] : [];
        match = wildcard(item?.name || mask);
      }
    } catch { return failure(3, 'opening file ' + spec); }
    const aliases = shortNames(children), rows = [];
    for (const item of children) {
      const alias = aliases.get(item.name);
      if (match.test(item.name) || match.test(alias)) rows.push(directoryRow(item, alias, baseline));
    }
    if (!rows.length && !(search && (!mask || mask === '*' || mask === '*.*'))) return failure(2, 'opening file ' + spec);
    return ["Contents of directory '" + spec + "':", ...rows, 'Total files: ' + rows.length];
  }
  function find(mask, root) {
    if (!mask || !root) return ['Missing data'];
    const rows = ["Searching for file '" + mask + "' from root '" + root + "':"];
    const match = wildcard(mask), pending = [root], visited = new Set();
    while (pending.length && rows.length < 251) {
      const folder = pending.pop(), prefix = folder.replace(/[\\/]+$/, '') + '\\';
      let children;
      try {
        const path = resolve(folder), key = path.toLowerCase();
        if (visited.has(key)) continue;
        visited.add(key);
        if (stat(path)?.kind !== 'directory') throw Error();
        children = entries(path);
      } catch {
        for (const spec of [mask, '*']) rows.push(...failure(3, "opening file search '" + prefix + spec + "'"));
        continue;
      }
      const aliases = shortNames(children), subfolders = [];
      for (const child of children) {
        const name = prefix + child.name, alias = aliases.get(child.name);
        if (child.kind === 'directory') subfolders.push(name);
        if (rows.length < 251 && (match.test(child.name) || match.test(alias))) {
          rows.push(directoryRow(child, alias, baseline, prefix));
        }
      }
      pending.push(...subfolders.reverse());
    }
    return [...rows, 'End of search'];
  }
  function change(input, creating) {
    if (!input) return [creating ? 'Missing data' : 'Must specify directory name'];
    const context = 'creating directory ' + input;
    try {
      const path = resolve(input), folder = stat(path);
      if (creating) {
        if (folder) return failure(183, context);
        if (stat(parentPath(path))?.kind !== 'directory') return failure(3, context);
        create(path);
      } else {
        if (!folder || folder.kind !== 'directory') return failure(3, context);
        if (!parentPath(path)) return failure(5, context);
        if (entries(path).length) return failure(145, context);
        remove(path);
      }
      return ["Directory '" + input + "' " + (creating ? 'created' : 'removed') + ' successfully'];
    } catch { return failure(5, context); }
  }
  return {list, actions: {'Directory list': input => list(input), 'File find': find,
    'Directory create': input => change(input, true), 'Directory remove': input => change(input, false)}};
}
