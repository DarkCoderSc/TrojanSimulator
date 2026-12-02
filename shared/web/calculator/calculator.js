import {el} from '../dom.js';
import {fitDialogContent} from '../dialog-layout.js';
import {CalculatorModel,calculatorKey} from './model.js';

const id='shared-calculator',icon='/shared/windows-xp/hires/calculator.png';
const labels={'+/-':'Change sign','/':'Divide','*':'Multiply','-':'Subtract','+':'Add','=':'Equals','.':'Decimal point',sqrt:'Square root','1/x':'Reciprocal','%':'Percent',MC:'Memory clear',MR:'Memory recall',MS:'Memory store','M+':'Memory add',CE:'Clear entry',C:'Clear'};

export function createCalculator({wm}){
 const launch=()=>{
  if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  const model=new CalculatorModel();
  const w=wm.open({id,title:'Calculator',width:256,height:244,icon,captionIcon:icon,className:'xp-dialog xp-calculator',
   maximize:true,maximizeDisabled:true,processName:'calc.exe',processMemory:3100});
  const display=el('input',{class:'calculator-display',readOnly:true,tabIndex:-1,'aria-label':'Calculator display','data-session-exclude':'true',value:'0'});
  const memory=el('span',{class:'calculator-memory','aria-label':'Memory empty'});
  const render=()=>{display.value=model.display;memory.textContent=model.memory!==0?'M':'';memory.setAttribute('aria-label',model.memory!==0?'Value stored in memory':'Memory empty');};
  const press=key=>{model.press(key);render();wm.changed();};
  const button=(key,caption=key)=>el('button',{type:'button',class:'xp-button calculator-key'+(/^[+*/=-]$|^M|^C|^Backspace$/.test(key)?' calculator-command':''),
   text:caption,'aria-label':labels[key]||caption,'data-calculator-key':key,onclick:()=>press(key)});
  const actions=el('div',{class:'calculator-actions'},button('Backspace'),button('CE'),button('C'));
  const keys=el('div',{class:'calculator-keypad'},...[
   ['MC','7','8','9','/','sqrt'],['MR','4','5','6','*','%'],['MS','1','2','3','-','1/x'],['M+','0','+/-','.','+','=']
  ].flat().map(key=>button(key)));
  const layout=el('div',{class:'calculator-layout'},display,el('div',{class:'calculator-clear-row'},memory,actions),keys);
  w.content.append(layout);
  fitDialogContent(wm,w,layout,{preferredWidth:256});
  w.node.addEventListener('keydown',event=>{
   if(event.defaultPrevented||event.target.closest('.window-titlebar'))return;
   const key=calculatorKey(event);if(!key)return;
   event.preventDefault();event.stopPropagation();press(key);
  });
  w.sessionCapture=()=>model.snapshot();
  w.sessionRestore=data=>{model.restore(data);render();};
  w.node.focus({preventScroll:true});return w;
 };
 return {entry:{id,name:'Calculator',file:'calc.exe',desktop:false,icon},launch,
  restoreWindow:saved=>saved?.id===id?launch():undefined};
}
