import {NETWORK_IDENTITY} from '../network-identity.js';

const FILTER_HELP='Filters: IMAGENAME, PID, SESSION, MEMUSAGE, USERNAME, STATUS and WINDOWTITLE.\nUse EQ or NE for text. Numbers also accept GT, LT, GE and LE.';
export const TASK_HELP={
 tasklist:'TASKLIST [/V] [/FO TABLE|LIST|CSV] [/NH] [/FI "filter" ...]\nLists processes on this desktop. /V includes the user, status and window title.\n/NH hides column headings in TABLE or CSV output.\n'+FILTER_HELP+'\nExample: TASKLIST /FI "IMAGENAME eq notepad.exe"',
 taskkill:'TASKKILL {/PID processid | /IM imagename | /FI "filter"} [/F] [/T]\nRequests that a program close. /F ends its process.\n/T also ends child processes launched by the selected process.\nRepeat /PID or /IM for more targets. An /IM wildcard requires a filter.\n'+FILTER_HELP+'\nExample: TASKKILL /IM notepad.exe'
};

const NO_MATCH='INFO: No tasks are running which match the specified criteria.';
const integer=value=>/^\d+$/.test(value)&&Number(value)<=0xffffffff;
const comparisons={
 eq:(a,b)=>a===b,ne:(a,b)=>a!==b,gt:(a,b)=>a>b,ge:(a,b)=>a>=b,lt:(a,b)=>a<b,le:(a,b)=>a<=b
};
const numbers={PID:row=>row.pid,MEMUSAGE:row=>row.memory,SESSION:()=>0};
function account(row){
 const user=row.user||'N/A';
 if(user.includes('\\')||user==='N/A')return user;
 const domain=!row.currentUser&&['SYSTEM','NETWORK SERVICE','LOCAL SERVICE'].includes(user.toUpperCase())?'NT AUTHORITY':NETWORK_IDENTITY.host;
 return domain+'\\'+user;
}
const status=row=>row.status||(row.windowTitle?'Running':'Unknown');
const titles=row=>row.windowTitles?.length?row.windowTitles:[row.windowTitle||'N/A'];
const strings={
 IMAGENAME:row=>[row.name],USERNAME:row=>[row.user,account(row)],WINDOWTITLE:titles,
 STATUS:row=>[status(row)],SESSIONNAME:()=>['Console']
};

// Match asterisks as literal-separated segments, without interpreting a process
// name or a window title as a regular expression.
function textMatcher(pattern){
 const parts=pattern.toLowerCase().split('*');
 if(parts.length===1)return value=>value.toLowerCase()===parts[0];
 const prefix=parts.shift(),suffix=parts.pop();
 return value=>{
  value=value.toLowerCase();
  if(!value.startsWith(prefix)||!value.endsWith(suffix))return false;
  let index=prefix.length;
  for(const part of parts){
   index=value.indexOf(part,index);
   if(index<0)return false;
   index+=part.length;
  }
  return index<=value.length-suffix.length;
 };
}
function parseFilter(expression,command){
 const match=/^(\w+)\s+(\w+)\s+(.+)$/.exec(expression.trim());
 if(match){
  const field=match[1].toUpperCase(),operator=match[2].toLowerCase(),value=match[3].trim();
  if(Object.hasOwn(numbers,field)&&Object.hasOwn(comparisons,operator)&&integer(value)){
   const n=Number(value);return row=>comparisons[operator](numbers[field](row),n);
  }
  if(Object.hasOwn(strings,field)&&['eq','ne'].includes(operator)&&
     (field!=='STATUS'||/^(running|not responding|unknown)$/i.test(value))&&
     (field!=='SESSIONNAME'||command==='tasklist')){
   const matches=textMatcher(value);
   return row=>strings[field](row).some(s=>typeof s==='string'&&matches(s))===(operator==='eq');
  }
 }
 throw Error('The search filter cannot be recognized.');
}
function optionsFor(command,args){
 const listing=command==='tasklist',flags=listing?['/v','/nh']:['/f','/t'];
 const options={format:'TABLE',filters:[],targets:[],flags:new Set()};
 for(let i=0;i<args.length;i++){
  const arg=args[i],flag=arg.toLowerCase();
  if(flags.includes(flag)){options.flags.add(flag);continue;}
  if(['/s','/u','/p'].includes(flag))throw Error('Remote computer and credential options are unavailable on this simulated desktop.');
  if(listing&&['/m','/svc'].includes(flag))throw Error('The simulated process list has no module or service inventory.');
  if(flag!=='/fi'&&!(listing?flag==='/fo':['/pid','/im'].includes(flag)))throw Error('Invalid argument/option - "'+arg+'".');
  const value=args[++i];
  if(!value||value.startsWith('/'))throw Error('Missing value for "'+arg+'".');
  if(flag==='/fi'){options.filters.push(parseFilter(value,command));continue;}
  if(flag==='/fo'){
   options.format=value.toUpperCase();
   if(!['TABLE','CSV','LIST'].includes(options.format))throw Error('Invalid output format. Select TABLE, LIST or CSV.');
  }else if(flag==='/pid'){
   if(!integer(value))throw Error('Invalid process ID "'+value+'".');
   options.targets.push({label:value,match:row=>row.pid===Number(value)});
  }else{
   const matches=textMatcher(value);
   options.targets.push({label:value,wildcard:value.includes('*'),match:row=>matches(row.name)});
  }
 }
 if(options.format==='LIST'&&options.flags.has('/nh'))throw Error('The /NH option is only valid for TABLE or CSV format.');
 if(!listing&&!options.targets.length&&!options.filters.length)throw Error('A process ID, image name or filter is required.');
 if(!options.filters.length&&options.targets.some(t=>t.wildcard))throw Error('A wildcard for /IM requires at least one /FI filter.');
 return options;
}

