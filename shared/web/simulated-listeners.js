// In-memory socket ownership for the fictional desktop. Never opens a socket.
export class SimulatedListeners {
 constructor(){this.claims=new Map();this.owners=new Map();this.listeners=new Set();this.revision=0;}
 subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 changed(){this.revision++;for(const listener of [...this.listeners])listener();}
 lookup(port,protocol='TCP'){return this.claims.get(protocol+':'+Number(port))||null;}
 assertAvailable(owner,port,protocol='TCP'){
  const conflict=this.lookup(port,protocol);
  if(conflict&&conflict.owner!==owner){
   const error=Error('Cannot listen on port '+port+' because it is already in use.\n\nClose the program that is listening on this port and try again.');
   Object.assign(error,{code:'PORT_IN_USE',port:Number(port),owner:conflict.owner});throw error;
  }
 }
 claim(owner,{port,protocol='TCP',name='',address='0.0.0.0'}={}){
  port=Number(port);
  if(typeof owner!=='string'||!owner||!Number.isInteger(port)||port<1||port>65535||!['TCP','UDP'].includes(protocol))throw Error('Invalid simulated listener.');
  this.assertAvailable(owner,port,protocol);
  // Check the new endpoint before releasing the old one: failed changes leave
  // the existing listener and every connected client intact.
  const previousKey=this.owners.get(owner),previous=this.claims.get(previousKey);
  if(previous&&previous.port===port&&previous.protocol===protocol&&previous.name===name&&previous.address===address)return previous;
  if(previousKey)this.claims.delete(previousKey);
  const key=protocol+':'+port,entry={owner,port,protocol,name,address,revision:this.revision+1};
  this.claims.set(key,entry);this.owners.set(owner,key);this.changed();return entry;
 }
 release(owner){const key=this.owners.get(owner);if(!key)return false;this.claims.delete(key);this.owners.delete(owner);this.changed();return true;}
 releasePrefix(prefix){let removed=false;for(const [owner,key] of this.owners)if(owner.startsWith(prefix)){this.claims.delete(key);this.owners.delete(owner);removed=true;}if(removed)this.changed();return removed;}
 snapshot(){return [...this.claims.values()].map(entry=>({...entry}));}
}
