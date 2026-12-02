import {text,number,list,record,choice} from '/shared/session/data.js';
import {validatedState,freshState} from './state.js';
import {openVirtualFile,showRemotePicture} from './file-manager.js';
import {openUploadPicker} from './file-upload-picker.js';
import {openMatrixColors} from './matrix-colors.js';

// Project-owned recipes reopen known UI factories, never functions or markup
// supplied by storage. Only dialog-opening editor actions are replayable.
const normalActions=['OutlookBtn8','OutlookBtn10','OutlookBtn11','OutlookBtn12','OutlookBtn13','OutlookBtn14','OutlookBtn15','OutlookBtn16','OutlookBtn17','OutlookBtn18','OutlookBtn20','OutlookBtn25','OutlookBtn22','OutlookBtn24','OutlookBtn1','OutlookBtn2','OutlookBtn4'];
export function projectSession({wm,editor,sin,client,state}){
 const wrap=(name,recipe)=>{
  const original=editor[name];editor[name]=function(...args){const before=new Set(wm.windows.keys()),result=original.apply(this,args);for(const w of wm.windows.values())if(!before.has(w.id)&&w.id!=='editor')w.sessionRecipe=recipe(args);return result;};
 };
 for(const name of ['notification','help','advancedSettings','errorDialog','downloadDialog','restrictionDialog','addPlugin','addBound','save'])wrap(name,args=>({type:'editor',method:name,args:args.filter(v=>['string','boolean','number'].includes(typeof v))}));
 wrap('action',([n,w])=>({type:'editor-action',control:n.name,form:w.form}));
 wrap('editCommand',([w])=>({type:'editor-command',index:[...(w.get('ListBox1').selection||[])][0]}));
 const snapshot=()=>({state,editor:{mode:editor.mode,page:editor.page},client:client.snapshot(),sinClipboard:sin.clipboard});
 const restore=data=>{
  data=record(data);const clean=validatedState(data.state,freshState);for(const key of Object.keys(state))delete state[key];Object.assign(state,clean);
  editor.commandExtra=state.editor.commands;editor.mode=choice(data.editor?.mode,['normal','advanced']);editor.page=Math.floor(number(data.editor?.page,0,7));
  if(!state.sin.listening)sin.notifications.setListening(false);sin.sync();sin.clipboard=text(data.sinClipboard);client.restoreState(record(data.client));
 };
 const open=s=>{
  if(s.id==='editor')return editor.open(editor.mode);
  if(s.id==='editor-select')return editor.launch();
  if(s.id==='sin')return sin.launch();
  if(s.id==='sin-help')return sin.help();
  // The former bundled desktop document was retired; do not reopen saved copies.
  if(s.id==='readme')return;
  if(s.id==='client')return client.launch();
  if(s.id==='client-password')return client.passwordDialog(typeof s.recipe?.serverId==='string'?s.recipe.serverId:undefined,{recover:s.recipe?.recover===true});
  if(s.id==='client-connection-picker')return client.connectionPicker.open();
  if(s.id==='client-about')return client.about();
  if(s.id==='client-tictactoe-terminal')return client.tictactoe.openTerminal();
  if(s.id==='client-matrix-terminal')return client.matrix.openTerminal();
  if(s.id==='client-realistic-matrix-terminal')return client.realisticMatrix.openTerminal();
  if(s.id==='client-sendkeys-help')return client.sendKeys.help();
  if(s.id.startsWith('client-page-'))return client.pages.detach(s.id.slice('client-page-'.length));
  if(s.id.startsWith('client-window-')){const name=s.id.slice(14);if(Object.hasOwn(client.data.forms,name)&&name!=='Main')return client.windows.open(name);}
  const r=record(s.recipe),args=list(r.args,4);
  if(r.type==='address-book-entry')return client.addressBook.edit(typeof r.entryId==='string'?r.entryId:null);
  if(r.type==='address-book-file'&&['save','load'].includes(r.mode))return client.addressBook.fileDialog(r.mode);
  if(r.type==='server-option-prompt'&&r.serverId===client.connection?.id&&['DoChangePort','DoSetPassword'].includes(r.command))return client.serverOptions.prompt(r.command,r.serverId);
  if(r.type==='server-option-confirm'&&r.serverId===client.connection?.id&&['DoRemoveServer','DoCloseServer'].includes(r.command))return client.serverOptions.confirm(r.command,r.serverId);
  if(r.type==='network-map')return client.networkBrowser.mapDialog(text(r.path,260));
  if(r.type==='network-disconnect')return client.networkBrowser.disconnectDialog(text(r.path,260));
  if(r.type==='process-kill'&&typeof r.processId==='string')return client.windows.open('Processes')?.requestProcessKill(r.processId);
  if(r.type==='registry-new-key'&&typeof r.path==='string')return client.registry.newKey(r.path);
  if(r.type==='registry-value'&&typeof r.path==='string')return client.registry.openValue(r.path,typeof r.name==='string'?r.name:undefined);
  if(r.type==='registry-delete'&&r.item&&['key','value'].includes(r.item.kind)&&typeof r.item.path==='string')return client.registry.confirmDelete(r.item);
  if(r.type==='registry-search-prompt')return client.registry.searchPrompt();
  if(r.type==='file-manager-prompt'&&['path','create','rename'].includes(r.operation))return wm.windows.get('client-window-FileM')?.filePrompt(r.operation,typeof r.target==='string'?r.target:null);
  if(r.type==='file-manager-delete')return wm.windows.get('client-window-FileM')?.confirmDelete(list(r.paths,512).filter(p=>typeof p==='string'));
  if(r.type==='client-plugin-picker'&&r.server===client.connection?.id&&r.generation===client.connection?.processGeneration)return client.plugins.addDialog();
  if(r.type==='file-upload-picker'&&typeof r.destination==='string'){try{if(client.fileSystem.stat(r.destination)?.kind==='directory')return openUploadPicker(client,r.destination,'client-window-FileM');}catch{}return;}
  if(r.type==='remote-picture'&&typeof r.path==='string'){try{const file=client.fileSystem.stat(r.path);if(file)return showRemotePicture(client,file);}catch{}return;}
  if(r.type==='demo-icq-password'&&r.server===client.connection?.id)return client.passwords.openICQPrompt(r.server);
  if(r.type==='icq-takeover-confirm'&&Number.isSafeInteger(r.generation))return client.messages.openTakeover(r.uin,r.server,r.generation,{restoring:true});
  if(r.type==='recorded-passwords-clear'&&r.server===client.connection?.id)return client.passwords.clearRecorded();
  if(s.id==='client-sniffer-export'&&r.type==='sniffer-export')return client.sniffer.save(text(r.content,60000));
  if(r.type==='spy-save')return client.messages.spies.save(r.service,text(r.content,60000));
  if(r.type==='window-caption'&&typeof r.target==='string')return wm.windows.get('client-window-WinM')?.renameWindow(r.target);
  if(r.type==='matrix-colors'&&['MX_COL1','MX_COL2','WC_COLOR1','WC_COLOR2','WC_COLOR3'].includes(r.control))return openMatrixColors(client,client.pages.get(r.control.startsWith('WC_')?'WindowsColors':'TheMatrix').values.get(r.control));
  if(r.type==='keyboard-rules'&&['disabled','replacements'].includes(r.kind))return client.keyboard.configure(r.kind);
  if(r.type==='keyboard-clear')return client.keyboard.confirmClear();
  if(r.type==='keyboard-export')return client.keyboard.exportLog(text(r.content,65536));
  if(r.type==='virtual-file'&&typeof r.path==='string'){try{const file=client.fileSystem.stat(r.path);if(file)return openVirtualFile(client,file);}catch{}return;}
  if(r.type==='editor-settings-file'&&['save','load'].includes(r.mode))return editor.settingsDialog(r.mode);
  if(r.type==='editor-prompt'){
   if(r.operation==='preset name:')return editor.settingsDialog('save');
   if(r.operation==='command:')return editor.prompt(r.operation,'',value=>editor.setExtraCommand(value));
   if(r.operation==='path:'){const w=wm.windows.get('client-window-FileM');return w?.fileActions?.ToolbarButton977();}
  }
  if(r.type==='editor-action'&&r.form==='MainNormal'&&normalActions.includes(r.control))return editor.action({name:r.control},wm.windows.get('editor'),{});
  if(r.type==='editor-command'&&Number.isInteger(r.index)&&r.index>=0){const w=wm.windows.get('editor');if(w?.form==='es'){w.get('ListBox1').children[r.index]?.click();editor.editCommand(w);}return;}
  if(r.type==='editor'){
   if(r.method==='notification'&&['ICQ','e-mail','IRC','SIN','CGI'].includes(args[0]))return editor.notification(args[0],wm.windows.has(args[1])?args[1]:'editor',typeof args[2]==='boolean'?args[2]:editor.mode==='advanced');
   if(r.method==='help')return editor.help(text(args[0],12000,'notifications'),wm.windows.has(args[1])?args[1]:'editor');
   if(r.method==='advancedSettings'&&['startup','prefs'].includes(args[0]))return editor.advancedSettings(args[0]);
   if(r.method==='addBound'&&['extracted','executed'].includes(args[0]))return editor.addBound(args[0]);
   if(r.method==='addPlugin')return editor.addPlugin(args[0]===true,Number.isInteger(args[1])&&args[1]>=0&&args[1]<state.editor.plugins.length?args[1]:undefined);
   if(['errorDialog','downloadDialog','restrictionDialog','save'].includes(r.method))return editor[r.method]();
  }
  if(r.type==='client-help'){
   if(r.action==='Try again'&&typeof r.serverId==='string')return client.incorrectPasswordDialog(r.serverId,s.id);
   const w=client.help(text(r.title,200),text(r.message,12000),r.action==='Edit Server'?()=>editor.launch():r.action==='Try again'?()=>client.passwordDialog(typeof r.serverId==='string'?r.serverId:undefined):undefined,r.action==='Edit Server'?'Edit Server':r.action==='Try again'?'Try again':undefined,r.action==='Edit Server'?editor.data.icons['16']:undefined,s.id,typeof r.parent==='string'?r.parent:undefined);
   if(w?.sessionRecipe&&typeof r.serverId==='string')w.sessionRecipe.serverId=r.serverId;return w;
  }
 };
 return {snapshot,restore,open};
}
