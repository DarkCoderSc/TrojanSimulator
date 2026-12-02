import {fillList,setHint} from './controls.js';
import {normalizePlugins} from './project-package.js';
import {pluginFilePicker} from './plugin-file-picker.js';
import {runtimePlugins,pluginListPayload,requiredPlugin} from './client-plugin-model.js';

const windowId='client-window-Plugins';

// Selection belongs to the running simulated server, never to its saved builder
// template. The shared server model resets it on stop/relaunch and persists it
// across a browser reload alongside that same running process.
export class ClientPlugins{
 constructor(client){this.client=client;}
 current(){const server=this.client.connection,records=this.client.servers.model?.records;return server?.running&&server.firewall==='allowed'&&(!records||records.get(server.id)===server)?server:null;}
 rows(){return runtimePlugins(this.current());}
 has(name){return this.rows().some(plugin=>plugin.name===String(name).toLowerCase());}
 canRun(command,server=this.current()){
  const plugin=requiredPlugin(command),records=this.client.servers.model?.records;
  return !plugin||!!server?.running&&(!records||records.get(server.id)===server)&&runtimePlugins(server).some(row=>row.name===plugin);
 }
 validRequest(request,name){return typeof request==='string'&&request.length<=65536&&(request===''||requiredPlugin(request)===name);}
 require(command,resume,{preflight=false,owner}={}){
  const plugin=requiredPlugin(command);if(!plugin)return true;
  const c=this.client;if(!this.current())return false;
  if(c.authorize?.(command,{preflight})===false)return false;
  if(this.has(plugin))return true;
  if(c.wm.stage.inert)return false;
  const active=c.wm.windows.get(c.wm.active),origin=owner||(active?.id==='client-window-Upload'?c.wm.windows.get('client'):active),server=this.current();
  this.add(plugin,server,{request:command});
  const job=c.transfers.uploadJob;
  if(job&&job.name!==plugin)c.log('Another upload is in progress. Select this feature again after it finishes.',false);
  if(job?.kind==='plugin'&&job.name===plugin&&job.serverId===server.id&&job.generation===server.processGeneration&&job.request===command){
   // Never serialize executable callbacks or DOM references. The upload itself
   // is restorable; a restored feature requires a fresh explicit action.
   this.pending={job,request:command,resume,origin,preflight};
  }
  return false;
 }
 ensure(name,request=''){
  if(!this.current())return false;
  if(this.has(name))return true;
  this.add(name,this.current(),{request});return false;
 }
 write(server,plugins){
  if(this.current()!==server)return false;
  return this.client.servers.setRuntimePlugins(server.id,plugins.map(plugin=>plugin.name));
 }
 list({request=true}={}){
  const c=this.client,server=this.current();if(!server){this.render([]);return [];}
  if(c.authorize?.('ListPlugins',{silent:!request})===false){this.render([]);return false;}
  if(request&&c.wireCommand('ListPlugins')===false)return false;
  const rows=this.rows();
  if(!Array.isArray(server.runtimePlugins))this.write(server,rows);
  this.render(rows);
  if(request){c.wireReply(pluginListPayload(rows));c.log('plugin list retrieved.',false);}
  return rows;
 }
 add(path,expected=this.current(),{request=''}={}){
  const c=this.client,server=this.current();if(!server||server!==expected)return false;
  const plugin=normalizePlugins([path])[0];if(!plugin)throw Error('Choose a plugin from SubSeven 2.2\\plugins.');
  if(!this.validRequest(request,plugin.name))return false;
  const rows=this.rows();if(rows.some(row=>row.name===plugin.name))throw Error('This plugin is already installed.');
  if(c.authorize?.('LoadPlugin '+plugin.name)===false||request&&c.authorize?.(request,{preflight:true})===false)return false;
  return c.transfers.uploadPlugin(plugin,{serverId:server.id,generation:server.processGeneration,request});
 }
 pluginForUpload(job){
  const server=this.current(),plugin=normalizePlugins([job?.source])[0];
  if(!server||server.id!==job.serverId||server.processGeneration!==job.generation||job.kind!=='plugin'||
   !plugin||plugin.name!==job.name||plugin.size!==job.size||
   !this.validRequest(job.request,plugin.name))return null;
  return plugin;
 }
 uploadCommand(plugin){return 'Upload '+plugin.name+'?'+plugin.size;}
 beginUpload(job){
  const c=this.client,plugin=this.pluginForUpload(job);if(!plugin)return false;
  if(c.authorize?.('LoadPlugin '+plugin.name)===false||job.request&&c.authorize?.(job.request,{preflight:true})===false)return false;
  return c.wireCommand(this.uploadCommand(plugin))!==false;
 }
 finishUpload(job){
  const c=this.client,plugin=this.pluginForUpload(job),server=this.current();if(!plugin)return false;
  if(c.authorize?.(this.uploadCommand(plugin))===false||c.authorize?.('LoadPlugin '+plugin.name)===false||job.request&&c.authorize?.(job.request,{preflight:true})===false)return false;
  const rows=this.rows();if(rows.some(row=>row.name===plugin.name))return true;
  c.wireData?.('[simulated '+plugin.size+' byte plugin]');c.wireReply('upload complete: '+plugin.name);
  if(c.wireCommand('LoadPlugin '+plugin.name)===false)return false;
  if(this.write(server,[...rows,plugin])===false)return false;
  c.wireReply('plugin installed: '+plugin.name);this.list({request:c.authorize?.('ListPlugins',{silent:true})!==false});c.wm.changed();return true;
 }
 uploadCompleted(job){
  const plugin=this.pluginForUpload(job),pending=this.pending;this.pending=null;
  if(!plugin||!this.has(plugin.name))return;
  if(pending?.job===job&&pending.request===job.request){
   if(pending.origin&&this.client.wm.windows.get(pending.origin.id)!==pending.origin)return;
   if(this.client.authorize?.(job.request,{preflight:pending.preflight})===false)return;
   return pending.resume?.();
  }
  if(plugin&&job.request==='GetMorePCInfo'&&this.has(plugin.name))return this.client.pcInfo.request('more');
  if(job.request)this.client.log(plugin.name+' installed. The feature is ready; select its action again.',false);
 }
 remove(names){
  const c=this.client,server=this.current();if(!server)return false;
  const wanted=new Set(normalizePlugins(names).map(plugin=>plugin.name)),rows=this.rows(),selected=rows.filter(row=>wanted.has(row.name));
  if(!selected.length)return false;
  // Check every selected command before modifying any of them, including exact
  // manual allowlist rules. A denied multi-selection never partially removes.
  // Original client 0x515a7c..0x515abf sends the zero-based list row index.
  const commands=selected.map(row=>'UnLoadPlugin '+rows.indexOf(row));
  if(commands.some(command=>c.authorize?.(command)===false))return false;
  for(const command of commands)if(c.wireCommand(command)===false)return false;
  if(this.write(server,rows.filter(row=>!wanted.has(row.name)))===false)return false;
  if(wanted.has('recmic.dll'))this.client.microphone?.suspend();
  if(wanted.has('s7capture.dll'))this.client.webcam?.stop();
  c.wireReply('plugin'+(selected.length===1?'':'s')+' uninstalled.');this.list({request:false});c.wm.changed();return true;
 }
 addDialog(){
  const c=this.client,server=this.current();if(!server){if(!c.wm.stage.inert)c.connect();return;}
  if(c.authorize?.('LoadPlugin',{preflight:true})===false)return;
  const generation=server.processGeneration;
  const parent=c.wm.windows.has(windowId)?windowId:'client';
  const w=pluginFilePicker(c.wm,c.fileSystem,this.rows(),path=>{
   if(this.current()!==server||server.processGeneration!==generation){c.wm.close(w.id);return false;}
   return this.add(path,server);
  },parent);
  w.sessionRecipe={type:'client-plugin-picker',server:server.id,generation};return w;
 }
 action(name,w){
  const c=this.client;if(c.wm.stage.inert)return;
  if(!this.current())return c.connect();
  if(name==='ToolbarButton973')return this.list();
  if(name==='ToolbarButton971')return this.remove([...(w.selectedPlugins||[])]);
  if(['ToolbarButton972','ToolbarButton974'].includes(name))return this.addDialog();
 }
 render(rows){
  const w=this.client.wm.windows.get(windowId);if(!w)return;
  const list=w.get('PluginList'),selected=w.selectedPlugins||new Set();w.pluginRows=rows.map(row=>({...row}));
  w.selectedPlugins=new Set([...selected].filter(name=>rows.some(row=>row.name===name)));
  fillList(list,rows.map(row=>[row.description,row.name]),{columns:true,multi:true,onSelect:()=>{
   w.selectedPlugins=new Set([...list.selection].map(index=>w.pluginRows[index]?.name).filter(Boolean));this.client.wm.changed();
  }});
  for(const [index,row] of [...list.querySelector('.list-body').children].entries())if(w.selectedPlugins.has(rows[index].name)){
   list.selection.add(index);row.classList.add('selected');row.setAttribute('aria-selected','true');
  }
 }
 attach(w){
  w.node.classList.add('client-plugins');w.selectedPlugins=new Set();const list=w.get('PluginList');
  list.setAttribute('aria-label','Installed server plugins');list.tabIndex=0;
  // Both original install actions use the same immutable simulated directory.
  // A web download cannot introduce a plugin outside that catalog.
  for(const name of ['ToolbarButton972','ToolbarButton974'])setHint(w.get(name),'install a plugin from SubSeven 2.2\\plugins');
  const web=w.get('ToolbarButton975');web.disabled=true;setHint(web,'Only plugins from SubSeven 2.2\\plugins are available.');
  list.addEventListener('keydown',event=>{if(['Delete','F5'].includes(event.key)){event.preventDefault();event.stopPropagation();this.action(event.key==='Delete'?'ToolbarButton971':'ToolbarButton973',w);}});
  w.refreshMachine=()=>this.list({request:false});
  w.capturePlugins=()=>this.list();
  w.sessionCapture=()=>({selected:[...w.selectedPlugins]});
  w.sessionRestore=s=>{w.selectedPlugins=new Set(normalizePlugins(s?.selected).map(plugin=>plugin.name));this.list({request:false});};
  this.list({request:!this.client.wm.stage.inert});return w;
 }
}
