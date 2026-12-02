import {fillList,prepareListRows} from './controls.js';
import {fileSearchSteps,validFilePaths} from '/shared/filesystem/search.js';
import {FILE_WINDOW_STATUS as status} from './file-window-status.js';
import {foundPayload} from './client-wire-data.js';

export class ClientFileSearch{
 constructor(client){this.client=client;this.results=[];this.options={mask:'*.jpg;*.mpg;*.mpeg',folder:'C:\\',allDrives:false,recursive:false};}
 attach(w,renderFoundRows){
  w.disposers??=[];
  w.disposers.push(()=>this.cancel());
  if(w.form==='FoundFiles'){
   w.refreshMachine=prepared=>{
    const list=w.get('ListBox1');
    if(prepared)prepared(list);
    else fillList(list,this.client.connection?validFilePaths(this.client.fileSystem,this.results):[]);
   };
   w.refreshMachine(renderFoundRows);return;
  }
  const mask=w.get('FlatEdit1'),folder=w.get('FlatEdit2'),all=w.get('FlatRadioButton2').input,one=w.get('FlatRadioButton1').input,recursive=w.get('FlatCheckBox1').input;
  mask.value=this.options.mask;mask.maxLength=1024;folder.value=this.options.folder;folder.maxLength=1024;all.checked=this.options.allDrives;one.checked=!all.checked;recursive.checked=this.options.recursive;
  const remember=()=>{this.options={mask:mask.value,folder:folder.value,allDrives:all.checked,recursive:recursive.checked};folder.disabled=all.checked;};
  for(const field of [mask,folder,all,one,recursive]){field.addEventListener('input',remember);field.addEventListener('change',remember);}
  remember();w.sessionRestore=remember;
  for(const field of [mask,folder])field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();this.search();}});
 }
 cancel(){
  if(this.job)clearTimeout(this.job.timer);
  this.job=null;
 }
 search(){
  this.cancel();
  if(!this.client.connection)return this.client.connect();
  if(this.client.wireCommand('FindFiles '+this.options.mask+' '+(this.options.allDrives?'*':this.options.folder)+' '+Number(this.options.recursive))===false)return;
  const tree=this.client.fileSystem.directorySnapshot(),options={...this.options};
  function* prepare(){
   const results=yield* fileSearchSteps(tree,options);
   const renderFoundRows=yield* prepareListRows(results);
   return {results,renderFoundRows};
  }
  const steps=prepare(),server=this.client.connection,generation=server.processGeneration;
  const job=this.job={timer:null};
  const advance=()=>{
   if(this.job!==job)return;
   if(this.client.connection!==server||server.processGeneration!==generation||this.client.wm.stage.inert){this.cancel();return;}
   const deadline=performance.now()+5;
   let step;
   try{
    for(let i=0;i<256;i++){
     step=steps.next();
     if(step.done||performance.now()>=deadline)break;
    }
   }catch(error){
    this.cancel();this.client.wireReply('FindFiles error: '+error.message);this.client.help('find files',error.message);return;
   }
   if(!step.done){job.timer=setTimeout(advance,0);return;}
   this.job=null;
   this.results=step.value.results;
   this.client.wireReply(foundPayload(this.results));
   this.client.windows.open('FoundFiles',{renderFoundRows:step.value.renderFoundRows});
   this.client.log(this.results.length?status.filesReceived:status.noFiles,false);
  };
  advance();
 }
 move(){
  if(!this.client.connection)return this.client.connect();
  const files=this.client.windows.open('FileM');files.showFoundFiles(this.results);
  this.client.wm.close('client-window-FoundFiles');
 }
 snapshot(){return {options:{...this.options},results:this.results};}
 restore(saved){
  this.cancel();
  const s=saved?.options;
  if(s&&typeof s==='object')this.options={mask:typeof s.mask==='string'?s.mask.slice(0,1024):'*.*',folder:typeof s.folder==='string'?s.folder.slice(0,1024):'C:\\',allDrives:s.allDrives===true,recursive:s.recursive===true};
  this.results=validFilePaths(this.client.fileSystem,saved?.results);
 }
}
