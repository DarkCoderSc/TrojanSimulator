export function sortFiles(entries,by='name',descending=false){
 const extension=name=>name.includes('.')?name.split('.').pop():'';
 const compare=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true,sensitivity:'base'});
 return [...entries].sort((a,b)=>{
  const folders=(a.kind==='directory'?0:1)-(b.kind==='directory'?0:1);
  const value=by==='size'?(a.size||0)-(b.size||0):by==='extension'?compare(extension(a.name),extension(b.name)):compare(a.name,b.name);
  return folders||(descending?-1:1)*(value||compare(a.name,b.name));
 });
}
export const fileSize=file=>file.kind==='directory'?'':String(file.size||0).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
