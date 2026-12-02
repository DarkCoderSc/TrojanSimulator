import {isLocalHost,localAddress} from './network-identity.js';
import {SimulatedNetwork} from './simulated-network.js';
import {escapeHTML as html,httpErrorResponse,serializeHTTPResponse} from './virtual-http.js';

const encoder=new TextEncoder();
const local=isLocalHost;
const defaults=()=>({enabled:false,host:'127.0.0.1',port:1080,version:4,username:'',password:'',authentication:false});
const text=value=>typeof value==='string'?value:'';
const bytes=value=>[...encoder.encode(value)];
const basic=value=>btoa(String.fromCharCode(...encoder.encode(value)));
const gatewaySummary=(config,host)=>({endpoint:localAddress(host)+':'+config.port,version:config.version,authentication:config.authentication,authLayer:config.version===4?'HTTP Basic inside SOCKS 4':'SOCKS 5 username/password'});
function gatewayResponse(summary,user){
 const {endpoint,version,authentication,authLayer}=summary,protocol='SOCKS'+version;
 const headers={'Server':'TrojanSimulator-SOCKS/'+version+'.0','Content-Type':'text/html; charset=utf-8','X-TrojanSimulator-Endpoint':endpoint,'X-Tunnel':protocol};
 const page={title:'Welcome to the SOCKS server',subtitle:'TROJAN SIMULATOR GATEWAY / '+protocol,greeting:'Welcome aboard, '+user+'.',
  message:'Your tunnel has reached the year 2002. The modem is quiet, the packets are accounted for, and Trojan Simulator has saved you a seat.',
  footer:'Local demonstration gateway — no route to the outside world.'};
 const details=['Endpoint',endpoint,'Protocol','SOCKS '+version,'Authentication',authentication?authLayer:'Not required','Session',authentication?'Web login successful':'Guest access granted'];
 const body='<!doctype html><html><head><meta charset="utf-8"><title>Trojan Simulator SOCKS Gateway</title></head><body><section class="offline-socks-page"><header class="offline-socks-banner"><span class="offline-socks-light" aria-hidden="true"></span><strong>'+html(page.subtitle)+'</strong></header><h1>'+html(page.title)+'</h1><h2>'+html(page.greeting)+'</h2><p>'+html(page.message)+'</p><dl>'+details.map((value,index)=>{const tag=index%2?'dd':'dt';return '<'+tag+'>'+html(value)+'</'+tag+'>';}).join('')+'</dl><pre class="offline-socks-headers">'+html(['HTTP/1.1 200 OK',...Object.entries(headers).map(([name,value])=>name+': '+value)].join('\n'))+'</pre><p class="offline-socks-footer">'+html(page.footer)+'</p></section></body></html>';
 return {...summary,status:200,reason:'OK',headers,body,kind:'welcome',user,page};
}

