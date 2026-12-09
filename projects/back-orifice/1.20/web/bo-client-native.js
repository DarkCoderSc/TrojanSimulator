// BOCLIENT validates these operands before asking for a target host. Other
// commands let BOSERVE report incomplete input. The labels select XP model actions.
const actions = new Map([
  ['dir', 'Directory list'],
  ['del', 'File delete', 1, 'Must supply filename'],
  ['copy', 'File copy', 1, 'Must supply filename'],
  ['ren', 'File rename', 1, 'Must supply filename'],
  ['find', 'File find'],
  ['freeze', 'File freeze', 2, 'Must supply source and destination filenames'],
  ['melt', 'File melt', 2, 'Must supply source and destination filenames'],
  ['view', 'File view', 1, 'Must supply filename'],
  ['tcpsend', 'TCP file send'],
  ['tcprecv', 'TCP file receive'],
  ['md', 'Directory create', 1, 'Must supply directory name'],
  ['rd', 'Directory remove', 1, 'Must supply directory name'],
  ['ping', 'Ping host'],
  ['info', 'System info'],
  ['passes', 'System passwords'],
  ['dialog', 'System dialogbox'],
  ['keylog', 'Keylog begin', 1, 'Must supply log filename'],
  ['reboot', 'System reboot'],
  ['httpon', 'HTTP Enable', 'port', 'Must supply port'],
  ['httpoff', 'HTTP Disable'],
  ['lockup', 'System lockup'],
  ['netview', 'Net view'],
  ['netconnect', 'Net use', 1, 'Must supply resource name'],
  ['netdisconnect', 'Net delete', 1, 'Must supply resource name'],
  ['netlist', 'Net connections'],
  ['resolve', 'Resolve host', 1, 'Must supply hostname'],
  ['sharelist', 'Exports list'],
  ['shareadd', 'Export add', 2, 'Must supply share name and path'],
  ['sharedel', 'Export delete', 1, 'Must supply share name'],
  ['pluginexec', 'Plugin execute'],
  ['pluginkill', 'Plugin kill'],
  ['pluginlist', 'Plugins list'],
  ['proclist', 'Process list'],
  ['prockill', 'Process kill'],
  ['procspawn', 'Process spawn'],
  ['regmakekey', 'Reg create key', 1, 'Must supply key name'],
  ['regdelkey', 'Reg delete key', 1, 'Must supply key name'],
  ['regdelval', 'Reg delete value', 1, 'Must supply value name'],
  ['reglistkeys', 'Reg list keys', 1, 'Must supply key name'],
  ['reglistvals', 'Reg list values', 1, 'Must supply key name'],
  ['regsetval', 'Reg set value', 2, 'Must supply value name and data'],
  ['listcaps', 'MM List capture devices'],
  ['capframe', 'MM Capture frame', 1, 'Must supply bitmap filename'],
  ['capavi', 'MM Capture avi', 'seconds', 'Must supply avi filename and number of seconds'],
  ['capscreen', 'MM Capture screen', 1, 'Must supply bitmap filename'],
  ['sound', 'MM Play sound', 1, 'Must supply wav filename'],
  ['redirlist', 'Redirs list'],
  ['rediradd', 'Redir add', 2, 'Must supply input port and destination IP'],
  ['redirdel', 'Redir del', 1, 'Must supply redir id'],
  ['applist', 'Apps list'],
  ['appadd', 'App add', 2, 'Must supply exe name and input port'],
  ['appdel', 'App del', 1, 'Must supply app id']
].map(([word, label, required, diagnostic]) => [word, {label, required, diagnostic}]));

function fileArgument(directory, field) {
  if (field.startsWith('\\')) return directory.slice(0, 2) + field;
  if (field.slice(1, 3) === ':\\') return field;
  return directory + field;
}

export function clientAction(word, first, second, directory, decimal) {
  const action = actions.get(word);
  if (!action) return null;
  const {required, diagnostic} = action;
  if ((required && !first) || (required === 2 && !second) ||
      (required === 'port' && !decimal(first)) || (required === 'seconds' && !decimal(second))) return {diagnostic};

  let {label} = action;
  let args = [first, second];
  switch (word) {
    case 'dir': {
      // The listing command appends a star even to a user-supplied mask.
      const path = first.startsWith('\\') ? directory.slice(0, 3) + first : fileArgument(directory, first);
      args = [path + '*'];
      break;
    }
    case 'copy':
    case 'ren': {
      const source = fileArgument(directory, first);
      const leaf = source.slice(source.lastIndexOf('\\') + 1);
      args = [source, second ? fileArgument(directory, second) : directory + leaf];
      break;
    }
    case 'del':
    case 'view':
    case 'md':
    case 'rd':
      args = [fileArgument(directory, first)];
      break;
    case 'freeze':
    case 'melt':
      args = [fileArgument(directory, first), fileArgument(directory, second)];
      break;
    case 'keylog':
      if (first.toLowerCase() === 'stop') { label = 'Keylog end'; args = []; }
      break;
    case 'pluginexec':
      // The offline exhibit has a two-word display name.
      if ((first + ' ' + second).toLowerCase() === 'arcade lights') args = ['Arcade lights'];
      break;
    case 'procspawn':
      args = [first + ' ' + second, ''];
      break;
  }
  return {label, args};
}
