// Local discovery only: notifications describe the same simulated endpoints
// used by the client. No sockets, external hosts or generated file bytes.
import {notificationPayload,serverNotifications} from './notification-data.js';
const validPort=value=>/^\d{1,5}$/.test(String(value))&&Number(value)>0&&Number(value)<=65535;
const listenerOwner='sin:subseven';
export class SinNotifications {
 constructor(state,servers,onChange=()=>{},{isOpen=()=>true}={}){this.state=state;this.servers=servers;this.onChange=onChange;this.isOpen=isOpen;this.listeners=new Set();this.disposed=false;this.unsubscribe=servers.subscribe(()=>this.sync());this.unsubscribeLaunch=servers.subscribeLifecycle(({record})=>this.announce(record));this.sync();}
 get config(){return this.state.sin;}
 get listening(){return !this.disposed&&this.isOpen()&&this.config.listening&&validPort(this.config.port)&&this.servers.ports.lookup(this.config.port,'UDP')?.owner===listenerOwner;}
 subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 changed(){this.onChange();for(const listener of this.listeners)listener();}
 setListening(enabled){
  this.config.listening=!!enabled&&this.isOpen()&&validPort(this.config.port);
  if(!this.config.listening)this.servers.removeScenario();
  this.sync();if(enabled&&this.listenError)throw this.listenError;return this.listening;
 }
 sync(){
  if(this.disposed)return;
  this.listenError=null;
  if(!validPort(this.config.port))this.config.listening=false;
  if(this.config.listening&&this.isOpen()){
   try{this.servers.ports.claim(listenerOwner,{port:Number(this.config.port),protocol:'UDP',name:'S.I.N.'});}
   catch(error){this.listenError=error;this.config.listening=false;this.servers.ports.release(listenerOwner);}
  }else this.servers.ports.release(listenerOwner);
  this.config.rows=this.config.listening?(this.config.rows||[]).filter(row=>{const record=this.servers.records.get(row.serverId);return record?.firewall==='allowed'&&(record.running||record.pendingReboot);}).slice(-128):[];
  this.changed();
 }
 announce(record){
  if(record.firewall!=='allowed'||!this.listening)return;
  for(const n of serverNotifications(record))if(n.kind==='SIN'){
   const payload=notificationPayload(n,record);if(payload&&payload.port===Number(this.config.port))this.receive(record,payload);
  }
 }
 receive(record,payload){
  if(record.firewall!=='allowed'||!this.listening)return false;
  const row={serverId:record.id,ip:payload.ip,port:String(record.port),info:payload.info,status:'online',ageMinutes:0};
  this.config.rows=[...(this.config.rows||[]).filter(r=>r.serverId!==record.id),row].slice(-128);this.changed();return true;
 }
 scenario(){
  if(!this.listening)return null;
  // A notification can describe an already running server. Do not bind a
  // duplicate TCP endpoint merely to demonstrate the independent UDP listener.
  let r=[...this.servers.records.values()].find(record=>record.running&&record.firewall==='allowed'&&this.servers.ports.lookup(record.port)?.owner==='sub7:'+record.id);
  if(!r){
   let port=27374;while(port<=65535&&this.servers.ports.lookup(port))port++;
   if(port>65535){port=1024;while(port<27374&&this.servers.ports.lookup(port))port++;}
   if(this.servers.ports.lookup(port))throw Error('No simulated server port is available. Close a listening program and try again.');
   r=this.servers.spawnScenario({port});
  }
  return this.receive(r,{ip:'127.0.0.1',info:r.label||r.name})?r:null;
 }
 dispose(){this.disposed=true;this.servers.ports.release(listenerOwner);this.unsubscribe();this.unsubscribeLaunch();this.listeners.clear();}
}
