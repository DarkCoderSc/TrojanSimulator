import {el,button,place,surface} from './controls.js';
import {enhanceFlatCombo,enhanceFlatSpin} from './flat-controls.js';

// CFG declarations become DOM controls only. Command strings are never evaluated.
export function renderClientPage(container,controls,onAction,namespace=''){
 container.replaceChildren();
 const values=new Map();
 for(const control of controls){
  const {type,rect,args:a}=control;let element,name;
  if(type==='Label')element=el('div',{class:'client-page-label'+(/^_+$/.test(a[0])?' page-rule':''),text:/^_+$/.test(a[0])?'':a[0]});
  else if(type==='Button'){
   const command=a.at(-1);name=a.length>2?a[1]:command;
   element=button(a[0],()=>onAction(command,a[0],values),{class:'retro-button vcl-outlook'});
  }else if(type==='Memo'){
   name=a[0];element=el('textarea',{class:'vcl-memo',value:(a[1]||'').replaceAll('|','\n'),'aria-label':name});
  }else if(type==='EditBox'){
   name=a[1];element=el('input',{class:'vcl-edit',value:a[0],'aria-label':name});
  }else if(type==='SpinEdit'){
   name=a[3];element=el('input',{class:'vcl-edit client-spin',type:'number',min:a[0],max:Math.max(Number(a[1]),Number(a[2])),value:a[2],'aria-label':name});
  }else if(type==='CheckBox'||type==='RadioButton'){
   const radio=type==='RadioButton';name=a[radio?3:2];
   element=el('label',{class:'vcl-check'+(radio?' radio':'')},el('input',{type:radio?'radio':'checkbox',checked:a[1]==='1',name:radio?'client-page-radio-'+namespace+'-'+a[2]:name}),el('span',{text:a[0]}));
  }else if(type==='ComboBox'){
   name=a[1];element=el('select',{class:'vcl-edit','aria-label':name},...a[2].split('|').map(text=>el('option',{text})));element.selectedIndex=Number(a[0]);
  }else if(type==='ListBox'){
   name=a[1];element=el('div',{class:'vcl-listbox',tabIndex:0,role:'listbox','aria-label':name});
  }else if(type==='ColorBox'){
   name=a[1];const color={clRed:'#ff0000',clYellow:'#ffff00',clBlue:'#0000ff',clLime:'#00ff00',clBlack:'#000000'}[a[0]]||'#000000';
   element=el('input',{type:'color',value:color,'aria-label':name});
  }else continue;
  if(type==='Memo'||type==='ListBox')surface(element,'results');
  if(name){values.set(name,element);element.dataset.control=name;}
  const [x,y,width,height]=rect;
  container.append(place(element,x+(type==='Button'?1:0),y+(type==='Button'?1:0),width-(type==='Button'?2:0),height-(type==='Button'?2:0)));
  if(type==='ComboBox')enhanceFlatCombo(element);
  if(type==='SpinEdit')enhanceFlatSpin(element);
 }
 return values;
}
