import {el} from './controls.js';
import {matrixColor} from './messaging-model.js';
import {fitDialogContent} from '/shared/dialog-layout.js';

const palette=['ff8080','ffff80','80ff80','00ff80','80ffff','0080ff','ff80c0','ff80ff',
 'ff0000','ffff00','80ff00','00ff40','00ffff','0080c0','8080c0','ff00ff',
 '804040','ff8040','00ff00','008080','004080','8080ff','800040','ff0080',
 '800000','ff8000','008000','008040','0000ff','0000a0','800080','8000ff',
 '400000','804000','004000','004040','000080','000040','400040','400080',
 '000000','808000','808040','808080','408080','c0c0c0','400040','ffffff'];

export function openMatrixColors(client,control){
 const {wm}=client,id='client-matrix-colors',parent=control.closest('[data-window]')?.dataset.window;
 if(wm.windows.has(id))return wm.restore(id);
 const w=wm.open({id,title:'Color',width:238,height:320,parent,className:'xp-dialog matrix-colors',minimize:false});
 w.sessionRecipe={type:'matrix-colors',control:control.dataset.control};
 let selected=matrixColor(control.value,'#000000');
 const grid=el('div',{class:'matrix-color-grid'}),custom=el('div',{class:'matrix-color-grid matrix-custom-colors'}),rgb=el('div',{class:'matrix-rgb'});rgb.hidden=true;
 const fields=['Red','Green','Blue'].map((label,i)=>{
  const n=el('input',{type:'number',min:0,max:255,value:parseInt(selected.slice(1+i*2,3+i*2),16),'aria-label':label});
  n.addEventListener('input',()=>choose('#'+fields.map(n=>Math.max(0,Math.min(255,Number(n.value)||0)).toString(16).padStart(2,'0')).join('')));
  rgb.append(el('label',{},label,n));return n;
 });
 const choose=color=>{
  selected=color;for(const b of [...grid.children,...custom.children]){b.setAttribute('aria-pressed',String(b.dataset.color===color));}
  fields.forEach((n,i)=>{n.value=parseInt(color.slice(1+i*2,3+i*2),16);});
 };
 const swatch=color=>{const b=el('button',{class:'matrix-color-swatch',type:'button','aria-label':color,'data-color':color,onclick:()=>choose(b.dataset.color)});b.style.background=color;return b;};
 palette.forEach(color=>grid.append(swatch('#'+color)));for(let i=0;i<16;i++)custom.append(swatch('#000000'));
 let next=0;
 const add=el('button',{class:'xp-button',text:'Add to Custom Colors',onclick:()=>{const b=custom.children[next++%16];b.dataset.color=selected;b.style.background=selected;b.setAttribute('aria-label',selected);choose(selected);}});
 rgb.append(add);
 const expand=el('button',{class:'xp-button',text:'Define Custom Colors >>',onclick:()=>{rgb.hidden=!rgb.hidden;expand.textContent=rgb.hidden?'Define Custom Colors >>':'Define Custom Colors <<';}});
 const actions=el('div',{class:'matrix-color-actions'},el('button',{class:'xp-button',text:'OK',onclick:()=>{control.value=selected;control.dispatchEvent(new Event('input',{bubbles:true}));wm.close(id);}}),el('button',{class:'xp-button',text:'Cancel',onclick:()=>wm.close(id)}));
 const layout=el('div',{class:'matrix-color-layout'},el('label',{text:'Basic colors:'}),grid,el('label',{text:'Custom colors:'}),custom,expand,rgb,actions);
 w.content.append(layout);fitDialogContent(wm,w,layout);choose(selected);
 return w;
}
