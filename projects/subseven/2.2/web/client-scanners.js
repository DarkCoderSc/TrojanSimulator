import {ScannerModel,scanRange,numberIP} from './scanner-model.js';
import {netstatRows} from '/shared/network-status.js';
import {surface} from './controls.js';

const LIMIT=65536,localFields={start:'ip1',end:'eip1',port:'port',delay:'RxSpinEdit1'},remoteFields={start:'scan_ip1',end:'scan_ip2',port:'scan_port',delay:'scan_delay'};
const defaults=()=>({start:'210.17.53.1',end:'210.17.55.255',port:'27374',delay:'4',memo:'',progress:0});
export class ClientScanners{
 constructor(client,{model=new ScannerModel(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}={}){this.client=client;this.model=model;this.setTimer=setTimer;this.clearTimer=clearTimer;this.runs=new Map();this.local=defaults();this.serial=0;this.intent=0;}
 attachPage(view){
  this.remote=view;const values=view.values;view.node.classList.add('client-remote-scanner');
  for(const [key,name] of Object.entries(remoteFields)){const field=values.get(name);field.setAttribute('aria-label','Remote scanner '+key);if(key==='port'){field.min='1';field.max='65535';}}
  const memo=values.get('scan_memo');memo.readOnly=true;memo.wrap='off';memo.setAttribute('aria-label','Remote scanner results');
 }
 attach(w){
  this.window=w;w.node.classList.add('client-local-scanner');
  const memo=w.get('Memo4');surface(memo,'results','page');memo.readOnly=true;memo.wrap='off';memo.classList.add('xp-scrollable');memo.setAttribute('aria-label','Local scanner results');
  for(const [key,name] of Object.entries(localFields)){const field=w.get(name);field.value=this.local[key];field.setAttribute('aria-label','Local scanner '+key);field.maxLength=key==='port'?5:key==='delay'?4:15;field.addEventListener('input',()=>{this.capture();this.client.wm.changed();});}
  const original=w.get('pb');
  if(original.ownerDocument){
   const gauge=original.ownerDocument.createElement('div'),label=original.ownerDocument.createElement('span');
   gauge.className='sub7-scanner-gauge';gauge.style.cssText=original.style.cssText;gauge.dataset.control='pb';surface(gauge,'progress','page');gauge.setAttribute('role','progressbar');gauge.setAttribute('aria-valuemin','0');gauge.setAttribute('aria-valuemax','100');gauge.append(label);original.replaceWith(gauge);w.refs.set('pb',gauge);
  }
  w.get('pb').setAttribute('aria-label','Scanner progress');this.paint('local');
  w.sessionCapture=()=>this.capture();w.sessionRestore=s=>{this.restoreLocal(s);for(const [key,name]of Object.entries(localFields))w.get(name).value=this.local[key];this.paint('local');};
  w.disposers??=[];w.disposers.push(()=>{this.capture();this.stop('local',false);if(this.window===w)this.window=null;});return w;
 }
 capture(){if(this.window)for(const [key,name]of Object.entries(localFields))this.local[key]=String(this.window.get(name).value).slice(0,64);return {...this.local};}
 fields(kind,values){const names=kind==='local'?localFields:remoteFields,read=name=>kind==='local'?this.window?.get(name):values?.get(name)||this.remote?.values.get(name);return Object.fromEntries(Object.entries(names).map(([key,name])=>[key,read(name)?.value??'']));}
 inventory(){
  const c=this.client,records=c.servers.model.records,claims=(c.desktopServices?.ports||c.servers.model.ports)?.snapshot(),names=new Map();
  const running=id=>{const record=records.get(id);return record?.running===true&&record.firewall==='allowed';};
  const ports=claims?.filter(entry=>{
   const owner=entry.owner;
   if(owner.startsWith('sub7:')){const id=owner.slice(5);if(!running(id)||records.get(id).port!==entry.port)return false;names.set(entry.port,'SubSeven');}
   else if(owner.startsWith('ftp-data:')){const session=c.ftp.sessions.get(owner.slice(9));if(!session||!running(session.server)||!c.ftp.config(session))return false;names.set(entry.port,'FTP data');}
   else if(owner.startsWith('ftp:')){const id=owner.slice(4);if(!running(id)||c.ftp.configs.get(id)?.port!==entry.port)return false;names.set(entry.port,'FTP');}
   else if(owner.startsWith('telnet:')){const id=owner.slice(7);if(!running(id)||c.desktopServices?.telnet?.configs.get(id)?.port!==entry.port)return false;names.set(entry.port,'Telnet');}
   else if(owner==='socks'){if(!c.desktopServices?.socks?.config.enabled||c.desktopServices.socks.config.port!==entry.port)return false;names.set(entry.port,'SOCKS');}
   return true;
  });
  // Without a desktop registry, keep the standalone scanner's original model
  // fixtures. Fictional remote hosts still use ScannerModel's stable inventory.
  if(!claims){
   for(const r of records.values())if(r.running)names.set(r.port,'SubSeven');
   for(const [source,name]of [[c.ftp.configs,'FTP'],[c.desktopServices?.telnet?.configs,'Telnet']])for(const r of source?.values()||[])names.set(r.port,name);
   if(c.desktopServices?.socks?.config.enabled)names.set(c.desktopServices.socks.config.port,'SOCKS');
  }
  const rows=netstatRows({servers:records,ftp:c.ftp.configs,telnet:c.desktopServices?.telnet?.configs,socks:c.desktopServices?.socks?.config,sin:c.wm.windows.has('sin')?c.sin?.state?.sin:undefined,flows:c.ftp.network.flows,ports});
  return rows.map(row=>({...row,service:names.get(row.localPort)}));
 }
 append(kind,rows){
  const text=rows.map(r=>r.text).join('\n');if(!text)return;
  if(kind==='local')this.local.memo=(this.local.memo+(this.local.memo?'\n':'')+text).slice(-LIMIT);
  else{const memo=this.remote?.values.get('scan_memo');if(memo)memo.value=(memo.value+(memo.value?'\n':'')+text).slice(-LIMIT);}
  this.paint(kind);
 }
 paint(kind){if(kind==='local'&&this.window){const memo=this.window.get('Memo4');memo.value=this.local.memo;memo.scrollTop=memo.scrollHeight;const gauge=this.window.get('pb');gauge.value=this.local.progress;gauge.setAttribute('aria-valuenow',String(this.local.progress));if(gauge.firstElementChild){gauge.style.setProperty('--scan-progress',this.local.progress+'%');gauge.firstElementChild.textContent=this.local.progress+'%';}}else if(kind==='remote'){const memo=this.remote?.values.get('scan_memo');if(memo)memo.scrollTop=memo.scrollHeight;}}
 start(kind,values){
  if(this.client.wm.stage.inert)return;if(kind==='remote'&&!this.client.connection)return this.client.connect();
  const fields=this.fields(kind,values);
  let range;
  try{
   range=scanRange(fields.start,fields.end,fields.port,fields.delay);
  }catch(error){
   if(kind==='remote'){
    const memo=values?.get('scan_memo')||this.remote?.values.get('scan_memo');
    if(memo)memo.value='invalid parameters';
    this.paint(kind);
    this.client.wm.changed();
   }else this.client.help('SubSeven',error.message);
   return;
  }
  if(kind==='remote'){
   const command='StartScan '+fields.start+' '+fields.end+' '+range.port+' '+range.delay,view=this.remote,intent=this.intent;
   if(this.client.plugins?.require(command,()=>{if(intent===this.intent&&view===this.remote&&Object.entries(fields).every(([key,value])=>this.fields(kind,values)[key]===value))this.start(kind,values);})===false)return;
   if(this.client.wireCommand(command)===false)return;
  }
  this.stop(kind,false);if(kind==='local'){this.local.memo='';this.local.progress=0;this.capture();}else this.remote.values.get('scan_memo').value='';this.paint(kind);
  const run={...range,index:0,server:this.client.connection?.id,record:this.client.connection,generation:this.client.connection?.processGeneration,timer:null,serial:++this.serial};this.runs.set(kind,run);
  if(kind==='remote')this.client.log('starting remote scanner...',false);else this.client.log('scanning '+numberIP(range.from)+' - '+numberIP(range.to),false);
  this.schedule(kind,run);this.client.wm.changed();
 }
 schedule(kind,run){run.timer=this.setTimer(()=>this.advance(kind,run),Math.min(500,Math.max(50,run.delay*30)));}
 advance(kind,run){
  if(this.runs.get(kind)!==run)return;run.timer=null;
  if(this.client.wm.stage.inert||kind==='local'&&!this.window||kind==='remote'&&(this.client.connection!==run.record||this.client.connection?.processGeneration!==run.generation||this.client.plugins?.canRun('StartScan')===false)){this.stop(kind,false);return;}
  const end=Math.min(run.count,run.index+Math.max(1,Math.ceil(run.count/40))),listeners=this.inventory();
  for(;run.index<end;run.index++){
   const ip=numberIP(run.from+run.index),rows=this.model.results(ip,run.port,{overview:run.count===1,listeners}),ports=new Map(rows.map(row=>[row.port,true]));
   if(!ports.has(run.port))ports.set(run.port,this.model.isOpen(ip,run.port,listeners));
   for(const [port,open]of ports)this.client.ftp.network.probe('scanner-'+kind+'-'+run.serial,port,ip,{open});
   this.append(kind,rows);
  }
  if(kind==='local'){this.local.progress=run.index===run.count?0:Math.round(run.index/run.count*100);this.paint(kind);}
  else{const memo=this.remote?.values.get('scan_memo');this.client.wireReply('>Scan: '+(memo?.value||''));}
  this.client.wm.changed();
  if(run.index<run.count)this.schedule(kind,run);
  else{this.runs.delete(kind);if(kind==='remote')this.client.log('remote scanner results received',false);else this.client.log('scanning finished.',false);}
 }
 stop(kind,announce=true){
  if(kind==='remote')this.intent++;
  const run=this.runs.get(kind);if(run){this.clearTimer(run.timer);this.runs.delete(kind);}
  if(kind==='local'){this.local.progress=0;this.paint(kind);}
  if(announce){if(kind==='remote'&&this.client.connection){if(this.client.wireCommand('StopScan')===false)return;this.client.log('scanning aborted.');}else if(run)this.client.log('scanning aborted.',false);}
  this.client.wm.changed();
 }
 action(command,values){if(command==='StartScanner'){this.start('remote',values);return true;}if(command==='StopScan'){this.stop('remote');return true;}return false;}
 localAction(name){if(name==='huntb')this.start('local');if(name==='abortb')this.stop('local');}
 connectionChanged(){const run=this.runs.get('remote');if(run&&this.client.connection?.id!==run.server)this.stop('remote',false);}
 suspend(){this.intent++;for(const kind of [...this.runs.keys()])this.stop(kind,false);}
 dispose(){this.suspend();this.window=null;}
 restoreLocal(saved){this.local=defaults();for(const key of ['start','end','port','delay'])if(typeof saved?.[key]==='string')this.local[key]=saved[key].slice(0,64);if(typeof saved?.memo==='string')this.local.memo=saved.memo.slice(-LIMIT);}
 snapshot(){return {model:this.model.snapshot(),local:this.capture()};}
 restore(saved){this.suspend();this.model.restore(saved?.model);this.restoreLocal(saved?.local);}
}
