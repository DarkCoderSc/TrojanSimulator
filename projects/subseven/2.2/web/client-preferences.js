import {writePreference} from '/shared/preferences.js';
import {el,button,setHint} from './controls.js';
import {enhanceFlatCombo,enhanceFlatSpin} from './flat-controls.js';
import {COLOR_GROUPS,COLOR_SCHEMES,normalizePalette,schemeFor,customSwatches,Sub7Appearance} from './color-schemes.js';
import {openPreferenceColorPicker} from './preference-color-picker.js';
import {installThemedLogoFilters} from './themed-logo.js';

export function createClientAppearance(){
 installThemedLogoFilters();
 return new Sub7Appearance({root:document.documentElement,storage:{getItem:key=>localStorage.getItem(key),setItem:writePreference}});
}

export function openColorPreferences(client,appearance){
 const {wm}=client,id='client-window-Preferences';
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 const height=Math.min(456,Math.max(250,wm.stage.clientHeight-16)),width=Math.min(490,Math.max(280,wm.stage.clientWidth-16));
 const w=wm.open({id,title:'preferences',width,height,icon:client.data.icons['16'],className:'client-secondary sub7-color-preferences',minimize:false,form:'Preferences',
  onClose:()=>appearance.cancel()});
 w.form='Preferences';w.node.dataset.form='Preferences';
 let draft={...appearance.colors},custom=appearance.custom&&{...appearance.custom};
 const frame=el('div',{class:'color-preferences-frame','aria-hidden':'true'});
 const tabs=el('div',{class:'color-preferences-tabs',role:'tablist','aria-label':'Preferences'},el('button',{class:'color-preferences-tab',type:'button',role:'tab','aria-selected':'true',text:'colors'}));
 const select=el('select',{class:'vcl-edit','aria-label':'Color scheme'},...COLOR_SCHEMES.map(s=>el('option',{value:s.id,text:s.name})),el('option',{value:'custom',text:'Custom'}));
 const customOption=select.lastElementChild;
 const note=el('span',{class:'color-preferences-note',text:'Appearance updates immediately in Sub7. Apply to keep it.'});
 const defaults=button('Default',()=>choose(COLOR_SCHEMES[0].colors),{'aria-label':'Restore Sub7 Fatsie colors'});
 const top=el('div',{class:'color-preferences-top'},el('label',{},'Color scheme:',select),defaults,note);
 const settings=el('div',{class:'color-preferences-settings xp-scrollable','aria-label':'Customize Sub7 colors'}),swatches=new Map();
 const titleGradient=el('input',{type:'checkbox','aria-label':'Title gradient',onchange:()=>choose({...draft,titleGradient:titleGradient.checked})});
 const frameWidth=el('input',{class:'vcl-edit',type:'number',min:1,max:4,step:1,'aria-label':'Window border width'});
 Object.assign(frameWidth.style,{position:'absolute',left:'0px',top:'0px',width:'79px',height:'19px'});
 const updateFrameWidth=()=>choose({...draft,frameWidth:frameWidth.value===''?draft.frameWidth:Number(frameWidth.value)});
 frameWidth.addEventListener('input',()=>{if(frameWidth.value!=='')updateFrameWidth();});
 frameWidth.addEventListener('change',updateFrameWidth);
 const innerBorderWidth=el('input',{class:'vcl-edit',type:'number',min:1,max:4,step:1,'aria-label':'Inner border width'});
 Object.assign(innerBorderWidth.style,{position:'absolute',left:'0px',top:'0px',width:'79px',height:'19px'});
 setHint(innerBorderWidth,'Controls window gutters and toolbar bottom dividers.');
 const updateInnerWidth=()=>choose({...draft,innerBorderWidth:innerBorderWidth.value===''?draft.innerBorderWidth:Number(innerBorderWidth.value)});
 innerBorderWidth.addEventListener('input',()=>{if(innerBorderWidth.value!=='')updateInnerWidth();});
 innerBorderWidth.addEventListener('change',updateInnerWidth);
 const mainInnerBorderWidth=el('input',{class:'vcl-edit',type:'number',min:1,max:4,step:1,'aria-label':'Main window inset border width'});
 Object.assign(mainInnerBorderWidth.style,{position:'absolute',left:'0px',top:'0px',width:'79px',height:'19px'});
 setHint(mainInnerBorderWidth,'Controls only the main window inset below the caption and along its sides and bottom.');
 const updateMainInnerWidth=()=>choose({...draft,mainInnerBorderWidth:mainInnerBorderWidth.value===''?draft.mainInnerBorderWidth:Number(mainInnerBorderWidth.value)});
 mainInnerBorderWidth.addEventListener('input',()=>{if(mainInnerBorderWidth.value!=='')updateMainInnerWidth();});
 mainInnerBorderWidth.addEventListener('change',updateMainInnerWidth);
 const captionInsetWidth=el('input',{class:'vcl-edit',type:'number',min:0,max:4,step:1,'aria-label':'Caption inset band width'});
 Object.assign(captionInsetWidth.style,{position:'absolute',left:'0px',top:'0px',width:'79px',height:'19px'});
 setHint(captionInsetWidth,'Adds a framed inset only to caption bars. Set 0 to turn it off.');
 const updateCaptionInsetWidth=()=>choose({...draft,captionInsetWidth:captionInsetWidth.value===''?draft.captionInsetWidth:Number(captionInsetWidth.value)});
 captionInsetWidth.addEventListener('input',()=>{if(captionInsetWidth.value!=='')updateCaptionInsetWidth();});
 captionInsetWidth.addEventListener('change',updateCaptionInsetWidth);
 for(const group of COLOR_GROUPS){
  const fieldset=el('fieldset',{},el('legend',{text:group.name}));
  if(group.name==='Caption inset')fieldset.append(el('label',{class:'color-preferences-row'},el('span',{text:'Band width (0 = off)'}),el('span',{class:'color-preferences-width'},captionInsetWidth)));
  for(const [key,label]of group.fields){
   // Retain frameInset in saved palettes for compatibility, but the removed
   // inner frame stroke no longer has an editable appearance setting.
   if(key==='frameInset')continue;
   const sample=button('',()=>openPreferenceColorPicker(client,{color:draft[key],label,customColors:appearance.swatches,
    onCustomColors:colors=>{appearance.swatches=customSwatches(colors);sync();wm.changed?.();},
    onChoose:color=>choose({...draft,[key]:color})}),{class:'color-preferences-swatch','aria-label':'Change '+label.toLowerCase()});
   sample.append(el('span',{class:'color-swatch-chip'}),el('span',{class:'color-swatch-value'}));
   const caption=el('span',{text:label});fieldset.append(el('div',{class:'color-preferences-row'},caption,sample));swatches.set(key,sample);
   if(key==='title')fieldset.append(el('label',{class:'vcl-check color-preferences-gradient'},titleGradient,el('span',{text:'Title gradient'})));
   if(key==='frame')fieldset.append(el('label',{class:'color-preferences-row'},el('span',{text:'Frame width (px)'}),el('span',{class:'color-preferences-width'},frameWidth)));
   if(key==='separator')fieldset.append(
    el('label',{class:'color-preferences-row'},el('span',{text:'Inner border (px)'}),el('span',{class:'color-preferences-width'},innerBorderWidth)),
    el('label',{class:'color-preferences-row'},el('span',{text:'Main inset (px)'}),el('span',{class:'color-preferences-width'},mainInnerBorderWidth)));
  }
  settings.append(fieldset);
 }
 const state=el('span',{class:'color-preferences-state',role:'status'});
 const apply=()=>{appearance.commit();if(schemeFor(draft)==='custom')custom={...draft};sync();wm.changed?.();};
 const applyButton=button('apply',apply);
 const actions=el('div',{class:'color-preferences-actions'},state,applyButton,button('ok',()=>{apply();wm.close(id);}),button('cancel',()=>wm.close(id)));
 const sync=()=>{
  const scheme=schemeFor(draft);select.value=scheme;customOption.disabled=!custom&&scheme!=='custom';
  titleGradient.checked=!!draft.titleGradient;
  frameWidth.value=String(draft.frameWidth);
  innerBorderWidth.value=String(draft.innerBorderWidth);
  mainInnerBorderWidth.value=String(draft.mainInnerBorderWidth);
  captionInsetWidth.value=String(draft.captionInsetWidth);
  for(const [key,node]of swatches){node.firstElementChild.style.backgroundColor=draft[key];node.lastElementChild.textContent=draft[key].toUpperCase();node.setAttribute('aria-description',draft[key]);if(key==='titleEnd')node.disabled=!draft.titleGradient;}
  const changed=appearance.dirty();
  applyButton.disabled=!changed;state.textContent=changed?'Unsaved preview':'Colors saved';
 };
 function choose(colors){
  if(schemeFor(draft)==='custom')custom={...draft};
  draft=appearance.preview(colors);sync();
 }
 select.addEventListener('change',()=>choose(COLOR_SCHEMES.find(s=>s.id===select.value)?.colors||custom||draft));
 w.content.append(frame,tabs,top,settings,actions);
 (w.disposers??=[]).push(enhanceFlatCombo(select,{itemHeight:17,dropDownCount:Math.min(9,COLOR_SCHEMES.length+1)}),enhanceFlatSpin(frameWidth),enhanceFlatSpin(innerBorderWidth),enhanceFlatSpin(mainInnerBorderWidth),enhanceFlatSpin(captionInsetWidth));
 w.sessionCapture=()=>({draft,custom,swatches:appearance.swatches,scroll:settings.scrollTop});
 w.sessionRestore=s=>{custom=s?.custom?normalizePalette(s.custom):custom;appearance.swatches=customSwatches(s?.swatches||appearance.committedSwatches);draft=appearance.preview(s?.draft||appearance.committed);sync();settings.scrollTop=Math.max(0,Math.min(1000,Number(s?.scroll)||0));};
 w.content.addEventListener('keydown',event=>{if(event.key==='Escape'&&!wm.stage.inert&&!w.node.classList.contains('blocked')){event.preventDefault();wm.close(id);}});
 sync();return w;
}
