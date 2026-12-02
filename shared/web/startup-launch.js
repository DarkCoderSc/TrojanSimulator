// A boot launches virtual files only. Several startup methods may point to the
// same executable, but installation and bound-file opening happen once per boot.
export function launchStartupFiles(startup,{fileSystem,servers}){
 startup.sync();const launched=[],seen=new Set();
 for(const entry of startup.launchPlan()){
  if(entry.applicationId){
   const path=entry.path.toLowerCase();if(seen.has(path))continue;seen.add(path);
   if(startup.launchApplication(entry)?.running)launched.push(entry.applicationId);
   continue;
  }
  let file;try{file=fileSystem.stat(entry.path);}catch{continue;}
  const record=servers.model.records.get(file?.programId);
  if(!file||file.kind!=='file'||file.programId!==entry.serverId||file.serverRole==='source'||!record||record.running)continue;
  const path=file.path.toLowerCase();if(seen.has(path))continue;seen.add(path);
  const result=servers.launch(entry.serverId,{startup:true,path:file.path});
  if(result?.running)launched.push(entry.serverId);
 }
 return launched;
}
