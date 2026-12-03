// Native writing assistants do not belong in a simulated desktop. Apply the
// inherited policy to each document, and explicit values to every new field.
const writingPolicy={spellcheck:'false',autocorrect:'off',autocapitalize:'off',writingsuggestions:'false'};
if(typeof document!=='undefined')for(const [name,value] of Object.entries(writingPolicy))document.documentElement.setAttribute(name,value);

// Passwords here belong to virtual applications. Keep the existing .value
// contract for those applications, while the actual text control (including
// its accessibility value) holds bullets. No browser login form is involved.
const maskedFields = new WeakMap();
export function setSimulatedPassword(input, enabled = true) {
 const existing = maskedFields.get(input);
 if (existing) {
  if (!enabled) existing.release();
  return;
 }
 if (!enabled) return;
 const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
 const controller = new AbortController();
 const listen = (event, handler) => input.addEventListener(event, handler, {capture:true, signal:controller.signal});
 let value = input.value, start = null, composing = false;
 const bullets = length => '•'.repeat(length);
 const paint = () => native.set.call(input, bullets(value.length));
 const undo = [], redo = [];
 const selection = () => ({value, start:input.selectionStart, end:input.selectionEnd});
 const remember = state => { undo.push(state); if (undo.length > 32) undo.shift(); redo.length = 0; };
 const history = (from, to) => {
  if (!from.length) return;
  to.push(selection());
  const state = from.pop();
  value = state.value;
  paint();
  input.setSelectionRange(state.start, state.end);
  input.dispatchEvent(new Event('input', {bubbles:true}));
 };
 // The browser performs selection, deletion, paste and composition. After
 // its edit, the unchanged suffix still has one bullet per UTF-16 code unit.
 const commit = event => {
  const displayed = native.get.call(input);
  const caret = input.selectionEnd;
  const suffix = displayed.length - caret;
  const inserted = event.data;
  const begin = typeof inserted === 'string' && displayed.slice(0, caret).endsWith(inserted)
   ? caret - inserted.length : Math.min(start?.start ?? caret, caret, displayed.match(/^•*/)[0].length);
  const next = value.slice(0, begin) + displayed.slice(begin, caret) + value.slice(value.length - suffix);
  if (next !== value) remember(start ?? selection());
  value = next;
  paint();
  input.setSelectionRange(caret, caret);
  start = null;
 };
 input.type = 'text';
 input.dataset.simulatedPassword = 'true';
 paint();
 Object.defineProperty(input, 'value', {
  configurable:true, get:() => value,
  set(next) { value = String(next ?? '').replace(/[\r\n]/g, ''); paint(); undo.length = redo.length = 0; start = null; }
 });
 listen('beforeinput', event => {
  if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
   event.preventDefault();
   if (event.inputType === 'historyUndo') history(undo, redo); else history(redo, undo);
  } else if (!composing) start = selection();
 });
 listen('input', event => { if (!composing && (event.inputType || native.get.call(input) !== bullets(value.length))) commit(event); });
 listen('compositionstart', () => {start = selection(); composing = true;});
 listen('compositionend', event => {composing = false; commit(event);});
 listen('keydown', event => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || composing) return;
  const key = event.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  event.preventDefault();
  if (key === 'y' || event.shiftKey) history(redo, undo); else history(undo, redo);
 });
 for (const type of ['copy', 'cut']) listen(type, event => event.preventDefault());
 maskedFields.set(input, {restoreDisplay() {
  if (native.get.call(input) !== bullets(value.length)) paint();
 }, release() {
  controller.abort();
  delete input.value;
  delete input.dataset.simulatedPassword;
  input.value = value;
  maskedFields.delete(input);
 }});
}

// WebKit can reset autocomplete-off controls just after pageshow, even though
// the rest of the virtual desktop survived in the back/forward cache.
export function retainDesktopInputs(doc) {
 const repairs = [];
 for (const input of doc.querySelectorAll('input[autocomplete="off"]')) {
  const mask = maskedFields.get(input);
  const type = input.type;
  if (mask) {
   repairs.push(() => { if (input.isConnected && maskedFields.get(input) === mask) mask.restoreDisplay(); });
  } else if (type === 'checkbox' || type === 'radio') {
   const checked = input.checked;
   repairs.push(() => {
    if (input.isConnected && input.type === type && input.checked === input.defaultChecked && input.checked !== checked) input.checked = checked;
   });
  } else if (['text', 'search', 'url', 'tel', 'email', 'number'].includes(type)) {
   const value = input.value;
   const selection = input.selectionStart != null
    ? [input.selectionStart, input.selectionEnd, input.selectionDirection] : null;
   repairs.push(() => {
    if (!input.isConnected || input.type !== type || maskedFields.has(input) || input.value === value || (input.value !== input.defaultValue && input.value !== '')) return;
    input.value = value;
    if (selection) input.setSelectionRange(...selection);
   });
  }
 }
 return () => { for (const repair of repairs) repair(); };
}

export function setControlBounds(node, x, y, width, height){
 Object.assign(node.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'});
 return node;
}

export function placeControl(node, x, y, width, height){
 node.style.position='absolute';
 return setControlBounds(node,x,y,width,height);
}

export function el(tag,attrs={},...children){
 const n=document.createElement(tag);
 if(tag==='input'&&attrs.type==='password')setSimulatedPassword(n);
 for(const [k,v] of Object.entries(attrs)){
  if(v==null)continue;
  if(k==='type'&&tag==='input'&&v==='password')continue;
  if(k==='class')n.className=v;
  else if(k==='text')n.textContent=v;
  else if(k==='style')Object.assign(n.style,v);
  else if(k.startsWith('on'))n.addEventListener(k.slice(2).toLowerCase(),v);
  else if(k in n&&!k.startsWith('aria'))n[k]=v;
  else n.setAttribute(k,v);
 }
 if(n.matches('input,textarea,form,[contenteditable]')){
  for(const [name,value] of Object.entries(writingPolicy))n.setAttribute(name,value);
  n.setAttribute('autocomplete','off');
  for(const name of ['data-1p-ignore','data-bwignore','data-lpignore'])n.setAttribute(name,'true');
 }
 for(const c of children.flat())if(c!=null)n.append(typeof c==='string'?document.createTextNode(c):c);
 return n;
}
