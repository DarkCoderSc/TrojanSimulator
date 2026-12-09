import {localAddress} from '../../../../shared/network-identity.js';

// The list driver visits only the desktop's modeled endpoints. Its cursor is
// independent of BOGUI's ordinary Send counter and can resume between passes.
export function packetRows(sender, port, lines) {
  return ['---------- Packet received from host ' + sender + ' port ' + Number(port) + ' ---------',
    ...lines, '------------------------- End of Data -------------------'];
}

function addressColumn(line, column) {
  const fields = line.split(' ');
  const field = fields[Math.min(column, fields.length) - 1];
  return field.slice(field.indexOf('@') + 1);
}

export function subnetHosts(runtime, prefix, target) {
  const hosts = runtime.hosts().map(peer => peer.host);
  const loopback = runtime.replyHost({...target, host: 'localhost'});
  if (loopback && !hosts.includes(loopback)) hosts.push(loopback);
  return hosts.filter(host => host.slice(0, host.lastIndexOf('.') + 1) === prefix)
    .sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop()));
}

function pingResponse(runtime, host, port, password) {
  const request = {host, port, password, label:'Ping host'};
  const sender = runtime.replyHost(request);
  if (!sender) return null;
  return {sender, rows:packetRows(sender, port, runtime.execute(request))};
}

export function targetSweepRows(runtime, host, port, password) {
  const prefix = host.slice(0, -1);
  const rows = ['*** Beginning ping sweep of ' + host];
  if (prefix === '0.0.0.') rows.push('*** Error sending packet!');
  let lastSite = '';
  for (const address of subnetHosts(runtime, prefix, {port, password})) {
    const reply = pingResponse(runtime, address, port, password);
    if (reply) {
      rows.push(...reply.rows);
      lastSite = reply.sender;
    }
  }
  if (lastSite) rows.push('*** Site found: ' + lastSite);
  rows.push('*** Sweep ended (' + host + ')');
  return rows;
}

export function createPingListRun(options) {
  if (!options || typeof options.contents !== 'string' || options.contents.length > 65536 ||
      typeof options.file !== 'string' || !options.file || options.file.length > 260 ||
      !Number.isInteger(options.column) || options.column < 1 || options.column > 99 ||
      !Number.isInteger(options.count) || options.count < 1 || options.count > 9 ||
      typeof options.sweep !== 'boolean') return null;

  const {file, contents, column, count, sweep} = options;
  const port = String(options.port || 31337).slice(0, 5);
  const title = file.split(/[\\/]/).pop();
  const lines = contents.split(/\r\n|\n|\r/);
  if (lines.at(-1) === '') lines.pop(); // A terminal newline ends the last physical record.
  let row = Number.isInteger(options.row) ? Math.min(lines.length, Math.max(0, options.row)) : 0;
  let pass = Number.isInteger(options.pass) && options.pass >= 0 && options.pass < count ? options.pass : 0;
  let lastSite = typeof options.lastSite === 'string' ? localAddress(options.lastSite) || '' : '';
  let finished = false;
  const header = sweep ? '*** Beginning ping subnet sweep of contents of ' : '*** Beginning ping sweep of contents of ';
  const footer = sweep ? '*** Completed subnet pinging contents of file ' : '*** Completed pinging contents of file ';

  return {
    beginning: header + "'" + file + "'",
    get finished() { return finished; },
    snapshot() { return {file, contents, column, count, sweep, port, row, pass, lastSite}; },
    advance(runtime, password, describeSite) {
      if (finished) return [];
      const rows = [], arrivals = [];
      if (lastSite && !runtime.replyHost({host: lastSite, port, password})) lastSite = '';
      if (sweep && row < lines.length) {
        const address = addressColumn(lines[row], column);
        const dot = address.lastIndexOf('.');
        if (dot < 0) {
          rows.push('*** Bad address format.');
          row++;
        } else {
          const prefix = address.slice(0, dot + 1), subnet = prefix + '*';
          rows.push(pass === 0 ? '*** Beginning subnet sweep of ' + subnet :
            '*** Beginning ping sweep ' + (pass + 1) + 'of' + count + ' on ' + subnet);
          if (prefix === '0.0.0.') rows.push('*** Error sending packet!');
          for (const host of subnetHosts(runtime, prefix, {port, password})) {
            const reply = pingResponse(runtime, host, port, password);
            if (!reply) continue;
            rows.push(...reply.rows);
            lastSite = reply.sender;
            if (pass + 1 === count) arrivals.push(reply);
          }
          if (lastSite) {
            rows.push('*** Site found: ' + lastSite);
            const description = describeSite?.(file, lastSite);
            if (description) rows.push(description);
            lastSite = '';
          }
          if (++pass === count) {
            rows.push('*** Sweep ended (' + subnet + ')');
            pass = 0;
            row++;
          }
        }
      } else if (!sweep) {
        // Queue a small group of arrivals behind their status lines, as the
        // original list loop and the receive window update independently.
        const end = Math.min(row + 12, lines.length);
        for (; row < end; row++) {
          const address = addressColumn(lines[row], column);
          if (!address) continue;
          rows.push("Pinging '" + address + "' " + count + ' times');
          const reply = pingResponse(runtime, address, port, password);
          if (reply) for (let i = 0; i < count; i++) arrivals.push(reply);
        }
      }
      if (!sweep && row === lines.length) rows.push(footer + title);
      for (const reply of arrivals) {
        rows.push(...reply.rows);
        if (sweep) lastSite = reply.sender;
      }
      if (row === lines.length) {
        if (sweep) rows.push(footer + title);
        finished = true;
      }
      return rows;
    }
  };
}
