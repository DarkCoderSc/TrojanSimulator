import {normalizePlugins} from './project-package.js';

export const isPluginCommand=value=>/^\s*(?:\[\s*AddPlugin\s*:|DownloadPluginFromWeb\b)/i.test(String(value));
export function pluginFromCommand(value){
 const match=/^\s*\[\s*AddPlugin\s*:\s*(.*?)\s*\]\s*$/i.exec(String(value));
 return match?normalizePlugins([{name:match[1]}])[0]||null:null;
}
export function selectPlugin(editor,value,{replaceIndex}={}){
 const plugin=normalizePlugins([typeof value==='string'?{path:value}:value])[0];
 if(!plugin)throw new Error('Select a plugin from the SubSeven 2.2\\plugins folder.');
 const entries=normalizePlugins(editor.plugins),name=plugin.name.toLowerCase();
 if(entries.some((entry,index)=>index!==replaceIndex&&entry.name.toLowerCase()===name))throw new Error(plugin.name+' is already added to this server.');
 if(Number.isInteger(replaceIndex)&&replaceIndex>=0&&replaceIndex<entries.length)entries[replaceIndex]=plugin;
 else entries.push(plugin);
 editor.plugins=entries;editor.pluginCatalogVersion=1;
 return plugin;
}
export const pluginSize=value=>Number(value||0).toLocaleString('en-US').replaceAll(',',' ');
