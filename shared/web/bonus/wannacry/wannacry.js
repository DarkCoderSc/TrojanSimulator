import {el} from '/shared/dom.js';
import {Notepad} from '/shared/notepad.js';
import {WannaCryModel,DAY,countDown} from './model.js';
import {drawCounter} from './digits.js';
import {list,number,text} from '/shared/session/data.js';
import {desktopClock} from '/shared/desktop-clock.js';

const id='shared-bonus-wannacry',icon='/shared/bonus/wannacry/lock.svg';
const address='[REDACTED — NO PAYMENT ADDRESS]';
const noteName='!Please Read Me!.txt';
const legacyNote='Ooops, your files have been encrypted!\n\nThis is the WannaCry reconstruction in Trojan Simulator.\nOnly the fictional My Documents collection has changed.\n\nOpen @WanaDecryptor@.exe to view the recreated interface.\nUse Decrypt to restore the fictional files, or click Stop Infection\nto stop all active infections.\n\nNo payment is needed. No real files are encrypted.\n';
const note=`Q:  What's wrong with my files?

A:  Ooops, your important files are encrypted. It means you will not be
able to access them anymore until they are decrypted.
    If you follow our instructions we guarantee that you can decrypt all
your files quickly and safely!
    Let's start decrypting!

Q:  What do I do?

A:  First, you need to pay service fees for the decryption.
    Please send $300 worth of bitcoin to this bitcoin address:
15zGqZCTcys6eCjDkE3DypCjXi6QWRV6V1

    Next, please find the decrypt software on your desktop, an executable
file named "!WannaDecryptor!.exe".
    If it does not exist, download the software from the address below.
(You may need to disable your antivirus for a while.)

        rar password: wcry123

    Run and follow the instructions!
`;
const section=(heading,...paragraphs)=>el('section',{},el('h2',{text:heading}),...paragraphs.map(text=>el('p',{text})));
const button=(text,action)=>el('button',{class:'wana-button',text,onclick:action});

