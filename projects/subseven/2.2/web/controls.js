import {el} from '/shared/dom.js';
import {installListColumns} from './list-columns.js';
import {setHint} from './hints.js';
import {enhanceFlatCombo,enhanceFlatSpin} from './flat-controls.js';
export {setHint};
export {el};
export function place(n,x,y,w,h){Object.assign(n.style,{position:'absolute',left:x+'px',top:y+'px',width:w+'px',height:h+'px'});return n;}
// One outer frame pixel plus two inner separator pixels. The caption's
// bottom stroke supplies one of the two pixels above the content.
export function frameArea(width,height){
 const value=Number(document.documentElement?.dataset?.sub7InnerBorderWidth),border=Number.isFinite(value)&&value>=1&&value<=4?Math.round(value):2,edge=1+border;
 return {left:edge,top:19+border,right:edge,bottom:edge,width:width-edge*2,height:height-20-border*2,border,toolbarBottom:48,bodyTop:48+border};
}
// A surface describes what a control displays, independently of the Delphi
// widget that originally implemented it. Original paint remains an explicit
// exception; neither annotation changes the recovered geometry or behavior.
export function surface(element,role,originalRole){
 element.dataset.sub7Surface=role;
 if(originalRole)element.dataset.sub7OriginalSurface=originalRole;
 else delete element.dataset.sub7OriginalSurface;
 return element;
}
export const button=(text,action,extra={})=>{const {title,...attrs}=extra;return setHint(el('button',{class:'retro-button',text,onclick:action,type:'button',...attrs}),title);};
export function menu(items,anchor,{theme,point}={}){
 const previous=document.querySelector('.popup-menu'),sameAnchor=previous?.menuAnchor===anchor;
 previous?.dismiss();if(sameAnchor&&!point)return;
 const owner=anchor.closest('.retro-window');
 theme??=owner?'sub7':'utility';
 const scale=owner?owner.getBoundingClientRect().width/owner.offsetWidth:1;
 // Popups live under body, outside their originating window. Retain explicit
 // project ownership even when a Sub7 form (S.I.N.) uses the XP menu variant.
 const box=el('div',{class:'popup-menu menu-'+theme+(owner?.classList.contains('sub7-window')?' sub7-owned-menu':''),role:'menu',tabIndex:-1}),isButton=anchor.matches('button');
 const outside=e=>{if(!box.contains(e.target)&&!(isButton&&!point&&anchor.contains(e.target)))box.dismiss();};
 const buttons=[];let active=-1;
 const focusItem=index=>{active=index;buttons.forEach((b,i)=>b.classList.toggle('menu-active',i===index));buttons[index]?.focus({preventScroll:true});};
 box.menuAnchor=anchor;
 box.dismiss=()=>{box.remove();document.removeEventListener('pointerdown',outside,true);if(isButton)anchor.setAttribute('aria-expanded','false');};
 for(const item of items){
  if(item==='-'){box.append(el('hr',{role:'separator'}));continue;}
  const radio=item.checked!==undefined;
  const b=button(item.label,()=>{box.dismiss();item.action();},{class:'retro-button'+(radio?' menu-radio':''),role:radio?'menuitemradio':'menuitem','aria-checked':radio?String(item.checked):null,disabled:!!item.disabled,tabIndex:-1});
  const index=buttons.length;buttons.push(b);
  b.addEventListener('pointermove',()=>{if(!b.disabled&&active!==index)focusItem(index);});
  box.append(b);
 }
 box.addEventListener('keydown',event=>{
  const available=buttons.map((b,i)=>b.disabled?-1:i).filter(i=>i>=0);
  const current=available.indexOf(active);
  let next;
  if(event.key==='ArrowDown')next=available[(current+1)%available.length];
  if(event.key==='ArrowUp')next=current<0?available.at(-1):available[(current-1+available.length)%available.length];
  if(event.key==='Home')next=available[0];
  if(event.key==='End')next=available.at(-1);
  if(next!==undefined){event.preventDefault();event.stopPropagation();focusItem(next);}
  if(event.key==='Escape'||event.key==='Tab'){event.preventDefault();event.stopPropagation();box.dismiss();anchor.focus({preventScroll:true});}
 });
 document.body.append(box);box.style.transform=`scale(${scale})`;
 if(isButton){anchor.setAttribute('aria-haspopup','menu');anchor.setAttribute('aria-expanded','true');}
 const r=anchor.getBoundingClientRect();
 box.style.left=Math.max(0,Math.min(point?.x??r.left,innerWidth-box.offsetWidth*scale-4))+'px';
 box.style.top=Math.max(0,Math.min(point?.y??r.bottom,innerHeight-box.offsetHeight*scale-34))+'px';
 document.addEventListener('pointerdown',outside,true);
 box.focus({preventScroll:true});return box;
}

