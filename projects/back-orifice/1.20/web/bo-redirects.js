import {displayAddress} from './bo-reports.js';

const integer = value => Number.parseInt(value, 10) | 0;
const validSlot = (value, limit) => Number.isInteger(value) && value >= 0 && value < limit;
const validDisplayPort = value => Number.isInteger(value) && (value | 0) === value;

// These numbered display rows record the requested destination without routing traffic.
export function createRedirectList(localAddress) {
  const limit = 32, rows = new Map();
  function add(local, destination) {
    const endpoint = /^(\[[^\]]+\]|[^:\s]+):([^:]*)$/.exec(destination);
    const address = endpoint ? endpoint[1] : destination;
    const alias = localAddress(address);
    if (!local || (!destination.includes('.') && !alias)) return ['Must suply local port and destination IP'];
    if (rows.size === limit) return ['Max redirs = ' + limit];
    const octets = address.split('.');
    if (!alias && octets.length < 4) return ["'" + destination + "' does not contain a valid IP address"];
    const target = alias || octets.slice(0, 4).map(part => integer(part) & 255).join('.');
    const port = integer(local), targetPort = endpoint ? integer(endpoint[2]) : port;
    const comma = local.indexOf(',');
    let id = 0;
    while (rows.has(id)) id++;
    // The local-port field's nonempty comma suffix selects the UDP display label.
    rows.set(id, {port, target, targetPort, udp: comma >= 0 && comma + 1 < local.length});
    return ['Redir ' + id + ' is directing port ' + port + ' to ' + target + ':' + targetPort];
  }
  function remove(input) {
    if (!input) return ['Must suply redir ID'];
    const id = integer(input);
    if (!validSlot(id, limit)) return [id + ' is not a valid redir'];
    return [rows.delete(id) ? 'Redir ' + id + ' disabled' : 'Redir ' + id + ' is not active'];
  }
  function list() {
    const lines = [...rows].sort(([a],[b]) => a - b).map(([id, row]) =>
      id + ':port ' + row.port + (row.udp ? ':UDP->' : ':TCP->') + row.target + ':' + row.targetPort);
    return ['Redirected ports: ', ...lines, rows.size + ' redirs displayed'];
  }
  function restore(saved) {
    rows.clear();
    if (!Array.isArray(saved)) return;
    for (const row of saved.slice(0, limit)) {
      const target = displayAddress(row?.target, localAddress);
      if (target && validSlot(row.id, limit) && validDisplayPort(row.port) && validDisplayPort(row.targetPort)) {
        rows.set(row.id, {port: row.port, target, targetPort: row.targetPort, udp: row.udp === true});
      }
    }
  }
  return {add, remove, list, restore, snapshot: () => [...rows].map(([id, row]) => ({id, ...row}))};
}
