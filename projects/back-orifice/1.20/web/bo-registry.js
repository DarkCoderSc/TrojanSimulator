// Display state for the registry commands on one fictional BO target.
const ROOTS = ['HKEY_CLASSES_ROOT', 'HKEY_CURRENT_USER', 'HKEY_LOCAL_MACHINE', 'HKEY_USERS'];
// Older desktops also seeded these two hives. Keep their saved data when
// opening the checkpoint, while honoring the original commands' four roots.
const CHECKPOINT_ROOTS = [...ROOTS, 'HKEY_CURRENT_CONFIG', 'HKEY_DYN_DATA'];
const MAX_KEYS = 128, MAX_VALUES = 128, MAX_FIELD = 512;
const fold = text => text.toLowerCase();
const parent = path => path.slice(0, path.lastIndexOf('\\'));
const leaf = path => path.slice(path.lastIndexOf('\\') + 1);
const validField = text => typeof text === 'string' && text.length <= MAX_FIELD && !/[\x00-\x1f\x7f]/.test(text);
const validName = name => validField(name) && name.length <= 255 && !name.includes('\\');
const makeKey = path => ({path, values: new Map()});

function seed() {
  const keys = new Map();
  function add(path) { keys.set(fold(path), makeKey(path)); }
  for (const root of ROOTS) add(root);
  const software = 'HKEY_CURRENT_USER\\Software';
  add(software);
  for (const name of ['Microsoft', 'Classes']) add(software + '\\' + name);
  add('HKEY_LOCAL_MACHINE\\Software');
  return keys;
}

function readValue(type, data) {
  if (type === 'S') return data;
  if (type === 'D') return (Number.parseInt(data, 10) || 0) >>> 0;
  // The original reads consecutive pairs, including any spaces in a pair.
  return (data.match(/.{2}/g) || []).map(pair =>
    ((Number.parseInt(pair, 16) || 0) & 255).toString(16).padStart(2, '0')
  ).join('');
}

function valueLine([name, type, data]) {
  if (type === 'S') return `S:${name}(${Array.from(data).length + 1}):'${data}'`;
  if (type === 'D') return `D:${name}(4):0x${data.toString(16).toUpperCase().padStart(8, '0')}`;
  const preview = data.slice(0, 80 * 2).toUpperCase().replace(/../g, '$& ');
  return `B:${name}(${data.length / 2}):${preview}`;
}

function validSavedValue(row) {
  if (!Array.isArray(row) || row.length !== 3 || !validName(row[0])) return false;
  const [, type, data] = row;
  if (type === 'S') return validField(data);
  if (type === 'D') return Number.isInteger(data) && data >= 0 && data <= 0xffffffff;
  return type === 'B' && validField(data) && /^(?:[a-f0-9]{2})*$/.test(data);
}

function storedKeys(saved) {
  if (saved?.version !== 1 || !Array.isArray(saved.keys) || saved.keys.length > MAX_KEYS) return null;
  const keys = new Map();
  let valueCount = 0;
  for (const row of saved.keys) {
    if (!Array.isArray(row) || row.length !== 2) return null;
    const [path, values] = row;
    if (!validField(path) || !Array.isArray(values) || (valueCount += values.length) > MAX_VALUES) return null;
    const [root, ...parts] = path.split('\\');
    if (!CHECKPOINT_ROOTS.includes(root) || parts.some(part => !part || !validName(part)) || keys.has(fold(path))) return null;
    if (parts.length && !keys.has(fold(parent(path)))) return null;
    const key = makeKey(path);
    for (const value of values) {
      if (!validSavedValue(value) || key.values.has(fold(value[0]))) return null;
      key.values.set(fold(value[0]), [...value]);
    }
    keys.set(fold(path), key);
  }
  return ROOTS.every(root => keys.has(fold(root))) ? keys : null;
}

export function createBoRegistry() {
  let keys = seed();

  // The command operates on the final component; opening an intermediate key can fail first.
  function run(label, input = '', spec = '') {
    if (!input || (label === 'Reg set value' && !spec)) return ['Missing data'];
    if (!validField(input)) return ['Invalid registry path'];
    const type = label === 'Reg set value' && validField(spec) ? spec.charAt(0).toUpperCase() : '';
    if (type && !['B', 'D', 'S'].includes(type)) {
      return ["Unknown data type '" + spec.charAt(0) + "'.  Valid types are BDS"];
    }
    const [rootName, ...parts] = input.split('\\');
    const root = ROOTS.find(name => fold(name) === fold(rootName));
    if (!root) return ['Unknown registry root: ' + rootName];
    const valueCommand = label === 'Reg set value' || label === 'Reg delete value';
    if (!valueCommand && parts.at(-1) === '') parts.pop();
    const name = valueCommand || label === 'Reg delete key' ? parts.pop() : undefined;
    if (parts.some(part => !part || !validName(part)) || (name !== undefined && !validName(name))) {
      return ['Invalid registry path'];
    }
    let key = keys.get(fold(root)), created = 0;
    for (const [index, part] of parts.entries()) {
      const path = key.path + '\\' + part;
      let next = keys.get(fold(path));
      if (!next) {
        if (label !== 'Reg create key') return ['Unable to open subkey: ' + part];
        // On a creation failure BOSERVE's final count replaces its intermediate diagnostic.
        if (keys.size + parts.length - index > MAX_KEYS) return ['Created ' + created + ' keys'];
        next = makeKey(path);
        keys.set(fold(path), next);
        created++;
      }
      key = next;
    }

    switch (label) {
      case 'Reg create key':
        return ['Created ' + created + ' keys'];
      case 'Reg delete key': {
        if (!name) return ['Unable to delete subkey: ' + (name || '')];
        const id = fold(key.path + '\\' + name);
        if (!keys.has(id)) return ['Unable to delete subkey: ' + name];
        const prefix = id + '\\';
        if ([...keys.keys()].some(path => path.startsWith(prefix))) return ['Unable to delete subkey: ' + name];
        keys.delete(id);
        return ["Subkey '" + name + "' deleted"];
      }
      case 'Reg list keys': {
        const children = [...keys.values()].filter(child => child.path.includes('\\') && fold(parent(child.path)) === fold(key.path));
        return ['Contents of key:', ...children.map(child => ':' + leaf(child.path)), 'End of registry entries'];
      }
      case 'Reg list values':
        return ['Contents of key values:', ...[...key.values.values()].map(valueLine), 'End of key values'];
      case 'Reg delete value':
        if (name === undefined || !key.values.delete(fold(name))) return ['Unable to delete value: ' + (name || '')];
        return ["Value '" + name + "' deleted"];
      case 'Reg set value': {
        const failure = "Unable to set value of '" + (name || '') + "'";
        if (name === undefined || !validField(spec)) return [failure];
        const old = key.values.get(fold(name));
        const count = [...keys.values()].reduce((total, item) => total + item.values.size, 0);
        if (!old && count >= MAX_VALUES) return [failure];
        key.values.set(fold(name), [old?.[0] ?? name, type, readValue(type, spec.slice(2))]);
        return ["Value '" + name + "' set"];
      }
    }
  }

  const labels = ['Reg create key', 'Reg delete key', 'Reg delete value', 'Reg list keys', 'Reg list values', 'Reg set value'];
  const actions = Object.fromEntries(labels.map(label => [label, (input, spec) => run(label, input, spec)]));
  function snapshot() {
    return {version: 1, keys: [...keys.values()].map(({path, values}) => [path,
      [...values.values()].map(value => [...value])])};
  }
  function restore(saved) { keys = storedKeys(saved) || seed(); }
  return {actions, snapshot, restore};
}