// A single virtual proxy configured by the SubSeven client preferences. The
// HTTP welcome target and every SOCKS byte exist only in this desktop model.
export class VirtualSocks {
 constructor({network=new SimulatedNetwork(),portInUse=()=>false,ports}={}){this.network=network;this.portInUse=portInUse;this.ports=ports;this.config=defaults();this.revision=0;this.serial=0;this.listeners=new Set();}
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 changed(){this.revision++;for(const fn of this.listeners)fn();}
 configure(source={}){
  const host=text(source.host).trim().toLowerCase()||'127.0.0.1',port=Number(source.port??1080),version=Number(source.version??4),username=text(source.username),password=text(source.password);
  if(!local(host))throw Error('Use localhost, a loopback address, or the LAN IP shown by IPCONFIG.');
  if(!/^\d{1,5}$/.test(String(source.port??1080))||!Number.isInteger(port)||port<1||port>65535)throw Error('Enter a SOCKS port from 1 to 65535.');
  if(![4,5].includes(version))throw Error('Select SOCKS 4 or SOCKS 5.');
  if([username,password].some(v=>/[\x00-\x1f\x7f]/.test(v)||encoder.encode(v).length>255))throw Error('SOCKS credentials must be at most 255 bytes and contain no control characters.');
  // Older configurations inferred authentication from the user name. An
  // explicit checkbox takes precedence, and a blank user always means guest.
  const authentication=username.length>0&&(source.authentication===true||source.authentication===undefined);
  if(!this.ports&&source.enabled===true&&this.portInUse(port))throw Error('This port is already used by another simulated service.');
  if(source.enabled===true)this.ports?.claim('socks',{port,name:'SOCKS '+version,address:'127.0.0.1'});else this.ports?.release('socks');
  this.config={enabled:source.enabled===true,host,port,version,username,password,authentication};this.changed();return {...this.config};
 }
 snapshot(){return {...this.config,revision:this.revision};}
 restore(saved){this.ports?.release('socks');this.config=defaults();try{this.configure(saved);if(Number.isSafeInteger(saved?.revision)&&saved.revision>=0&&saved.revision<=1e12)this.revision=saved.revision;}catch{this.changed();}}
 reset(){this.ports?.release('socks');this.config=defaults();this.changed();}
 endpoint(address){
  if(typeof address!=='string'||address.length>2048||!this.config.enabled)return null;
  let url;try{url=new URL(address);}catch{return null;}
  // A textual address selects our in-memory demonstration; it never becomes
  // an href, iframe source, fetch target or an actual proxy configuration.
  if(url.protocol!=='http:'||!local(url.hostname)||url.username||url.password||Number(url.port||80)!==this.config.port)return null;
  return url;
 }
 httpResponse(request={}){
  // A local HTTP welcome-page facade, not an HTTP forwarding proxy. Binary
  // SOCKS negotiation remains a separate protocol handled by visit().
  if(!this.config.enabled)return httpErrorResponse(503);
  const method=String(request.method||'GET').toUpperCase();
  if(!['GET','HEAD'].includes(method))return {...httpErrorResponse(405),headers:{'Content-Type':'text/html; charset=utf-8','Allow':'GET, HEAD'}};
  const c=this.config,host=request.host||c.host,authority=(host.includes(':')&&!host.startsWith('[')?'['+host+']':host)+':'+(request.port??c.port);
  let url;try{url=new URL(request.target||'/','http://'+authority+'/');}catch{return httpErrorResponse(400);}
  if(!this.endpoint(url.href))return httpErrorResponse(403,'This demonstration gateway does not forward requests.');
  const headers=Object.fromEntries(Object.entries(request.headers||{}).map(([name,value])=>[name.toLowerCase(),value]));
  if(headers.host&&!this.endpoint('http://'+headers.host+'/'))return httpErrorResponse(403,'This demonstration gateway does not forward requests.');
  let username='',password='',valid=false;
  const authorization=typeof headers.authorization==='string'&&/^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(headers.authorization);
  if(authorization&&authorization[1].length<=1024){try{
   const decoded=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(authorization[1]),char=>char.charCodeAt(0))),colon=decoded.indexOf(':');
   if(colon>=0){username=decoded.slice(0,colon);password=decoded.slice(colon+1);valid=username===c.username&&password===c.password;}
  }catch{}}
  if(c.authentication&&!valid)return {...httpErrorResponse(401,'Authorization is required to view this gateway.'),reason:'Authorization Required',headers:{'Content-Type':'text/html; charset=utf-8','WWW-Authenticate':'Basic realm="Trojan Simulator SOCKS Gateway"'},kind:'auth'};
  return gatewayResponse(gatewaySummary(c,url.hostname),c.authentication?username:'guest');
 }
 visit(address,credentials=null){
  const url=this.endpoint(address);if(!url)return {kind:'offline'};
  const c=this.config,endpoint=localAddress(url.hostname)+':'+c.port,version=c.version,key='socks-demo-'+(++this.serial),protocol='SOCKS'+version;
  const username=text(credentials?.username),password=text(credentials?.password),present=credentials!==null;
  const valid=present&&username===c.username&&password===c.password;
  const summary={...gatewaySummary(c,url.hostname),revision:this.revision};
  this.network.open(key,protocol,c.port,url.hostname);
  const binary=(side,value)=>this.network.send(key,side,new Uint8Array(value),{binary:true});
  const done=result=>{this.network.close(key);return {...summary,...result};};
  const challenge=()=>done({kind:'auth',error:present?'The user name or password is incorrect. Please try again.':''});
  if(version===5){
   binary(0,[5,1,c.authentication?2:0]);binary(1,[5,c.authentication?2:0]);
   if(c.authentication){
    if(!present)return challenge();
    const u=bytes(username).slice(0,255),p=bytes(password).slice(0,255);
    binary(0,[1,u.length,...u,p.length,...p]);binary(1,[1,valid?0:1]);
    if(!valid)return challenge();
   }
   // CONNECT the synthetic loopback welcome page, not the proxy port itself.
   binary(0,[5,1,0,1,127,0,0,1,0,80]);binary(1,[5,0,0,1,127,0,0,1,0,80]);
  }else{
   binary(0,[4,1,0,80,127,0,0,1,...bytes(present?username:'guest').slice(0,255),0]);
   binary(1,[0,90,0,80,127,0,0,1]);
  }
  // SOCKS 4 has USERID but no password subnegotiation. Its optional password
  // gate is therefore an HTTP Basic challenge on the fictional welcome page.
  const authorization=version===4&&c.authentication&&present?'Authorization: Basic '+basic(username+':'+password)+'\r\n':'';
  this.network.send(key,0,'GET '+url.pathname+url.search+' HTTP/1.1\r\nHost: trojansimulator.socks.test\r\nUser-Agent: Mozilla/4.0 (compatible; MSIE 6.0; Windows NT 5.1)\r\n'+authorization+'Connection: close\r\n\r\n');
  if(version===4&&c.authentication&&!valid){
   this.network.send(key,1,serializeHTTPResponse(this.httpResponse({host:url.hostname,port:c.port,target:url.pathname+url.search})));return challenge();
  }
  const user=c.authentication?username:'guest';
  const response=gatewayResponse(summary,user);
  this.network.send(key,1,serializeHTTPResponse(response));
  return done({kind:'welcome',user,page:response.page,headers:Object.entries(response.headers).map(([name,value])=>name+': '+value)});
 }
}
