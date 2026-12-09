// A frozen rendering of this simulation's DOM, never the host display. All
// resources are embedded before rasterization so saving cannot taint a canvas
// or cause the image document to fetch anything outside the static package.
export const DESKTOP_CAPTURE_LIMITS=Object.freeze({width:1920,height:1200,nodes:12000,resourceBytes:8*1024*1024,totalBytes:32*1024*1024});
const OMIT='script,style,link,iframe,object,embed,audio,video,.effect-controls,.effect-stop,.desktop-flip-revert,.desktop-resolution-revert,[data-capture-exclude]';
const properties=(
 'display position top right bottom left width height min-width min-height max-width max-height box-sizing overflow overflow-x overflow-y '+
 'margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left '+
 'border-top border-right border-bottom border-left border-radius box-shadow outline outline-offset '+
 'color background-color background-image background-size background-position background-repeat background-origin background-clip '+
 'font-family font-size font-weight font-style font-variant line-height letter-spacing word-spacing text-align text-indent text-transform text-decoration text-shadow '+
 'white-space word-break overflow-wrap text-overflow vertical-align direction writing-mode tab-size '+
 'opacity visibility transform transform-origin transform-style backface-visibility perspective z-index isolation mix-blend-mode filter clip-path '+
 'flex flex-direction flex-wrap align-items align-content align-self justify-content justify-items justify-self order gap '+
 'grid-template-columns grid-template-rows grid-auto-flow grid-auto-columns grid-auto-rows grid-column grid-row '+
 'object-fit object-position float clear list-style-type list-style-position appearance -webkit-appearance image-rendering'
).split(' ');
const aborted=()=>new DOMException('The desktop capture was cancelled.','AbortError');
const check=signal=>{if(signal?.aborted)throw aborted();};

export function desktopCaptureSize(width,height){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('The simulated desktop is not visible.');
 const scale=Math.min(1,DESKTOP_CAPTURE_LIMITS.width/width,DESKTOP_CAPTURE_LIMITS.height/height);
 return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))};
}

export function captureResourceURL(value,base){
 const text=String(value||'');
 if(/^data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,]/i.test(text))return text.length<=DESKTOP_CAPTURE_LIMITS.resourceBytes*1.4?text:null;
 let url,origin;try{url=new URL(text,base);origin=new URL(base);}catch{return null;}
 if(url.origin!==origin.origin||!['http:','https:'].includes(url.protocol)||url.username||url.password||!/^\/(?:shared|projects)\//.test(url.pathname))return null;
 return url.href;
}

function blobData(blob,signal,view){
 return new Promise((resolve,reject)=>{
  check(signal);const reader=new view.FileReader();
  const cleanup=()=>signal?.removeEventListener('abort',cancel);
  const cancel=()=>{reader.abort();cleanup();reject(aborted());};
  reader.onload=()=>{cleanup();resolve(String(reader.result));};
  reader.onerror=()=>{cleanup();reject(Error('A local capture resource could not be read.'));};
  signal?.addEventListener('abort',cancel,{once:true});reader.readAsDataURL(blob);
 });
}

function loadImage(source,signal,view){
 return new Promise((resolve,reject)=>{
  check(signal);const image=new view.Image();
  const cleanup=()=>{image.onload=image.onerror=null;signal?.removeEventListener('abort',cancel);};
  const cancel=()=>{cleanup();image.src='';reject(aborted());};
  image.onload=()=>{cleanup();resolve(image);};
  image.onerror=()=>{cleanup();reject(Error('This browser could not render the simulated desktop capture.'));};
  signal?.addEventListener('abort',cancel,{once:true});image.src=source;
 });
}

function fontRules(doc){
 const output=[],seen=new Set();
 const visit=sheet=>{
  if(!sheet||seen.has(sheet))return;seen.add(sheet);
  try{for(const rule of sheet.cssRules){if(rule.type===5)output.push({style:rule.style,base:sheet.href||doc.baseURI});else if(rule.styleSheet)visit(rule.styleSheet);}}catch{}
 };
 for(const sheet of doc.styleSheets)visit(sheet);return output;
}

