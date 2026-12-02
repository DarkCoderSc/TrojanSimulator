// Guards live on feature entry points, so detached windows, callbacks and the
// console share the same server policy. wireCommand checks the complete request
// again before any simulated command is delivered.
export function installClientRestrictions(client){
 const guard=(target,name,command)=>{
  const operation=target?.[name];if(typeof operation!=='function')return;
  target[name]=function(...args){
   const request=typeof command==='function'?command.apply(this,args):command;
   if(request&&client.authorize(request,{preflight:true})===false)return false;
   return operation.apply(this,args);
  };
 };
 for(const [target,methods]of [
  ['pcInfo',{request:kind=>kind==='more'?'GetMorePCInfo':'GetPCInfo',home:'GetHomeInfo'}],
  ['serverOptions',{action:command=>command,prompt:command=>command,confirm:command=>command}],
  ['passwords',{action:command=>command,openICQPrompt:'stealicqpass',refreshRecorded:'GetRecordedPasswords'}],
  ['fileSearch',{search:'FindFiles'}],
  ['transfers',{enqueueDownload:'DownloadFile',upload:'Upload',finishUpload(){return this.uploadJob?.kind==='plugin'?null:'Upload';}}],
  ['resolution',{receive:'GetResolutions',apply:'ChangeResolution'}],
  ['web',{status:'GetDownloadStatus',download:'DownloadFileFromWeb'}],
  ['screenCapture',{start:'ScreenCapture',capture:mode=>mode==='full'?'FullScreenCapture':'ScreenCapture',click:'MouseClick',key:'TypeKeys'}],
  ['webcam',{toggle(){return this.capture.state==='idle'?'WebcamCapture':null;}}],
  ['sendKeys',{start:'TypeKeys'}],
  ['matrix',{start:'StartMatrix',send:'AddToMatrix'}],
  ['realisticMatrix',{start:'rmopen',send:'rmdisplay'}],
  ['tictactoe',{start:'TTTInitiate',move:'TTTDoClick'}],
  ['sniffer',{start:'StartSniffer'}],
  ['registry',{search:'SearchRegistry',newKey:'CreateRegistryKey',openValue:(path,name)=>name===undefined?null:'GetRegistryKeyInfo'}],
  ['networkBrowser',{mapDialog:'MapNetworkDrive',disconnectDialog:'DisconnectNetworkDrive'}],
 ])for(const [name,command]of Object.entries(methods))guard(client[target],name,command);

 // These simple entry points have no local cancellation semantics. Complex
 // controllers gate their individual actions next to validation instead.
 const pluginGuard=(target,name,command)=>{
  const operation=target?.[name];if(typeof operation!=='function')return;
  target[name]=function(...args){
   const request=typeof command==='function'?command.apply(this,args):command;
   if(request&&client.connection&&!client.wm.stage.inert&&client.plugins?.require(request,()=>this[name](...args),{preflight:true})===false)return false;
   return operation.apply(this,args);
  };
 };
 for(const [target,methods]of [
  ['passwords',{action:command=>command,openICQPrompt:'stealicqpass',refreshRecorded:'GetRecordedPasswords'}],
  ['resolution',{receive:'GetResolutions'}],
 ])for(const [name,command]of Object.entries(methods))pluginGuard(client[target],name,command);
}
