import {DOCUMENTS_PATH} from '/shared/filesystem/model.js';

export const WEB_DEMO=Object.freeze({url:'http://sub7crew.org/sub7notes.png',
 destination:DOCUMENTS_PATH+'\\My Pictures\\sub7notes.png',
 asset:'/projects/subseven/2.2/assets/demo/sub7notes.png',host:'198.51.100.7'});
const localRuns=new Set(['http://subseven.slak.org','http://sub7crew.org','notepad.exe','telnet.exe']);

// The only downloaded payload is a bundled user-supplied picture. The displayed
// web address is demonstration text and is never passed to fetch or navigation.
export class ClientWeb {
 constructor(client,{readImage=async()=>{const response=await fetch(WEB_DEMO.asset);if(!response.ok)throw Error('The demonstration image is unavailable.');return new Uint8Array(await response.arrayBuffer());},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
  this.client=client;this.readImage=readImage;this.schedule=schedule;this.cancelTimer=cancel;this.generation=0;this.active=null;this.timer=null;
 }
 attach(view){
  if(view.name!=='WebDownload')return;
  for(const [key,value,label]of [['wd_url',WEB_DEMO.url,'Download URL'],['wd_file',WEB_DEMO.destination,'Destination file']]){
   const field=view.values.get(key);field.value=value;field.readOnly=true;field.setAttribute('aria-label',label);field.dataset.hint=value;
  }
 }
 run(action){
  const match=/^\$run\(([^)]+)\)$/i.exec(String(action));if(!match||!localRuns.has(match[1].toLowerCase()))return false;
  const c=this.client,target=match[1].toLowerCase();
  if(target==='notepad.exe')c.desktopServices.launchNotepad();
  else if(target==='telnet.exe')c.desktopServices.launchTelnetClient();
  else{c.ftp.network.probe?.('sub7-website',80,WEB_DEMO.host,{open:false,protocol:'HTTP'});c.desktopServices.browser.open('http://sub7crew.org');}
  return true;
 }
 status(){
  const c=this.client;if(!c.connection)return c.connect();
  if(c.wireCommand('GetDownloadStatus')===false)return;c.log('Sub7 website online.');
 }
 async download(){
  const c=this.client;if(!c.connection)return c.connect();if(this.active)return;
  const generation=++this.generation,serverId=c.connection.id,key='sub7-web-download';
  if(c.wireCommand('DownloadFileFromWeb '+WEB_DEMO.url+' '+WEB_DEMO.destination)===false)return;this.active={generation,serverId,key};
  c.transfers?.setExternalTransfer?.(key,{name:'sub7notes.png',size:0,received:0,bytesPerSecond:0});
  c.log('downloading file from web...',false);
  const current=()=>this.active?.generation===generation&&c.connection?.id===serverId&&c.servers.model.records.get(serverId)?.running;
  try{
   const bytes=await this.readImage();if(!current()){if(this.active?.generation===generation)this.stop();return;}
   if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>16*1024*1024||!bytes.slice(0,8).every((b,i)=>b===[137,80,78,71,13,10,26,10][i]))throw Error('The demonstration image is invalid.');
   const fs=c.fileSystem;fs.destination(WEB_DEMO.destination);
   const network=c.ftp.network;network.open(key,'HTTP',80,WEB_DEMO.host);
   network.send(key,0,'GET /sub7notes.png HTTP/1.1\r\nHost: sub7crew.org\r\nUser-Agent: SubSeven/2.2\r\nAccept: image/png\r\nConnection: close\r\n\r\n');
   network.send(key,1,'HTTP/1.1 200 OK\r\nServer: sub7crew.org\r\nContent-Type: image/png\r\nContent-Length: '+bytes.length+'\r\nConnection: close\r\n\r\n');
   let offset=0;const chunk=Math.max(8192,Math.ceil(bytes.length/20)),startedAt=Date.now();
   c.transfers?.setExternalTransfer?.(key,{name:'sub7notes.png',size:bytes.length,received:0,bytesPerSecond:0});
   const step=()=>{
    this.timer=null;if(!current()){if(this.active?.generation===generation)this.stop(false);return;}
    try{
     const end=Math.min(bytes.length,offset+chunk);network.send(key,1,bytes.subarray(offset,end),{binary:true});offset=end;
     c.transfers?.setExternalTransfer?.(key,{name:'sub7notes.png',size:bytes.length,received:offset,bytesPerSecond:offset*1000/Math.max(1,Date.now()-startedAt)});
     c.log('downloading file from web: '+Math.round(offset/bytes.length*100)+'%',false);
     if(offset<bytes.length){this.timer=this.schedule(step,140);return;}
     const path=fs.destination(WEB_DEMO.destination);
     if(fs.stat(path)?.kind==='directory')throw Error('The destination is a folder.');
     fs.commit({type:'put',path,entry:{kind:'file',source:'session',sessionId:'session-file-'+fs.changes.length,image:WEB_DEMO.asset,size:bytes.length}});
     network.close(key);this.active=null;c.transfers?.setExternalTransfer?.(key,null);c.log('file downloaded: '+WEB_DEMO.destination);c.wm.changed();
    }catch(error){this.fail(error);}
   };
   this.timer=this.schedule(step,140);
  }catch(error){if(current())this.fail(error);else if(this.active?.generation===generation)this.stop();}
 }
 fail(error){this.stop(false);this.client.log('web download failed: '+error.message);this.client.help('SubSeven',error.message);}
 stop(report=false){
  this.cancelTimer(this.timer);this.timer=null;const active=this.active;this.active=null;this.generation++;
  if(active){this.client.ftp.network.close(active.key,true);this.client.transfers?.setExternalTransfer?.(active.key,null);if(report)this.client.log('web download cancelled.',false);}
 }
 dispose(){this.stop();}
}
