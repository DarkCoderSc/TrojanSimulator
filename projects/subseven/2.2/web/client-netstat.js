import {netstatRows,formatNetstat} from '/shared/network-status.js';
import {surface} from './controls.js';

export function attachNetstat(client,w){
 const memo=w.get('Memo1');w.node.classList.add('client-netstat');surface(memo,'results');memo.classList.add('xp-scrollable');memo.readOnly=true;memo.wrap='off';memo.setAttribute('aria-label','NetStat information');
 w.refreshNetstat=()=>{
  if(!client.connection)return client.connect();
  if(client.authorize?.('NetStat')===false)return;
  if(client.plugins?.require?.('NetStat',()=>w.refreshNetstat(),{owner:w})===false)return;
  if(client.wireCommand('NetStat')===false)return;
  const text=formatNetstat(netstatRows({servers:client.servers.model.records,ftp:client.ftp.configs,telnet:client.desktopServices?.telnet?.configs,socks:client.desktopServices?.socks?.config,sin:client.wm.windows.has('sin')?client.sin?.state?.sin:null,flows:client.ftp.network.flows,ports:(client.desktopServices?.ports||client.servers.model.ports)?.snapshot()}));
  memo.value=text;memo.scrollTop=0;memo.scrollLeft=0;
  client.wireReply('NSF\r\n'+text);client.log('NetStat info retrieved.');client.wm.changed();return text;
 };
 // Snapshot, as in the original file-transfer response: no background timer
 // rewrites the memo or disturbs the reader's selection.
 w.sessionCapture=()=>({text:memo.value});w.sessionRestore=s=>{memo.value=typeof s?.text==='string'?s.text.slice(0,32768):'';};
 if(client.connection&&!client.wm.stage.inert)w.refreshNetstat();return w;
}
