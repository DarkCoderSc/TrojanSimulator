import {freshState} from './state.js';
import {editorState} from './state-validation.js';
import {SUBSEVEN_FOLDER_PATH} from './project-package.js';
import {normalizeRestrictionCommands} from './restriction-model.js';

const FORMAT='subseven-editor-settings';
const MAX_TEXT=65536;
export function newEditorDraft(state){const saved=state.editor?.saved||[];state.editor=freshState().editor;state.editor.saved=saved;state.editor.commands=[];return state.editor;}
export function applyEditorDirective(editor,value){
 const command=String(value).trim(),f=editor.fields;
 const flag={'set melt':'FlatCheckBox1','set reboot':'FlatCheckBox2','set random_port':'FlatCheckBox16'}[command.toLowerCase()];
 if(flag){f[flag]=true;return true;}
 let match=command.match(/^Set FileName\s+(.+)$/i);
 if(match){const name=match[1].trim();if(!/^[^\\/<>:"|?*\x00-\x1f]+\.exe$/i.test(name))throw Error('Specify an executable file name without a folder path.');f.FlatEdit7=name;f.FlatRadioButton1=false;f.FlatRadioButton2=true;return true;}
 match=command.match(/^Allowed:\s*(.+)$/i);
 if(match){const rules=normalizeRestrictionCommands([match[1]]);if(!rules.length)throw Error('Enter a command name, optionally followed by its exact arguments.');editor.restrictions=normalizeRestrictionCommands([...editor.restrictions,...rules]);f.FlatCheckBox13=true;return true;}
 return false;
}
export function settingsPath(value){
 let name=String(value??'').trim();
 if(!name||name.length>180||/[\\/<>:"|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))throw Error('Enter a valid file name without a folder path.');
 if(!/\.s7p$/i.test(name))name+='.s7p';
 return SUBSEVEN_FOLDER_PATH+'\\'+name;
}
export function serializeSettings(editor){
 for(const [field,limit]of [['notifications',256],['downloads',256],['bound',64],['commands',2048],['restrictions',2048],['commandOrder',2048],['removedCommands',2048]])
  if(editor[field]?.length>limit)throw Error('Too many '+field+' to save in one settings file (maximum '+limit+').');
 const settings=editorState({...editor,saved:[]},freshState().editor);
 const content=JSON.stringify({format:FORMAT,version:1,settings},null,2);
 if(content.length>MAX_TEXT)throw Error('These settings exceed the simulated file size limit (64 KB). Remove large bound files before saving settings.');
 return content;
}
export function parseSettings(content){
 if(typeof content!=='string'||content.length>MAX_TEXT)throw Error('This file is not a valid EditServer settings file.');
 let data;try{data=JSON.parse(content);}catch{throw Error('This file is not a valid EditServer settings file.');}
 if(data?.format!==FORMAT||data.version!==1||!data.settings||typeof data.settings!=='object'||Array.isArray(data.settings)||!data.settings.fields||typeof data.settings.fields!=='object')throw Error('This file is not a valid EditServer settings file.');
 return editorState({...data.settings,saved:[]},freshState().editor);
}
export function saveSettingsFile(fs,name,editor,{replace=false}={}){
 const path=settingsPath(name),content=serializeSettings(editor),existing=fs.stat(path);
 if(existing&&!replace)throw Object.assign(Error('A settings file with that name already exists.'),{code:'EXISTS'});
 if(existing){if(existing.kind!=='file'||existing.readOnly||existing.locked)throw Error('This file cannot be replaced.');return fs.writeText(path,content);}
 fs.destination(path);
 return fs.commit({type:'put',path,entry:{kind:'file',source:'session',sessionId:'editor-settings-'+crypto.randomUUID(),userGenerated:true,content,size:new TextEncoder().encode(content).length,modified:new Date().toISOString()}});
}
export function loadSettingsFile(fs,name){return parseSettings(fs.readText(settingsPath(name)));}

// Old versions kept named presets inside the draft. Migrate them before a new
// draft is reset, retaining failed imports instead of discarding user data.
export function migrateSavedSettings(fs,editor){
 const pending=[];
 for(const [index,preset]of (editor.saved||[]).entries())try{
  let name;try{name=settingsPath(preset.name).split('\\').at(-1);}catch{name='imported settings '+(index+1)+'.s7p';}
  const settings=preset.settings||{...freshState().editor,fields:preset.fields||{}},content=serializeSettings(settings),base=name.replace(/\.s7p$/i,'');
  for(let suffix=2;fs.stat(settingsPath(name))&&fs.readText(settingsPath(name))!==content;suffix++)name=base+' ('+suffix+').s7p';
  if(!fs.stat(settingsPath(name)))saveSettingsFile(fs,name,settings);
 }catch{pending.push(preset);}
 editor.saved=pending;
 return pending.length;
}
