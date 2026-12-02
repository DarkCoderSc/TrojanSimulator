import {el,setHint} from './controls.js';

// Geometry and glyph indices come from the recovered Capture DFM. The original
// RxSlider thumb/ruler bitmaps are used by CSS, with Delphi's colour key removed.
export function createScreenCaptureView(w,data,handlers={}){
 const invoke=(name,...args)=>handlers[name]?.(...args);
 const root=el('div',{class:'capture-view','data-font':'sans'});
 const toolbar=el('div',{class:'capture-toolbar'});
 const tools=el('div',{class:'capture-tools'});
 const icons=data.lists['Main.ImageList1'];
 const glyph=(index,label,action,control)=>{
  const image=el('img',{src:icons[index].url,width:16,height:16,alt:'',draggable:false});
  const button=setHint(el('button',{class:'retro-button capture-tool',type:'button','aria-label':label,'data-control':control,onclick:()=>invoke(action)},image),label);
  tools.append(button);return {button,image};
 };
 const toggle=glyph(42,'enable/disable screen capture','toggle','ToolbarButton9713');
 glyph(54,'full screen capture','full','ToolbarButton972');
 const settings=glyph(52,'capture settings','settings','ToolbarButton971');
 const range=(name,label,min,max,value,handler)=>{
  const input=setHint(el('input',{class:'capture-slider',type:'range',min,max,value,step:1,'aria-label':label,'data-control':name,oninput:event=>invoke(handler,Number(event.target.value))}),label);
  return input;
 };
 const interval=range('RxSlider1','interval in seconds',0,60,60,'interval');
 const intervalLabel=el('span',{class:'capture-interval-label',text:'interval: 60 sec.'});
 const intervalGroup=el('div',{class:'capture-interval'},intervalLabel,interval);
 const remaining=setHint(el('span',{class:'capture-remaining',text:'[ na ]','data-control':'Label2'}),'the number of seconds left until the next capture');
 const progressText=el('span',{class:'capture-progress-text',text:'0%'});
 const progressFill=el('span',{class:'capture-progress-fill'});
 const progress=setHint(el('div',{class:'capture-progress',role:'progressbar','aria-label':'preview capture progress bar','aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':'0','data-control':'Gauge1'},progressFill,progressText),'preview capture progress bar');
 toolbar.append(tools,intervalGroup,remaining,progress);
 const canvas=el('canvas',{class:'capture-canvas',width:800,height:600,'aria-label':'Simulated Windows XP screen capture',tabIndex:0});
 canvas.addEventListener('click',event=>invoke('click',event,canvas));
 canvas.addEventListener('keydown',event=>invoke('key',event));
 const screen=el('div',{class:'capture-screen'},canvas);
 const panel=el('div',{class:'capture-settings',hidden:true,'data-control':'Panel2'});
 const fullQuality=range('RxSlider2','full screen capture quality\n[faster]  ->  [better quality]',1,100,45,'fullQuality');
 const previewQuality=range('RxSlider3','preview capture quality\n[faster]  ->  [better quality]',1,100,8,'previewQuality');
 const quality=el('div',{class:'capture-quality'},
  el('label',{class:'capture-quality-row'},el('span',{text:'full screen quality:'}),fullQuality),
  el('label',{class:'capture-quality-row'},el('span',{text:'preview quality:'}),previewQuality));
 const mouse=el('input',{type:'checkbox',onchange:event=>invoke('mouseClicks',event.target.checked)});
 const mouseLabel=setHint(el('label',{class:'capture-check','data-control':'FlatCheckBox2'},mouse,el('span',{text:'enable mouse clicks'})),'enable mouse clicks [clicking on the image sends a click to this simulated screen]');
 const multiple=el('input',{type:'checkbox',checked:true,disabled:true});
 const multipleLabel=el('label',{class:'capture-check capture-check-disabled','data-control':'FlatCheckBox3'},multiple,el('span',{text:'save multiple files'}));
 panel.append(quality,el('div',{class:'capture-checks'},mouseLabel,multipleLabel));
 root.append(toolbar,screen,panel);
 w.node.classList.add('client-screen-capture');w.node.dataset.form='Capture';
 w.content.replaceChildren(root);w.onResize=()=>{};
 const setValue=(input,value)=>{if(Number(input.value)!==value)input.value=String(value);};
 const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
 return {
  canvas,root,
  update(state){
   const enabled=!!state.enabled,expanded=!!state.settings;
   const icon=icons[enabled?51:42].url;if(toggle.image.getAttribute('src')!==icon)toggle.image.src=icon;
   toggle.button.setAttribute('aria-pressed',String(enabled));
   settings.button.setAttribute('aria-expanded',String(expanded));
   panel.hidden=!expanded;
   setText(intervalLabel,state.interval===0?'interval: live':`interval: ${state.interval??60} sec.`);
   setValue(interval,state.interval??60);setValue(fullQuality,state.fullQuality??45);setValue(previewQuality,state.previewQuality??8);
   setText(remaining,enabled?(state.interval===0?'[ live ]':Number.isFinite(state.remaining)?`[ ${Math.max(0,Math.ceil(state.remaining))} ]`:'[ na ]'):'[ na ]');
   const percent=Math.max(0,Math.min(100,Math.round(Number(state.progress)||0)));
   setText(progressText,percent+'%');progress.setAttribute('aria-valuenow',String(percent));progressFill.style.width=percent+'%';
   mouse.checked=!!state.mouseClicks;
   multiple.checked=true;multiple.disabled=true;
   canvas.classList.toggle('capture-clicks-enabled',!!state.mouseClicks);
  },
  dispose(){root.remove();},
  destroy(){root.remove();}
 };
}
