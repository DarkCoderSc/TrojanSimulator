// Explicit DOM editing for simulated keystrokes. Browser/OS input is untouched.
export function editKey(value,start,end,direction,key,{shiftKey=false,ctrlKey=false,altKey=false,metaKey=false,multiline=true}={}){
 if(altKey||metaKey)return null;
 const replace=text=>({value:value.slice(0,start)+text+value.slice(end),start:start+text.length,end:start+text.length,direction:'none'});
 if(ctrlKey&&key.toLowerCase()==='a')return {value,start:0,end:value.length,direction:'forward'};
 const caret=direction==='backward'?start:end,anchor=direction==='backward'?end:start;
 const lineStart=value.lastIndexOf('\n',caret-1)+1,nextBreak=value.indexOf('\n',caret),lineEnd=nextBreak<0?value.length:nextBreak;
 let to;
 if(key==='ArrowLeft')to=!shiftKey&&start!==end?start:Math.max(0,caret-([...value.slice(0,caret)].at(-1)?.length||1));
 if(key==='ArrowRight')to=!shiftKey&&start!==end?end:Math.min(value.length,caret+(String.fromCodePoint(value.codePointAt(caret)||0).length));
 if(key==='Home')to=ctrlKey?0:lineStart;if(key==='End')to=ctrlKey?value.length:lineEnd;
 if(key==='ArrowUp'||key==='PageUp'){const previous=value.lastIndexOf('\n',Math.max(0,lineStart-2))+1;to=lineStart?Math.min(lineStart-1,previous+caret-lineStart):0;}
 if(key==='ArrowDown'||key==='PageDown'){const next=lineEnd+1,last=value.indexOf('\n',next);to=next>value.length?value.length:Math.min(last<0?value.length:last,next+caret-lineStart);}
 if(to!==undefined)return {value,start:shiftKey?Math.min(anchor,to):to,end:shiftKey?Math.max(anchor,to):to,direction:shiftKey&&to<anchor?'backward':'forward'};
 if(key==='Backspace'||key==='Delete'){
  if(start===end){if(key==='Backspace')start=Math.max(0,start-([...value.slice(0,start)].at(-1)?.length||1));else end=Math.min(value.length,end+String.fromCodePoint(value.codePointAt(end)||0).length);}
  return replace('');
 }
 if(ctrlKey)return null;
 if(key==='Enter'&&multiline)return replace('\n');
 if([...key].length===1)return replace(key);
 return null;
}

export function deliverVirtualKey({wm,target,stroke,clipboard}){
 if(!target?.isConnected||!wm.stage.contains(target)||target.closest('[inert]'))return false;
 const event=new KeyboardEvent('keydown',{...stroke,bubbles:true,cancelable:true});
 const accepted=target.dispatchEvent(event);
 if(accepted){
  const {key,ctrlKey,altKey,metaKey,shiftKey}=stroke,win=target.closest('[data-window]');
  const field=target.matches('textarea,input')&&typeof target.selectionStart==='number';
  if(altKey&&key==='F4'&&win){if(wm.windows.get(win.dataset.window)?.closable!==false)wm.requestClose(win.dataset.window);}
  else if(key==='Meta')document.querySelector('.start-button')?.click();
  else if(field){
   const a=target.selectionStart,b=target.selectionEnd,old=target.value,command=ctrlKey&&!altKey&&!metaKey?key.toLowerCase():'';
   let next;
   if(['c','x'].includes(command)){
    if(a!==b)clipboard?.setClipboard(old.slice(a,b));
    if(command==='x'&&!target.readOnly)next={value:old.slice(0,a)+old.slice(b),start:a,end:a};
   }else if(command==='v'&&!target.readOnly){const text=clipboard?.getClipboard().text||'';next={value:old.slice(0,a)+text+old.slice(b),start:a+text.length,end:a+text.length};}
   else next=editKey(old,a,b,target.selectionDirection,key,{...stroke,multiline:target.tagName==='TEXTAREA'});
   if(next&&(!target.readOnly||next.value===old)&&!target.disabled){
    if(target.maxLength<0||next.value.length<=target.maxLength){
     target.value=next.value;target.setSelectionRange(next.start,next.end,next.direction||'none');
     if(old!==next.value)target.dispatchEvent(new Event('input',{bubbles:true}));
    }
   }
  }else if((key==='Enter'||key===' ')&&!ctrlKey&&!altKey&&!metaKey){
   if(target.matches('button,input[type=checkbox],input[type=radio]')&&!target.disabled)target.click();
  }
  if(key==='Tab'&&!ctrlKey&&!altKey&&!metaKey){
   const w=wm.windows.get(wm.active),nodes=[...(w?.node.querySelectorAll('button,input,textarea,select,[tabindex="0"]')||[])].filter(n=>!n.disabled&&!n.closest('[inert]')&&n.getClientRects().length);
   const index=nodes.indexOf(target);nodes[(index+(shiftKey?-1:1)+nodes.length)%nodes.length]?.focus();
  }
 }
 target.dispatchEvent(new KeyboardEvent('keyup',{...stroke,bubbles:true}));return true;
}
