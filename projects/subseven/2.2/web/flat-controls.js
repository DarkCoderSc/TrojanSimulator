// Keep real select/number elements as the field API (including session restore).
// Only their presentation is replaced; no operating-system popup is involved.
let activeCombo=null,comboSequence=0;

function flatColor(value){
 const named={clBlack:'#000000',clWhite:'#ffffff',clGray:'#808080',clSilver:'#c0c0c0',clRed:'#ff0000',clYellow:'#ffff00',clBlue:'#0000ff',clLime:'#00ff00',clGreen:'#008000',clNavy:'#000080',clTeal:'#008080',clPurple:'#800080',clFuchsia:'#ff00ff',clAqua:'#00ffff',clMaroon:'#800000',clOlive:'#808000',clWindow:'#ffffff',clBtnFace:'#d4d0c8',clWindowText:'#000000'};
 if(Object.hasOwn(named,value))return named[value];
 if(Number.isInteger(value)&&value>=0&&value<=0xffffff)return '#'+[value&255,(value>>8)&255,(value>>16)&255].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
function applyFlatColors(element,properties){
 for(const [property,variable] of [['ColorBorder','--flat-border'],['ColorFocused','--flat-focused']]){const color=flatColor(properties[property]);if(color)element.style.setProperty(variable,color);}
}

export function enhanceFlatCombo(select,{itemHeight=13,dropDownCount=8,properties={}}={}){
 if(select.flatControl)return select.flatControl.dispose;
 applyFlatColors(select,properties);
 select.classList.add('vcl-flat-combo');
 select.setAttribute('aria-haspopup','listbox');select.setAttribute('aria-expanded','false');
 let popup=null,active=-1,frame=0,search='',searchAt=0,lastGeometry='';
 const id='sub7-flat-combo-'+(++comboSequence);
 const available=()=>[...select.options].map((option,index)=>!option.disabled&&!option.hidden&&!option.parentElement?.disabled?index:-1).filter(index=>index>=0);
 const close=()=>{
  if(!popup)return;
  popup.remove();popup=null;cancelAnimationFrame(frame);lastGeometry='';search='';
  select.setAttribute('aria-expanded','false');select.removeAttribute('aria-controls');select.removeAttribute('aria-activedescendant');
  document.removeEventListener('pointerdown',outside,true);document.removeEventListener('focusin',outside,true);
  window.removeEventListener('blur',close);if(activeCombo===close)activeCombo=null;
 };
 const outside=event=>{if(event.target!==select&&!popup?.contains(event.target))close();};
 const choose=index=>{
  const option=select.options[index];if(select.disabled||!option||!available().includes(index))return;
  const changed=select.selectedIndex!==index;select.selectedIndex=index;
  if(changed){select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));}
 };
 const highlight=(index,scroll=true)=>{
  active=index;if(!popup)return;
  for(const row of popup.children){const selected=Number(row.dataset.index)===index;row.classList.toggle('active',selected);row.setAttribute('aria-selected',String(selected));}
  const row=popup.querySelector(`[data-index="${index}"]`);
  if(row){select.setAttribute('aria-activedescendant',row.id);if(scroll){if(row.offsetTop<popup.scrollTop)popup.scrollTop=row.offsetTop;else if(row.offsetTop+row.offsetHeight>popup.scrollTop+popup.clientHeight)popup.scrollTop=row.offsetTop+row.offsetHeight-popup.clientHeight;}}
 };
 const rebuild=()=>{
  if(!popup)return;
  popup.replaceChildren(...[...select.options].filter(option=>!option.hidden).map(option=>{
   const row=document.createElement('div'),index=option.index;
   row.className='vcl-flat-combo-option';row.id=id+'-'+index;row.dataset.index=index;
   row.setAttribute('role','option');row.textContent=option.label;
   const disabled=option.disabled||!!option.parentElement?.disabled;row.setAttribute('aria-disabled',String(disabled));
   // Hover previews the pointer's candidate; only click/Enter commits it.
   row.addEventListener('pointermove',event=>{
    if(event.pointerType!=='touch'&&!disabled&&active!==index)highlight(index,false);
   });
   row.addEventListener('pointerdown',event=>event.preventDefault());
   row.addEventListener('click',()=>{if(!disabled){choose(index);close();select.focus({preventScroll:true});}});
   return row;
  }));
  if(!available().includes(active))active=available().includes(select.selectedIndex)?select.selectedIndex:available()[0]??-1;
  highlight(active);
 };
 const position=()=>{
  if(!popup)return;
  const rect=select.getBoundingClientRect();
  if(!select.isConnected||select.disabled||select.closest('[inert]')||!rect.width||!rect.height){close();return;}
  const scale=rect.width/(select.offsetWidth||rect.width),font=getComputedStyle(select);
  // The popup is portalled to body. Carry its field's resolved palette so
  // alternate-area combos retain their colors, including live theme edits.
  const palette=['--sub7-input','--sub7-input-text','--sub7-border','--sub7-focus','--sub7-disabled'].map(name=>[name,font.getPropertyValue(name).trim()]);
  const count=Math.max(1,Math.min(dropDownCount,[...select.options].filter(option=>!option.hidden).length));
  const rowHeight=Math.max(13,itemHeight),logicalHeight=count*rowHeight+2;
  const maxHeight=Math.min(logicalHeight,(innerHeight-4)/scale);
  const left=Math.max(0,Math.min(rect.left,innerWidth-rect.width)),below=rect.bottom+maxHeight*scale;
  const top=below>innerHeight&&rect.top>=maxHeight*scale?rect.top-maxHeight*scale:Math.max(0,Math.min(rect.bottom,innerHeight-maxHeight*scale));
  const geometry=[left,top,rect.width,scale,maxHeight,font.fontFamily,font.fontSize,font.fontWeight,font.letterSpacing,font.fontStyle,font.webkitFontSmoothing,font.webkitTextStrokeWidth,...palette.map(([,value])=>value)].join('|');
  if(geometry!==lastGeometry){
   Object.assign(popup.style,{left:left+'px',top:top+'px',width:select.offsetWidth+'px',height:maxHeight+'px',transform:`scale(${scale})`,fontFamily:font.fontFamily,fontSize:font.fontSize,fontWeight:font.fontWeight,fontStyle:font.fontStyle,letterSpacing:font.letterSpacing,webkitFontSmoothing:font.webkitFontSmoothing,webkitTextStrokeWidth:font.webkitTextStrokeWidth,textShadow:font.textShadow});
   popup.style.setProperty('--flat-item-height',rowHeight+'px');
   for(const [name,value] of palette){if(value)popup.style.setProperty(name,value);else popup.style.removeProperty(name);}
   lastGeometry=geometry;
  }
  // Follow moving/scaled windows, but never dismiss for another control's scroll.
  frame=requestAnimationFrame(position);
 };
 const open=()=>{
  if(select.disabled||!select.isConnected)return;
  activeCombo?.();activeCombo=close;
  popup=document.createElement('div');popup.className='vcl-flat-combo-popup';popup.id=id;popup.setAttribute('role','listbox');
  popup.setAttribute('aria-label',select.getAttribute('aria-label')||'Options');
  active=select.selectedIndex;search='';document.body.append(popup);rebuild();position();highlight(active);
  select.setAttribute('aria-expanded','true');select.setAttribute('aria-controls',id);
  document.addEventListener('pointerdown',outside,true);document.addEventListener('focusin',outside,true);window.addEventListener('blur',close);
 };
 const pointer=event=>{if(event.button!==0||select.disabled)return;event.preventDefault();select.focus({preventScroll:true});popup?close():open();};
 const click=event=>event.preventDefault();
 const keydown=event=>{
  if(select.disabled)return;
  const list=available(),current=list.indexOf(popup?active:select.selectedIndex);let next;
  if(event.key==='F4'||event.altKey&&['ArrowDown','ArrowUp'].includes(event.key)||event.key===' '){event.preventDefault();popup?close():open();return;}
  if(event.key==='Escape'&&popup){event.preventDefault();event.stopPropagation();close();return;}
  if(event.key==='Tab'){close();return;}
  if(event.key==='Enter'&&popup){event.preventDefault();event.stopPropagation();choose(active);close();return;}
  if(event.key==='ArrowDown')next=list[Math.min(list.length-1,current+1)];
  if(event.key==='ArrowUp')next=list[Math.max(0,current<0?list.length-1:current-1)];
  if(event.key==='Home')next=list[0];if(event.key==='End')next=list.at(-1);
  if(event.key==='PageDown')next=list[Math.min(list.length-1,Math.max(0,current)+dropDownCount)];
  if(event.key==='PageUp')next=list[Math.max(0,current-dropDownCount)];
  if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
   const now=performance.now();search=now-searchAt>900?event.key:search+event.key;searchAt=now;
   const term=search.toLocaleLowerCase(),repeat=[...term].every(char=>char===term[0]);
   const order=repeat?[...list.slice(current+1),...list.slice(0,current+1)]:list;
   next=order.find(index=>select.options[index].label.toLocaleLowerCase().startsWith(repeat?term[0]:term));
   event.preventDefault();
  }
  if(next!==undefined){event.preventDefault();popup?highlight(next):choose(next);}
 };
 const changed=()=>{if(popup)highlight(select.selectedIndex);};
 const observer=new MutationObserver(records=>{if(select.disabled){close();return;}if(popup&&records.some(record=>record.type!=='attributes'||record.target!==select))rebuild();});
 observer.observe(select,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','hidden','label','value','selected']});
 select.addEventListener('pointerdown',pointer);select.addEventListener('click',click);select.addEventListener('keydown',keydown);select.addEventListener('change',changed);
 const dispose=()=>{close();observer.disconnect();select.removeEventListener('pointerdown',pointer);select.removeEventListener('click',click);select.removeEventListener('keydown',keydown);select.removeEventListener('change',changed);delete select.flatControl;};
 select.flatControl={open,close,dispose};return dispose;
}