export {WindowManager} from './window-manager.js';

const nonvisual=/^(TSubForm|TImageList|TRxTrayIcon|TTimer|TWSocket|TFlatHint|TOpenDialog|TSaveDialog|TPopupMenu|TMenuItem|TOpenPictureDialog|TActionList)/;
function formFont(p,parent={name:'MS Sans Serif',size:11,weight:400,line:13}){
 const name=p['Font.Name']??parent.name,size=Math.abs(p['Font.Height']??parent.size);
 const family=name==='Courier New'?'courier':name==='Arial'?'arial':'sans';
 const line=p.TextHeight??(family==='courier'?(size===12?15:size+2):family==='arial'?size+3:size+2);
 return {name,size,family,line,weight:p['Font.Style']?(p['Font.Style'].includes('fsBold')?700:400):parent.weight};
}
function applyFont(element,font){
 element.dataset.font=font.family;
 const fallback=font.family==='courier'?'"Courier New",monospace':font.family==='arial'?'Arial,sans-serif':'"XP Tahoma",Tahoma,sans-serif';
 const face=`--font-${font.family}-${font.size}${font.weight>=700?'-bold':''}`;
 const spacing=font.family==='courier'?(Math.round(font.size*.6)-font.size*.6).toFixed(2)+'px':'0px';
 Object.assign(element.style,{fontFamily:`var(${face},${fallback})`,fontSize:font.size+'px',lineHeight:font.line+'px',fontWeight:String(font.weight),letterSpacing:`var(--retro-letter-spacing,${spacing})`});
}
// Normalize only the recovered frame-facing edges, before anchors are
// captured. Keep the source DFM immutable and retain internal separators.
// Descendants flush with an expanded panel follow that panel's new edge.
export function standardizeFormFrame(source,size={}){
 const form=structuredClone(source),frame=frameArea(form.p.ClientWidth,form.p.ClientHeight);
 const surfaceClass=/^(?:TPanel|TNotebook|TPage|TMemo|TRichEdit|TListView|TListBox|TTreeView|TfcTreeView|TFlatTabControl|TMd4TabbedList|TSplitter|TRxSplitter|TEdit|TFlatEdit|TGauge)$/;
 const isSurface=n=>surfaceClass.test(n.class)||n.class==='TLabel'&&n.p.Tag===1;
 function expandChildren(node,oldWidth,oldHeight){
  const dw=(node.p.Width??oldWidth)-oldWidth,dh=(node.p.Height??oldHeight)-oldHeight;
  if(!dw&&!dh)return;
  for(const child of node.children){
   if(nonvisual.test(child.class))continue;
   const p=child.p,width=p.Width,height=p.Height,anchors=p.Anchors||[],x=p.Left||0,y=p.Top||0;
   if(dw&&width!==undefined){
    if(anchors.includes('akRight')&&!anchors.includes('akLeft'))p.Left=x+dw;
    else if(isSurface(child)&&oldWidth-x-width<=1&&oldWidth-x-width>=0)p.Width=width+dw;
   }
   if(dh&&height!==undefined){
    if(anchors.includes('akBottom')&&!anchors.includes('akTop'))p.Top=y+dh;
    else if(isSurface(child)&&oldHeight-y-height<=1&&oldHeight-y-height>=0)p.Height=height+dh;
   }
   if(width!==undefined&&height!==undefined)expandChildren(child,width,height);
  }
 }
 const toolbarEdges=source.children.filter(n=>isSurface(n)&&n.p.Top===22).map(n=>({left:n.p.Left||0,right:(n.p.Left||0)+(n.p.Width||0),bottom:22+n.p.Height}));
 for(const child of form.children){
  const p=child.p,{Width:width,Height:height}=p;
  if(width===undefined||height===undefined)continue;
  const x=p.Left||0,y=p.Top||0,right=form.p.ClientWidth-x-width,bottom=form.p.ClientHeight-y-height;
  if(isSurface(child)){
  if(x===4){p.Left=frame.left;p.Width+=4-frame.left;}
  if(right===4)p.Width+=4-frame.right;
  if(y===22){p.Top=frame.top;p.Height+=22-frame.top;}
  if(y!==22&&toolbarEdges.some(edge=>edge.bottom+2===y&&x<edge.right&&x+width>edge.left)){p.Top=y+frame.border-2;p.Height-=frame.border-2;}
  const extra=document.documentElement?.dataset?.sub7WebcamBottomExtra==='0'?0:1;
  const bottomInset=form.name==='Webcam'?frame.bottom+extra:frame.bottom;
  if(bottom===4||bottom===5)p.Height+=bottom-bottomInset;
  }
  const anchors=p.Anchors||[],dx=(size.width??form.p.ClientWidth)-form.p.ClientWidth,dy=(size.height??form.p.ClientHeight)-form.p.ClientHeight;
  const left=anchors.includes('akLeft'),rightAnchor=anchors.includes('akRight'),top=anchors.includes('akTop'),bottomAnchor=anchors.includes('akBottom');
  if(rightAnchor&&!left)p.Left=(p.Left||0)+dx;
  if(left&&rightAnchor)p.Width+=dx;
  if(bottomAnchor&&!top)p.Top=(p.Top||0)+dy;
  if(top&&bottomAnchor)p.Height+=dy;
  expandChildren(child,width,height);
 }
 return form;
}
export function renderForm(w,form,appData,onAction,onChange=()=>{}){
 const sourceForm=form,geometry=new Map();
 form=standardizeFormFrame(sourceForm,{width:w.width,height:w.height});
 w.form=form.name;w.node.dataset.form=form.name;w.disposers??=[];const rootp=form.p,rootFont=formFont(rootp);applyFont(w.content,rootFont);
 function draw(n,parent,pw,ph,parentFont){if(nonvisual.test(n.class))return;const p=n.p,c=n.class,font=formFont(p,parentFont);let x=p.Left||0,y=p.Top||0,width=p.Width??pw,height=p.Height??ph;
  if(p.Align==='alTop'||p.Align==='alBottom'){x=0;width=pw;if(p.Align==='alBottom')y=ph-height;}
  let element;const caption=(p.Caption||'').replace(/\r\n?/g,'\n').replace(/&(?=\w)/g,'');
  if(c==='TLabel'){element=el('div',{class:'vcl-label',text:caption});if(p.WordWrap)element.style.whiteSpace='pre-wrap';if(p.Alignment==='taRightJustify')element.style.textAlign='right';if(p.Alignment==='taCenter'){element.style.textAlign='center';element.textContent=caption.trim();}if(p.Tag===1){element.classList.add('band');}if(p['Font.Style']?.includes('fsUnderline')){element.classList.add('modal-heading');element.textContent=caption.trim();}}
  else if(/Button|TOutlookBtn|TBitBtn/.test(c)&&!c.includes('Radio')){element=button(caption,e=>onAction(n,w,e));if(n.name.match(/^menu\d$/))element.classList.add('side-menu');if(p.Images&&p.ImageIndex!=null){let key=p.Images.includes('.')?p.Images:form.name+'.'+p.Images;const image=appData.lists[key]?.[p.ImageIndex];if(image){element.replaceChildren(el('img',{src:image.url,width:image.width,height:image.height,alt:''}));element.classList.add('glyph-button');}}else if(appData.pictures[n.path]?.length){const image=appData.pictures[n.path][0];element.prepend(el('img',{src:image.url,width:image.width,height:image.height,alt:''}));element.classList.add('glyph-caption');}if(c==='TToolbarButton97'&&p.DropdownAlways)element.classList.add('toolbar-dropdown');}
  else if(/CheckBox|RadioButton/.test(c)){element=el('label',{class:'vcl-check '+(c.includes('Radio')?'radio':'')});const input=el('input',{type:c.includes('Radio')?'radio':'checkbox',checked:!!p.Checked,name:w.id+'-'+(c.includes('Radio')?parent.dataset.path:'')});element.append(input,el('span',{text:caption}));input.addEventListener('change',()=>{onChange(n,w,input.checked);});element.input=input;}
  else if(c==='TFlatComboBox'){element=el('select',{class:'vcl-edit','aria-label':p.Hint||n.name},...(p['Items.Strings']||[]).map(text=>el('option',{text})));element.selectedIndex=p.ItemIndex??-1;if(p.Text&&[...element.options].some(option=>option.value===p.Text))element.value=p.Text;if(p.TabStop===false)element.tabIndex=-1;element.addEventListener('change',()=>onChange(n,w,element.value));}
  else if(/Edit/.test(c)&&!c.includes('Form')&&c!=='TRichEdit'){element=el('input',{class:'vcl-edit',type:p.PasswordChar?'password':c.includes('Integer')?'number':'text',value:p.Text??p.Value??'',readOnly:!!p.ReadOnly||p.EditorEnabled===false,autocomplete:'off','aria-label':p.Hint||n.name});if(c.includes('Integer')){if(p.MinValue!==0||p.MaxValue!==0){element.min=p.MinValue??0;element.max=p.MaxValue??99999999;}element.step=p.Increment??1;}element.addEventListener('input',()=>onChange(n,w,element.value));}
  else if(c==='TMemo'||c==='TRichEdit'){element=el('textarea',{class:'vcl-memo',value:(p['Lines.Strings']||[]).join('\n'),readOnly:!!p.ReadOnly,spellcheck:false,'aria-label':n.name});if(p.ScrollBars==='ssVertical'||p.ScrollBars==='ssBoth')element.style.overflowY='scroll';element.addEventListener('input',()=>onChange(n,w,element.value));}
  else if(c==='TListView'){element=el('div',{class:'vcl-listview',tabIndex:0,'aria-label':n.name});const head=el('div',{class:'list-head'});for(const col of p.Columns||[]){head.append(el('span',{class:'list-column',text:col.Caption||''}));}element.append(head,el('div',{class:'list-body'}));}
  else if(c==='TListBox'){element=el('div',{class:'vcl-listbox',tabIndex:0,role:'listbox','aria-label':n.name,'aria-multiselectable':p.MultiSelect?'true':null});if(n.name==='ListBox4'&&form.name==='MainNormal')element.classList.add('icon-list');}
  else if(c==='TImage'){element=el('img',{class:'vcl-image',alt:''});const image=appData.pictures[n.path]?.[0];if(image)element.src=image.url;else element.hidden=true;}
  else if(c==='TShape'){element=el('div',{class:'vcl-shape'});}
  else if(c==='TRxSlider'){element=el('input',{class:'vcl-slider',type:'range',min:p.MinValue??0,max:p.MaxValue??100,value:p.Value??0,'aria-label':p.Hint||n.name});element.addEventListener('input',()=>onChange(n,w,Number(element.value)));}
  else if(c==='TGauge'){element=el('progress',{class:'vcl-gauge',max:100,value:p.Progress??0,'aria-label':p.Hint||n.name});}
  else if(c==='TNotebook'){element=el('div',{class:'vcl-notebook'});}
  else if(c==='TPage'){element=el('div',{class:'vcl-page'});element.dataset.page=p.Caption;}
  else if(c==='TPanel'){element=el('div',{class:'vcl-panel'});if(form.name==='MainNormal'&&n.name==='Panel1')element.classList.add('blue-panel');}
  else return;
  if(c==='TPanel'){
   const toolbar=n.children.some(child=>child.class==='TToolbarButton97');
   const original=form.name==='es'||form.name==='MainNormal'&&n.name==='Panel1'?'status':'page';
   surface(element,toolbar?'chrome':'page',original);
  }else if(c==='TMemo'||c==='TRichEdit'||c==='TListView'||c==='TListBox'&&!element.classList.contains('icon-list'))surface(element,'results');
  else if(c==='TPage')surface(element,'page');
  else if(c==='TLabel'&&p.Tag===1)surface(element,'status');
  else if(c==='TGauge')surface(element,'progress','page');
  element.dataset.control=n.name;element.dataset.path=n.path;element.dataset.vclClass=c;if(c==='TOutlookBtn')element.classList.add('vcl-outlook');place(element,x+(c==='TOutlookBtn'?1:0),y+(c==='TOutlookBtn'?1:0),width-(c==='TOutlookBtn'?2:0),height-(c==='TOutlookBtn'?2:0));if(p.Visible===false)element.hidden=true;if(p.Enabled===false){element.disabled=true;element.querySelectorAll('input').forEach(n=>n.disabled=true);}
  geometry.set(n.path,[parseFloat(element.style.left),parseFloat(element.style.top),parseFloat(element.style.width),parseFloat(element.style.height)]);
  applyFont(element,font);
  setHint(element,p.Hint);parent.append(element);if(n.name)w.refs.set(n.name,element);
  if(c==='TListView')w.disposers.push(installListColumns(element,p.Columns||[]));
  if(c==='TFlatComboBox')w.disposers.push(enhanceFlatCombo(element,{itemHeight:p.ItemHeight??13,dropDownCount:p.DropDownCount??8,properties:p}));
  if(c==='TFlatSpinEditInteger')w.disposers.push(enhanceFlatSpin(element,p));
  for(const ch of n.children)draw(ch,element,width,height,font);
  if(c==='TNotebook')[...element.children].forEach((child,i)=>child.hidden=i!==0);
 }
 for(const n of form.children)draw(n,w.content,rootp.ClientWidth,rootp.ClientHeight,rootFont);
 w.get=name=>w.refs.get(name);
 // Reflow existing controls only. Their values, focus, selection, event
 // bindings and result snapshots are never recreated by appearance changes.
 w.onResize=(width,height)=>{
  const next=standardizeFormFrame(sourceForm,{width,height});
  const update=(n,pw,ph)=>{
   if(nonvisual.test(n.class))return;
   const p=n.p,element=w.get(n.name),before=geometry.get(n.path);
   let x=p.Left||0,y=p.Top||0,wide=p.Width??pw,tall=p.Height??ph;
   if(p.Align==='alTop'||p.Align==='alBottom'){x=0;wide=pw;if(p.Align==='alBottom')y=ph-tall;}
   const inset=n.class==='TOutlookBtn'?1:0,after=[x+inset,y+inset,wide-inset*2,tall-inset*2];
   if(element&&before){
    ['left','top','width','height'].forEach((key,i)=>{if(before[i]!==after[i])element.style[key]=after[i]+'px';});
    geometry.set(n.path,after);
   }
   for(const child of n.children)update(child,wide,tall);
  };
  for(const n of next.children)update(n,width,height);
 };
 const reframe=()=>w.onResize?.(w.width,w.height);
 document.addEventListener('sub7-frame-layout-change',reframe);
 w.disposers.push(()=>document.removeEventListener('sub7-frame-layout-change',reframe));
 return w;
}

