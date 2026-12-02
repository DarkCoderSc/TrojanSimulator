import {basicPCInfo,morePCInfo,homeLocationStatus,homeLocationError} from './pc-info-model.js';
import {surface} from './controls.js';

export class ClientPCInfo {
 constructor(client,{now=()=>Date.now(),geolocation=globalThis.navigator?.geolocation}={}){this.client=client;this.realNow=now;this.startedAt=now();this.geolocation=geolocation;this.homeRequest=null;}
 display(){
  const service=this.client.desktopServices?.resolution,id=service?.current();
  return service?.list().find(mode=>mode.id===id)||{width:1024,height:768,bits:32};
 }
 attach(w){
  const memo=w.get('Memo1');w.node.classList.add('client-pc-info');surface(memo,'results');memo.classList.add('xp-scrollable');memo.readOnly=true;memo.wrap='off';memo.setAttribute('aria-label','PC information');
  w.infoKind='basic';
  w.sessionCapture=()=>({kind:w.infoKind,text:memo.value});
  w.sessionRestore=s=>{w.infoKind=s?.kind==='more'?'more':'basic';memo.value=typeof s?.text==='string'?s.text.slice(0,32768):'';};
  return w;
 }
 request(kind='basic'){
  const client=this.client;if(!client.connection)return client.connect();
  if(client.authorize?.(kind==='more'?'GetMorePCInfo':'GetPCInfo')===false)return;
  if(kind==='more'&&!client.plugins.ensure('s7moreinfo.dll','GetMorePCInfo'))return;
  const w=client.windows.open('PCInfo');if(!w)return;
  const memo=w.get('Memo1'),more=kind==='more';w.infoKind=more?'more':'basic';
  const display=this.display(),now=client.desktopServices?.clock?.now()||new Date(this.realNow());
  memo.value=more?morePCInfo({now,uptimeMs:this.realNow()-this.startedAt,display}):basicPCInfo({display});
  memo.scrollTop=0;memo.scrollLeft=0;
  const width=more?520:324,height=more?480:265,stage=client.wm.stage;
  const x=Number.isFinite(w.x)?Math.max(0,w.x):0,y=Number.isFinite(w.y)?Math.max(0,w.y):0;
  const availableWidth=Number.isFinite(stage?.clientWidth)&&stage.clientWidth>0?stage.clientWidth:x+width;
  const availableHeight=Number.isFinite(stage?.clientHeight)&&stage.clientHeight>0?stage.clientHeight:y+height;
  client.wm.setBounds(w,{x:Math.min(x,Math.max(0,availableWidth-width)),y:Math.min(y,Math.max(0,availableHeight-height)),width,height});
  if(client.wireCommand(more?'GetMorePCInfo':'GetPCInfo')===false)return;client.wireReply('PCI\r\n'+memo.value);client.log('pc info retrieved.');client.wm.changed();return w;
 }
 home(){
  const client=this.client;if(!client.connection)return client.connect();
  if(this.homeRequest?.connection===client.connection&&this.homeRequest.connectedAt===client.connectedAt&&this.homeRequest.main===client.main)return;
  if(client.authorize?.('GetHomeInfo')===false)return;
  const request={connection:client.connection,connectedAt:client.connectedAt,main:client.main};this.homeRequest=request;
  const current=()=>this.homeRequest===request&&client.connection===request.connection&&client.connectedAt===request.connectedAt&&client.main===request.main;
  const finish=(status,location=null)=>{
   if(!current())return;
   this.homeRequest=null;
   // Preserve the simulated traffic without recording the real coordinates in
   // the sniffer, console, or saved session. Only the visible status uses them.
   client.wireReply(status);client.log(status,false);
   if(location&&client.shortStatus){client.shortStatus.textContent=location;client.shortStatus.dataset.hint=location;}
   client.wm.changed();
  };
  if(client.wireCommand('GetHomeInfo')===false)return;client.log('requesting browser location...',false);
  if(typeof this.geolocation?.getCurrentPosition!=='function'){finish(homeLocationError());return;}
  try{
   this.geolocation.getCurrentPosition(position=>{
    const location=homeLocationStatus(position);
    finish(location?'browser location retrieved.':homeLocationError(),location);
   },error=>finish(homeLocationError(error)),{enableHighAccuracy:false,timeout:10000,maximumAge:0});
  }catch(error){finish(homeLocationError({code:error?.name==='SecurityError'?1:2}));}
 }
 cancelHome(){this.homeRequest=null;if(this.client.shortStatus)this.client.shortStatus.dataset.hint='';}
 snapshot(){return {uptime:Math.max(0,Math.min(365*86400000,this.realNow()-this.startedAt))};}
 restore(saved){this.cancelHome();const uptime=saved?.uptime;this.startedAt=this.realNow()-(Number.isFinite(uptime)?Math.max(0,Math.min(365*86400000,uptime)):0);}
}
