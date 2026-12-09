import {DESKTOP_PATH, resolveCommandPath} from '/shared/filesystem/model.js';
import {subnetHosts} from './bo-ping.js';
import {boClientAddress, boClientReply} from './bo-client-commands.js';

export function createBoClientPing({runtime, fileSystem, print, waitForEnter}) {
  return function runPingCommand(word, args, {port, password}) {
    if (!['sweep', 'sweeplist', 'pinglist'].includes(word)) return false;
    const single = word === 'sweep';
    const sweep = word !== 'pinglist';
    const argument = args[0];
    if (!argument) {
      print(single ? 'Must supply subnet' : 'Must supply list filename');
      return true;
    }

    let records = [argument];
    if (!single) {
      let contents;
      try { contents = fileSystem.readText(resolveCommandPath(argument, DESKTOP_PATH)); }
      catch { /* Missing or disconnected virtual drive. */ }
      if (typeof contents !== 'string') {
        print("Error 2:No such file or directory opening file '" + argument + "'");
        return true;
      }
      // BOCLIENT reads up to 1023 characters per record in Windows text mode.
      // A bad-address diagnostic includes the newline read from the list.
      records = contents.replace(/\r\n/g, '\n').match(/[^\n]{0,1022}\n|[^\n]{1,1023}/g) || [];
    }

    const rows = [];
    for (const record of records) {
      const octets = boClientAddress(record, sweep ? 3 : 4);
      if (!octets) {
        const diagnostic = "Bad IP: '" + record + "'" + (single ? ".  (Type 'help' for assistance')" : '');
        rows.push(...diagnostic.split('\n'));
        if (single) { print(...rows); return true; }
      } else {
        const prefix = octets.slice(0, 3).join('.');
        const address = octets.join('.');
        rows.push(sweep ? 'Sweeping subnet ' + prefix + (single ? '...' : '') : 'Pinging ' + address);
        for (const host of sweep ? subnetHosts(runtime, prefix + '.', {port, password}) : [address]) {
          const request = {host, port, password, label:'Ping host'};
          const sender = runtime.replyHost(request);
          if (sender) rows.push(...boClientReply(sender, port, runtime.execute(request), true));
        }
      }
      // Only the last screenfuls can survive BOCLIENT's bounded scrollback.
      if (rows.length > 512) rows.splice(0, rows.length - 256);
    }
    const end = single ? 'Sweep ended.  Waiting for response...' :
      (sweep ? 'Sweep' : 'Pinging') + ' ended.  Waiting for responses...';
    print(...rows.slice(-256), end);
    waitForEnter?.();
    return true;
  };
}
