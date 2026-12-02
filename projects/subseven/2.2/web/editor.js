import {el,button,place,renderForm,fillList,menu} from './controls.js';
import {commandRows as formatCommandRows} from './editor-commands.js';
import {CGI_URL} from './notification-data.js';
import {persist,estimatedSize,addNotification,notificationLabel,validPort,summary} from './state.js';
import {showMessageBox} from '/shared/message-box.js';
import {saveServerDialog} from './server-save-dialog.js';
import {record} from '/shared/session/data.js';
import {DESKTOP_PATH} from '/shared/filesystem/model.js';
import {captureBoundEntry,boundName} from '/shared/server-binder.js';
import {boundFilePicker} from './bound-file-picker.js';
import {fileIcon} from '/shared/windows-xp/file-icons.js';
import {pluginFilePicker} from './plugin-file-picker.js';
import {isPluginCommand,pluginFromCommand,selectPlugin,pluginSize} from './plugin-selection.js';
import {SUBSEVEN_FOLDER_PATH} from './project-package.js';
import {newEditorDraft,applyEditorDirective,migrateSavedSettings} from './editor-settings.js';
import {editorSettingsDialog} from './editor-settings-dialog.js';
import {RESTRICTION_FEATURES} from './restriction-catalog.js';
import {normalizeRestrictionCommands} from './restriction-model.js';

