// Session-local connection attempts, shared by the full and compact client.
export class ConnectionHistory{
 constructor(){this.entries=[];}
 remember(host,port){
  host=String(host).trim();port=String(port).trim();
  if(!host||!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535)return;
  port=String(Number(port));
  if(!this.entries.some(e=>e.host===host&&e.port===port))this.entries.push({host,port});
 }
 remove(index){if(Number.isInteger(index)&&index>=0&&index<this.entries.length)this.entries.splice(index,1);}
}
