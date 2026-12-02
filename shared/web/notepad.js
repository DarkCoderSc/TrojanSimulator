import {el} from './dom.js';

// Small local document viewer; file content and its URL belong to the project.
export class Notepad {
 constructor(wm,{id,title,source,content,icon,readOnly=false}) {Object.assign(this,{wm,id,title,source,icon,readOnly});if(content!==undefined)this.contents=Promise.resolve(content);}
 launch() {
  if(this.wm.windows.has(this.id)){this.wm.restore(this.id);return this.wm.windows.get(this.id);}
  const w=this.wm.open({id:this.id,title:this.title,width:Math.min(760,this.wm.stage.clientWidth-24),
   height:Math.min(520,this.wm.stage.clientHeight-24),minWidth:320,minHeight:180,
   className:'xp-dialog xp-notepad',processName:'notepad.exe',processMemory:3900,icon:this.icon,captionIcon:this.icon,resizable:true,maximize:true});
  const menu=el('div',{class:'notepad-menubar','aria-label':'Notepad menu'},
   ...['File','Edit','Format','View','Help'].map(text=>el('span',{text})));
  const text=el('textarea',{class:'notepad-text','aria-label':this.title.split(' - ')[0]+' contents',wrap:'off',spellcheck:false,
   autocomplete:'off',autocapitalize:'off',readOnly:this.readOnly,'aria-readonly':String(this.readOnly),value:'Loading…'});
  w.content.append(menu,text);
  text.addEventListener('keydown',event=>{
   if(event.key==='Tab'&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!text.readOnly){
    event.preventDefault();text.setRangeText('\t',text.selectionStart,text.selectionEnd,'end');text.dispatchEvent(new Event('input',{bubbles:true}));
   }
  });
  // Edits stay in this window; reopening restores the supplied original text.
  this.contents??=fetch(this.source).then(response=>{
   if(!response.ok)throw new Error('Document unavailable');return response.text();
  });
  w.ready=this.contents.then(value=>{if(this.wm.windows.get(this.id)===w){text.value=value;text.setSelectionRange(0,0);if(this.wm.active===w.id)text.focus();text.scrollTop=0;text.scrollLeft=0;}})
   .catch(()=>{text.value='Unable to open this local document.';this.contents=null;});
  return w;
 }
}
