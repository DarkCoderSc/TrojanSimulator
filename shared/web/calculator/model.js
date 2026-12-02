const operations=new Set(['+','-','*','/']);
const errors=new Set(['Cannot divide by zero.','Invalid input for function.','Overflow.']);
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const numeric=value=>typeof value==='string'&&value.length<=32&&/^-?\d+(?:\.\d*)?(?:e[+-]?\d{1,3})?$/i.test(value)&&Number.isFinite(Number(value));
const format=value=>String(Object.is(value,-0)?0:Number(value.toPrecision(15)));

// Immediate execution, as in the standard desktop calculator. Only bounded
// numeric state is stored; neither expressions nor source code are evaluated.
export class CalculatorModel{
 constructor(saved){this.clear();this.memory=0;if(saved)this.restore(saved);}
 clear(){this.entry='0';this.accumulator=null;this.operator=null;this.mode='input';this.repeatOperator=null;this.repeatValue=null;this.error=null;}
 get display(){return this.error||this.entry;}
 snapshot(){return {entry:this.entry,accumulator:this.accumulator,operator:this.operator,mode:this.mode,repeatOperator:this.repeatOperator,repeatValue:this.repeatValue,memory:this.memory,error:this.error};}
 restore(saved){
  this.clear();this.memory=0;
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return;
  this.memory=finite(saved.memory)?saved.memory:0;
  if(!numeric(saved.entry))return;
  this.entry=saved.entry;
  this.mode=['input','awaiting','result'].includes(saved.mode)?saved.mode:'input';
  if(this.mode==='input'&&/e/i.test(this.entry))this.mode='result';
  if(operations.has(saved.operator)&&finite(saved.accumulator)){this.operator=saved.operator;this.accumulator=saved.accumulator;}
  else if(this.mode==='awaiting')this.mode='result';
  if(operations.has(saved.repeatOperator)&&finite(saved.repeatValue)){this.repeatOperator=saved.repeatOperator;this.repeatValue=saved.repeatValue;}
  this.error=errors.has(saved.error)?saved.error:null;
 }
 result(value){
  if(!finite(value)){this.error='Overflow.';return false;}
  this.entry=format(value);this.mode='result';return true;
 }
 calculate(left,operator,right){
  if(operator==='/'&&right===0){this.error='Cannot divide by zero.';return false;}
  return this.result(operator==='+'?left+right:operator==='-'?left-right:operator==='*'?left*right:left/right);
 }
 press(key){
  if(key==='C'){this.clear();return;}
  if(key==='MC'){this.memory=0;return;}
  if(key==='CE'){this.entry='0';this.mode='input';this.error=null;return;}
  if(this.error){if(/^\d$|^\.$/.test(key))this.clear();else return;}
  if(/^\d$/.test(key)){
   if(this.mode!=='input'){this.entry='0';this.mode='input';}
   if(this.entry.replace(/[-.]/g,'').length>=16)return;
   this.entry=this.entry==='0'?key:this.entry==='-0'?'-'+key:this.entry+key;
   this.repeatOperator=null;this.repeatValue=null;return;
  }
  if(key==='.'){
   if(this.mode!=='input'){this.entry='0';this.mode='input';}
   if(!this.entry.includes('.')&&!this.entry.includes('e'))this.entry+='.';
   this.repeatOperator=null;this.repeatValue=null;
   return;
  }
  if(key==='Backspace'){
   if(this.mode!=='input'||this.entry.includes('e'))return;
   this.entry=this.entry.slice(0,-1);if(!this.entry||this.entry==='-')this.entry='0';return;
  }
  const value=Number(this.entry);
  if(key==='MS'||key==='M+'){
   const memory=key==='MS'?value:this.memory+value;
   if(!finite(memory)){this.error='Overflow.';return;}
   this.memory=memory;this.mode='result';return;
  }
  if(key==='MR'){this.result(this.memory);return;}
  if(key==='+/-'){this.entry=this.entry.startsWith('-')?this.entry.slice(1):'-'+this.entry;if(this.mode==='awaiting')this.mode='input';return;}
  if(key==='sqrt'){
   if(value<0){this.error='Invalid input for function.';return;}
   this.result(Math.sqrt(value));return;
  }
  if(key==='1/x'){this.calculate(1,'/',value);return;}
  if(key==='%'){
   this.result(this.operator==='+'||this.operator==='-'?this.accumulator*value/100:value/100);return;
  }
  if(operations.has(key)){
   if(this.operator&&this.mode!=='awaiting'&&!this.calculate(this.accumulator,this.operator,value))return;
   this.accumulator=Number(this.entry);this.operator=key;this.mode='awaiting';this.repeatOperator=null;this.repeatValue=null;return;
  }
  if(key==='='){
   if(this.operator){
    if(!this.calculate(this.accumulator,this.operator,value))return;
    this.repeatOperator=this.operator;this.repeatValue=value;this.operator=null;this.accumulator=null;
   }else if(this.repeatOperator)this.calculate(value,this.repeatOperator,this.repeatValue);
   else this.result(value);
   this.mode='result';
  }
 }
}

export function calculatorKey(event){
 if(event.altKey||event.metaKey)return null;
 if(event.ctrlKey)return {l:'MC',r:'MR',m:'MS',p:'M+'}[event.key.toLowerCase()]||null;
 if(/^[\d.+*/%=-]$/.test(event.key))return event.key;
 return {Enter:'=',Escape:'C',Delete:'CE',Backspace:'Backspace',F9:'+/-','@':'sqrt',r:'1/x',R:'1/x'}[event.key]||null;
}
