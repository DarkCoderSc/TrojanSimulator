const shuffle=(rows,random)=>{const result=[...rows];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;};
export function abbreviateFormatPath(value,limit=58){
 const path=String(value||'');if(path.length<=limit)return path;
 const shorten=(name,size)=>{if(name.length<=size)return name;const tail=Math.min(12,Math.floor((size-3)/2));return name.slice(0,size-tail-3)+'...'+name.slice(-tail);};
 const parts=path.split('\\');if(parts.length<2)return shorten(path,limit);
 let prefix=parts.shift()+'\\';const basename=parts.pop(),tail='...\\'+shorten(basename,Math.max(8,limit-prefix.length-4));
 for(const directory of parts){if((prefix+directory+'\\'+tail).length>limit)break;prefix+=directory+'\\';}
 return prefix+tail;
}
export function formatPlan(entries,{random=Math.random}={}){
 const disk=entries.filter(e=>typeof e.path==='string'&&e.path.startsWith('C:\\')&&e.path!=='C:\\');
 const files=disk.filter(e=>e.kind==='file'),folders=disk.filter(e=>e.kind==='directory');
 const core=e=>/\\(?:explorer\.exe|ntldr|ntdetect\.com|boot\.ini|ntoskrnl\.exe|hal\.dll)$/i.test(e.path);
 return {files:[...shuffle(files.filter(e=>!core(e)),random),...files.filter(core)],folders:folders.sort((a,b)=>b.path.split('\\').length-a.path.split('\\').length||a.path.localeCompare(b.path))};
}

// One monotonic progress counter covers disk entries and the final shell teardown.
export class FormatTimeline{
 constructor({plan,icons=[],erase,eraseFolders,eraseIcon,onFile=()=>{},onPhase=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
  Object.assign(this,{plan,icons,erase,eraseFolders,eraseIcon,onFile,onPhase,schedule,cancel});this.phase='warning';this.index=0;this.completed=0;this.total=plan.files.length+plan.folders.length+icons.length+2;this.generation=0;this.timer=null;
 }
 start(){if(this.phase!=='warning')return;this.phase='files';this.onPhase(this.phase);this.tick(++this.generation);}
 later(fn,delay,generation){this.timer=this.schedule(()=>{this.timer=null;if(generation===this.generation)fn();},delay);}
 progress(entry,count=1){this.completed+=count;this.onFile(entry,this.completed,this.total);}
 tick(generation){
  if(generation!==this.generation)return;
  if(this.phase==='files'){
   // Bound the file phase to about ten seconds without skipping any entries.
   // Dense disks use small synchronous batches; each file still reaches the
   // same deletion callback before the next visible progress update.
   const size=Math.max(1,Math.ceil(this.plan.files.length/250)),batch=this.plan.files.slice(this.index,this.index+size);this.index+=batch.length;
   if(batch.length){for(const file of batch){if(generation!==this.generation)return;this.erase(file);this.progress(file);}if(generation!==this.generation)return;this.later(()=>this.tick(generation),Math.min(140,10000/Math.max(1,Math.ceil(this.plan.files.length/size))),generation);return;}
   this.phase='folders';this.index=0;this.onPhase(this.phase);
  }
  if(this.phase==='folders'){
   const batch=this.plan.folders.slice(this.index,this.index+64);this.index+=batch.length;
   if(batch.length){
    if(this.eraseFolders)this.eraseFolders(batch);else for(const folder of batch)this.erase(folder);
    this.progress(batch.at(-1),batch.length);this.later(()=>this.tick(generation),30,generation);return;
   }
   this.phase='icons';this.index=0;this.onPhase(this.phase);
  }
  if(this.phase==='icons'){
   const icon=this.icons[this.index++];
   if(icon){this.eraseIcon(icon.id||icon);this.progress({name:icon.name||icon,path:'Windows desktop',kind:'shell'});this.later(()=>this.tick(generation),200,generation);return;}
   this.phase='taskbar';this.onPhase(this.phase);this.progress({name:'Taskbar and Start menu',path:'Windows shell',kind:'shell'});
   this.later(()=>{
    this.phase='wallpaper';this.onPhase(this.phase);this.progress({name:'Desktop wallpaper',path:'Windows desktop',kind:'shell'});
    this.later(()=>{this.phase='bios';this.onPhase(this.phase);},500,generation);
   },450,generation);
  }
 }
 stop(){++this.generation;if(this.timer!==null)this.cancel(this.timer);this.timer=null;this.phase='idle';}
}