const summaryColumns=[
 {name:'Image Name',width:25,value:row=>row.name},
 {name:'PID',width:8,right:true,value:row=>String(row.pid)},
 {name:'Session Name',width:16,value:()=> 'Console'},
 {name:'Session#',width:11,right:true,value:()=> '0'},
 {name:'Mem Usage',width:12,right:true,value:row=>row.memory.toLocaleString('en-US')+' K'}
];
const verboseColumns=[
 {name:'Status',width:15,value:status},
 {name:'User Name',width:30,value:account},
 // Task Manager samples current CPU %, but does not track cumulative CPU time.
 {name:'CPU Time',width:12,right:true,value:()=> 'N/A'},
 {name:'Window Title',width:72,value:row=>row.windowTitle||'N/A'}
];
function formatRows(rows,{format,flags}){
 if(!rows.length)return [NO_MATCH];
 const columns=flags.has('/v')?[...summaryColumns,...verboseColumns]:summaryColumns;
 const header=columns.map(c=>c.name),values=rows.map(row=>columns.map(c=>c.value(row)));
 if(format==='LIST'){
  const lines=[],width=Math.max(...header.map(h=>h.length))+2;
  for(const record of values){if(lines.length)lines.push('');record.forEach((v,i)=>lines.push((header[i]+':').padEnd(width)+v));}
  return lines;
 }
 if(format==='CSV'){
  if(!flags.has('/nh'))values.unshift(header);
  return values.map(record=>record.map(v=>'"'+v.replaceAll('"','""')+'"').join(','));
 }
 const tableLine=record=>record.map((v,i)=>{
  const {width,right}=columns[i];v=v.slice(0,width);
  return right?v.padStart(width):v.padEnd(width);
 }).join(' ').trimEnd();
 const lines=flags.has('/nh')?[]:[tableLine(header),columns.map(c=>'='.repeat(c.width)).join(' ')];
 return lines.concat(values.map(tableLine));
}

// Filters apply to the requested roots. Resolve their full trees from the
// same snapshot before closing any windows can change the process model.
function terminationPlan(rows,roots,options){
 const children=new Map(),seen=new Set(),plan=[];
 if(options.flags.has('/t')){
  for(const row of rows){
   if(!Number.isInteger(row.parentPid))continue;
   if(!children.has(row.parentPid))children.set(row.parentPid,[]);
   children.get(row.parentPid).push(row);
  }
 }
 function visit(row){
  if(seen.has(row.pid))return;
  seen.add(row.pid);
  for(const child of children.get(row.pid)||[])visit(child);
  plan.push({row});
 }
 const targets=options.targets.length?options.targets:[{match:()=>true}];
 for(const target of targets){
  const matches=roots.filter(target.match);
  if(!matches.length&&target.label&&!options.filters.length)plan.push({missing:target.label});
  for(const row of matches)visit(row);
 }
 return plan;
}

function killRows(plan,options,processes){
 const lines=[],force=options.flags.has('/f'),tree=options.flags.has('/t');
 let errorLevel=0;
 for(const {row,missing} of plan){
  if(missing){
   lines.push('ERROR: The process "'+missing+'" not found.');errorLevel=1;continue;
  }
  const name='"'+row.name+'" with PID '+row.pid;
  const result=processes.endProcess(row,{force,tree});
  if(result==='requested')lines.push('SUCCESS: Sent termination signal to the process '+name+'.');
  else if(result==='terminated')lines.push('SUCCESS: The process '+name+' has been terminated.');
  else{
   errorLevel=1;
   const reason=result==='force-required'?'This process can only be terminated forcefully (with /F option).':
    result==='missing'?'The process was not found.':'Access is denied.';
   lines.push('ERROR: The process '+name+' could not be terminated.','Reason: '+reason);
  }
 }
 return {lines:lines.length?lines:[NO_MATCH],errorLevel};
}

export function runTaskCommand(command,args,processes){
 command=command.toLowerCase().replace(/\.exe$/,'');
 if(args.length===1&&args[0]==='/?')return {lines:TASK_HELP[command].split('\n'),errorLevel:0};
 let options;
 try{options=optionsFor(command,args);}
 catch(error){return {lines:['ERROR: '+error.message,'Type "'+command.toUpperCase()+' /?" for usage.'],errorLevel:1};}
 if(!processes?.listProcesses||(command==='taskkill'&&!processes.endProcess))return {lines:['ERROR: The local process list is unavailable.'],errorLevel:1};
 const rows=processes.listProcesses();
 const selection=rows.filter(row=>options.filters.every(filter=>filter(row)));
 if(command==='tasklist')return {lines:formatRows(selection,options),errorLevel:0};
 return killRows(terminationPlan(rows,selection,options),options,processes);
}
