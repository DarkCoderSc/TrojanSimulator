// Fictional, bounded local chat and ICQ records. No messaging service is used.
const text=(value,max=16384)=>typeof value==='string'?value.slice(0,max):'';
export const matrixColor=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value||'')?value:fallback;
export const ICQ_NAMES=['mudpak','darkcodersc','dimillian','euz','mobman','tataye','read101','aphex'];
export function makeICQContacts(random=Math.random){
 const used=new Set();return ICQ_NAMES.map(nickname=>{
  let uin=String(10000000+Math.floor(random()*89000000));
  while(used.has(uin))uin=String(Number(uin)+1);used.add(uin);
  return {uin,nickname};
 });
}
export function restoreICQContacts(saved){
 const seen=new Set();return (Array.isArray(saved)?saved:[]).slice(0,8).flatMap(row=>{
  if(!ICQ_NAMES.includes(row?.nickname)||!/^[1-9]\d{6,8}$/.test(row?.uin)||seen.has(row.uin))return [];
  seen.add(row.uin);return [{uin:row.uin,nickname:row.nickname}];
 });
}
export class MatrixModel {
 constructor(){this.running=false;this.server='';this.opening='';this.foreground='#00ff00';this.background='#000000';this.crt=false;this.lines=[];this.draft='';this.nickname='GOD';this.prefix=false;this.clientDraft='';}
 start({server,opening,foreground,background}){
  this.running=true;this.server=text(server,100);this.opening=text(opening);this.foreground=matrixColor(foreground,'#00ff00');this.background=matrixColor(background,'#000000');this.lines=[];this.draft='';this.clientDraft='';
 }
 append(side,value){
  value=text(value,4096);if(!this.running||!['local','remote'].includes(side)||!value)return;
  if(side==='local'&&this.prefix)value='<'+text(this.nickname,60)+'>'+value;
  this.lines.push({side,text:value});
  while(this.lines.length>256||this.lines.reduce((n,l)=>n+l.text.length,0)>32768)this.lines.shift();
 }
 submitRemote(){this.append('remote',this.draft);this.draft='';}
 submitLocal(){this.append('local',this.clientDraft);this.clientDraft='';}
 terminal(){return [this.opening,...this.lines.map(l=>l.text)].filter(Boolean).join('\n');}
 received(){return [...this.lines.filter(l=>l.side==='remote').map(l=>l.text),this.draft].filter(Boolean).join('\n');}
 sent(){return this.lines.filter(l=>l.side==='local').map(l=>l.text).join('\n');}
 snapshot(){return {running:this.running,server:this.server,opening:this.opening,foreground:this.foreground,background:this.background,crt:this.crt,lines:this.lines.map(l=>({...l})),draft:this.draft,nickname:this.nickname,prefix:this.prefix,clientDraft:this.clientDraft};}
 restore(saved){
  this.running=saved?.running===true;this.server=text(saved?.server,100);this.opening=text(saved?.opening);
  this.foreground=matrixColor(saved?.foreground,'#00ff00');this.background=matrixColor(saved?.background,'#000000');this.crt=saved?.crt===true;
  this.lines=[];for(const line of (Array.isArray(saved?.lines)?saved.lines:[]).slice(-256))if(['local','remote'].includes(line?.side)&&typeof line.text==='string')this.lines.push({side:line.side,text:text(line.text,4096)});
  while(this.lines.reduce((n,l)=>n+l.text.length,0)>32768)this.lines.shift();
  this.draft=text(saved?.draft,4096);this.clientDraft=text(saved?.clientDraft,4096);this.nickname=text(saved?.nickname,60)||'GOD';this.prefix=saved?.prefix===true;
 }
}
