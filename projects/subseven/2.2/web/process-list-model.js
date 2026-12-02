// The original PRL file supplies one image path per line. The client renders
// ExtractFileName(path) + TAB + path, and kills by 1-based list position.
export function processListRows(rows){return (Array.isArray(rows)?rows:[]).slice(0,512).map(row=>{
 const path=String(row.path||row.name||'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,1024);
 const image=path.slice(path.lastIndexOf('\\')+1);
 return {...row,name:row.id==='idle'?'[System Process]':image,path:row.id==='idle'?'[System Process]':path};
});}
export const processListPayload=rows=>'PRL\r\n'+rows.map(row=>row.path).join('\r\n');
export const killProcessCommand=index=>'KillProcess '+(index+1)+'\r\nRefreshProcesses';