export function enhanceFlatSpin(input,properties={}){
 if(input.flatControl)return input.flatControl.dispose;
 applyFlatColors(input,properties);
 input.classList.add('vcl-flat-spin','vcl-spin-input');
 const arrows=document.createElement('span');arrows.className='vcl-flat-spin-buttons vcl-spin-arrows';arrows.setAttribute('aria-hidden','false');
 let repeatTimer=0,repeatInterval=0;
 let lastValue=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:0;
 const normalize=event=>{
  const minimum=parseFloat(input.min),maximum=parseFloat(input.max),before=input.value;
  let value=Number.isFinite(input.valueAsNumber)?Math.trunc(input.valueAsNumber):lastValue;
  if(Number.isFinite(minimum))value=Math.max(minimum,value);if(Number.isFinite(maximum))value=Math.min(maximum,value);
  lastValue=value;input.value=String(value);
  if(input.value!==before){input.dispatchEvent(new Event('input',{bubbles:true}));if(event.type==='blur')input.dispatchEvent(new Event('change',{bubbles:true}));}
 };
 const stop=()=>{clearTimeout(repeatTimer);clearInterval(repeatInterval);repeatTimer=repeatInterval=0;window.removeEventListener('blur',stop);};
 const step=direction=>{
  if(input.disabled)return;const before=input.value;
  // stepUp/down obey native min, max and increment without writing invalid text.
  direction>0?input.stepUp():input.stepDown();input.focus({preventScroll:true});
  if(input.value!==before){input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
 };
 for(const direction of [1,-1]){
  const control=document.createElement('button');control.type='button';control.tabIndex=-1;control.className='vcl-spin-step '+(direction>0?'up':'down');
  control.dataset.direction=direction;
  control.addEventListener('pointerdown',event=>{
   if(event.button!==0||input.disabled)return;event.preventDefault();stop();step(direction);control.setPointerCapture?.(event.pointerId);window.addEventListener('blur',stop);
   repeatTimer=setTimeout(()=>{repeatInterval=setInterval(()=>step(direction),80);},400);
  });
  control.addEventListener('pointerup',stop);control.addEventListener('pointercancel',stop);control.addEventListener('lostpointercapture',stop);
  control.addEventListener('click',event=>{event.preventDefault();if(event.detail===0)step(direction);});arrows.append(control);
 }
 input.after(arrows);
 const update=()=>{
  const x=parseFloat(input.style.left)||0,y=parseFloat(input.style.top)||0,width=parseFloat(input.style.width)||input.offsetWidth,height=parseFloat(input.style.height)||input.offsetHeight;
  Object.assign(arrows.style,{position:'absolute',left:(x+width-24)+'px',top:(y+2)+'px',width:'22px',height:Math.max(12,height-4)+'px'});
  arrows.style.setProperty('--flat-border',input.style.getPropertyValue('--flat-border')||'#808080');
  if(input.dataset.hint)arrows.dataset.hint=input.dataset.hint;else delete arrows.dataset.hint;
  arrows.hidden=input.hidden;
  for(const control of arrows.children){control.disabled=input.disabled;control.setAttribute('aria-label',(control.dataset.direction==='1'?'Increase ':'Decrease ')+(input.getAttribute('aria-label')||'value'));}
  if(input.disabled)stop();
 };
 const observer=new MutationObserver(update);observer.observe(input,{attributes:true,attributeFilter:['style','hidden','disabled','aria-label','data-hint']});update();
 input.addEventListener('change',normalize);input.addEventListener('blur',normalize);
 const dispose=()=>{stop();observer.disconnect();input.removeEventListener('change',normalize);input.removeEventListener('blur',normalize);arrows.remove();delete input.flatControl;};
 input.flatControl={dispose};return dispose;
}