export class Editor{
 constructor(wm,data,state,notify,servers,{fileSystem}={}){Object.assign(this,{wm,data,state,notify,servers,fileSystem});this.page=0;this.mode='normal';this.state.editor.commands??=[];this.commandExtra=this.state.editor.commands;}
 form(name,id,options={}){const f=this.data.forms[name];const w=this.wm.open({id,title:f.children.find(n=>n.class==='TSubForm')?.p.Title??f.p.Caption,width:f.p.ClientWidth,height:f.p.ClientHeight,form:name,centerOnDesktop:!!options.parent&&['poScreenCenter','poDesktopCenter'].includes(f.p.Position),icon:this.data.icons['16'],minimize:false,className:name==='MainNormal'?'normal-editor':'',...options});if(!w.rendered){renderForm(w,f,this.data,(n,w,e)=>this.action(n,w,e),(n,w,value)=>this.changed(n,w,value));w.rendered=true;const active=w.get(f.p.ActiveControl);if(active)active.focus();}return w;}
 launch(){if(this.wm.windows.has('editor'))return this.wm.restore('editor');if(this.wm.windows.has('editor-select'))return this.wm.restore('editor-select');if(this.fileSystem)migrateSavedSettings(this.fileSystem,this.state.editor);newEditorDraft(this.state);this.commandExtra=this.state.editor.commands;this.page=0;persist(this.state);const w=this.form('pick','editor-select',{minimize:false});this.bind(w,'OutlookBtn1',()=>{this.wm.close(w.id);this.open('advanced');});this.bind(w,'OutlookBtn2',()=>{this.wm.close(w.id);this.open('normal');});return w;}
 bind(w,name,fn){const n=w.get(name);if(n)n.onclick=fn;}
 open(mode='normal'){const old=this.wm.windows.get('editor');const position=old?{x:old.x,y:old.y}:{};if(old)this.wm.close('editor');this.mode=mode;const w=this.form(mode==='normal'?'MainNormal':'es','editor',{...position});if(mode==='normal'){for(const [name,value] of Object.entries(this.state.editor.fields)){const n=w.get(name);if(n?.input)n.input.checked=!!value;else if(n&&'value'in n)n.value=value;}this.showPage(this.page);this.renderNormalLists(w);this.updateSize();this.renderIcons(w);this.updateEnabled(w);}else{this.renderCommands(w);this.setupAdvanced(w);}return w;}
 showPage(index){this.page=index;const w=this.wm.windows.get('editor');if(w?.form!=='MainNormal')return;w.node.querySelectorAll('.vcl-page').forEach((n,i)=>n.hidden=i!==index);w.node.querySelectorAll('.side-menu').forEach(n=>n.classList.toggle('chosen',Number(n.dataset.control.replace('menu',''))===index+1));const focused=w.node.querySelector('.vcl-page:not([hidden]) input');if(focused&&index===0){focused.focus();focused.select();}}
 updateSize(){const w=this.wm.windows.get('editor');if(w?.form==='MainNormal')w.get('Label5').textContent='size: '+estimatedSize(this.state).toLocaleString('en-GB').replaceAll('\u202f',' ')+' bytes';persist(this.state);}
 changed(n,w,value){if(w.form==='MainNormal'){this.state.editor.fields[n.name]=value;if(n.class.includes('Radio')){this.state.editor.fields.FlatRadioButton1=w.get('FlatRadioButton1').input.checked;this.state.editor.fields.FlatRadioButton2=w.get('FlatRadioButton2').input.checked;}this.updateEnabled(w);if(n.name==='FlatCheckBox15')this.renderIcons(w);this.updateSize();}else if(w.form==='prefs'||w.form==='startup'){} }
 updateEnabled(w){const fields=this.state.editor.fields;w.get('FlatEdit1').disabled=!!fields.FlatCheckBox16;w.get('FlatEdit7').disabled=!fields.FlatRadioButton2;for(const [check,input] of [['FlatCheckBox10','FlatEdit9'],['FlatCheckBox11','FlatEdit10'],['FlatCheckBox12','FlatEdit11']])w.get(input).disabled=!fields[check];const webPlugin=w.get('OutlookBtn25');if(webPlugin){webPlugin.disabled=true;webPlugin.dataset.hint='Plugins are available from the SubSeven 2.2\\plugins folder.';}w.get('Label23').textContent='Select plugins from the SubSeven 2.2\\plugins folder. Each plugin can be included once.\nRemove a plugin from this list to leave it out of the generated server.';w.get('Label20').textContent='plugins included with this server:';}
 renderNormalLists(w){fillList(w.get('ListBox1'),this.state.editor.notifications.map(notificationLabel),{onDouble:i=>{this.state.editor.notifications.splice(i,1);this.renderNormalLists(w);this.updateSize();}});fillList(w.get('ListView1'),this.state.editor.bound.map(f=>[f.name,f.size,f.action,f.extract]),{columns:true});fillList(w.get('ListView2'),this.state.editor.plugins.map(f=>[f.name,pluginSize(f.size)]),{columns:true});fillList(w.get('ListBox2'),this.state.editor.restrictions,{multi:true});fillList(w.get('ListBox3'),this.state.editor.downloads.map(f=>f.url+' → '+f.name));}
 renderIcons(w){const box=w.get('ListBox4');box.replaceChildren();const icons=this.data.lists['MainNormal.ImageList1']||[];icons.forEach((v,i)=>{const b=button('',()=>{this.state.editor.selectedIcon=i;this.state.editor.fields.FlatCheckBox15=true;w.get('FlatCheckBox15').input.checked=true;this.renderIcons(w);persist(this.state);},{title:'icon '+i,class:'icon-choice'+(this.state.editor.selectedIcon===i?' selected':'')});b.append(el('img',{src:v.url,width:32,height:32,alt:'icon '+i}));box.append(b);});const image=w.get('Image1');image.src=this.state.editor.fields.FlatCheckBox15?(icons[this.state.editor.selectedIcon]?.url||this.data.icons['32']):'/shared/windows-xp/png/executable-32.png';image.alt=this.state.editor.fields.FlatCheckBox15?'Selected server icon':'Default application icon';image.hidden=false;}
 deleteSelection(name,array){const w=this.wm.windows.get('editor');const selection=w.get(name)?.selection||new Set();if(!selection.size)return;this.state.editor[array]=this.state.editor[array].filter((_,i)=>!selection.has(i));this.renderNormalLists(w);this.updateSize();}
 help(topic='notifications',parent='editor'){
  const w=this.form('help','editor-help',{parent,resizable:true,minWidth:300,minHeight:160}),memo=w.get('Memo1'),toggle=w.get('OutlookBtn2');
  const text=this.data.help[topic]||topic;let variables=false;
  memo.value=text;memo.readOnly=true;
  this.bind(w,'OutlookBtn1',()=>this.wm.close(w.id));
  toggle.onclick=()=>{variables=!variables;memo.value=variables?this.data.help.variables:text;memo.scrollTop=0;toggle.textContent=variables?'<< back':'variables';};
  w.sessionCapture=()=>({variables});w.sessionRestore=s=>{if(s.variables===true&&!variables)toggle.click();};
  return w;
 }
 prompt(label,initial,done,parent='editor',{width=241}={}){
  const w=this.form('editfrm','editor-prompt',{parent,width});
  w.get('Label1').textContent=label;w.get('FlatEdit1').value=initial;
  // renderForm already applies the DFM right anchors at the requested width.
  // Applying the width delta again would push OK and Cancel out of the form.
  this.bind(w,'OutlookBtn1',()=>{if(done(w.get('FlatEdit1').value)!==false)this.wm.close(w.id);});
  this.bind(w,'OutlookBtn2',()=>this.wm.close(w.id));
  w.get('FlatEdit1').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();w.get('OutlookBtn1').click();}};
  if(['preset name:','command:','path:'].includes(label))w.sessionRecipe={type:'editor-prompt',operation:label,parent};
  w.get('FlatEdit1').focus();w.get('FlatEdit1').select();return w;
 }
 notification(kind,parent='editor',full=this.mode==='advanced'){
  if(kind==='CGI')return this.cgiNotification(parent);
  const prompts={
   ICQ:{label:'uin:',field:'uin'},
   'e-mail':{label:'e-mail:',field:'email'},
   SIN:{label:'add SIN notification: [type the ip number, a SPACE and the port number]',field:'address',width:380},
   CGI:{label:'path to the CGI script: [url] [code - if required]',field:'url'}
  };
  if((!full&&kind!=='IRC')||kind==='CGI'){
   const config=prompts[kind];
   return this.prompt(config.label,'',value=>{
    if(!value.trim())return false;
    addNotification(this.state,kind,{[config.field]:value.trim()});this.refresh();
   },parent,{width:config.width||241});
  }
  const names={ICQ:'addicq','e-mail':'addemail',IRC:full?'addirc':'addirc2',SIN:'addstaticip'};
  const w=this.form(names[kind],'editor-notification',{parent});
  // The original forms open empty; scenarios only add data after user input.
  for(const control of w.refs.values())if(control.matches('input:not([type=checkbox]):not([type=radio]),textarea')&&!control.hidden)control.value=control.type==='number'?'10000':'';
  this.bind(w,'OutlookBtn1',()=>{
   const fields={};for(const[name,control]of w.refs)if(control.matches('input,textarea')&&!control.hidden)fields[name]=control.value;
   if(!Object.entries(fields).some(([name,value])=>name!=='FlatSpinEditInteger1'&&String(value).trim()))return;
   addNotification(this.state,kind,fields);this.wm.close(w.id);this.refresh();
  });
  this.bind(w,'OutlookBtn2',()=>this.wm.close(w.id));
  this.bind(w,'OutlookBtn3',()=>this.help({ICQ:'icq','e-mail':'email',IRC:'irc',SIN:'sin'}[kind],w.id));
  [...w.refs.values()].find(control=>control.matches('input,textarea')&&!control.hidden)?.focus();
  return w;
 }
 cgiNotification(parent='editor',entry=null){
  const w=this.prompt('CGI notification URL:',CGI_URL,()=>{
   if(entry){entry.fields={url:CGI_URL};entry.label=notificationLabel(entry);}
   else addNotification(this.state,'CGI',{url:CGI_URL});
   this.refresh();
  },parent,{width:420});
  w.get('FlatEdit1').readOnly=true;w.get('FlatEdit1').setAttribute('aria-label','CGI notification URL');return w;
 }
 refresh(){const w=this.wm.windows.get('editor');if(w?.form==='MainNormal'){this.renderNormalLists(w);this.updateSize();}else if(w){this.renderCommands(w);persist(this.state);}}
 filePicker(kind,callback,parent='editor',save=false){
  if(save)return saveServerDialog(this.wm,callback,parent);
  if(kind==='bound')return boundFilePicker(this.wm,this.fileSystem,callback,parent);
  if(kind==='plugin')return pluginFilePicker(this.wm,this.fileSystem,this.state.editor.plugins,callback,parent);
  const w=this.wm.open({id:'virtual-file-picker',title:save?'Save As':'Open',width:508,height:274,parent,minimize:false,className:'xp-dialog'}),c=w.content;
  const folders={'Desktop':[],'Subseven2.2':['cgi/','download/','help/','plugins/','skins/','commands.cfg','EditServer.exe','ICQMAPI.dll','readme.txt','sin.exe','sub7.exe'],'plugins':['keys.dll','passwords.dll','screen.dll','sounds.dll'],'My Documents':['readme.txt','notes.txt','picture.bmp','music.mp3']};
  if(kind==='icon')folders['My Documents']=['shell32.dll','notepad.exe','folder.ico'];
  let selected=save?'server.exe':'',previous='Subseven2.2';
  c.append(place(el('label',{text:save?'Save in:':'Look in:'}),9,35,100,20));
  const location=place(el('select',{'aria-label':'Virtual folder'},...Object.keys(folders).map(text=>el('option',{text}))),112,32,190,22);location.value=save?'Desktop':'Subseven2.2';c.append(location);
  const list=place(el('div',{class:'xp-files',role:'listbox'}),6,60,487,138);c.append(list);
  const nameInput=place(el('input',{'aria-label':'Virtual file name',value:selected}),122,207,282,21);
  const accept=()=>{const name=nameInput.value.trim();if(!name)return;if(name.endsWith('/')){openFolder(name.slice(0,-1));return;}callback(name);this.wm.close(w.id);};
  const openFolder=name=>{previous=location.value;if(!folders[name]){folders[name]=[];location.append(el('option',{text:name}));}location.value=name;draw();};
  const draw=()=>{list.replaceChildren();for(const name of folders[location.value]||[]){const icon=fileIcon({name,kind:name.endsWith('/')?'directory':'file'},16);const b=button('',()=>{selected=name;nameInput.value=name;list.querySelectorAll('button').forEach(n=>n.classList.toggle('selected',n===b));},{class:'xp-file'});b.append(el('img',{src:icon,alt:''}),el('span',{class:'shell-file-label',text:name.replace(/\/$/,'')}));b.ondblclick=()=>name.endsWith('/')?openFolder(name.slice(0,-1)):accept();list.append(b);}};
  location.onchange=draw;
  for(const[label,title,x,action]of [['←','Previous folder',305,()=>{location.value=previous;draw();}],['↑','Up one level',329,()=>{location.value='Subseven2.2';draw();}],['▣','New folder',353,()=>{const name='New folder '+(Object.keys(folders).length-2);folders[location.value].push(name+'/');draw();}],['▦','Change view',377,()=>list.classList.toggle('details')]])c.append(place(button(label,action,{class:'xp-tool',title,'aria-label':title}),x,32,22,22));
  c.append(place(el('label',{text:'File name:'}),9,210,110,20),nameInput,place(el('label',{text:'Files of type:'}),9,239,110,20));
  const types=place(el('select',{'aria-label':'File type'},el('option',{text:save?'exe files':'all files (*.*)'})),122,236,282,21);c.append(types);
  c.append(place(button(save?'Save':'Open',accept,{class:'xp-button'}),418,206,75,23),place(button('Cancel',()=>this.wm.close(w.id),{class:'xp-button'}),418,235,75,23));
  nameInput.onkeydown=e=>{if(e.key==='Enter')accept();};if(kind==='plugin')location.value='plugins';if(kind==='bound'||kind==='icon')location.value='My Documents';draw();
  w.sessionCapture=()=>({folders,folder:location.value,previous,details:list.classList.contains('details')});
  w.sessionRestore=s=>{
   for(const [name,files]of Object.entries(record(s.folders)).slice(0,64))if(name.length<=200&&Array.isArray(files))folders[name]=files.slice(0,256).filter(f=>typeof f==='string'&&f.length<=200);
   location.replaceChildren(...Object.keys(folders).map(text=>el('option',{text})));
   location.value=Object.hasOwn(folders,s.folder)?s.folder:'Subseven2.2';previous=Object.hasOwn(folders,s.previous)?s.previous:'Subseven2.2';list.classList.toggle('details',s.details===true);draw();
  };
 }
 addBound(action){if(!this.fileSystem)return;this.filePicker('bound',path=>{if(this.state.editor.bound.length>=64)throw Error('A server can contain at most 64 attachments.');this.state.editor.bound.push(captureBoundEntry(this.fileSystem,path,action));this.refresh();});}
 addPlugin(web=false,replaceIndex){if(web)return;return pluginFilePicker(this.wm,this.fileSystem,this.state.editor.plugins,path=>{selectPlugin(this.state.editor,path,{replaceIndex});this.refresh();},'editor',replaceIndex);}
 setExtraCommand(value,index){
  try{if(applyEditorDirective(this.state.editor,value)){if(index!=null)this.commandExtra.splice(index,1);this.refresh();return true;}}catch(error){this.notify(error.message);return false;}
  if(isPluginCommand(value)){
   const plugin=pluginFromCommand(value);
   try{selectPlugin(this.state.editor,plugin);}catch(error){this.notify(error.message);return false;}
   if(index!=null)this.commandExtra.splice(index,1);
  }else if(index!=null)this.commandExtra[index]=value;
  else if(value.trim())this.commandExtra.push(value);
  this.refresh();return true;
 }
 restrictionDialog(){const w=this.form('Predefined','editor-features',{parent:'editor'});fillList(w.get('ListBox1'),RESTRICTION_FEATURES.map(feature=>feature.label),{multi:true});this.bind(w,'OutlookBtn1',()=>{const commands=[...this.state.editor.restrictions];for(const i of w.get('ListBox1').selection||[])commands.push(...(RESTRICTION_FEATURES[i]?.commands||[]));this.state.editor.restrictions=normalizeRestrictionCommands(commands);this.wm.close(w.id);this.refresh();});this.bind(w,'OutlookBtn2',()=>this.wm.close(w.id));return w;}
 downloadDialog(){const w=this.form('addweb','editor-web-file',{parent:'editor'});w.get('FlatEdit1').value='https://example.invalid/readme.txt';w.get('FlatEdit2').value='readme.txt';this.bind(w,'OutlookBtn1',()=>{this.state.editor.downloads.push({url:w.get('FlatEdit1').value,name:w.get('FlatEdit2').value});this.wm.close(w.id);this.refresh();});this.bind(w,'OutlookBtn2',()=>this.wm.close(w.id));this.bind(w,'OutlookBtn3',()=>this.help('web',w.id));}
 errorDialog(){
  const id='editor-error',existing=this.wm.windows.get(id);
  if(existing){this.wm.restore(id);return existing;}
  const w=this.form('MsgManager',id,{owner:'editor',taskbar:false,centerOnDesktop:true});
  const saved=this.state.editor.error;let kind=saved.kind||'[none]';
  w.get('FlatEdit1').value=saved.title;w.get('FlatEdit2').value=saved.message;w.get('OutlookBtn1').textContent=this.mode==='normal'?'ok':'add';
  for(const n of w.refs.values()){
   if(n.classList.contains('radio'))n.input.checked=n.textContent.trim()===(saved.buttons||'OK');
   if(n.matches('button')&&(n.classList.contains('glyph-caption')||n.textContent.trim()==='[none]')){n.classList.add('error-icon-choice');n.classList.toggle('pressed',n.textContent.trim()===kind);n.setAttribute('aria-pressed',String(n.textContent.trim()===kind));n.onclick=()=>{kind=n.textContent.trim();w.node.querySelectorAll('.error-icon-choice').forEach(b=>{b.classList.toggle('pressed',b===n);b.setAttribute('aria-pressed',String(b===n));});};}
  }
  this.bind(w,'OutlookBtn25',()=>this.previewError(w,kind));this.bind(w,'OutlookBtn2',()=>this.wm.close(w.id));
  w.sessionCapture=()=>({kind});w.sessionRestore=s=>{if(['error','warning','info','question','[none]'].includes(s.kind)){kind=s.kind;w.node.querySelectorAll('.error-icon-choice').forEach(b=>{b.classList.toggle('pressed',b.textContent.trim()===kind);b.setAttribute('aria-pressed',String(b.textContent.trim()===kind));});}};
  this.bind(w,'OutlookBtn3',()=>this.help('message',w.id));
  this.bind(w,'OutlookBtn1',()=>{this.state.editor.error={title:w.get('FlatEdit1').value,message:w.get('FlatEdit2').value,kind,buttons:[...w.refs.values()].find(n=>n.classList.contains('radio')&&n.input.checked)?.textContent||'OK'};if(this.mode==='advanced')this.state.editor.fields.FlatCheckBox14=true;this.wm.close(w.id);this.refresh();});return w;
 }
 previewError(parent,kind){
  const selected=[...parent.refs.values()].find(n=>n.classList.contains('radio')&&n.input.checked),labels=(selected?.textContent||'OK').split(',').map(s=>s.trim());
  const message=parent.get('FlatEdit2').value.replaceAll('|','\n');
  return showMessageBox(this.wm,{id:'preview-error',title:parent.get('FlatEdit1').value,parent:parent.id,message,kind,captionIcon:null,buttons:labels});
 }
 save(){
  const f=this.state.editor.fields;
  if(!f.FlatCheckBox16&&!validPort(f.FlatEdit1)){this.notify('Invalid port: choose a value from 1 to 65535.');return;}
  if((f.FlatEdit2||'')!==(f.FlatEdit3||'')||(f.FlatEdit5||'')!==(f.FlatEdit6||'')){this.notify('Passwords and their confirmation must match.');return;}
  this.filePicker('save',name=>{
   if(!name.toLowerCase().endsWith('.exe'))name+='.exe';
   try{boundName(name);}catch(error){this.notify(error.message);return false;}
   const path=DESKTOP_PATH+'\\'+name,existing=this.servers.findByPath?.(path);
   const file=this.fileSystem?.stat(path);
   const fileInUse=()=>showMessageBox(this.wm,{id:'server-save-error',title:'Error Copying File or Folder',parent:'virtual-file-picker',kind:'error',
    message:'Cannot replace '+name+': It is being used by another person or program.\n\nClose any programs that might be using the file and try again.'});
   if(this.servers.isRunningFile?.(path)){fileInUse();return false;}
   const save=()=>{
    const icon=f.FlatCheckBox15?this.data.lists['MainNormal.ImageList1']?.[this.state.editor.selectedIcon]?.url:undefined;
    let server,previousFiles;
    try{
     if(!existing&&file?.userGenerated){previousFiles=this.fileSystem.snapshot();this.fileSystem.remove(path);}
     server=this.servers.generate({name,replaceId:existing?.id,port:f.FlatCheckBox16?1024+Math.floor(Math.random()*64512):f.FlatEdit1,password:f.FlatEdit2||'',label:f.FlatEdit4,icon,settings:this.state.editor,startupMessage:f.FlatCheckBox14?{...this.state.editor.error}:null});}
    catch(error){if(previousFiles)this.fileSystem.restore(previousFiles);if(error.code==='FILE_IN_USE')fileInUse();else showMessageBox(this.wm,{id:'server-save-error',title:'Save As',parent:'virtual-file-picker',kind:'error',message:error.message});return false;}
    const record=summary(this.state,server.name);record.connection={host:'127.0.0.1',port:server.port};this.state.exports.push(record);
    this.notify(server.name+' created on the desktop. Double-click it to start the server, then connect to 127.0.0.1:'+server.port+'.');persist(this.state);
    this.wm.close('virtual-file-picker');return true;
   };
   if(file||existing){
    if(!existing&&!file?.userGenerated){showMessageBox(this.wm,{id:'server-save-error',title:'Save As',parent:'virtual-file-picker',kind:'error',message:'Cannot replace '+name+': Access is denied.\n\nThe file is part of the original desktop.'});return false;}
    showMessageBox(this.wm,{id:'server-save-replace',title:'Save As',parent:'virtual-file-picker',kind:'warning',buttons:['Yes','No'],
     message:name+' already exists.\nDo you want to replace it?',onChoice:choice=>{if(choice==='Yes')save();}});
    return false;
   }
   return save();
  },'editor',true);
 }
 settingsDialog(mode){migrateSavedSettings(this.fileSystem,this.state.editor);return editorSettingsDialog(this,mode);}
 settingsMenu(anchor){menu([{label:'save settings to file...',action:()=>this.settingsDialog('save')},'-',{label:'load settings from file...',action:()=>this.settingsDialog('load')}],anchor);}
 action(n,w,e){if(w.form!=='MainNormal')return;const name=n.name;if(/^menu\d$/.test(name))return this.showPage(Number(name.slice(4))-1);const actions={OutlookBtn8:()=>this.save(),OutlookBtn9:()=>this.open('advanced'),OutlookBtn6:()=>this.settingsMenu(e.currentTarget),OutlookBtn10:()=>this.notification('ICQ'),OutlookBtn11:()=>this.notification('e-mail'),OutlookBtn12:()=>this.notification('CGI'),OutlookBtn13:()=>this.notification('IRC'),OutlookBtn14:()=>this.notification('SIN'),OutlookBtn15:()=>this.help(),OutlookBtn16:()=>this.addBound('extracted'),OutlookBtn17:()=>this.addBound('executed'),OutlookBtn18:()=>{const i=[...(w.get('ListView1').selection||[])][0];if(i!=null)this.prompt('new extract name:',this.state.editor.bound[i].extract,v=>{try{this.state.editor.bound[i].extract=boundName(v);this.refresh();}catch(error){this.notify(error.message);return false;}});},OutlookBtn19:()=>this.deleteSelection('ListView1','bound'),OutlookBtn20:()=>this.addPlugin(),OutlookBtn21:()=>this.deleteSelection('ListView2','plugins'),OutlookBtn25:()=>this.addPlugin(true),OutlookBtn22:()=>this.restrictionDialog(),OutlookBtn23:()=>this.deleteSelection('ListBox2','restrictions'),OutlookBtn24:()=>this.prompt('allowed command:','SCREENCAPTURE',v=>{if(!v.trim())return false;this.state.editor.restrictions=normalizeRestrictionCommands([...this.state.editor.restrictions,v]);this.refresh();}),OutlookBtn1:()=>this.errorDialog(),OutlookBtn2:()=>this.downloadDialog(),OutlookBtn3:()=>this.deleteSelection('ListBox3','downloads'),OutlookBtn4:()=>this.filePicker('icon',name=>{this.state.editor.selectedIcon=name.endsWith('.ico')?6:name.endsWith('.exe')?3:0;this.state.editor.fields.FlatCheckBox15=true;w.get('FlatCheckBox15').input.checked=true;this.renderIcons(w);persist(this.state);}),OutlookBtn5:()=>{this.state.editor.selectedIcon=0;this.renderIcons(w);persist(this.state);}};actions[name]?.();}
 commandRows(){return formatCommandRows(this.state.editor,this.data.commandStrings);}
 commandList(){return this.commandRows().map(r=>r.text);}
 renderCommands(w){fillList(w.get('ListBox1'),this.commandList(),{onDouble:(i,item)=>{w.get('ListBox1').children[i]?.click();this.editCommand(w);}});w.get('Label2').textContent='stub file: '+SUBSEVEN_FOLDER_PATH+'\\server.exe';}
 setupAdvanced(w){
  const actions={OutlookBtn1:()=>this.open('normal'),ToolbarButton972:()=>this.save(),ToolbarButton974:()=>this.notification('ICQ','editor',true),ToolbarButton975:()=>this.notification('e-mail'),ToolbarButton976:()=>this.notification('IRC','editor',true),ToolbarButton977:()=>this.errorDialog(),ToolbarButton978:()=>this.advancedSettings('startup'),ToolbarButton979:()=>this.advancedSettings('prefs'),ToolbarButton9714:()=>this.addPlugin(true),ToolbarButton9715:()=>this.downloadDialog(),ToolbarButton9717:()=>this.notification('SIN'),ToolbarButton9718:()=>this.notification('CGI'),ToolbarButton9720:e=>menu([{label:'add plugin...',action:()=>this.addPlugin()},'-',{label:'add execute file...',action:()=>this.addBound('executed')},'-',{label:'add normal file...',action:()=>this.addBound('extracted')}],e.currentTarget),ToolbarButton9710:()=>this.prompt('command:','',v=>this.setExtraCommand(v)),ToolbarButton9716:()=>this.editCommand(w),ToolbarButton9711:()=>this.moveCommand(w,-1),ToolbarButton9712:()=>this.moveCommand(w,1),ToolbarButton9713:()=>this.deleteCommand(w),ToolbarButton9719:e=>this.settingsMenu(e.currentTarget)};
  for(const[name,fn]of Object.entries(actions))this.bind(w,name,fn);
  const webPlugin=w.get('ToolbarButton9714');if(webPlugin){webPlugin.disabled=true;webPlugin.dataset.hint='Plugins are available from the SubSeven 2.2\\plugins folder.';}
 }
 editCommand(w){
  const i=[...(w.get('ListBox1').selection||[])][0],row=this.commandRows()[i];if(!row)return;
  if(row.kind==='field')return this.prompt(row.text.slice(0,row.text.lastIndexOf(' '))+':',this.state.editor.fields[row.field]||'',v=>{if(row.field==='FlatEdit1'&&!validPort(v)){this.notify('Invalid port.');return false;}this.state.editor.fields[row.field]=v;if(row.field==='FlatEdit2')this.state.editor.fields.FlatEdit3=v;if(row.field==='FlatEdit5')this.state.editor.fields.FlatEdit6=v;this.refresh();});
  if(row.kind==='startup')return this.advancedSettings('startup');
  if(row.kind==='flag')return this.advancedSettings('prefs');
  if(row.kind==='message')return this.errorDialog();
  if(row.kind==='plugins')return this.addPlugin(false,row.index);
  if(row.kind==='restrictions')return this.prompt('allowed command:',this.state.editor.restrictions[row.index],value=>{const rules=normalizeRestrictionCommands([value]);if(!rules.length)return false;this.state.editor.restrictions.splice(row.index,1,...rules);this.state.editor.restrictions=normalizeRestrictionCommands(this.state.editor.restrictions);this.refresh();});
  if(row.kind==='notifications'){
   const entry=this.state.editor.notifications[row.index];
   if(entry.kind==='CGI')return this.cgiNotification('editor',entry);
   const modal=this.notification(entry.kind,'editor',true);
   for(const[name,value]of Object.entries(entry.fields)){const control=modal.get(({uin:'FlatEdit1',email:'FlatEdit3',address:'FlatEdit1'})[name]||name);if(control)control.value=value;}
   modal.get('OutlookBtn1').textContent='update';
   this.bind(modal,'OutlookBtn1',()=>{const fields={};for(const[name,n]of modal.refs)if(n.matches('input,textarea')&&!n.hidden)fields[name]=n.value;entry.fields=fields;entry.label=notificationLabel(entry);this.wm.close(modal.id);this.refresh();});return;
  }
  this.prompt('edit command:',row.text,v=>{if(row.kind==='commands')return this.setExtraCommand(v,row.index);if(this.setExtraCommand(v)===false)return false;this.state.editor.removedCommands??=[];this.state.editor.removedCommands.push(row.text);this.refresh();});
 }
 deleteCommand(w){const i=[...(w.get('ListBox1').selection||[])][0],row=this.commandRows()[i];if(!row)return;if(row.kind==='field')this.state.editor.fields[row.field]='';else if(row.kind==='flag')this.state.editor.fields[row.field]=false;else if(row.kind==='startup')for(let j=3;j<=9;j++)this.state.editor.fields['FlatCheckBox'+j]=false;else if(row.kind==='message')this.state.editor.fields.FlatCheckBox14=false;else if(Array.isArray(this.state.editor[row.kind]))this.state.editor[row.kind].splice(row.index,1);else{this.state.editor.removedCommands??=[];this.state.editor.removedCommands.push(row.text);}this.refresh();}
 moveCommand(w,delta){const rows=this.commandList(),i=[...(w.get('ListBox1').selection||[])][0];if(i==null||i+delta<0||i+delta>=rows.length)return;[rows[i],rows[i+delta]]=[rows[i+delta],rows[i]];this.state.editor.commandOrder=rows;this.refresh();w.get('ListBox1').children[i+delta]?.click();}
 commandMenu(anchor){menu([{label:'server settings',action:()=>this.advancedSettings('prefs')},{label:'startup methods',action:()=>this.advancedSettings('startup')},'-',...['ICQ','e-mail','IRC','SIN','CGI'].map(kind=>({label:'add '+kind+' notification',action:()=>this.notification(kind,'editor',true)})),{label:'add command...',action:()=>this.prompt('command:','',v=>this.setExtraCommand(v))},{label:'download from web...',action:()=>this.downloadDialog()},{label:'normal mode',action:()=>this.open('normal')}],anchor);}
 advancedSettings(type){const w=this.form(type,'editor-settings',{parent:'editor'});const fields=this.state.editor.fields;const mapping=type==='prefs'?{FlatEdit1:'FlatEdit1',FlatEdit2:'FlatEdit2',FlatEdit3:'FlatEdit4',FlatEdit4:'FlatEdit5',FlatEdit5:'FlatEdit7',FlatCheckBox1:'FlatCheckBox1',FlatCheckBox2:'FlatCheckBox2',FlatCheckBox3:'FlatCheckBox16',FlatRadioButton1:'FlatRadioButton1',FlatRadioButton2:'FlatRadioButton2'}:{FlatEdit1:'FlatEdit8',...Object.fromEntries(Array.from({length:7},(_,i)=>['FlatCheckBox'+(i+1),'FlatCheckBox'+(i+3)]))};for(const [a,b]of Object.entries(mapping)){const n=w.get(a);if(n.input)n.input.checked=!!fields[b];else n.value=fields[b]||'';}this.bind(w,'OutlookBtn1',()=>{for(const[a,b]of Object.entries(mapping)){const n=w.get(a);fields[b]=n.input?n.input.checked:n.value;}if(type==='prefs'){fields.FlatEdit3=fields.FlatEdit2;fields.FlatEdit6=fields.FlatEdit5;}this.wm.close(w.id);this.refresh();});this.bind(w,'OutlookBtn2',()=>this.wm.close(w.id));this.bind(w,'OutlookBtn3',()=>this.help(type==='startup'?'startup':'settings',w.id));this.bind(w,'OutlookBtn4',()=>{for(const[a]of Object.entries(mapping)){const n=w.get(a);if(n.input)n.input.checked=false;else n.value=a==='FlatEdit1'?(type==='prefs'?'27374':'RunDLL32'):'';}});}
}
