import {desktopHostControl} from './desktop-menu.js';

// Captures only events addressed to a window in this simulated workspace.
// No browser chrome, other tabs, external apps, clipboard or network access.
export function installDesktopKeyboard({wm,model,active,onChange=()=>{},onKey=()=>{}}){
 const shell=wm.stage.closest('.desktop-shell')||wm.stage;
 const browserKey=e=>e.key==='F5'||e.key==='F11'||e.key==='F12'||((e.ctrlKey||e.metaKey)&&['r','w','l','t','n','+','-','0'].includes(e.key?.toLowerCase()));
 const blockAll=event=>{
  if(!model.allDisabled||!active()||!shell.contains(event.target)||desktopHostControl(event.target,shell)||browserKey(event))return;
  if(event.type==='keydown'){
   const id=event.target.closest('[data-window]')?.dataset.window;
   onKey(event.key,event);
   onChange(model.record(event.key,wm.windows.get(id)?.title||'Desktop'));
  }
  if(event.cancelable)event.preventDefault();event.stopImmediatePropagation();
 };
 const inScope=target=>target instanceof Element&&wm.stage.contains(target)&&!target.closest('[inert],[data-keyboard-config]');
 const changed=target=>target.dispatchEvent(new Event('input',{bubbles:true}));
 const replace=(target,key,source)=>{
  const editable=target.matches('textarea,input:not([type=checkbox]):not([type=radio])')&&!target.readOnly&&!target.disabled;
  if(editable&&typeof target.selectionStart==='number'){
   const a=target.selectionStart,b=target.selectionEnd,value=target.value;
   if([...key].length===1||key==='Enter'&&target.tagName==='TEXTAREA'||key==='Tab'){
    const text=key==='Enter'?'\n':key==='Tab'?'\t':key;
    if(target.maxLength>=0&&value.length-(b-a)+text.length>target.maxLength)return;
    target.setRangeText(text,a,b,'end');changed(target);return;
   }
   if(key==='Backspace'||key==='Delete'){
    target.setRangeText('',a===b&&key==='Backspace'?Math.max(0,a-1):a,a===b&&key==='Delete'?Math.min(value.length,b+1):b,'end');changed(target);return;
   }
   if(['ArrowLeft','ArrowRight','Home','End'].includes(key)){
    const at=key==='Home'?0:key==='End'?value.length:key==='ArrowLeft'?Math.max(0,a-1):Math.min(value.length,b+1);target.setSelectionRange(at,at);return;
   }
  }
  // Controls receive a synthetic application event, never an OS key injection.
  const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,shiftKey:source.shiftKey});
  if(target.dispatchEvent(event)&&(key==='Enter'||key===' ')&&target.matches('button'))target.click();
 };
 const handle=event=>{
  if(!event.isTrusted||event.isComposing||!active())return;
  if(!inScope(event.target))return;
  const win=event.target.closest('.retro-window');
  const key=event.key;if(!key||key==='Dead'||key==='Unidentified')return;
  // Record the physical input before applying the simulated keyboard rules.
  onKey(key,event);
  onChange(model.record(key,wm.windows.get(win?.dataset.window)?.title||'Desktop'));
  const translated=model.translate(key);
  if(translated===key)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(translated!==null)replace(event.target,translated,event);
 };
 wm.stage.addEventListener('keydown',handle,true);
 // Capture ahead of app shortcuts, including composition and pasted text.
 const types=['keydown','keypress','keyup','beforeinput','paste'];
 for(const type of types)window.addEventListener(type,blockAll,true);
 return ()=>{wm.stage.removeEventListener('keydown',handle,true);for(const type of types)window.removeEventListener(type,blockAll,true);};
}
