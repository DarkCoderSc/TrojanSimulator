import {DOCUMENTS_PATH} from '../../../../shared/filesystem/model.js';

// Fictional demonstration results, deliberately independent of the editable
// registry. Original RGS files contain hive\key\value-name\value-data lines.
const examples=[
 ['HKEY_LOCAL_MACHINE','SOFTWARE\\Microsoft\\Windows\\CurrentVersion','ProductName','Microsoft Windows XP Professional'],
 ['HKEY_CURRENT_USER','Software\\Microsoft\\Windows\\CurrentVersion\\Explorer','RecentDocument',DOCUMENTS_PATH],
 ['HKEY_CLASSES_ROOT','Applications\\notepad.exe\\shell\\open\\command','(Default)','C:\\WINDOWS\\system32\\notepad.exe'],
 ['HKEY_CURRENT_USER','Software\\TrojanSimulator\\Desktop','Theme','Windows Classic'],
 ['HKEY_USERS','.DEFAULT\\Control Panel\\Desktop','Wallpaper','C:\\WINDOWS\\Web\\Wallpaper\\Bliss.bmp'],
 ['HKEY_CURRENT_CONFIG','Software\\Fonts','LogPixels','96'],
 ['HKEY_LOCAL_MACHINE','SOFTWARE\\TrojanSimulator\\Installations','InstallPath','C:\\Program Files\\TrojanSimulator'],
 ['HKEY_CURRENT_USER','Software\\Microsoft\\Internet Explorer\\Main','Start Page','http://intranet.example.test/'],
];
export const cleanRegistryQuery=value=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,256);
const randomIndex=(random,length)=>Math.max(0,Math.min(length-1,Math.floor((Number(random())||0)*length)));
export function fictionalRegistryResults(query,random=Math.random){
 const term=cleanRegistryQuery(query);if(!term)return [];
 const count=1+randomIndex(random,20),offset=randomIndex(random,examples.length);
 return Array.from({length:count},(_,i)=>{
  const [hive,path,name,data]=examples[(offset+i)%examples.length],ordinal=String(i+1).padStart(2,'0');
  // Unique fictional subkeys make every result plausible without suggesting a
  // mutation of the browsable registry. Keep the complete query in each row.
  const key=`${hive}\\${path}\\Profile${ordinal}`;
  return i%2?`${key}\\${name}\\${data} — ${term}`:`${key}\\${term} ${name}\\${data}`;
 });
}
export class RegistrySearchModel{
 constructor(){this.query='';this.results=[];this.received=0;this.active=false;}
 start(query,random=Math.random){this.query=cleanRegistryQuery(query);this.results=fictionalRegistryResults(this.query,random);this.received=0;this.active=this.results.length>0;return this.active;}
 advance(){if(!this.active)return '';const line=this.results[this.received++];this.active=this.received<this.results.length;return line;}
 cancel(){this.active=false;}
 get text(){return this.received?this.results.slice(0,this.received).join('\r\n'):this.active?'searching...':'';}
 snapshot(){return {query:this.query,results:[...this.results],received:this.received,active:this.active};}
 restore(saved){
  this.query=cleanRegistryQuery(saved?.query);
  this.results=(Array.isArray(saved?.results)?saved.results:[]).slice(0,20).filter(line=>typeof line==='string'&&!/[\r\n\0]/.test(line)&&line.length<=2048&&line.toLowerCase().includes(this.query.toLowerCase()));
  this.received=Number.isInteger(saved?.received)?Math.min(this.results.length,Math.max(0,saved.received)):0;
  this.active=!!this.query&&saved?.active===true&&this.received<this.results.length;
 }
}