export async function captureSimulatedDesktop(stage,{signal,exclude=()=>false}={}){
 check(signal);
 const machine=stage?.closest?.('.desktop-machine'),doc=stage?.ownerDocument,view=doc?.defaultView;
 if(!machine||!machine.contains(stage)||!stage.matches('.workspace')||!view||stage.inert||stage.closest('[inert]'))throw Error('The simulated desktop is not available for capture.');
 // Capture the emulated screen at its own resolution. The application action
 // bar and recovery/power controls are outside this surface.
 const surface=stage.closest('.desktop-resolution-surface')||machine;
 const width=surface.clientWidth,height=surface.clientHeight,size=desktopCaptureSize(width,height),capturedAt=Date.now();
 const image=await renderDesktopSurface(surface,{width,height,size,signal,exclude});check(signal);
 const canvas=doc.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
 const context=canvas.getContext('2d');if(!context)throw Error('The browser cannot create a desktop capture.');
 context.drawImage(image,0,0,size.width,size.height);
 // Verify origin-clean now, before exposing an image the user cannot save.
 context.getImageData(0,0,1,1);return {canvas,...size,capturedAt};
}

// Render either the bounded picture for saving or the local display surface
// used by visual effects. Snapshot layout before any resource finishes loading.
export async function renderDesktopSurface(surface,{width,height,size,signal,exclude=()=>false,transparent=()=>false}){
 check(signal);
 const doc=surface.ownerDocument,view=doc.defaultView;
 let count=0,total=0;const resources=new Map(),jobs=[],families=new Set(),filters=new Map();
 const resource=(value,base=doc.baseURI)=>{
  const url=captureResourceURL(value,base);if(!url)return Promise.resolve('');
  if(!resources.has(url))resources.set(url,(async()=>{
   check(signal);
   if(url.startsWith('data:')){total+=url.length*.75;if(total>DESKTOP_CAPTURE_LIMITS.totalBytes)throw Error('The desktop capture contains too many image resources.');return url;}
   const response=await view.fetch(url,{signal,credentials:'omit',mode:'same-origin',redirect:'error'});
   if(!response.ok)throw Error('A local capture resource could not be loaded.');
   const blob=await response.blob();check(signal);
   if(blob.size>DESKTOP_CAPTURE_LIMITS.resourceBytes||(total+=blob.size)>DESKTOP_CAPTURE_LIMITS.totalBytes)throw Error('The desktop capture contains too many image resources.');
   if(!/^(?:image\/(?:png|jpeg|gif|webp|svg\+xml|x-icon|vnd.microsoft.icon)|font\/|application\/(?:octet-stream|x-font-|font-))/.test(blob.type))return '';
   return blobData(blob,signal,view);
  })());
  return resources.get(url);
 };
 const inline=async(value,base)=>{
  let result=value;
  for(const match of value.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)){
   const address=new URL(match[1],doc.baseURI),page=new URL(doc.baseURI);
   const fragment=address.hash&&address.origin===page.origin&&address.pathname===page.pathname&&address.search===page.search?address.hash:null;
   if(fragment){const definition=doc.getElementById(fragment.slice(1));if(definition?.tagName.toLowerCase()==='filter')filters.set(fragment,definition.cloneNode(true));result=result.replace(match[0],`url("${fragment}")`);continue;}
   result=result.replace(match[0],`url("${await resource(match[1],base)}")`);
  }
  return result;
 };
 const copyStyle=(target,style,omitBackground=false)=>{
  for(const property of properties){const value=style.getPropertyValue(property);if(value)target.style.setProperty(property,value);}
  target.style.setProperty('animation','none');target.style.setProperty('transition','none');target.style.setProperty('caret-color','transparent');
  if(omitBackground)target.style.background='transparent';
  families.add(style.fontFamily);
  for(const property of ['background-image','filter','clip-path'])if(target.style.getPropertyValue(property).includes('url(')){
   const value=target.style.getPropertyValue(property);jobs.push(inline(value,doc.baseURI).then(inlined=>target.style.setProperty(property,inlined)));
  }
 };
 const pseudo=(source,target,kind)=>{
  const style=view.getComputedStyle(source,kind),content=style.content;
  if(!content||content==='none'||content==='normal'||style.display==='none')return;
  const span=doc.createElement('span');copyStyle(span,style);
  // Computed CSS strings are plain presentation text, never markup.
  span.textContent=content.replace(/^(["'])(.*)\1$/s,'$2').replace(/\\([0-9a-f]{1,6})\s?/gi,(_,code)=>String.fromCodePoint(parseInt(code,16))).replace(/\\(["'\\])/g,'$1');
  if(kind==='::before')target.prepend(span);else target.append(span);
 };
 const cloneNode=source=>{
  check(signal);if(++count>DESKTOP_CAPTURE_LIMITS.nodes)throw Error('The desktop has too many open controls to capture.');
  if(source.nodeType===3)return source.cloneNode();
  if(source.nodeType!==1||source.matches(OMIT)||exclude(source))return null;
  const style=view.getComputedStyle(source);if(style.display==='none')return null;
  const name=source.localName,choice=name==='input'&&['radio','checkbox'].includes(source.type)&&style.appearance==='none';let target=choice?doc.createElement('span'):source.cloneNode(false);
  for(const attribute of [...target.attributes])if(/^on/i.test(attribute.name)||['src','srcset','href','xlink:href','action','formaction','autofocus'].includes(attribute.name))target.removeAttribute(attribute.name);
  if(name==='canvas'){
   target=doc.createElement('img');const data=source.toDataURL('image/png');jobs.push(resource(data).then(url=>{target.src=url;}));
  }else if(name==='textarea'){
   target=doc.createElement('div');target.textContent=source.value;target.style.whiteSpace='pre-wrap';
  }else if(name==='img'){
   // Theme styles can replace the displayed icon without changing img.src.
   const replacement=/^url\((["']?)(.*?)\1\)$/.exec(style.content);
   const sourceURL=replacement?replacement[2]:source.currentSrc||source.src;
   jobs.push(resource(sourceURL).then(url=>{target.src=url;}));
  }else if(name==='input'&&!choice){
   target.setAttribute('value',source.value);if(source.checked)target.setAttribute('checked','');else target.removeAttribute('checked');
  }else if(name==='option'){
   if(source.selected)target.setAttribute('selected','');else target.removeAttribute('selected');
  }
  copyStyle(target,style,transparent(source));
  if(name!=='textarea'&&name!=='canvas')for(const child of source.childNodes){const copy=cloneNode(child);if(copy)target.append(copy);}
  if(choice||!['input','img','canvas','select','option'].includes(name)){pseudo(source,target,'::before');pseudo(source,target,'::after');}
  if((source.scrollTop||source.scrollLeft)&&!['input','select'].includes(name)){
   const inside=doc.createElement('div');Object.assign(inside.style,{position:'relative',width:Math.max(source.clientWidth,source.scrollWidth)+'px',minHeight:source.scrollHeight+'px',transform:`translate(${-source.scrollLeft}px, ${-source.scrollTop}px)`});
   inside.append(...target.childNodes);target.append(inside);target.style.overflow='hidden';
  }
  return target;
 };
 const clone=cloneNode(surface);
 // Keep layout in desktop coordinates and apply the raster scale on the HTML.
 // WebKit can paint positioned foreignObject descendants unscaled when only
 // the surrounding SVG viewBox supplies the transform.
 Object.assign(clone.style,{position:'relative',left:'0',top:'0',right:'auto',bottom:'auto',width:width+'px',height:height+'px',minWidth:'0',minHeight:'0',maxWidth:'none',maxHeight:'none',margin:'0',transformOrigin:'0 0',transform:`scale(${size.width/width}, ${size.height/height})`,overflow:'hidden'});
 // SVG images cannot load linked fonts; embed only the font faces used here.
 const fonts=fontRules(doc).filter(rule=>[...families].some(family=>family?.includes(rule.style.fontFamily.replace(/["']/g,''))));
 const fontJob=Promise.all(fonts.map(async({style,base})=>`@font-face{font-family:${style.fontFamily};font-weight:${style.fontWeight||'400'};font-style:${style.fontStyle||'normal'};src:${await inline(style.src,base)}}`));
 const [fontCSS]=await Promise.all([fontJob,Promise.all(jobs)]);check(signal);
 const serializer=new view.XMLSerializer(),definitions=[...filters.values()].map(filter=>serializer.serializeToString(filter)).join('');
 const markup=serializer.serializeToString(clone);
 const css=fontCSS.join('').replace(/</g,'\\3c ');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"><defs>${definitions}</defs><style>${css}</style><foreignObject width="${size.width}" height="${size.height}">${markup}</foreignObject></svg>`;
 if(svg.length>48*1024*1024)throw Error('The desktop capture is too large.');
 return loadImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),signal,view);
}


export function capturePNG(canvas,{signal}={}){
 return new Promise((resolve,reject)=>{
  try{check(signal);canvas.toBlob(blob=>{try{check(signal);if(!blob)throw Error('The picture could not be encoded.');resolve(blob);}catch(error){reject(error);}},'image/png');}catch(error){reject(error);}
 });
}
