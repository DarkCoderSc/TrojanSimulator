import {el} from '../dom.js';
import {NETWORK_IDENTITY} from '../network-identity.js';
import {DESKTOP_PATH} from '../filesystem/model.js';
import {createBlaPage} from './bla-page.js';

const ID='shared-offline-browser',AUTH=ID+'-auth';
const HOME='about:home';
const BLA=encodeURI('file:///'+DESKTOP_PATH.replaceAll('\\','/')+'/Bonus/bla.htm');
const assets='/shared/internet-explorer/assets/external/';
const icon='/shared/windows-xp/hires/internet-explorer-6.png';
const title='Page unavailable offline - Microsoft Internet Explorer';
const addressText=value=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,2048):'';
const HISTORY_LIMIT=64,HISTORY_CHAR_LIMIT=32768;
function normalizeAddress(value){
 const address=addressText(value);
 // A bare host/port is an address, not a URL scheme. Explicit schemes are
 // otherwise left alone and can only select one of the local renderers.
 if(/^\/\/[^\s<>]+$/.test(address))return addressText('http:'+address);
 const host=/^(?:localhost\.?|[a-z\d][a-z\d.-]*\.[a-z\d.-]+|\[[a-f\d:.]+\])(?::\d+)?(?:[/?#][^\s<>]*)?$/i;
 const machine=/^([a-z\d-]+)\.?(?::\d+)?(?:[/?#][^\s<>]*)?$/i.exec(address);
 if(host.test(address)||machine?.[1].toLowerCase()===NETWORK_IDENTITY.host.toLowerCase())return addressText('http://'+address);
 return address;
}
function historyEntry(value){
 const address=normalizeAddress(value);
 if(address===HOME)return {address,key:HOME};
 try{
  const url=new URL(address);
  if(!['http:','https:','ftp:'].includes(url.protocol)||url.username||url.password)return null;
  return {address,key:url.href};
 }catch{return null;}
}
function navigationAddress(value){
 const address=normalizeAddress(value);
 try{
  const url=new URL(address);
  if(url.username||url.password){
   url.username='';url.password='';
   return addressText(url.href);
  }
 }catch{}
 return address;
}

// All page content is constructed from local text. Addresses only select an
// in-memory demonstration; they never become navigation or resource URLs.
export function createOfflineBrowser({wm,socks=()=>null,http=()=>null,ftp=()=>null,serviceLabel='',notify=()=>{},schedule=(callback,delay)=>setTimeout(callback,delay),unschedule=timer=>clearTimeout(timer)}){
 let remembered=null,ftpLogin=null,history=[];const sites=new Map();
 let blaPage;
 const bla=()=>blaPage??=createBlaPage(wm);
 const proxy=()=>typeof socks==='function'?socks():socks;
 const fileService=()=>typeof ftp==='function'?ftp():ftp;
 const webService=()=>typeof http==='function'?http():http;
 const picture=(name,size=24)=>el('img',{src:name==='ie6'?icon:assets+name+'.png',width:size,height:size,alt:'',draggable:false});
 const setTitle=(w,value)=>{if(wm.setTitle)wm.setTitle(w.id,value);else w.title=value;};
 function validatedHistory(values){
  const entries=[],keys=new Set();let length=0;
  for(const value of (Array.isArray(values)?values:[]).slice(0,HISTORY_LIMIT)){
   const entry=historyEntry(value);if(!entry||keys.has(entry.key)||length+entry.address.length>HISTORY_CHAR_LIMIT)continue;
   keys.add(entry.key);length+=entry.address.length;entries.push(entry.address);
  }
  return entries;
 }
 function rememberAddress(address){
  const entry=historyEntry(address);if(!entry)return;
  history=validatedHistory([address,...history.filter(value=>historyEntry(value)?.key!==entry.key)]);
 }
 function addressHistory(w,field){
  let selected=-1;
  const popup=el('div',{id:ID+'-history',class:'offline-browser-history',role:'listbox','aria-label':'Previously visited addresses',hidden:true});
  const close=()=>{popup.hidden=true;selected=-1;field.setAttribute('aria-expanded','false');field.removeAttribute('aria-activedescendant');toggle.setAttribute('aria-expanded','false');};
  const select=index=>{
   selected=index;
   for(const [i,option] of [...popup.children].entries())option.setAttribute('aria-selected',String(i===index));
   const option=popup.children[index];if(option){field.setAttribute('aria-activedescendant',option.id);option.scrollIntoView?.({block:'nearest'});}
  };
  const fit=()=>{
   const frame=w.node.getBoundingClientRect?.(),box=w.refs.get('addressBox')?.getBoundingClientRect?.();
   const scale=frame?.height&&w.node.offsetHeight?frame.height/w.node.offsetHeight:1;
   const available=frame&&box?(frame.bottom-box.bottom)/scale-2:w.height-100;
   popup.style.maxHeight=Math.max(20,Math.min(198,available))+'px';
  };
  const choose=address=>{close();navigate(w,address,{refresh:true});field.focus?.();};
  const show=()=>{
   popup.replaceChildren(...history.map((address,index)=>el('div',{id:ID+'-history-'+index,class:'offline-browser-history-option',role:'option','aria-selected':'false',
    onpointerdown:event=>event.preventDefault(),onpointermove:()=>select(index),onclick:()=>choose(address)},picture('ie6',16),el('span',{text:address}))));
   if(!history.length)return;
   fit();popup.hidden=false;field.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');selected=-1;
  };
  const toggle=el('button',{type:'button',class:'offline-browser-arrow','aria-label':'Address history','aria-controls':popup.id,'aria-expanded':'false',tabIndex:-1,text:'▾',
   onpointerdown:event=>event.preventDefault(),onclick:()=>{if(popup.hidden){show();field.focus?.();}else close();}});
  field.addEventListener('keydown',event=>{
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    event.preventDefault();event.stopPropagation?.();
    if(event.altKey&&!popup.hidden){close();return;}
    if(popup.hidden)show();if(popup.hidden)return;
    select(selected<0?(event.key==='ArrowDown'?0:history.length-1):Math.max(0,Math.min(history.length-1,selected+(event.key==='ArrowDown'?1:-1))));return;
   }
   if(event.key==='Escape'&&!popup.hidden){event.preventDefault();event.stopPropagation?.();close();return;}
   if(event.key==='Enter'&&!popup.hidden&&selected>=0){event.preventDefault();event.stopPropagation?.();choose(history[selected]);return;}
   if(event.key==='Tab')close();
   if(event.key==='Enter'&&!field.readOnly){event.preventDefault();navigate(w,field.value,{refresh:true});}
  });
  field.addEventListener('input',close);
  field.addEventListener('blur',event=>{if(!w.refs.get('addressBox')?.contains(event.relatedTarget))close();});
  const document=field.ownerDocument;
  const outside=event=>{if(!w.refs.get('addressBox')?.contains(event.target))close();};
  document?.addEventListener('pointerdown',outside,true);
  document?.addEventListener('focusin',outside,true);
  const unsubscribe=wm.subscribe?.(()=>{if(w.minimized||w.remoteHidden||w.inputDisabled)close();else if(!popup.hidden)fit();});
  const previousResize=w.onResize;w.onResize=(...args)=>{previousResize?.(...args);if(!popup.hidden)fit();};
  w.closeAddressHistory=close;
  w.disposeAddressHistory=()=>{close();unsubscribe?.();document?.removeEventListener('pointerdown',outside,true);document?.removeEventListener('focusin',outside,true);};
  w.refs.set('history',popup);w.refs.set('historyToggle',toggle);
  return [toggle,popup];
 }
 function serviceEntries(){
  const service=webService(),decorated=new Set();
  const entries=[...sites.values()].flatMap(site=>{
   const address=addressText(site.favorite?.address),label=addressText(site.favorite?.label).slice(0,80);
   if(!label||!historyEntry(address)||!/^https?:\/\//i.test(address)||!site.matches(address))return [];
   const url=new URL(address),route=service?.resolve(url.hostname,Number(url.port||80));
   if(site.http&&!route)return [];
   if(route)decorated.add(route.id);
   return [{address,label,kind:'Web site',favorite:true}];
  });
  for(const endpoint of service?.browserEndpoints()||[]){
   if(!decorated.has(endpoint.id))entries.push({address:endpoint.address,label:endpoint.label,kind:'Web site'});
  }
  const config=proxy()?.config;
  if(config?.enabled){
   const host=config.host.includes(':')&&!config.host.startsWith('[')?'['+config.host+']':config.host;
   entries.push({address:'http://'+host+':'+config.port+'/',label:(serviceLabel+' Proxy').trim(),kind:'Proxy gateway'});
  }
  for(const endpoint of fileService()?.browserEndpoints()||[])entries.push({address:endpoint.address,label:(serviceLabel+' FTP').trim(),kind:'FTP folders'});
  return entries;
 }
 function refreshFavorites(w){
  const bar=w?.refs.get('favorites');if(!bar)return;
  const bookmarks=[{label:'Home',address:HOME},...serviceEntries().filter(entry=>entry.favorite)].map(({label,address})=>
   el('button',{type:'button',class:'offline-browser-bookmark','data-hint':address,onclick:()=>open(address,{editable:true})},picture(address===HOME?'home':'ie6',16),el('span',{text:label})));
  bar.hidden=false;
  bar.replaceChildren(el('span',{class:'offline-browser-favorites-label',text:'Favorites'}),...bookmarks);
 }
 function localPage(w,label,content){
  setTitle(w,label+' - Microsoft Internet Explorer');w.refs.get('page').replaceChildren(content);
  w.refs.get('zone').textContent='Local intranet';w.refs.get('status').textContent='Done';
 }
 function home(w){
  const rows=serviceEntries();
  const entries=rows.map(({address,label,kind})=>el('button',{type:'button',class:'ie-service-tile',onclick:()=>open(address,{editable:true})},
   kind==='FTP folders'?el('img',{src:'/shared/windows-xp/hires/folder.png',width:32,height:32,alt:''}):picture('ie6',32),
   el('span',{},el('small',{text:kind}),el('strong',{text:label}),el('span',{text:address}))));
  localPage(w,'Available services',el('section',{class:'ie-services-home'},el('h1',{text:'Available services'}),entries.length?
   el('div',{class:'ie-service-grid'},...entries):el('p',{text:'No services are available on this desktop.'})));
 }
 function ftpPage(w,result){
  const url=new URL(w.sessionRecipe.address);
  const folder=result.folder;
  const link=(label,path,kind)=>el('button',{type:'button',class:'ie-ftp-link',onclick:()=>{
   const target=new URL(url.href);target.pathname=path.split('/').map(encodeURIComponent).join('/');open(target.href,{editable:true});
  }},...(kind==='directory'?[el('img',{src:'/shared/windows-xp/hires/folder.png',width:16,height:16,alt:''})]:[]),label);
  if(result.kind==='ftp-error'){localPage(w,'FTP folder',el('p',{text:result.message}));return;}
  if(!result.entries){localPage(w,result.file,el('pre',{class:'ie-ftp-text',text:result.content}));return;}
  const parent=folder.slice(0,folder.lastIndexOf('/')+1);
  const rows=result.entries.map(entry=>el('li',{},link(entry.name,folder.replace(/\/$/,'')+'/'+entry.name+(entry.kind==='directory'?'/':''),entry.kind),
   el('small',{text:entry.kind==='directory'?'Folder':Number(entry.size||0).toLocaleString()+' bytes'})));
  localPage(w,'FTP folder',el('section',{class:'ie-ftp-folder'},el('h1',{text:'FTP folder at '+url.host}),
   el('p',{text:folder}),folder!=='/'?link('Up to parent folder',parent,'directory'):null,
   rows.length?el('ul',{},...rows):el('p',{text:'This folder is empty.'})));
 }
 function offline(w){
  setTitle(w,title);
  w.refs.get('page').replaceChildren(el('section',{class:'offline-error-page'},
   el('div',{class:'offline-browser-heading'},el('img',{src:'/shared/assets/werewolf/windows-xp-msgbox/Information.png',width:32,height:32,alt:'',draggable:false}),el('h1',{text:'Page unavailable offline'})),
   el('p',{class:'offline-error-intro',text:'Internet Explorer cannot display this page when you are not connected to the Internet.'}),el('hr'),
   el('p',{class:'offline-error-prompt',text:'Try the following:'}),
   el('ol',{class:'offline-error-steps'},
    el('li',{},'To make this page available offline, connect to the Internet, click the ',el('strong',{text:'Favorites'}),' menu, click ',el('strong',{text:'Add to Favorites'}),', and then select the ',el('strong',{text:'Make available offline'}),' check box.'),
    el('li',{},'On the ',el('strong',{text:'Tools'}),' menu, click ',el('strong',{text:'Synchronize'}),'.'),
    el('li',{},'When you are working offline, select the page from your Favorites list.')),
   el('footer',{class:'offline-error-footer',text:'Internet Explorer'})));
  w.refs.get('zone').textContent='Internet';w.refs.get('status').textContent='Done';
 }
 function welcome(w,result){
  setTitle(w,'Trojan Simulator SOCKS Gateway - Microsoft Internet Explorer');
  const page=result.page;
  w.refs.get('page').replaceChildren(el('section',{class:'offline-socks-page'},
   el('header',{class:'offline-socks-banner'},el('span',{class:'offline-socks-light','aria-hidden':'true'}),el('strong',{text:page.subtitle})),
   el('h1',{text:page.title}),el('h2',{text:page.greeting}),el('p',{text:page.message}),
   el('dl',{},...['Endpoint',result.endpoint,'Protocol','SOCKS '+result.version,'Authentication',result.authentication?result.authLayer:'Not required','Session',result.authentication?'Web login successful':'Guest access granted'].map((text,i)=>el(i%2?'dd':'dt',{text}))),
   el('pre',{class:'offline-socks-headers',text:['HTTP/1.1 200 OK',...result.headers].join('\n')}),el('p',{class:'offline-socks-footer',text:page.footer})));
  w.refs.get('zone').textContent='Local intranet';w.refs.get('status').textContent='Done';
 }
 function cancelNavigation(w){
  if(!w)return;
  if(w.navigationTimer!=null)unschedule(w.navigationTimer);
  w.navigationTimer=null;w.navigationGeneration=(w.navigationGeneration||0)+1;
 }
 function challenge(w,result,previousUsername=''){
  if(wm.windows.has(AUTH))wm.close(AUTH);
  const isFTP=result.protocol==='ftp',address=w.sessionRecipe.address;
  const source=isFTP?fileService:proxy;
  const service=source(),revision=isFTP?result.revision:service?.revision;
  const dialog=wm.open({id:AUTH,title:'Connect to '+result.endpoint,width:326,height:289,minimize:false,parent:w.id,className:'xp-dialog offline-browser-auth',icon,captionIcon:icon});
  const username=el('input',{type:'text',maxLength:isFTP?80:255,'aria-label':'User name',value:previousUsername||(isFTP?'anonymous':remembered?.username)||''}),
   password=el('input',{type:'password',maxLength:isFTP?256:255,'aria-label':'Password','data-session-exclude':'true'}),
   remember=el('input',{type:'checkbox',class:'xp-checkbox',checked:true,'aria-label':'Remember my password'});
  const submit=()=>{
   if(wm.windows.get(AUTH)!==dialog||wm.windows.get(ID)!==w)return;
   const credentials={username:username.value,password:password.value},keepLogin=remember.checked;
   cancelNavigation(w);const navigation=w.navigationGeneration;
   wm.close(AUTH);if(isFTP)ftpLogin=null;else remembered=null;w.refs.get('status').textContent='Connecting...';
   w.navigationTimer=schedule(()=>{
    if(wm.windows.get(ID)!==w||w.navigationGeneration!==navigation)return;
    w.navigationTimer=null;
    // A changed proxy must request fresh credentials instead of accepting a
    // pending login intended for its previous configuration.
    const currentRevision=isFTP?service?.browserEndpoint(address)?.generation:service?.revision;
    if(source()!==service||currentRevision!==revision){navigate(w,address);return;}
    const answer=(isFTP?service?.browse(address,credentials):service?.visit(address,credentials))||{kind:'offline'};
    if(answer.kind==='auth'){
     const configured=!isFTP&&service?.snapshot?.();
     if(configured?.authentication&&typeof configured.username==='string'&&typeof configured.password==='string')notify('The user name you chose for this simulated proxy was "'+configured.username+'" and the password was "'+configured.password+'".');
     offline(w);challenge(w,answer,credentials.username);
    }else if(isFTP&&answer.kind.startsWith('ftp')){
     if(answer.kind==='ftp'&&keepLogin)ftpLogin={...credentials,endpoint:result.endpoint,revision};
     ftpPage(w,answer);
    }else{
     remembered=answer.kind==='welcome'&&keepLogin?{...credentials,revision:service.revision}:null;
     if(answer.kind==='welcome')welcome(w,answer);else offline(w);
    }
    wm.changed();
   },180);wm.changed();
  };
  const cancel=()=>{if(wm.windows.get(AUTH)!==dialog||wm.windows.get(ID)!==w)return;wm.close(AUTH);offline(w);};
  username.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
  password.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
  dialog.content.append(
   el('div',{class:'offline-browser-auth-banner'},el('img',{src:'/shared/windows-xp/hires/activation.png',alt:'',width:54,height:54,draggable:false})),
   el('div',{class:'offline-browser-auth-body'},el('p',{text:isFTP?'FTP Server':'Trojan Simulator SOCKS Gateway'}),
    el('label',{class:'offline-browser-auth-row'},el('span',{text:'User name:'}),el('span',{class:'offline-browser-auth-user'},username,el('span',{'aria-hidden':'true',text:'▾'}))),
    el('label',{class:'offline-browser-auth-row'},el('span',{text:'Password:'}),password),
    el('label',{class:'offline-browser-auth-remember'},remember,'Remember my password')),
   el('div',{class:'offline-browser-auth-actions'},el('button',{type:'button',class:'xp-button',text:'OK',onclick:submit}),el('button',{type:'button',class:'xp-button',text:'Cancel',onclick:cancel})));
  username.focus?.();
 }
 function navigate(w,value,{restoring=false,refresh=false,blaRecipe}={}){
  if(w.blockUserClose){wm.restore(ID);return;}
  const previousBla=w.sessionRecipe.bla;
  blaPage?.detach(w);
  cancelNavigation(w);const navigation=w.navigationGeneration;
  const address=navigationAddress(value);w.refs.get('address').value=address;w.sessionRecipe={...w.sessionRecipe,address};
  w.closeAddressHistory?.();if(!restoring||!history.length)rememberAddress(address);
  if(wm.windows.has(AUTH))wm.close(AUTH);
  const render=()=>{
   if(wm.windows.get(ID)!==w||w.navigationGeneration!==navigation)return;
   w.navigationTimer=null;
   if(address===BLA){
    setTitle(w,'bla.htm - Microsoft Internet Explorer');
    bla().open(w,blaRecipe||{language:previousBla?.language},()=>wm.close(w.id),restoring);
    wm.changed();return;
   }
   if(address===HOME){home(w);wm.changed();return;}
   if(/^ftp:/i.test(address)){
    const ftp=fileService(),endpoint=ftp?.browserEndpoint(address);
    const sameLogin=endpoint&&ftpLogin?.revision===endpoint.generation&&ftpLogin.endpoint===new URL(address).host;
    if(!sameLogin)ftpLogin=null;
    const result=!restoring&&endpoint?ftp.browse(address,ftpLogin):{kind:'offline'};
    if(result.kind.startsWith('ftp'))ftpPage(w,result);
    else{offline(w);if(result.kind==='auth')challenge(w,result);}
    wm.changed();return;
   }
   const site=[...sites.values()].find(site=>site.matches(address));
   if(site){
    const service=typeof http==='function'?http():http;
    const result=site.http?service?.request(address,{emit:!restoring}):null;
    if(site.http&&result?.response?.status!==200&&!site.rendersError?.(result?.response)){offline(w);wm.changed();return;}
    setTitle(w,(site.pageTitle?.(result?.response?.page)||site.title)+' - Microsoft Internet Explorer');
    w.refs.get('page').replaceChildren(site.render(result?.response?.page));
    w.refs.get('zone').textContent='Local intranet';w.refs.get('status').textContent='Done';wm.changed();return;
   }
   // A registered virtual HTTP service can return inert text without supplying
   // a custom desktop renderer. Opening a restored window never replays it.
   const response=!restoring&&webService()?.request(address);
   if(response){
    localPage(w,response.route.host,el('pre',{class:'ie-response-text',text:response.response.body}));wm.changed();return;
   }
   const service=proxy();if(remembered?.revision!==service?.revision)remembered=null;
   // Restoring windows does not replay packets or silently restore a login.
   const result=restoring?{kind:'offline'}:service?.visit(address,remembered)||{kind:'offline'};
   if(result.kind==='welcome')welcome(w,result);
   else{offline(w);if(result.kind==='auth')challenge(w,result);}
   wm.changed();
  };
  if(refresh&&!restoring){
   w.refs.get('page').replaceChildren();w.refs.get('status').textContent='Opening page...';
   w.navigationTimer=schedule(render,180);wm.changed();
  }else render();
 }
 function open(value='',{editable=false,restoring=false,blaRecipe}={}){
  const address=navigationAddress(value);
  let w=wm.windows.get(ID);
  if(w){
   if(w.blockUserClose){wm.restore(ID);return w;}
   w.sessionRecipe={...w.sessionRecipe,editable};w.refs.get('address').readOnly=!editable;w.refs.get('go').hidden=!editable;
   w.refs.get('address').setAttribute('aria-label',editable?'Address':'Displayed address');
   wm.restore(ID);navigate(w,address,{restoring,blaRecipe});return w;
  }
  const width=Math.min(680,Math.max(320,wm.stage.clientWidth-24)),height=Math.min(480,Math.max(200,wm.stage.clientHeight-24));
  w=wm.open({id:ID,title,width,height,minWidth:Math.min(440,width),minHeight:Math.min(300,height),
   resizable:true,maximize:true,className:'xp-dialog offline-browser',icon,captionIcon:icon,
   processId:ID,processName:'iexplore.exe',processMemory:16400,onClose:()=>{blaPage?.detach(w);remembered=null;ftpLogin=null;w.disposeServices?.();w.disposeAddressHistory?.();cancelNavigation(w);}});
  w.sessionRecipe={type:'offline-browser',address,editable};
  const tool=(name,label,showLabel=false)=>el('span',{class:'offline-browser-tool','data-hint':label,'aria-hidden':'true'},picture(name),showLabel?label:null);
  const reload=()=>navigate(w,w.sessionRecipe.address,{refresh:true});
  w.node.addEventListener('keydown',event=>{if(event.key==='F5'){event.preventDefault();event.stopPropagation();reload();}});
  const toolbar=el('div',{class:'offline-browser-tools'},
   el('button',{class:'explorer-nav-button',disabled:true,tabIndex:-1,'aria-label':'Back','data-hint':'Back'},el('span',{class:'explorer-nav-orb'}),'Back'),
   el('button',{class:'explorer-nav-button',disabled:true,tabIndex:-1,'aria-label':'Forward','data-hint':'Forward'},el('span',{class:'explorer-nav-orb forward'})),
   tool('stop','Stop'),el('button',{type:'button',class:'offline-browser-refresh','aria-label':'Refresh','data-hint':'Refresh',onclick:reload},picture('refresh')),el('button',{type:'button',class:'offline-browser-refresh','aria-label':'Home','data-hint':'Home',onclick:()=>open(HOME,{editable:true})},picture('home')),
   el('span',{class:'offline-browser-separator'}),tool('search','Search',true),tool('favorites','Favorites',true),tool('history','History'));
  const addressField=el('input',{type:'text',value:address,maxLength:2048,readOnly:!editable,'aria-label':editable?'Address':'Displayed address',role:'combobox','aria-autocomplete':'none','aria-haspopup':'listbox','aria-controls':ID+'-history','aria-expanded':'false'});
  const go=el('button',{type:'button',class:'offline-browser-go','aria-label':'Go','data-hint':'Go',hidden:!editable,onclick:()=>navigate(w,addressField.value,{refresh:true})},el('img',{class:'offline-browser-go-icon',src:'/shared/windows-xp/hires/go.png',alt:'',draggable:false}));
  w.refs.set('address',addressField);w.refs.set('go',go);
  const addressBox=el('div',{class:'offline-browser-address-box'},picture('ie6',16),addressField,...addressHistory(w,addressField));w.refs.set('addressBox',addressBox);
  const addressBar=el('div',{class:'offline-browser-address'},el('span',{text:'Address'}),addressBox,go);
  const favorites=el('nav',{class:'offline-browser-favorites','aria-label':'Favorites toolbar'});w.refs.set('favorites',favorites);refreshFavorites(w);
  const page=el('article',{class:'offline-browser-page'}),statusText=el('span',{text:'Done'}),zone=el('span',{class:'offline-browser-zone',text:'Internet'});
  w.refs.set('page',page);w.refs.set('status',statusText);w.refs.set('zone',zone);
  const status=el('footer',{class:'offline-browser-status'},picture('ie6',16),statusText,zone);
  w.content.append(toolbar,addressBar,favorites,page,status);
  let signature;
  w.servicesChanged=()=>{
   const next=JSON.stringify(serviceEntries());if(next===signature)return;signature=next;
   refreshFavorites(w);if(w.sessionRecipe.address===HOME&&w.navigationTimer==null)home(w);
  };
  const subscriptions=[proxy(),webService(),fileService()].map(service=>service?.subscribe?.(w.servicesChanged));
  w.disposeServices=()=>subscriptions.forEach(dispose=>dispose?.());
  navigate(w,address,{restoring,blaRecipe});return w;
 }
 const launch=()=>open(HOME,{editable:true});
 return {entry:{id:ID,name:'Internet Explorer',label:'Internet Explorer',file:'iexplore.exe',icon,desktop:false,launch},open,launch,
  openBla(language){
   if(blaPage?.running){wm.restore(ID);return wm.windows.get(ID);}
   return open(BLA,{editable:true,blaRecipe:{language}});
  },
  get blaRunning(){return blaPage?.running===true;},
  subscribeBla:listener=>bla().subscribe(listener),stopBla:()=>blaPage?.stop(),
  suspendBla:()=>bla().suspend(),resumeBla:()=>blaPage?.resume(),
  snapshot(){return {history:[...history]};},
  restore(saved){blaPage?.stop();remembered=null;ftpLogin=null;const w=wm.windows.get(ID);cancelNavigation(w);w?.closeAddressHistory?.();history=validatedHistory(saved?.history);},
  reset(){blaPage?.stop();remembered=null;ftpLogin=null;history=[];const w=wm.windows.get(ID);cancelNavigation(w);w?.closeAddressHistory?.();},
  registerSite(site){sites.set(site.id,site);wm.windows.get(ID)?.servicesChanged();return()=>{if(sites.get(site.id)===site){sites.delete(site.id);wm.windows.get(ID)?.servicesChanged();}};},
  restoreWindow(saved){if(saved?.id===ID)open(saved.recipe?.address,{editable:saved.recipe?.editable===true,restoring:true,blaRecipe:saved.recipe?.bla});}};
}