export class WannaCrySimulation{
 constructor({wm,tray,documents,onChange,addProgram,removeProgram}){
  Object.assign(this,{wm,tray,documents,onChange,addProgram,removeProgram});this.model=new WannaCryModel(documents.model);
  documents.setLockedHandler(()=>this.show());
 }
 get running(){return !['idle','restored'].includes(this.model.phase);}
 launch(){
  if(this.running){if(this.model.phase!=='encrypting')this.show();return;}
  this.wm.close(id);
  this.model.start();this.onChange();
  this.attachTray();this.tick();
 }
 attachTray(){
  this.removeTray?.();this.removeTray=this.tray.add({id,label:'WannaCry — changing fictional documents',icon,
   activate:()=>this.model.phase!=='encrypting'&&this.show()});
 }
 hostActions(){return [
  {id:'open',label:'Open Wana Decrypt0r',disabled:this.model.phase==='encrypting',run:()=>this.show()},
  {id:'advance-day',label:'Advance by one day',run:()=>this.advanceDay()}
 ];}
 snapshot(){return this.model.snapshot();}
 restore(saved){this.model.restore(saved);if(this.running){this.attachTray();if(this.model.phase!=='encrypting')this.installScene();this.tick();}this.onChange();}
 restoreWindow(saved){if(saved.id===id)this.show();else if(saved.id===id+'-message')this.contact();else if(saved.id===id+'-decrypt')this.decrypt(true);else if(saved.id===id+'-info')this.info(text(saved.recipe?.title,200),text(saved.recipe?.message,2000));else if(saved.id===id+'-readme'){
  // Older checkpoints saved this viewer as an editable textarea.
  const oldKey='0:TEXTAREA:textarea:@Please_Read_Me@.txt contents',newKey='0:TEXTAREA:textarea:'+noteName+' contents';
  const field=list(saved.fields,512).find(item=>item?.key===oldKey||item?.key===newKey);
  if(typeof field?.value==='string')saved.data={draft:field.value,caret:field.caret};
  if(saved.focusedField===oldKey)saved.focusedField=newKey;
  this.readme();
 }}
 readme(){
  const readmeId=id+'-readme';
  if(this.wm.windows.has(readmeId)){this.wm.restore(readmeId);return this.wm.windows.get(readmeId);}
  const w=new Notepad(this.wm,{id:readmeId,title:noteName+' - Notepad',content:note,readOnly:true,icon:'/shared/windows-xp/hires/txt.png'}).launch();
  const field=w.content.querySelector('textarea');
  let draft;
  w.sessionCapture=()=>({draft,caret:{start:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection}});
  w.sessionRestore=saved=>{
   const contents=text(saved.draft,65536,note);
   draft=contents===note||contents.replaceAll('\r\n','\n')===legacyNote?undefined:contents;
   field.value=draft??note;
   if(saved.caret)field.setSelectionRange(number(saved.caret.start,0,field.value.length),number(saved.caret.end,0,field.value.length),saved.caret.direction==='backward'?'backward':'forward');
  };
  return w;
 }
 tick(){
  clearTimeout(this.timer);const previous=this.model.phase,state=this.model.tick();
  if(previous==='encrypting'&&state.phase==='locked'){this.installScene();this.show();}
  if(previous==='decrypting'&&state.phase==='restored'){
   this.clearScene();this.removeTray?.();this.removeTray=null;
   this.decryptionLog?.replaceChildren(...this.documents.model.files.map(file=>el('div',{text:file.name+' — restored'})));
  }
  this.tray.update(id,{label:state.phase==='encrypting'?`WannaCry — ${state.locked} / ${state.total} fictional files`:state.phase==='restored'?'WannaCry — files restored':'WannaCry — simulated files locked'});
  this.update(state);
  if(previous!==state.phase)this.onChange();
  if(this.running)this.timer=setTimeout(()=>this.tick(),200);
 }
 installScene(){
  if(this.wallpaper)return;
  const name=text=>el('span',{text});
  this.wallpaper=el('div',{class:'wana-wallpaper','aria-hidden':'true'},
   el('strong',{text:'Ooops, your important files are encrypted.'}),
   el('p',{},'If you see this text, but don\'t see the ',name('"Wana Decrypt0r"'),' window, open the simulated decryptor again.'),
   el('p',{text:'Your fictional documents are waiting to be restored.'}),
   el('p',{},'Please find the application named ',name('"@WanaDecryptor@.exe"'),' on this desktop, or open WannaCry in Bonus.'),
   el('p',{text:'Run it and follow the instructions!'}),el('small',{text:'Trojan Simulator · fictional documents only · payment details redacted'}));
  this.wm.stage.prepend(this.wallpaper);this.wm.stage.classList.add('wana-active');
  this.addProgram({id:id+'-shortcut',name:'@WanaDecryptor@.exe',file:'Wana Decrypt0r 2.0',icon,launch:()=>this.show()});
  this.addProgram({id:id+'-note',name:noteName,file:'WannaCry note',content:note,readOnly:true,icon:'/shared/windows-xp/hires/txt.png',launch:()=>this.readme()});
 }
 clearScene(){this.wallpaper?.remove();this.wallpaper=null;this.wm.stage.classList.remove('wana-active');this.removeProgram(id+'-shortcut');this.removeProgram(id+'-note');}
 frame(options){return this.wm.open({...options,processId:id,processName:'WanaDecryptor.exe',className:'xp-dialog wannacry-frame '+(options.className||''),icon,centerOnDesktop:true});}
 show(){
  if(this.model.phase==='idle')return this.launch();
  if(this.wm.windows.has(id)){this.wm.restore(id);return;}
  const width=Math.min(760,this.wm.stage.clientWidth-12),height=Math.min(570,this.wm.stage.clientHeight-12);
  const w=this.frame({id,title:'Wana Decrypt0r 2.0',width,height,className:'wana-main',minimize:true,onClose:()=>{this.unsubscribeClock?.();this.unsubscribeClock=null;this.refs=null;}});
  const counter=(heading,days)=>{
   const date=el('div',{class:'wana-date'});
   const canvas=el('canvas',{class:'wana-digits',role:'img','aria-label':'Time left'});
   const meter=el('div',{class:'wana-meter','aria-hidden':'true'});
   return {canvas,meter,date,days,node:el('div',{class:'wana-countdown'},el('strong',{text:heading}),date,el('div',{class:'wana-time-label',text:'Time Left'}),canvas,meter)};
  };
  const payment=counter('Payment will be raised on',3),loss=counter('Your files will be lost on',7);
  const sidebar=el('aside',{class:'wana-sidebar'},el('img',{class:'wana-lock',src:icon,alt:'Padlock',draggable:false}),payment.node,loss.node,
   el('div',{class:'wana-links'},button('About bitcoin',()=>this.info('About bitcoin','The original program asked for Bitcoin. Payment details and external links are intentionally removed from this reconstruction.')),
    button('How to buy bitcoins?',()=>this.info('How to buy bitcoins?','There is nothing to buy in this simulation. Use Decrypt to restore the fictional documents.')),
    button('Contact Us',()=>this.contact())));
  const article=el('article',{class:'wana-article',tabIndex:0,'aria-label':'Ransom note'},
   section('What Happened to My Computer?','Your important files are encrypted.','Many of your documents, photos, videos, databases and other files are no longer accessible because they have been encrypted. Maybe you are busy looking for a way to recover your files, but do not waste your time. Nobody can recover your files without our decryption service.'),
   section('Can I Recover My Files?','Sure. We guarantee that you can recover all your files safely and easily. But you have not so enough time.','You can decrypt some of your files for free. Try now by clicking <Decrypt>.','But if you want to decrypt all your files, you need to pay.','You only have 3 days to submit the payment. After that the price will be doubled.','Also, if you don’t pay in 7 days, you won’t be able to recover your files forever.','We will have free events for users who are so poor that they couldn’t pay in 6 months.'),
   section('How Do I Pay?','[Payment instructions and wallet addresses redacted.]','In this reconstruction, Check Payment shows a local result. Decrypt restores the fictional documents without a payment.'),
   section('Contact','If you need our assistance, send a message by clicking <Contact Us>.'),
   el('p',{class:'wana-redaction',text:'[Instructions to disable security software or restore malware have been removed. Contact messages stay in this window and are discarded when it closes.]'}));
  const amount=el('strong',{text:'Send $300 worth of bitcoin to this address:'});
  const addressField=el('input',{value:address,readOnly:true,'aria-label':'Redacted payment address'});
  const copy=button('Copy',async()=>{addressField.focus();addressField.select();try{await navigator.clipboard.writeText(address);copy.textContent='Copied';}catch{copy.textContent='Selected';}});
  const pay=el('div',{class:'wana-payment'},el('div',{class:'wana-bitcoin','aria-label':'Bitcoin accepted here'},el('b',{text:'₿'}),el('span',{},el('strong',{text:'bitcoin'}),el('small',{text:'ACCEPTED HERE'}))),
   el('div',{class:'wana-address'},amount,el('div',{},addressField,copy)));
  const status=el('div',{class:'wana-state',role:'status'});
  const decrypt=button('Decrypt',()=>this.decrypt());
  w.content.append(el('div',{class:'wana-layout'},sidebar,el('main',{class:'wana-main-panel'},
   el('header',{class:'wana-heading'},el('h1',{text:'Ooops, your files have been encrypted!'}),el('select',{'aria-label':'Language'},el('option',{text:'English'}))),article,pay,
   el('div',{class:'wana-actions'},button('Check Payment',()=>this.info('Check Payment','No payment found. This is a local simulation; no payment service was contacted. Click Decrypt to restore the fictional documents.')),decrypt),status)));
  this.refs={payment,loss,amount,status,decrypt};this.updateDates();this.unsubscribeClock=desktopClock.subscribe(()=>this.updateDates());this.update(this.model.tick());
 }
 updateDates(){
  if(!this.refs)return;
  // Convert only displayed calendar dates. The model keeps its real timer clock.
  for(const counter of [this.refs.payment,this.refs.loss])counter.date.textContent=desktopClock.at(this.model.startedAt+counter.days*DAY).toLocaleString('en-US',{hour12:false});
 }
 update(state){
  if(this.refs){
   const r=this.refs;drawCounter(r.payment.canvas,countDown(state.paymentLeft));drawCounter(r.loss.canvas,countDown(state.lossLeft));
   r.payment.meter.style.setProperty('--remaining',String(state.paymentLeft/(3*DAY)));r.loss.meter.style.setProperty('--remaining',String(state.lossLeft/(7*DAY)));
   r.amount.textContent=`Send $${state.amount} worth of bitcoin to this address:`;
   r.status.textContent=state.phase==='restored'?'All fictional files have been restored.':state.phase==='encrypting'?`Preparing simulation: ${state.locked} / ${state.total} files`:
    state.phase==='decrypting'?`Restoring files: ${state.total-state.locked} / ${state.total}`:state.lossLeft===0?'Countdown expired. Fictional files remain recoverable with Decrypt.':'Local reconstruction · payment address redacted';
   r.decrypt.disabled=state.phase==='encrypting'||state.phase==='decrypting';
  }
  if(this.progress){this.progress.value=state.total-state.locked;this.progress.max=state.total;this.progressLabel.textContent=state.phase==='restored'?'Decryption completed.':`${state.total-state.locked} of ${state.total} files restored`;}
 }
 info(title,text){
  const mid=id+'-info';if(this.wm.windows.has(mid))return this.wm.restore(mid);
  const w=this.frame({id:mid,parent:id,title,width:420,height:168,minimize:false,taskbar:false,className:'wana-info',sound:'info'});
  w.sessionRecipe={type:'wana-info',title,message:text};
  w.content.append(el('p',{text}),button('OK',()=>this.wm.close(mid)));
 }
 contact(){
  const mid=id+'-message';if(this.wm.windows.has(mid))return this.wm.restore(mid);
  const w=this.frame({id:mid,parent:id,title:'Message',width:Math.min(540,this.wm.stage.clientWidth-24),height:310,minimize:false,taskbar:false,className:'wana-contact'});
  const text=el('textarea',{'aria-label':'Message',spellcheck:false});
  // Send intentionally has no handler other than closing this local window.
  w.content.append(text,el('div',{},button('Send',()=>this.wm.close(mid)),button('Cancel',()=>this.wm.close(mid))));text.focus();
 }
 decrypt(restoring=false){
  if(this.model.phase==='restored'&&!restoring)return this.info('Decrypt','All fictional documents have already been restored.');
  if(this.model.phase!=='locked'&&!restoring)return;
  const mid=id+'-decrypt';if(this.wm.windows.has(mid))return this.wm.restore(mid);
  const w=this.frame({id:mid,parent:id,title:'Decrypt',width:Math.min(540,this.wm.stage.clientWidth-24),height:340,minimize:false,taskbar:false,className:'wana-decrypt',onClose:()=>{this.progress=null;this.progressLabel=null;this.decryptionLog=null;}});
  this.decryptionLog=el('div',{class:'wana-file-log'},...this.documents.model.files.map(file=>el('div',{text:this.documents.model.displayName(file)})));
  this.progress=el('progress',{max:this.documents.model.files.length,value:0,'aria-label':'Decryption progress'});this.progressLabel=el('div',{text:'Ready to restore the fictional documents.'});
  const start=button('Start',()=>{if(this.model.decrypt()){start.disabled=true;this.tick();}});
  start.disabled=this.model.phase!=='locked';
  w.content.append(this.decryptionLog,this.progress,this.progressLabel,el('div',{class:'wana-dialog-actions'},start,button('Close',()=>this.wm.close(mid))));
 }
 advanceDay(){this.model.advanceDay();this.tick();}
 reset(){clearTimeout(this.timer);this.model.reset();this.removeTray?.();this.removeTray=null;this.clearScene();this.wm.close(id);this.wm.close(id+'-readme');this.onChange();}
}
