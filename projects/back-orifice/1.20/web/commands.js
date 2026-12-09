// The guided console prompts describe the model. The original GUI had two
// always-editable controls, even when both captions were "Unused".
const guiFields = {
  'Directory create': [],
  'Directory remove': [],
  'Export add': ['Share name', 'Local directory,pass,remark'],
  'File copy': ['Source filename', 'Target filename'],
  'MM Capture screen': ['Bitmap filename'],
  'MM Play sound': ['Wave filename'],
  'Plugin execute': ['Dllname:Plugin', 'Plugin arguments'],
  'Plugin kill': ['Plugin ID'],
};

// Keep the path and remark, including any commas in the remark. The middle
// field is the simulated share password and may be the last field supplied.
export function redactShareArgument(value, mask = '') {
  return value.replace(/^([^,]*,)[^,]+/, (_, directory) => directory + mask);
}

export const commands = Object.freeze([
  ['App add', 'EXE location  paramaters', 'Listen port'],
  ['App del', 'App ID'],
  ['Apps list'],
  ['Directory create', 'Directory'],
  ['Directory list', 'Directory location'],
  ['Directory remove', 'Directory'],
  ['Export add', 'Share name', 'Directory'],
  ['Export delete', 'Share name'],
  ['Exports list'],
  ['File copy', 'Source file', 'Destination file'],
  ['File delete', 'Filename'],
  ['File find', 'File mask', 'Search path root'],
  ['File freeze', 'Input file', 'Output file'],
  ['File melt', 'Input file', 'Output file'],
  ['File view', 'Filename'],
  ['HTTP Disable'],
  ['HTTP Enable', 'Port', 'Root'],
  ['Keylog begin', 'Log filename'],
  ['Keylog end'],
  ['MM Capture avi', 'AVI Filename', 'secs,dev,w,h,bits'],
  ['MM Capture frame', 'BMP Filename', 'dev,w,h,bits'],
  ['MM Capture screen'],
  ['MM List capture devices'],
  ['MM Play sound', 'Sound file'],
  ['Net connections'],
  ['Net delete', 'Resource to delete'],
  ['Net use', 'Network resource', 'Password'],
  ['Net view'],
  ['Ping host'],
  ['Plugin execute', 'Exhibit name'],
  ['Plugin kill', 'Exhibit name'],
  ['Plugins list'],
  ['Process kill', 'Process ID'],
  ['Process list'],
  ['Process spawn', 'Exe location and parms', 'Spawn app viewable'],
  ['Redir add', 'In port', 'Out ip[:port]'],
  ['Redir del', 'Redir ID'],
  ['Redirs list'],
  ['Reg create key', 'Key name'],
  ['Reg delete key', 'Key name'],
  ['Reg delete value', 'Value name'],
  ['Reg list keys', 'Key name'],
  ['Reg list values', 'Key name'],
  ['Reg set value', 'Value name', 'Type,Value'],
  ['Resolve host', 'Host name'],
  ['System dialogbox', 'Text', 'Title'],
  ['System info'],
  ['System lockup'],
  ['System passwords'],
  ['System reboot'],
  ['TCP file receive', 'Filename', 'Target IP:port'],
  ['TCP file send', 'Filename', 'Target IP:port'],
].map(([label, ...fields]) => Object.freeze({
  label, fields: Object.freeze(fields), guiFields: Object.freeze(guiFields[label] || fields)
})));
