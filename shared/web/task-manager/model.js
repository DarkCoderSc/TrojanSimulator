// XP-like process accounting for this simulated desktop only. No OS APIs.
import {DESKTOP_ACCOUNT} from '../desktop-account.js';
import {number,list,record} from '../session/data.js';
export const RAM_KB=2048*1024,COMMIT_LIMIT_KB=4096*1024;
const SYSTEM_PROCESSES=[
 ['idle','System Idle Process','SYSTEM',28,0],['system','System','SYSTEM',236,4],
 ['smss','smss.exe','SYSTEM',432,376],['csrss','csrss.exe','SYSTEM',1020,424],
 ['winlogon','winlogon.exe','SYSTEM',1364,448],['services','services.exe','SYSTEM',3532,492],
 ['lsass','lsass.exe','SYSTEM',6376,504],['svchost-1','svchost.exe','SYSTEM',5000,660],
 ['svchost-2','svchost.exe','NETWORK SERVICE',4464,724],['svchost-3','svchost.exe','LOCAL SERVICE',3944,780],
 ['svchost-4','svchost.exe','SYSTEM',27256,844],['svchost-5','svchost.exe','NETWORK SERVICE',3644,908],
 ['svchost-6','svchost.exe','LOCAL SERVICE',3852,972],['spoolsv','spoolsv.exe','SYSTEM',5496,1036],
 ['alg','alg.exe','LOCAL SERVICE',3636,1100],['wmiprvse','wmiprvse.exe','NETWORK SERVICE',9152,1164],
 ['wscntfy','wscntfy.exe',null,2824,1228],['ctfmon','ctfmon.exe',null,3944,1292],
 ['explorer','explorer.exe',null,12336,1356],['vmtools-system','vmtoolsd.exe','SYSTEM',15520,1420],
 ['vmtools-user','vmtoolsd.exe',null,12476,1484],['vmacthlp','vmacthlp.exe','SYSTEM',2568,1548],
 ['vgauth','VGAuthService.exe','SYSTEM',9196,1612],['wuauclt','wuauclt.exe','SYSTEM',4856,1676]
];
export class ProcessModel{
 constructor({windows=()=>[],backgrounds=()=>[],closeWindow=()=>{},requestClose=closeWindow,onCriticalExit=()=>{},onExplorerChange=()=>{},random=Math.random}={}){
  Object.assign(this,{windows,backgrounds,closeWindow,requestClose,onCriticalExit,onExplorerChange,random});this.reset();
 }
 reset(){const restoreExplorer=this.endedSystem?.has('explorer');this.endedSystem=new Set();this.explorerPid=1356;this.explorerParentPid=undefined;this.dynamic=new Map();this.nextPid=2000;this.tick=0;this.peak=0;this.cpuHistory=[Array(60).fill(0),Array(60).fill(0)];this.memoryHistory=Array(60).fill(0);this.sample();if(restoreExplorer)this.onExplorerChange(true);}
 get explorerRunning(){return !this.endedSystem.has('explorer');}
 launchExplorer(parentId){
  if(!this.endedSystem.delete('explorer'))return;
  this.sync();this.explorerParentPid=this.dynamic.get(parentId)?.pid;
  this.explorerPid=this.nextPid+=4;this.sample();this.onExplorerChange(true);
 }
 launchFrom(parentId,launch){
  this.sync();
  const parentPid=parentId==='explorer'&&this.explorerRunning?this.explorerPid:this.dynamic.get(parentId)?.pid;
  if(parentPid===undefined)return launch();
  const lastPid=this.nextPid,opened=launch();
  this.sync();
  // Only attribute the returned window or an unambiguous synchronous start.
  // A later asynchronous launch or restoration does not inherit this parent.
  const children=[];
  for(const [id,process] of this.dynamic){
   if(process.pid<=lastPid)continue;
   if(opened?.id&&!this.currentGroups.get(id)?.windows.includes(opened.id))continue;
   children.push(process);
  }
  if(children.length===1)children[0].parentPid??=parentPid;
  return opened;
 }
 snapshot(){return {lsassEnded:this.endedSystem.has('lsass'),explorerEnded:!this.explorerRunning,explorerPid:this.explorerPid,explorerParentPid:this.explorerParentPid,dynamic:[...this.dynamic].map(([id,value])=>({id,...value})),nextPid:this.nextPid,tick:this.tick,peak:this.peak,cpuHistory:this.cpuHistory,memoryHistory:this.memoryHistory};}
 restore(value){const data=record(value);this.sync();if(data.lsassEnded===true)this.endedSystem.add('lsass');this.nextPid=Math.floor(number(data.nextPid,2000,1e7,2000));
  if(data.explorerEnded===true)this.terminate('explorer');else if(this.endedSystem.delete('explorer'))this.onExplorerChange(true);
  this.explorerPid=Number.isInteger(data.explorerPid)&&data.explorerPid>=2004&&data.explorerPid<=this.nextPid?data.explorerPid:1356;
  // PIDs increase on creation. A stored parent must predate its child,
  // including when a previous shell or Task Manager has already exited.
  const parentOf=(parent,pid)=>Number.isInteger(parent)&&parent>0&&parent<pid?parent:undefined;
  this.explorerParentPid=parentOf(data.explorerParentPid,this.explorerPid);
  for(const r of list(data.dynamic,256))if(this.dynamic.has(r?.id)){
   const pid=Math.floor(number(r.pid,2000,1e7));
   this.dynamic.set(r.id,{pid,baseMemory:number(r.baseMemory,0,RAM_KB),parentPid:parentOf(r.parentPid,pid)});
   this.nextPid=Math.max(this.nextPid,pid);
  }
  this.tick=Math.floor(number(data.tick));this.peak=number(data.peak,0,COMMIT_LIMIT_KB);
  const history=values=>{const out=list(values,60).map(v=>number(v,0,100));return [...Array(60-out.length).fill(0),...out];};
  this.cpuHistory=[history(data.cpuHistory?.[0]),history(data.cpuHistory?.[1])];this.memoryHistory=history(data.memoryHistory);this.sample();
 }
 groups(){
  const windows=[...this.windows()],byId=new Map(windows.map(w=>[w.id,w])),groups=new Map();
  for(const item of this.backgrounds())groups.set(item.id,{...item,windows:[],applications:[]});
  for(const w of windows){
   let owner=w;const seen=new Set();while(owner.parent&&byId.has(owner.parent)&&!seen.has(owner.id)){seen.add(owner.id);owner=byId.get(owner.parent);}
   if(owner.processId===false)continue;
   const id=owner.processId||'window:'+owner.id;
   if(!groups.has(id))groups.set(id,{id,name:owner.processName||'application.exe',memory:owner.processMemory||8000,windows:[],applications:[]});
   const group=groups.get(id);group.windows.push(w.id);
   if(!w.parent&&w.task&&!w.remoteHidden&&w.application!==false)group.applications.push({id:w.id,title:w.title||w.form||w.id,icon:w.icon,status:'Running',processId:id});
  }
  return groups;
 }
 sync(){
  this.currentGroups=this.groups();
  for(const id of this.dynamic.keys())if(!this.currentGroups.has(id))this.dynamic.delete(id);
  for(const [id,group] of this.currentGroups)if(id!=='explorer'&&!this.dynamic.has(id))this.dynamic.set(id,{pid:this.nextPid+=4,baseMemory:group.memory||8000});
 }
 sample(){
  this.sync();this.tick++;
  const active=this.dynamic.size,load=Math.min(35,2+active*1.3);
  const cores=[0,1].map((_,i)=>Math.round(Math.min(100,Math.max(0,load+(this.random()-.45)*8+(this.tick%13===i?12:0)))));
  this.cpu=Math.round((cores[0]+cores[1])/2);
  const accountName=DESKTOP_ACCOUNT.name;
  this.rows=SYSTEM_PROCESSES.filter(([id])=>!this.endedSystem.has(id)).map(([id,name,user,memory,pid])=>({
   id,name,user:user??accountName,currentUser:user===null,pid:id==='explorer'?this.explorerPid:pid,memory,cpu:id==='idle'?100-this.cpu:0,
   system:true,canTerminate:id==='lsass'||id==='explorer',critical:id==='lsass'
  }));
  for(const [id,record] of this.dynamic){const group=this.currentGroups.get(id);this.rows.push({
   id,name:group.name,path:group.path,user:group.user||accountName,currentUser:!group.user,pid:record.pid,memory:record.baseMemory+Math.floor(this.random()*12)*4,
   cpu:0,system:false,canTerminate:group.protected!==true,protected:group.protected===true
  });}
  // Account for exactly the non-idle CPU shown in the status bar.
  let budget=Math.max(0,this.cpu-this.rows.reduce((sum,p)=>sum+(p.id==='idle'?0:p.cpu),0));
  const busy=this.rows.filter(p=>!p.system);
  (busy.length?busy:this.rows.filter(p=>p.id==='system')).forEach((p,i,all)=>{const share=i===all.length-1?budget:Math.floor(budget/all.length);p.cpu+=share;budget-=share;});
  this.commit=96*1024+this.rows.reduce((sum,p)=>sum+p.memory,0);this.peak=Math.max(this.peak,this.commit);
  this.stats={cpu:this.cpu,cores,processes:this.rows.length,commit:this.commit,limit:COMMIT_LIMIT_KB,peak:this.peak,
   physical:RAM_KB,available:Math.max(0,RAM_KB-this.commit-128*1024),cache:192*1024,
   handles:6200+active*110+Math.floor(this.random()*40),threads:290+active*9,
   kernelTotal:41152,kernelPaged:31740,kernelNonpaged:9412};
  cores.forEach((value,i)=>{this.cpuHistory[i].push(value);this.cpuHistory[i].shift();});
  this.memoryHistory.push(this.commit/COMMIT_LIMIT_KB*100);this.memoryHistory.shift();
  return this.stats;
 }
 applications(){this.sync();return [...this.currentGroups.values()].flatMap(group=>group.applications);}
 listProcesses(){
  this.sample();
  return this.rows.map(row=>{
   const windowTitles=this.currentGroups.get(row.id)?.applications.map(app=>app.title)||[];
   const parentPid=row.id==='explorer'?this.explorerParentPid:this.dynamic.get(row.id)?.parentPid;
   return {...row,parentPid,windowTitle:windowTitles[0]||'',windowTitles};
  });
 }
 endProcess(row,{force=false}={}){
  this.sync();
  const group=this.currentGroups.get(row.id),system=this.rows.find(p=>p.system&&p.id===row.id);
  const pid=system?.pid??this.dynamic.get(row.id)?.pid;
  if(pid===undefined||pid!==row.pid)return 'missing';
  if(group?.protected||system&&!system.canTerminate)return 'denied';
  if(force)return this.terminate(row.id)?'terminated':'missing';
  if(!group?.applications.length)return 'force-required';
  // A normal close can be declined by the application, as with End Task.
  for(const app of group.applications)this.requestClose(app.id);
  this.sample();return 'requested';
 }
 terminate(id){
  if(id==='lsass'&&!this.endedSystem.has(id)){this.endedSystem.add(id);this.onCriticalExit();this.sample();return true;}
  if(id==='explorer'&&this.explorerRunning){
   this.endedSystem.add(id);
   for(const windowId of this.groups().get(id)?.windows||[])this.closeWindow(windowId);
   this.sample();this.onExplorerChange(false);return true;
  }
  if(SYSTEM_PROCESSES.some(row=>row[0]===id))return false;
  this.sync();const group=this.currentGroups.get(id);if(!group)return false;
  if(group.protected)return false;
  group.stop?.();for(const windowId of group.windows)this.closeWindow(windowId);
  this.sample();return true;
 }
 endTask(id){const app=this.applications().find(app=>app.id===id);if(!app||this.currentGroups.get(app.processId)?.protected)return false;this.requestClose(id);this.sample();return true;}
}
