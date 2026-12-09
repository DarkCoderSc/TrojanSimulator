import {shellIconImage} from '../windows-xp/shell-icon.js';
import {el} from '/shared/dom.js';
import {graph,meter} from './graphs.js';
import {RAM_KB} from './model.js';
import {showMessageBox} from '../message-box.js';
import {createListTypeAhead} from '../list-typeahead.js';
import {focusSimulatedControl} from '../desktop-menu.js';

const id='shared-task-manager',icon='/shared/windows-xp/png/task-manager-32.png',number=value=>Math.round(value).toLocaleString('en-US');
const kb=value=>number(value)+' K';
const action=(text,onclick)=>el('button',{class:'xp-button',text,onclick});

function table(headers,label){
 const cols=headers.map(([,width])=>el('col',{style:{width:width+'px'}})),head=el('tr');
 const body=el('tbody'),node=el('table',{class:'taskmgr-table',role:'grid',tabIndex:0,'aria-label':label},el('colgroup',{},...cols,el('col')),el('thead',{},head),body);
 const scroll=el('div',{class:'taskmgr-list xp-scrollable',tabIndex:-1},node),rows=new Map();
 const search=createListTypeAhead();
 const rowIdPrefix='taskmgr-'+label.replaceAll(' ','-').toLowerCase()+'-';
 let items=[],selected=null,onSelect,onOpen,nextRowId=0;
 const focus=()=>node.focus({preventScroll:true});
 const navigate=event=>{
  if(event.defaultPrevented||event.isComposing||event.metaKey||((event.altKey||event.ctrlKey)&&!event.getModifierState?.('AltGraph')))return;
  const index=items.findIndex(item=>item.id===selected),last=items.length-1;
  let next;
  switch(event.key){
   case 'Enter':
    if(event.target===node&&index>=0&&onOpen){event.preventDefault();onOpen(selected);}
    return;
   case 'ArrowDown': next=Math.min(last,index+1);break;
   case 'ArrowUp': next=index<0?last:Math.max(0,index-1);break;
   case 'Home': next=0;break;
   case 'End': next=last;break;
   case 'PageDown': case 'PageUp': {
    const page=Math.max(1,Math.floor((scroll.clientHeight-head.offsetHeight)/(body.firstElementChild?.offsetHeight||1)));
    next=Math.min(last,Math.max(0,index+(event.key==='PageDown'?page:-page)));break;
   }
   default:
    next=search.match(event,items.map(item=>item.cells[0]),index);
    if(next===null)return;
  }
  if([...event.key].length!==1)search.reset();
  event.preventDefault();
  if(!items[next])return;
  focus();onSelect(items[next].id);
  rows.get(items[next].id)?.scrollIntoView({block:'nearest',inline:'nearest'});
 };
 node.addEventListener('keydown',event=>{if(event.target===node)navigate(event);});
 node.addEventListener('blur',()=>search.reset());
 scroll.addEventListener('pointerdown',()=>search.reset());
 scroll.addEventListener('click',event=>{if(event.target===scroll)focus();});
 const sizeTable=()=>{node.style.width=cols.reduce((sum,col)=>sum+parseFloat(col.style.width),0)+'px';};
 sizeTable();
 for(const [index,[text,width]] of headers.entries()){
  const handle=el('span',{class:'taskmgr-column-resizer',role:'separator','aria-label':'Resize '+text,'aria-orientation':'vertical',tabIndex:0});
  handle.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;e.preventDefault();e.stopPropagation();handle.setPointerCapture(e.pointerId);
   const start=e.clientX,size=parseFloat(cols[index].style.width),scale=node.getBoundingClientRect().width/node.offsetWidth||1;
   const move=event=>{cols[index].style.width=Math.max(40,size+(event.clientX-start)/scale)+'px';sizeTable();};
   const end=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);};
   handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
  });
  handle.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();cols[index].style.width=Math.max(40,parseFloat(cols[index].style.width)+(e.key==='ArrowRight'?10:-10))+'px';sizeTable();}});
  head.append(el('th',{scope:'col'},text,handle));
 }
 head.append(el('th',{class:'taskmgr-header-space','aria-hidden':'true'}));
 const update=(entries,selection,select,open)=>{
  items=entries;selected=selection;onSelect=select;onOpen=open;
  const keys=new Set(items.map(item=>item.id));for(const [key,row] of rows)if(!keys.has(key)){row.remove();rows.delete(key);}
  items.forEach((item,index)=>{
   let row=rows.get(item.id);
   if(!row){row=el('tr',{id:rowIdPrefix+(++nextRowId),'data-id':item.id,onclick:()=>{focus();onSelect(item.id);},ondblclick:()=>onOpen?.(item.id)},...headers.map(()=>el('td')),el('td',{'aria-hidden':'true'}));rows.set(item.id,row);}
   item.cells.forEach((value,i)=>{const cell=row.children[i];if(cell.textContent!==String(value))cell.textContent=value;});
   if(item.icon){const cell=row.children[0];let image=cell.querySelector('img');if(!image){image=shellIconImage();cell.prepend(image);}image.src=item.icon;}
   row.classList.toggle('selected',item.id===selected);row.setAttribute('aria-selected',String(item.id===selected));
   if(body.children[index]!==row)body.insertBefore(row,body.children[index]||null);
  });
  if(rows.has(selected))node.setAttribute('aria-activedescendant',rows.get(selected).id);else node.removeAttribute('aria-activedescendant');
 };
 return {node:scroll,grid:node,update,navigate,resetSearch:search.reset,snapshot:()=>cols.map(col=>parseFloat(col.style.width)),restore(widths){if(!Array.isArray(widths))return;cols.forEach((col,i)=>{if(Number.isFinite(widths[i]))col.style.width=Math.max(40,Math.min(3000,widths[i]))+'px';});sizeTable();}};
}
export function createTaskManager({wm,processes,programs,launchProgram,startup,canOpen=()=>true,onBlocked=()=>{}}){
 const entry={id,name:'Task Manager',file:'taskmgr.exe',icon,desktopCell:{column:0,row:2}};
 const launch=()=>{
  if(!canOpen()){onBlocked();return;}
  if(wm.windows.has(id))return wm.restore(id);
  const w=wm.open({id,title:'Windows Task Manager',width:Math.min(560,wm.stage.clientWidth-12),height:Math.min(620,wm.stage.clientHeight-12),
   minWidth:410,minHeight:380,className:'xp-dialog task-manager',icon,captionIcon:'/shared/windows-xp/png/task-manager-16.png',processName:'taskmgr.exe',processMemory:4856,resizable:true,maximize:true});
  let tab='Applications',selectedApp=null,selectedProcess=null,selectedStartup=null,showAll=true;
  const panels={},tabs=el('div',{class:'taskmgr-tabs',role:'tablist'}),status=el('footer',{class:'taskmgr-status'},el('span'),el('span'),el('span'),el('span',{'aria-hidden':'true'}));
  const selectTab=name=>{if(tab!==name)lists[tab]?.resetSearch();tab=name;Object.entries(panels).forEach(([key,panel])=>panel.hidden=key!==name);[...tabs.children].forEach(b=>{b.setAttribute('aria-selected',String(b.textContent===name));b.tabIndex=b.textContent===name?0:-1;});refresh();};
  ['Applications','Processes','Performance','Startup'].forEach(name=>{
   const button=el('button',{role:'tab',text:name,'aria-controls':id+'-'+name,onclick:()=>{selectTab(name);button.focus({preventScroll:true});},onkeydown:e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const all=[...tabs.children],index=all.indexOf(button),next=all[(index+(e.key==='ArrowRight'?1:all.length-1))%all.length];next.click();next.focus();
   }});tabs.append(button);panels[name]=el('section',{class:'taskmgr-panel',role:'tabpanel',id:id+'-'+name,'aria-label':name});
  });
  const applications=table([['Task',350],['Status',130]],'Running applications');
  const denied=()=>showMessageBox(wm,{id:id+'-access-denied',parent:id,title:'Unable to Terminate Process',message:'The operation could not be completed.\n\nAccess is denied.',kind:'error'});
  const endTask=action('End Task',()=>{if(!processes.endTask(selectedApp))denied();selectedApp=null;refresh();});
  const switchTo=action('Switch To',()=>switchTask(selectedApp));
  const switchTask=windowId=>{if(!windowId)return;wm.minimize(id);wm.restore(windowId);};
  const newTask=()=>{
   const dialog=wm.open({id:id+'-run',title:'Create New Task',width:360,height:180,parent:id,className:'xp-dialog taskmgr-run',minimize:false});
   if(dialog.content.childElementCount)return;
   const choices=[...programs()];
   if(!processes.explorerRunning)choices.unshift({id:'explorer',name:'Windows Explorer',file:'explorer.exe'});
   const input=el('select',{'aria-label':'Open'},...choices.map(p=>el('option',{value:p.id,text:p.name+(p.file?.endsWith('.exe')?' ('+p.file+')':'')})));
   const run=()=>{
    wm.close(dialog.id);
    if(input.value==='explorer')processes.launchExplorer('window:'+id);
    else processes.launchFrom('window:'+id,()=>launchProgram(input.value));
   };
   dialog.content.append(el('p',{text:'Select a program or folder to open.'}),el('label',{},'Open: ',input),el('div',{},action('OK',run),action('Cancel',()=>wm.close(dialog.id))));input.focus();
  };
  panels.Applications.append(applications.node,el('div',{class:'taskmgr-actions'},endTask,switchTo,action('New Task…',newTask)));
  const processTable=table([['Image Name',155],['User Name',130],['CPU',45],['Mem Usage',92]],'Running processes');
  const endProcess=action('End Process',()=>{
   const p=processes.rows.find(p=>p.id===selectedProcess);if(p?.protected){denied();return;}if(!p?.canTerminate)return;
   const dialog=wm.open({id:id+'-confirm',title:'Task Manager Warning',width:390,height:156,parent:id,className:'xp-dialog taskmgr-warning',minimize:false,closable:false,sound:'warning'});
   if(dialog.content.childElementCount)return;
   const yes=action('Yes',()=>{wm.close(dialog.id);processes.terminate(p.id);selectedProcess=null;refresh();});
   const no=action('No',()=>wm.close(dialog.id));
   yes.classList.add('default-action');
   for(const button of [yes,no])button.addEventListener('focus',()=>{yes.classList.toggle('default-action',button===yes);no.classList.toggle('default-action',button===no);});
   dialog.node.setAttribute('role','alertdialog');dialog.node.setAttribute('aria-describedby',id+'-warning-text');
   dialog.content.append(el('div',{class:'taskmgr-warning-message'},
    el('img',{src:'/shared/assets/werewolf/windows-xp-msgbox/Alert.png',alt:'',draggable:false}),
    el('p',{id:id+'-warning-text',text:'WARNING: Terminating a process can cause undesired results including loss of data and system instability. The process will not be given the chance to save its state or data before it is terminated. Are you sure you want to terminate the process?'})),
    el('div',{class:'taskmgr-warning-actions'},yes,no));
   yes.focus();
  });
  panels.Processes.append(processTable.node,el('div',{class:'taskmgr-process-actions'},el('label',{},el('input',{type:'checkbox',checked:true,onchange:e=>{showAll=e.target.checked;refresh();}}),'Show processes from all users'),endProcess));
  w.node.addEventListener('keydown',event=>{
   if(event.key!=='Delete'||event.repeat||event.ctrlKey||event.altKey||event.metaKey||tab!=='Processes'||endProcess.disabled)return;
   if(event.target.closest('input,textarea,select,[contenteditable=true]')||wm.windows.has(id+'-confirm'))return;
   event.preventDefault();event.stopPropagation();endProcess.click();
  });
  const startupTable=table([['Name',150],['Mode',210],['Status',72],['Location',240]],'Startup applications');
  const lists={Applications:applications,Processes:processTable,Startup:startupTable};
  w.node.addEventListener('keydown',event=>{
   if(event.target===w.node||event.target===w.content||event.target===panels[tab]||event.target.getAttribute('role')==='tab')lists[tab]?.navigate(event);
  });
  const enableStartup=action('Enable',()=>startup?.setEnabled(selectedStartup,true));
  const disableStartup=action('Disable',()=>startup?.setEnabled(selectedStartup,false));
  const deleteStartup=action('Delete',()=>{startup?.remove(selectedStartup);selectedStartup=null;refresh();});
  const startupDetails=el('p',{class:'taskmgr-startup-details',text:'Select a startup entry to change its settings.'});
  panels.Startup.append(startupTable.node,startupDetails,el('div',{class:'taskmgr-actions'},enableStartup,disableStartup,deleteStartup));
  w.node.addEventListener('keydown',event=>{
   if(event.key!=='Delete'||event.repeat||event.ctrlKey||event.altKey||event.metaKey||tab!=='Startup'||deleteStartup.disabled)return;
   if(event.target.closest('input,textarea,select,[contenteditable=true]'))return;
   event.preventDefault();event.stopPropagation();deleteStartup.click();
  });
  const field=(title,...children)=>el('fieldset',{},el('legend',{text:title}),...children);
  const cpuMeter=el('canvas',{'aria-label':'CPU Usage',role:'img'}),ramMeter=el('canvas',{'aria-label':'Page File Usage',role:'img'});
  const cores=[0,1].map(i=>el('canvas',{'aria-label':`CPU ${i+1} usage history`,role:'img'})),memory=el('canvas',{'aria-label':'Page File Usage History',role:'img'});
  const values={};
  const details=(title,items)=>field(title,el('dl',{},...items.flatMap(([label,key])=>{values[key]=el('dd');return [el('dt',{text:label}),values[key]];})));
  panels.Performance.classList.add('taskmgr-performance');
  const plot=canvas=>el('div',{class:'taskmgr-plot'},canvas);
  panels.Performance.append(el('div',{class:'taskmgr-chart-row'},field('CPU Usage',plot(cpuMeter)),field('CPU Usage History',el('div',{class:'taskmgr-plot taskmgr-cores'},...cores))),
   el('div',{class:'taskmgr-chart-row'},field('PF Usage',plot(ramMeter)),field('Page File Usage History',plot(memory))),
   el('div',{class:'taskmgr-statistics'},details('Totals',[['Handles','handles'],['Threads','threads'],['Processes','processes']]),
    details('Physical Memory (K)',[['Total','physical'],['Available','available'],['System Cache','cache']]),
    details('Commit Charge (K)',[['Total','commit'],['Limit','limit'],['Peak','peak']]),
    details('Kernel Memory (K)',[['Total','kernelTotal'],['Paged','kernelPaged'],['Nonpaged','kernelNonpaged']])));
  const refresh=()=>{
   if(!wm.windows.has(id))return;
   const apps=processes.applications(),rows=processes.rows;
   if(!apps.some(app=>app.id===selectedApp))selectedApp=null;
   if(!rows.some(p=>p.id===selectedProcess&&(showAll||p.currentUser)))selectedProcess=null;
   if(tab==='Applications')applications.update(apps.map(a=>({...a,cells:[a.title,a.status]})),selectedApp,key=>{selectedApp=key;refresh();},switchTask);
   if(tab==='Processes')processTable.update(rows.filter(p=>showAll||p.currentUser).map(p=>({...p,cells:[p.name,p.user,String(p.cpu).padStart(2,'0'),kb(p.memory)]})),selectedProcess,key=>{selectedProcess=key;refresh();});
   const startups=startup?.rows||[];
   if(!startups.some(row=>row.id===selectedStartup))selectedStartup=null;
   const selectedEntry=startups.find(row=>row.id===selectedStartup);
   if(tab==='Startup')startupTable.update(startups.map(row=>({...row,cells:[row.name,row.mode,row.status||(row.enabled?'Enabled':'Disabled'),row.path]})),selectedStartup,key=>{selectedStartup=key;refresh();});
   enableStartup.disabled=!selectedEntry||selectedEntry.enabled;disableStartup.disabled=!selectedEntry||!selectedEntry.enabled;deleteStartup.disabled=!selectedEntry;
   startupDetails.textContent=selectedEntry?(selectedEntry.missing?'File not found. '+selectedEntry.path:selectedEntry.path):startups.length?'Select a startup entry to enable, disable or delete it.':'No applications are configured to start with Windows.';
   endTask.disabled=!selectedApp;switchTo.disabled=!selectedApp;const selected=rows.find(p=>p.id===selectedProcess);endProcess.disabled=!(selected?.canTerminate||selected?.protected);
   const s=processes.stats;
   status.children[0].textContent='Processes: '+s.processes;status.children[1].textContent='CPU Usage: '+s.cpu+'%';status.children[2].textContent='Commit Charge: '+Math.round(s.commit/1024)+'M / '+Math.round(s.limit/1024)+'M';
   if(tab==='Performance'){
    for(const [key,node] of Object.entries(values))node.textContent=number(s[key]);
    cores.forEach((canvas,i)=>{graph(canvas,processes.cpuHistory[i]);canvas.setAttribute('aria-label',`CPU ${i+1}: ${s.cores[i]}%`);});graph(memory,processes.memoryHistory,'#e7e500');
    meter(cpuMeter,s.cpu,s.cpu+'%');meter(ramMeter,s.commit/RAM_KB*100,Math.round(s.commit/1024)+' MB');
   }
  };
  w.content.append(tabs,...Object.values(panels),status);processes.sample();selectTab(tab);
  focusSimulatedControl(applications.grid,wm.stage);
  const timer=setInterval(()=>{processes.sample();refresh();},1000);w.disposers=[()=>clearInterval(timer),...(startup?[startup.subscribe(refresh)]:[])];w.onResize=refresh;
  w.sessionCapture=()=>({tab,selectedApp,selectedProcess,selectedStartup,showAll,columns:{apps:applications.snapshot(),processes:processTable.snapshot(),startup:startupTable.snapshot()}});
  w.sessionRestore=s=>{showAll=s.showAll!==false;selectedApp=typeof s.selectedApp==='string'?s.selectedApp:null;selectedProcess=typeof s.selectedProcess==='string'?s.selectedProcess:null;selectedStartup=typeof s.selectedStartup==='string'?s.selectedStartup:null;startupTable.restore(s.columns?.startup);applications.restore(s.columns?.apps);processTable.restore(s.columns?.processes);processes.sample();selectTab(['Applications','Processes','Performance','Startup'].includes(s.tab)?s.tab:'Applications');};
  w.openRun=newTask;w.confirmProcess=()=>endProcess.click();
  return w;
 };
 return {entry,launch,restoreWindow(saved){const w=wm.windows.get(id);if(saved.id===id+'-run')w?.openRun();if(saved.id===id+'-confirm')w?.confirmProcess();}};
}
