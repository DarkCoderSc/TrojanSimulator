import {el,renderForm,place,frameArea} from './controls.js';
import {NETWORK_SHARES} from '/shared/filesystem/network-shares.js';

const hosts=new Map();
for(const share of NETWORK_SHARES){
 const id=share.id.split('\\')[2];
 if(!hosts.has(id))hosts.set(id,{id,get name(){return '\\\\'+share.host;},icon:4,children:[]});
 hosts.get(id).children.push({id:share.id,name:share.name,kind:share.kind,get path(){return share.path;},icon:share.kind==='printer'?8:7});
}
const nodes=[
 {id:'vmware',name:'VMware Shared Folders',icon:2,children:[]},
 {id:'terminal',name:'Microsoft Terminal Services',icon:2,children:[]},
 {id:'windows',name:'Microsoft Windows Network',icon:2,children:[
  {id:'mshome',name:'MSHOME',icon:9,children:[...hosts.values()]}
 ]},
 {id:'web',name:'Web Client Network',icon:2,children:[]}
];
const index=new Map();
const indexNodes=(items,parent=null)=>items.forEach(item=>{item.parent=parent;index.set(item.id,item);if(item.children)indexNodes(item.children,item.id);});indexNodes(nodes);
const owner='client-window-network';

// The geometry and icons come from network / MapNetworkDrive / DisconnectDrive
// in the original client DFM. Discovery and mounts only access the virtual FS.
export class ClientNetworkBrowser{
 constructor(client){this.client=client;}
 snapshot(){return {};}
 restore(){}
 ready(){if(this.client.connection)return true;this.client.connect();return false;}
 help(message,parent=owner){this.client.help('SubSeven',message,undefined,undefined,undefined,undefined,parent);}
 exchange(command,reply){for(const request of command.split('\r\n'))if(this.client.wireCommand(request)===false)return false;this.client.wireReply(reply);}
 attach(w){
  const {client}=this,tree=w.get('tree'),icons=client.data.lists['network.ImageList1'];
  w.node.classList.add('client-network-browser');tree.classList.add('network-tree','xp-scrollable');tree.tabIndex=0;tree.setAttribute('role','tree');tree.setAttribute('aria-label','Network resources');
  let expanded=new Set(),selected='windows',rows=[];
  const paintSelection=()=>{for(const row of rows){const active=row.item.id===selected;row.node.setAttribute('aria-selected',String(active));if(active)tree.setAttribute('aria-activedescendant',row.node.id);}};
  const select=id=>{selected=id;paintSelection();client.wm.changed();};
  const discover=item=>{
   if(!this.ready())return;
   const command='GetNetworkConnections '+(item.path||item.name);
   if(client.authorize?.(command)===false)return;
   if(client.plugins?.require?.(command,()=>discover(item),{owner:w})===false)return;
   if(this.exchange(command,(item.children||[]).map(c=>(c.path||c.name)+'\t'+(c.kind||'container')).join('\r\n')||'no network resources found.')===false)return;
   expanded.add(item.id);render();client.log('network connections received.');client.wm.changed();
  };
  const toggle=item=>{if(expanded.has(item.id)){expanded.delete(item.id);render();client.wm.changed();}else discover(item);};
  const explore=item=>{
   if(!this.ready())return;
   if(item?.kind==='disk')client.windows.open('FileM')?.visitPath(item.path);
   else if(item?.kind==='printer')this.help('This network resource is a printer. Select a shared folder to explore.');
   else if(item)discover(item);
  };
  const render=()=>{
   const scroll=tree.scrollTop;rows=[];
   const branch=(items,level=0)=>{
    const list=el('ul',{role:level?'group':'presentation'});
    for(const item of items){
     const hasChildren=Boolean(item.children?.length),open=expanded.has(item.id),li=el('li',{role:'none'}),label=item.path||item.name;
     const row=el('div',{class:'network-row',role:'treeitem',id:w.id+'-resource-'+rows.length,'aria-level':String(level+1),'aria-label':label,'aria-expanded':hasChildren?String(open):null});
     const toggleBox=el('span',{class:'network-expander'+(hasChildren&&level?' has-children':''),'aria-hidden':'true',text:hasChildren&&level?(open?'−':'+'):''});
     toggleBox.addEventListener('click',event=>{event.stopPropagation();tree.focus({preventScroll:true});select(item.id);if(hasChildren)toggle(item);});
     toggleBox.addEventListener('dblclick',event=>event.stopPropagation());
     row.append(toggleBox,el('img',{src:item.kind==='disk'?'/shared/windows-xp/hires/network-folder.png':icons[item.icon].url,alt:'',width:16,height:16,draggable:false}),el('span',{class:'network-name',text:label}));
     row.addEventListener('click',()=>{tree.focus({preventScroll:true});select(item.id);});
     row.addEventListener('dblclick',()=>{select(item.id);if(item.children)toggle(item);else explore(item);});
     li.append(row);list.append(li);rows.push({item,node:row});if(open&&hasChildren)li.append(branch(item.children,level+1));
    }return list;
   };
   tree.replaceChildren(branch(nodes));paintSelection();tree.scrollTop=scroll;
  };
  tree.addEventListener('keydown',event=>{
   const pos=rows.findIndex(row=>row.item.id===selected),current=rows[pos];if(!current)return;
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Enter','F5'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();let next;
   if(event.key==='ArrowUp')next=rows[Math.max(0,pos-1)];if(event.key==='ArrowDown')next=rows[Math.min(rows.length-1,pos+1)];
   if(event.key==='Home')next=rows[0];if(event.key==='End')next=rows.at(-1);
   if(event.key==='ArrowRight'&&current.item.children?.length){if(!expanded.has(selected))discover(current.item);else next=rows[pos+1];}
   if(event.key==='ArrowLeft'){if(expanded.has(selected))toggle(current.item);else next=rows.find(row=>row.item.id===index.get(selected)?.parent);}
   if(event.key==='Enter')explore(current.item);if(event.key==='F5')discover(current.item);
   if(next){select(next.item.id);next.node.scrollIntoView({block:'nearest'});}
  });
  w.networkAction=name=>{
   if(!this.ready())return;
   const item=index.get(selected);
   if(name==='ToolbarButton973'){
    if(client.authorize?.('GetNetworkConnections')===false)return;
    if(client.plugins?.require?.('GetNetworkConnections',()=>w.networkAction(name),{owner:w})===false)return;
    if(this.exchange('GetNetworkConnections ',nodes.map(n=>n.name).join('\r\n'))===false)return;render();client.log('network connections received.');
   }
   if(name==='ToolbarButton971'){
    if(item?.kind==='printer')return this.help('Only shared disk folders can be mapped to a drive.');
    this.mapDialog(item?.path||'');
   }
   if(name==='ToolbarButton972')this.disconnectDialog(item?.path);
   if(name==='ToolbarButton974')explore(item);
  };
  w.sessionCapture=()=>({expanded:[...expanded],selected});
  w.sessionRestore=s=>{expanded=new Set((Array.isArray(s?.expanded)?s.expanded:[]).filter(id=>index.get(id)?.children).slice(0,16));selected=index.has(s?.selected)?s.selected:'windows';render();};
  const anchors=w.onResize;w.onResize=(width=w.width,height=w.height)=>{anchors?.(width,height);const frame=frameArea(width,height);place(tree,0,0,frame.width,height-frame.bodyTop-frame.bottom);};
  w.onResize();render();
  if(client.connection&&!client.wm.stage.inert)w.networkAction('ToolbarButton973');
 }
 action(name,w){return w.networkAction?.(name);}
 mapDialog(path=''){
  if(!this.ready())return;
  const {client}=this,fs=client.fileSystem,form=client.data.forms.MapNetworkDrive;
  if(client.plugins?.require?.('MapNetworkDrive',()=>this.mapDialog(path),{preflight:true,owner:client.wm.windows.get(owner)})===false)return;
  const w=client.wm.open({id:'client-network-map',title:'map network drive',width:form.p.ClientWidth,height:form.p.ClientHeight,minimize:false,parent:owner,className:'client-network-map'});
  renderForm(w,form,client.data,()=>{});w.sessionRecipe={type:'network-map',path};
  const drive=w.get('FlatComboBox1'),pathEdit=w.get('FlatEdit1'),name=w.get('FlatEdit2'),password=w.get('FlatEdit3');
  const used=new Set(fs.drives().map(d=>d.path.slice(0,2))),available=Array.from({length:23},(_,i)=>String.fromCharCode(90-i)+':').filter(letter=>!used.has(letter));
  drive.replaceChildren(...available.map(letter=>el('option',{value:letter,text:letter})));drive.value=available[0]||'';drive.setAttribute('aria-label','Drive');
  pathEdit.value=path;pathEdit.setAttribute('aria-label','Network path');name.setAttribute('aria-label','User name');password.setAttribute('aria-label','Password');
  // These are decorative, optional authentication fields for the fictional LAN.
  // Never put their contents in a capture, session recipe or packet log.
  name.dataset.sessionExclude=password.dataset.sessionExclude='true';
  const commit=()=>{
   if(!this.ready())return;
   const command='MapNetworkDrive '+drive.value+' '+pathEdit.value+'????';
   if(client.authorize?.(command)===false)return;
   if(client.plugins?.require?.(command,commit,{owner:w})===false)return;
   try{const mapped=fs.mapDrive(drive.value,pathEdit.value);
    this.exchange('MapNetworkDrive '+mapped.drive+' '+mapped.path+'????\r\nRefreshDrives','network drive mapped: '+mapped.drive+' -> '+mapped.path+'\r\n'+fs.drives().map(d=>d.label).join('\r\n'));
    client.wm.windows.get('client-window-FileM')?.refreshMachine();client.log('network drive mapped.');password.value='';client.wm.changed();client.wm.close(w.id);
   }catch(error){this.help(error.message,w.id);}
  };
  w.get('OutlookBtn1').onclick=()=>client.wm.close(w.id);w.get('OutlookBtn2').onclick=commit;
  for(const field of [drive,pathEdit,name,password])field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit();}});
  w.sessionCapture=()=>({drive:drive.value,path:pathEdit.value});w.sessionRestore=s=>{if(available.includes(s?.drive))drive.value=s.drive;if(typeof s?.path==='string')pathEdit.value=s.path.slice(0,4096);};
  pathEdit.focus();pathEdit.select();return w;
 }
 disconnectDialog(path){
  if(!this.ready())return;
  const {client}=this,fs=client.fileSystem,mounts=fs.mappings();
  if(client.plugins?.require?.('DisconnectNetworkDrive',()=>this.disconnectDialog(path),{preflight:true,owner:client.wm.windows.get(owner)})===false)return;
  if(!mounts.length)return this.help('There are no mapped network drives.');
  const form=client.data.forms.DisconnectDrive,w=client.wm.open({id:'client-network-disconnect',title:'disconnect drive',width:form.p.ClientWidth,height:form.p.ClientHeight,minimize:false,parent:owner,className:'client-network-disconnect'});
  renderForm(w,form,client.data,()=>{});w.sessionRecipe={type:'network-disconnect',path};
  const drive=w.get('FlatComboBox1');drive.replaceChildren(...mounts.map(m=>el('option',{value:m.drive,text:m.drive})));drive.value=mounts.find(m=>m.path===path)?.drive||mounts[0].drive;drive.setAttribute('aria-label','Drive');
  const commit=()=>{
   if(!this.ready())return;
   const command='DisconnectNetworkDrive '+drive.value;
   if(client.authorize?.(command)===false)return;
   if(client.plugins?.require?.(command,commit,{owner:w})===false)return;
   try{const letter=drive.value;fs.unmapDrive(letter);this.exchange('DisconnectNetworkDrive '+letter,'network drive disconnected: '+letter);client.wm.windows.get('client-window-FileM')?.refreshMachine();client.log('network drive disconnected.');client.wm.changed();client.wm.close(w.id);}catch(error){this.help(error.message,w.id);}
  };
  w.get('OutlookBtn1').onclick=commit;
  w.get('OutlookBtn2').onclick=()=>client.wm.close(w.id);
  drive.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();w.get('OutlookBtn1').click();}});
  w.sessionCapture=()=>({drive:drive.value});w.sessionRestore=s=>{if(mounts.some(m=>m.drive===s?.drive))drive.value=s.drive;};return w;
 }
}
