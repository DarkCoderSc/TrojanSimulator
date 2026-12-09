// The historical client displays dotted IPv4 literals even when no server exists there.
export function displayAddress(value, localAddress) {
  if (typeof value !== 'string') return null;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) {
    const octets = value.split('.').map(Number);
    return octets.every(n => n <= 255) ? octets.join('.') : null;
  }
  return localAddress(value);
}

export function resolveHost(input, localAddress) {
  if (!input) return ['Must supply host name'];
  const host = input.trim();
  const address = displayAddress(host.replace(/\.$/, ''), localAddress);
  return address ? [address + ' '] : ['Error 11001:The parameter is incorrect resolving host'];
}

export const pong = name => ['  !PONG!1.20!' + name + '!'];
export const processBody = rows => ['  pid  -    Executable',
  ...rows.map(([pid, path]) => String(pid).padStart(8) + ' ' + path), '  End of processes'];
export const missingProcess = pid => ['Error 87:The parameter is incorrect opening process ' + pid];
export const missingProgram = value => ['Error 2:The system cannot find the file specified spawning program ' + value];
export const spawned = (command, pid) => ["'" + command + "' spawned successfully as process " + pid];

function xpInfo(stats, drives) {
  const physical = stats?.physical ?? 2097152;
  const available = stats?.available ?? 1703936;
  const limit = stats?.limit ?? 4194304;
  const commit = stats?.commit ?? 262144;
  const usedPercent = Math.round(100 * (physical - available) / physical);
  const megabytes = kib => Math.floor(kib / 1024);
  const lines = [
    'Processor: I586',
    'Windows NT v5.1 build 2600 - Service Pack 3',
    `Memory: ${megabytes(physical)}M in use: ${usedPercent}%  Page file: ${megabytes(limit)}M free: ${megabytes(limit - commit)}M`,
    'C:\\ - Fixed Sec/Clust: 8 Byts/Sec: 512,  Bytes free: 32212254720/42949672960',
    'D:\\ - CD-ROM'
  ];
  for (const drive of drives) {
    if (drive.kind === 'network') lines.push(drive.path + ' - Remote');
  }
  return lines;
}

export function systemInfo({name, user}, stats, drives = []) {
  return [
    `System info for machine '${name}'`,
    `Current user: '${user}'`,
    ...xpInfo(stats, drives),
    'End of system info'
  ];
}

// Historical display fixture, independent of stored or entered credentials.
export function systemPasswords() {
  return [
    'Password cached by system:',
    'index:00(04) len:18(05/52)',
    "Resource: 'MAPI'  Password: 'MAPI'",
    'End of cached passwords.',
    "Unable to read value 'ScreenSave_Data'"
  ];
}
