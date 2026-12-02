import {el} from './controls.js';
import {fitDialogContent} from '/shared/dialog-layout.js';
import {BASIC_COLORS,boundedColorNumber,colorHex,colorRGB,rgbHex,rgbHSL,hslRGB,customColorList} from './preference-color-model.js';

// This modal belongs to the simulated Windows desktop, not the Sub7 skin.
// Choosing colors only changes this dialog until OK is pressed.
export function openPreferenceColorPicker(client,{color='#000000',label='Color',onChoose=()=>{},customColors=[],onCustomColors=()=>{}}={}){
 const {wm}=client,id='client-preference-color-picker';
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 const w=wm.open({id,title:'Color',width:462,height:336,parent:'client-window-Preferences',className:'xp-dialog preference-color-picker',minimize:false,taskbar:false});
 let selected=colorHex(color),hsl=rgbHSL(colorRGB(selected)),custom=customColorList(customColors),customIndex=0;
 const basicGrid=el('div',{class:'preference-color-grid','aria-label':'Basic colors'}),customGrid=el('div',{class:'preference-color-grid','aria-label':'Custom colors'});
 const marker=el('span',{class:'preference-color-crosshair','aria-hidden':'true'});
 const plane=el('div',{class:'preference-color-plane',tabIndex:0,role:'slider','aria-label':'Hue and saturation','aria-valuemin':0,'aria-valuemax':239,'aria-description':'Left and Right change hue. Up and Down change saturation.'},marker);
 const lightMarker=el('span',{class:'preference-color-light-marker','aria-hidden':'true'});
 const lightness=el('div',{class:'preference-color-lightness',tabIndex:0,role:'slider','aria-label':'Luminance','aria-valuemin':0,'aria-valuemax':240,'aria-orientation':'vertical'},lightMarker);
 const preview=el('div',{class:'preference-color-preview','aria-label':'Selected color'}),hex=el('input',{type:'text',maxLength:7,value:selected,'aria-label':'Hex color',class:'preference-color-hex'});
 const fields={};
 const number=(name,caption,max)=>{
  const input=el('input',{type:'number',min:0,max,step:1,'aria-label':name});fields[name]=input;
  input.addEventListener('input',()=>{
   if(input.value==='')return;
   if(['Red','Green','Blue'].includes(name))choose(rgbHex(['Red','Green','Blue'].map(key=>fields[key].value)));
   else{hsl={h:boundedColorNumber(fields.Hue.value,239),s:boundedColorNumber(fields.Saturation.value,240),l:boundedColorNumber(fields.Luminosity.value,240)};choose(rgbHex(hslRGB(hsl)),true);}
  });
  input.addEventListener('blur',paint);
  return el('label',{},caption,input);
 };
 const hslFields=el('div',{class:'preference-color-numbers'},number('Hue','Hue:',239),number('Saturation','Sat:',240),number('Luminosity','Lum:',240));
 const rgbFields=el('div',{class:'preference-color-numbers'},number('Red','Red:',255),number('Green','Green:',255),number('Blue','Blue:',255));
 const ok=el('button',{class:'xp-button',type:'button',text:'OK',onclick:()=>{
  if(hex.getAttribute('aria-invalid')==='true'){hex.focus();return;}
  onChoose(selected);wm.close(id);
 }});
 const swatches=[];
 function swatch(value,index,group){
  const node=el('button',{type:'button',class:'preference-color-swatch','aria-label':`${group} color ${index+1}: ${value}`,'aria-pressed':'false',onclick:()=>{
   if(group==='Custom')customIndex=index;choose(node.dataset.color);
  }});node.dataset.color=value;node.style.backgroundColor=value;swatches.push(node);return node;
 }
 BASIC_COLORS.forEach((value,index)=>basicGrid.append(swatch(value,index,'Basic')));
 custom.forEach((value,index)=>customGrid.append(swatch(value,index,'Custom')));
 function paint(){
  const rgb=colorRGB(selected);
  ['Red','Green','Blue'].forEach((key,index)=>{fields[key].value=String(rgb[index]);});
  fields.Hue.value=String(Math.min(239,Math.round(hsl.h)));fields.Saturation.value=String(Math.round(hsl.s));fields.Luminosity.value=String(Math.round(hsl.l));
  hex.value=selected;hex.removeAttribute('aria-invalid');ok.disabled=false;preview.style.backgroundColor=selected;preview.setAttribute('aria-label','Selected color '+selected);
  for(const node of swatches){const pressed=String(node.dataset.color===selected);if(node.getAttribute('aria-pressed')!==pressed)node.setAttribute('aria-pressed',pressed);}
  marker.style.left=(hsl.h/240*100)+'%';marker.style.top=((1-hsl.s/240)*100)+'%';
  lightMarker.style.top=((1-hsl.l/240)*100)+'%';lightness.style.setProperty('--picker-midpoint',rgbHex(hslRGB({...hsl,l:120})));
  plane.setAttribute('aria-valuenow',String(Math.min(239,Math.round(hsl.h))));plane.setAttribute('aria-valuetext',`Hue ${Math.round(hsl.h)}, saturation ${Math.round(hsl.s)}`);
  lightness.setAttribute('aria-valuenow',String(Math.round(hsl.l)));
 }
 function choose(value,keepHSL=false){selected=colorHex(value);if(!keepHSL)hsl=rgbHSL(colorRGB(selected),hsl.h);paint();}
 function drag(node,move){
  let pointer=null;
  const update=event=>{const rect=node.getBoundingClientRect();move(boundedColorNumber((event.clientX-rect.left)/Math.max(1,rect.width),1),boundedColorNumber((event.clientY-rect.top)/Math.max(1,rect.height),1));choose(rgbHex(hslRGB(hsl)),true);};
  node.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();node.focus();pointer=event.pointerId;node.setPointerCapture(pointer);update(event);});
  node.addEventListener('pointermove',event=>{if(pointer===event.pointerId)update(event);});
  node.addEventListener('pointerup',event=>{if(pointer!==event.pointerId)return;update(event);pointer=null;if(node.hasPointerCapture(event.pointerId))node.releasePointerCapture(event.pointerId);});
  node.addEventListener('lostpointercapture',()=>pointer=null);
  node.addEventListener('pointercancel',()=>pointer=null);
 }
 drag(plane,(x,y)=>{hsl.h=Math.min(239,x*240);hsl.s=(1-y)*240;});
 drag(lightness,(_x,y)=>{hsl.l=(1-y)*240;});
 plane.addEventListener('keydown',event=>{
  const step=event.shiftKey?10:1;
  if(event.key==='ArrowLeft')hsl.h=boundedColorNumber(hsl.h-step,239);
  else if(event.key==='ArrowRight')hsl.h=boundedColorNumber(hsl.h+step,239);
  else if(event.key==='ArrowUp')hsl.s=boundedColorNumber(hsl.s+step,240);
  else if(event.key==='ArrowDown')hsl.s=boundedColorNumber(hsl.s-step,240);
  else return;
  event.preventDefault();event.stopPropagation();choose(rgbHex(hslRGB(hsl)),true);
 });
 lightness.addEventListener('keydown',event=>{
  const step=event.shiftKey?10:1;
  if(event.key==='ArrowUp'||event.key==='ArrowRight')hsl.l=boundedColorNumber(hsl.l+step,240);
  else if(event.key==='ArrowDown'||event.key==='ArrowLeft')hsl.l=boundedColorNumber(hsl.l-step,240);
  else if(event.key==='Home')hsl.l=240;
  else if(event.key==='End')hsl.l=0;
  else return;
  event.preventDefault();event.stopPropagation();choose(rgbHex(hslRGB(hsl)),true);
 });
 hex.addEventListener('input',()=>{
  const valid=/^#[0-9a-f]{6}$/i.test(hex.value);hex.setAttribute('aria-invalid',String(!valid));ok.disabled=!valid;
  if(valid)choose(hex.value);
 });
 const add=el('button',{class:'xp-button',type:'button',text:'Add to Custom Colors',onclick:()=>{
  custom[customIndex]=selected;const node=customGrid.children[customIndex];node.dataset.color=selected;node.style.backgroundColor=selected;node.setAttribute('aria-label',`Custom color ${customIndex+1}: ${selected}`);
  customIndex=(customIndex+1)%16;onCustomColors([...custom]);paint();
 }});
 const cancel=el('button',{class:'xp-button',type:'button',text:'Cancel',onclick:()=>wm.close(id)});
 const left=el('div',{class:'preference-color-left'},el('label',{text:'Basic colors:'}),basicGrid,el('label',{text:'Custom colors:'}),customGrid,
  el('div',{class:'preference-color-target',text:label}),el('div',{class:'preference-color-actions'},ok,cancel));
 const right=el('div',{class:'preference-color-right'},el('div',{class:'preference-color-gradients'},plane,lightness),
  el('div',{class:'preference-color-values'},el('div',{class:'preference-color-preview-wrap'},preview,el('span',{text:'Color | Solid'})),hslFields,rgbFields),
  el('label',{class:'preference-color-hex-row'},'Hex:',hex),add);
 const layout=el('div',{class:'preference-color-layout'},left,right);
 layout.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input')){event.preventDefault();ok.click();}});
 w.content.append(layout);paint();fitDialogContent(wm,w,layout,{preferredWidth:462});
 hex.focus();hex.select();return w;
}
