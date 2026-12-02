import {el,button,place,surface,frameArea} from './controls.js';
import {processListRows,processListPayload,killProcessCommand} from './process-list-model.js';

// Original Processes DFM + TMd4TabbedList: image name, then original image path.
// Termination uses the desktop's shared ProcessModel, never an OS process API.
export function attachProcesses(client,w){
 const list=w.get('procs');w.node.classList.add('client-processes');w.disposers??=[];
 surface(list,'results');list.classList.add('sub7-process-list','xp-scrollable');list.setAttribute('role','listbox');list.setAttribute('aria-label','Running processes');list.tabIndex=0;
 w.selectedProcess=null;w.processRows=[];let signature='',nodes=[];
 const paintSelection=()=>{for(const node of nodes){const selected=node.dataset.processId===w.selectedProcess;node.classList.toggle('selected',selected);node.setAttribute('aria-selected',String(selected));if(selected)list.setAttribute('aria-activedescendant',node.id);}};
 const select=id=>{w.selectedProcess=id;paintSelection();client.wm.changed();};
 const paint=()=>{
  if(!w.processRows.some(row=>row.id===w.selectedProcess))w.selectedProcess=null;
  const next=JSON.stringify(w.processRows.map(({id,name,path})=>[id,name,path]));
  if(next!==signature){
   signature=next;const top=list.scrollTop,left=list.scrollLeft;
   nodes=w.processRows.map((row,i)=>el('div',{class:'sub7-process-row',role:'option',id:w.id+'-process-'+i,'data-process-id':row.id,'aria-selected':'false'},el('span',{text:row.name}),el('span',{text:row.path})));
   list.replaceChildren(...nodes);list.scrollTop=top;list.scrollLeft=left;
  }
  paintSelection();
 };
 const refresh=(restoringDialog=false)=>{
  if(client.wm.stage.inert&&restoringDialog!==true)return;
  if(client.plugins?.canRun?.('RefreshProcesses')===false)return;
  if(client.connection&&client.authorize?.('RefreshProcesses',{silent:true})===false){w.processRows=[];paint();return;}
  client.processes.sample();w.processRows=client.connection?processListRows(client.processes.rows):[];paint();
 };
 w.refreshMachine=refresh;
 w.captureProcesses=({background=false}={})=>{
  if(!client.connection||client.wm.stage.inert)return;
  if(background){if(client.plugins?.canRun?.('RefreshProcesses')===false)return;}
  else{
   if(client.authorize?.('RefreshProcesses')===false)return;
   if(client.plugins?.require?.('RefreshProcesses',()=>w.captureProcesses(),{owner:w})===false)return;
   refresh();
  }
  if(client.wireCommand('RefreshProcesses')===false)return;client.wireReply(processListPayload(w.processRows));client.log('running processes received.');
 };
 w.requestProcessKill=id=>{
  if(!client.connection)return client.connect();
  // Dialog recipes are restored while the stage is inert, before the poll.
  // Build the current simulated list now so an open confirmation survives.
  if(id&&client.wm.stage.inert)refresh(true);
  const selected=(w.processRows||[]).find(row=>row.id===(id||w.selectedProcess));if(!selected)return;
  const connection=client.connection,generation=connection.processGeneration;
  const dialog=client.wm.open({id:'client-process-kill',title:'SubSeven',width:241,height:102,minimize:false,parent:w.id,sound:'question'});
  const confirm=()=>{
   if(client.connection!==connection||client.connection.processGeneration!==generation){client.wm.close(dialog.id);return;}
   // Capture the original list index before sampling; the real command takes
   // a 1-based row number. The simulator resolves the stable process identity.
   const index=(w.processRows||[]).findIndex(row=>row.id===selected.id);
   if(index<0){client.wm.close(dialog.id);return;}
   const command=killProcessCommand(index);
   if(client.authorize?.(command)===false)return;
   if(client.plugins?.require?.(command,confirm,{owner:dialog})===false)return;
   if(client.wireCommand(command)===false)return;
   client.wm.close(dialog.id);
   const terminated=client.processes.terminate(selected.id);
   client.wireReply(terminated?'process terminated':'error terminating process');
   if(!terminated)client.help('SubSeven','Unable to terminate process. Access is denied.',undefined,undefined,undefined,undefined,w.id);
   if(terminated){w.processRows=w.processRows.filter(row=>row.id!==selected.id);paint();}
   if(client.connection)client.wireReply(processListPayload(w.processRows||[]));client.wm.changed();
  };
  dialog.content.append(place(el('span',{text:'kill selected process?'}),8,30,225,20),place(button('yes',confirm,{class:'retro-button vcl-outlook'}),116,68,57,25),place(button('no',()=>client.wm.close(dialog.id),{class:'retro-button vcl-outlook'}),176,68,57,25));
  dialog.sessionRecipe={type:'process-kill',processId:selected.id};return dialog;
 };
 w.processAction=name=>{
  if(!client.connection)return client.connect();
  if(name==='ToolbarButton971')return w.requestProcessKill();
  if(name==='ToolbarButton973')w.captureProcesses();
 };
 list.addEventListener('click',e=>{const row=e.target.closest('[data-process-id]');if(row){list.focus({preventScroll:true});select(row.dataset.processId);}});
 list.addEventListener('dblclick',e=>{const row=e.target.closest('[data-process-id]');if(row)w.requestProcessKill(row.dataset.processId);});
 list.addEventListener('keydown',event=>{
  const rows=w.processRows||[],index=rows.findIndex(row=>row.id===w.selectedProcess);let next;
  if(event.key==='ArrowDown')next=Math.min(rows.length-1,index+1);if(event.key==='ArrowUp')next=Math.max(0,index-1);
  if(event.key==='Home')next=0;if(event.key==='End')next=rows.length-1;
  if(next!==undefined){event.preventDefault();event.stopPropagation();if(rows[next]){select(rows[next].id);nodes[next]?.scrollIntoView({block:'nearest'});}}
  if(['Delete','Enter','F5'].includes(event.key)){event.preventDefault();event.stopPropagation();w.processAction(event.key==='F5'?'ToolbarButton973':'ToolbarButton971');}
 });
 w.sessionCapture=()=>({selected:w.selectedProcess});w.sessionRestore=s=>{w.selectedProcess=typeof s?.selected==='string'?s.selected:null;signature='';refresh(true);};
 const anchors=w.onResize;w.onResize=()=>{anchors?.(w.width,w.height);const frame=frameArea(w.width,w.height);place(list,0,0,frame.width,w.height-frame.bodyTop-frame.bottom);};
 // Remote listings are snapshots. Only opening, Refresh and connection changes sample them.
 w.onResize();refresh(true);if(!client.wm.stage.inert)w.captureProcesses();return w;
}
