import {el} from './dom.js';
import {fitDialogContent} from './dialog-layout.js';
import {focusSimulatedControl} from './desktop-menu.js';
import {MESSAGE_BOX_ICONS} from './windows-xp/file-icons.js';

// Logical desktop pixels: after reaching the bottom, only the horizontal
// offset advances. Both coordinates stay at the final corner once it is full.
export function messageBoxPosition(stage,width,height,previous){
 const right=Math.max(0,stage.clientWidth-width),bottom=Math.max(0,stage.clientHeight-height);
 return {x:Math.round(Math.max(0,Math.min(right,previous?previous.x+18:right/2))),
  y:Math.round(Math.max(0,Math.min(bottom,previous?previous.y+24:bottom/2)))};
}

// XP lets long messages grow with the desktop before wrapping. Measure the
// longest line, while keeping ordinary short dialogs and their action row small.
export function messageBoxWidth(stage,textWidth,buttonCount,hasSymbol,hasFooter){
 const preferred=Math.max(180,buttonCount*82+32,textWidth+(hasSymbol?82:36),hasFooter?360:0);
 const maximum=Math.max(180,Math.floor(stage.clientWidth*5/8));
 return Math.min(maximum,preferred);
}

export function measureMessageText(text,container){
 const probe=text.cloneNode(true),style=getComputedStyle(text);
 Object.assign(probe.style,{position:'absolute',width:'max-content',maxWidth:'none',whiteSpace:'pre',visibility:'hidden'});
 // The probe sits outside the observed layout. Preserve the actual message's
 // inherited typography, and round up fractional glyph widths before fitting.
 for(const property of ['fontFamily','fontSize','fontWeight','fontStyle','fontVariant','fontStretch','letterSpacing','wordSpacing','textTransform'])probe.style[property]=style[property];
 container.append(probe);
 const measured=parseFloat(getComputedStyle(probe).width),width=Math.ceil(Number.isFinite(measured)?measured:probe.offsetWidth)+1;
 probe.remove();return width;
}

// Independent XP windows unless an explicit modal parent is requested.
export function showMessageBox(wm,{id,title='',message='',literalText=false,kind='info',buttons=['OK'],footer='',width:requestedWidth,bodyIcon,onChoice=()=>{},...options}){
 const labels=Array.isArray(buttons)?buttons:String(buttons).split(',').map(s=>s.trim());
 const width=requestedWidth||300;
 const existing=wm.windows?.get(id),automatic=options.x===undefined&&options.y===undefined,cascade=!options.parent&&!options.owner&&automatic;
 const owner=wm.windows?.get(options.parent||options.owner);
 const previous=cascade?[...(wm.windows?.values()||[])].filter(window=>window!==existing&&window.messageCascade&&!window.minimized&&!window.node.hidden).at(-1):null;
 const w=wm.open({id,title,width,height:170,className:'xp-dialog shared-message-box',minimize:false,taskbar:false,processId:false,sound:kind==='application'?'info':kind,...options});
 w.messageCascade=cascade;
 // System messages keep their standard symbol. An application's About box
 // can display its own artwork without changing other dialogs of the same kind.
 const symbol=kind==='application'?options.icon:MESSAGE_BOX_ICONS[kind];
 w.sessionRecipe={type:'message',title,message,literalText:literalText||undefined,kind,buttons:labels,footer,width:requestedWidth,icon:options.icon,captionIcon:options.captionIcon,
  processId:options.processId==='explorer'?'explorer':undefined,
  contentTheme:options.contentTheme==='classic'?'classic':undefined,modalScope:options.modalScope==='application'?'application':undefined};
 const body=el('div',{class:'shared-message-body'});
 if(symbol)body.append(el('img',{src:symbol,alt:kind==='application'?'':kind,draggable:false}));
 const text=el('div',{class:'shared-message-text',text:literalText?String(message):String(message).replaceAll('|','\n')});body.append(text);
 const actions=el('div',{class:'shared-message-actions'},...labels.map(label=>el('button',{class:'xp-button',text:label,onclick:()=>{wm.close(id);onChoice(label);}})));
 const layout=el('div',{class:'shared-message-layout'},body,actions);
 if(footer)layout.append(el('footer',{class:'shared-message-footer',text:footer}));
 w.content.replaceChildren(layout);
 const measure=()=>{
  return messageBoxWidth(wm.stage,measureMessageText(text,w.content),labels.length,Boolean(symbol),Boolean(footer));
 };
 let placed=Boolean(existing);
 const position=automatic&&(cascade||owner)?({width,height})=>{
  if(!placed){
   placed=true;
   if(cascade)return messageBoxPosition(wm.stage,width,height,previous);
   const right=Math.max(0,wm.stage.clientWidth-width),bottom=Math.max(0,wm.stage.clientHeight-height);
   return {x:Math.round(Math.max(0,Math.min(right,options.centerOnDesktop?right/2:owner.x+(owner.width-width)/2))),
    y:Math.round(Math.max(0,Math.min(bottom,options.centerOnDesktop?bottom/2:owner.y+(owner.height-height)/2)))};
  }
  // Later font/theme/viewport fits preserve user movement and restored state.
  return {x:Math.max(0,Math.min(w.x,wm.stage.clientWidth-width)),y:Math.max(0,Math.min(w.y,wm.stage.clientHeight-height))};
 }:undefined;
 fitDialogContent(wm,w,layout,{preferredWidth:requestedWidth||measure,position});
 w.node.setAttribute('role','alertdialog');
 focusSimulatedControl(actions.querySelector('button'),wm.stage);return w;
}