// A caller can prepare a long list over several frames, then install it in one
// DOM update. Selection and handlers start using their container at commit.
export function* prepareListRows(items,{columns=false,onSelect=()=>{},onDouble=()=>{},icon=null,multi=false}={}){
 let container,body;
 const selected=new Set(),rows=[];
 for(const [index,item] of items.entries()){
  const row=el('div',{class:'list-row',role:'option',tabIndex:-1});
  row.dataset.index=index;
  if(columns){
   (Array.isArray(item)?item:[item]).forEach((value,column)=>{
    const cell=el('span');
    if(icon&&column===0){
     cell.classList.add('list-icon-cell');
     cell.append(el('img',{src:icon(item,index),alt:'',draggable:false}),el('span',{class:'list-cell-text',text:String(value)}));
    }else cell.textContent=String(value);
    row.append(cell);
   });
  }else{
   if(icon)row.append(el('img',{src:icon(item,index),alt:''}));
   row.append(document.createTextNode(String(item)));
  }
  row.addEventListener('click',event=>{
   container.focus();
   if(!multi||!(event.ctrlKey||event.metaKey)){
    selected.clear();
    for(const node of body.querySelectorAll('.selected')){
     node.classList.remove('selected');node.setAttribute('aria-selected','false');
    }
   }
   selected.add(index);row.classList.add('selected');row.setAttribute('aria-selected','true');onSelect(index,item);
  });
  row.addEventListener('contextmenu',()=>{if(!selected.has(index))row.click();else container.focus();});
  row.addEventListener('dblclick',()=>onDouble(index,item));
  rows.push(row);
  yield;
 }
 return target=>{
  container=target;body=columns?container.querySelector('.list-body'):container;
  container.selection=selected;
  body.replaceChildren(...rows);
  if(columns)container.applyColumns();
 };
}
export function fillList(container,items,options){
 const preparation=prepareListRows(items,options);
 let step;
 do{step=preparation.next();}while(!step.done);
 step.value(container);
}
