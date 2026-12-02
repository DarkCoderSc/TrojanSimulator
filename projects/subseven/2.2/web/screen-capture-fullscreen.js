import {el,setHint} from './controls.js';
import {desktopHostControl,focusSimulatedControl} from '/shared/desktop-menu.js';

// The original ShowImage form is a borderless, frozen image with a 73x28
// floating toolbar. Its only editable state here is whether that image exists.
export class ClientCaptureFullscreen{
 constructor(client,{onClose}={}){
  this.client=client;this.onClose=onClose;this.active=false;this.generation=0;
 }
 show(image,{width=800,height=600,capturedAt=Date.now()}={}){
  const stage=this.client.wm.stage;
  if(stage.inert||stage.closest('[inert]'))return;
  const w=Math.max(1,Math.min(1920,Math.round(Number(width)||800)));
  const h=Math.max(1,Math.min(1200,Math.round(Number(height)||600)));
  // Copy immediately: later preview captures must never update this frame.
  const frozen=el('canvas',{width:w,height:h,class:'capture-fullscreen-image','aria-label':'Full screen capture snapshot'});
  const context=frozen.getContext('2d');context.imageSmoothingEnabled=false;
  context.drawImage(image,0,0,w,h);
  if(!this.active)this.open();
  this.dismissSave();this.generation++;this.canvas?.remove();this.canvas=frozen;
  this.root.prepend(frozen);this.hasImage=true;
  const timestamp=new Date(Number(capturedAt)).getTime();
  this.capturedAt=Number.isFinite(timestamp)?timestamp:Date.now();
  this.buttons.save.disabled=false;this.buttons.delete.disabled=false;
  focusSimulatedControl(this.buttons.close,this.stage);
 }
 open(){
  const {wm,data}=this.client;
  this.stage=wm.stage;this.shell=wm.stage.closest('.desktop-shell');
  this.previousFocus=document.activeElement;
  this.root=el('section',{class:'retro-window sub7-window capture-fullscreen-view',role:'dialog','aria-modal':'true','aria-label':'Full screen capture',tabIndex:-1,'data-form':'ShowImage'});
  const toolbar=el('div',{class:'capture-fullscreen-toolbar',role:'toolbar','aria-label':'Captured image controls'});
  const inner=el('div',{class:'capture-fullscreen-toolbar-inner'});
  const action=(name,index,label,callback)=>{
   const image=data.lists['Main.ImageList1'][index];
   const button=setHint(el('button',{type:'button',class:'capture-fullscreen-tool capture-fullscreen-'+name,'aria-label':label,onclick:callback},el('img',{src:image.url,width:image.width,height:image.height,alt:'',draggable:false})),label);
   inner.append(button);return button;
  };
  this.buttons={
   save:action('save',11,'save image to a file',()=>this.save()),
   delete:action('delete',6,'delete displayed image',()=>this.clear()),
   close:action('close',15,'close image view',()=>this.close())
  };
  toolbar.append(inner);this.root.append(toolbar);this.stage.append(this.root);
  this.active=true;this.shell?.classList.add('capture-fullscreen');
  // The image has no mouse handlers. All pointers outside the toolbar are
  // absorbed here, never forwarded to the remote scene or underlying desktop.
  this.root.addEventListener('contextmenu',event=>event.preventDefault());
  this.keydown=event=>{
   if(!this.available()||desktopHostControl(event.target,this.shell))return;
   if(this.saveDialog){
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();if(!this.saving)this.dismissSave();return;}
    if(event.key==='Tab'){
     const controls=[this.filename,this.saveSubmit,this.saveCancel,this.saveClose].filter(node=>!node.disabled);
     const current=controls.indexOf(document.activeElement),index=event.shiftKey?(current<=0?controls.length-1:current-1):(current+1)%controls.length;
     event.preventDefault();event.stopImmediatePropagation();controls[index]?.focus();
    }
    return;
   }
   if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();this.close();return;}
   if(event.key==='Tab'){
    const buttons=Object.values(this.buttons).filter(button=>!button.disabled);
    const current=buttons.indexOf(document.activeElement);
    const index=event.shiftKey?(current<=0?buttons.length-1:current-1):(current+1)%buttons.length;
    event.preventDefault();event.stopImmediatePropagation();buttons[index]?.focus();return;
   }
   if(!['Enter',' ','Shift'].includes(event.key)||!this.root.contains(document.activeElement)){
    event.preventDefault();event.stopImmediatePropagation();
   }
  };
  this.focusin=event=>{
   if(!this.available()||desktopHostControl(event.target,this.shell))return;
   if(this.saveDialog&&!this.saveDialog.contains(event.target))this.filename.focus({preventScroll:true});
   else if(!this.root.contains(event.target))this.buttons.close.focus({preventScroll:true});
  };
  document.addEventListener('keydown',this.keydown,true);
  document.addEventListener('focusin',this.focusin,true);
  // Fullscreen hides only the simulated taskbar, so refresh logical bounds.
  queueMicrotask(()=>window.dispatchEvent(new Event('resize')));
 }
 available(){return this.active&&!this.stage.inert&&!this.stage.closest('[inert]');}
 clear(){
  if(!this.available()||!this.hasImage)return;
  // The original delete glyph dismisses the current image view, just like X.
  // Saved pictures are separate documents and are not deleted here.
  this.close();
 }
 save(){
  if(!this.available()||!this.hasImage||this.saveDialog)return;
  const stamp=new Date(this.capturedAt).toISOString().replace(/[:.]/g,'-');
  this.filename=el('input',{type:'text',value:`subseven-capture-${stamp}.png`,maxLength:100,'aria-label':'File name'});
  this.saveError=el('div',{class:'capture-save-feedback',role:'status'});
  this.saveSubmit=el('button',{type:'submit',class:'xp-button',text:'Save'});
  this.saveCancel=el('button',{type:'button',class:'xp-button',text:'Cancel',onclick:()=>this.dismissSave()});
  this.saveClose=el('button',{type:'button',class:'system-button close','aria-label':'Close Save As',onclick:()=>this.dismissSave()});
  const form=el('form',{class:'capture-save-form',onsubmit:event=>{event.preventDefault();this.commitSave();}},
   el('label',{},el('span',{text:'Save in:'}),el('input',{value:'My Documents\\My Pictures',readOnly:true,'aria-label':'Save in'})),
   el('label',{},el('span',{text:'File name:'}),this.filename),
   el('label',{},el('span',{text:'Save as type:'}),el('input',{value:'PNG image (*.png)',readOnly:true,'aria-label':'Save as type'})),
   this.saveError,el('div',{class:'capture-save-actions'},this.saveSubmit,this.saveCancel));
  this.saveDialog=el('section',{class:'retro-window xp-dialog active capture-save-dialog',role:'dialog','aria-label':'Save As','aria-modal':'true'},
   el('div',{class:'window-content'},form),
   el('header',{class:'window-titlebar'},el('img',{class:'window-caption-icon',src:'/shared/windows-xp/hires/my-documents.png',alt:''}),el('span',{class:'window-title',text:'Save As'}),el('div',{class:'window-controls'},this.saveClose)));
  this.saveShade=el('div',{class:'capture-save-shade'},this.saveDialog);this.root.append(this.saveShade);
  this.filename.focus({preventScroll:true});this.filename.select?.();
 }
 commitSave(){
  if(!this.available()||!this.hasImage||!this.saveDialog||this.saving)return;
  const generation=this.generation,dialog=this.saveDialog,canvas=this.canvas,name=this.filename.value;
  const documents=this.client.desktopServices?.documents;
  if(!documents){this.saveError.textContent='My Pictures is unavailable.';return;}
  this.saving=true;this.saveError.textContent='Saving picture…';
  for(const node of [this.filename,this.saveSubmit,this.saveCancel,this.saveClose])node.disabled=true;
  const valid=()=>generation===this.generation&&this.available()&&this.hasImage&&this.saveDialog===dialog;
  const failed=error=>{
   if(!valid())return;this.saving=false;this.saveError.textContent=error?.message||'The picture could not be saved.';
   for(const node of [this.filename,this.saveSubmit,this.saveCancel,this.saveClose])node.disabled=false;
  };
  try{canvas.toBlob(async blob=>{
   if(!valid())return;
   if(!blob){failed(new Error('The picture could not be encoded.'));return;}
   try{
    const saved=await documents.saveCapture({blob,name,capturedAt:this.capturedAt});
    if(!valid())return;
    this.client.log('capture saved to '+saved.path,false);this.dismissSave();
   }catch(error){failed(error);}
  },'image/png');}catch(error){failed(error);}
 }
 dismissSave(){
  this.saveShade?.remove();this.saveShade=null;this.saveDialog=null;this.saving=false;
  if(this.active&&this.available())focusSimulatedControl(this.buttons.close,this.stage);
 }
 close({notify=true}={}){
  if(!this.active)return;
  this.active=false;this.generation++;this.dismissSave();
  document.removeEventListener('keydown',this.keydown,true);
  document.removeEventListener('focusin',this.focusin,true);
  this.root.remove();this.root=null;this.canvas=null;this.hasImage=false;
  this.shell?.classList.remove('capture-fullscreen');
  if(this.previousFocus?.isConnected&&!this.stage.inert&&!this.stage.closest('[inert]'))focusSimulatedControl(this.previousFocus,this.stage);
  queueMicrotask(()=>window.dispatchEvent(new Event('resize')));
  if(notify)this.onClose?.();
 }
 dispose(){
  this.close({notify:false});
 }
}
