import {el,button,fillList} from './controls.js';
import {installListColumns} from './list-columns.js';

// The list is a snapshot, like the original client lists. Only an explicit
// refresh changes its rows. This is a reminder of running instances, not a
// launcher for generated server files.
export class ClientConnectionPicker{
 constructor(client){this.client=client;}
 open(){
  const c=this.client,{wm}=c,id='client-connection-picker';
  if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  let rows=[],selected=null;
  const w=wm.open({id,title:'Connection settings',width:400,height:242,parent:'client',minimize:false,
   className:'client-secondary client-server-picker',icon:c.data.icons['16']});
  const description=el('div',{class:'server-picker-intro'});
  const view=el('div',{class:'vcl-listview',role:'listbox',tabIndex:0,'aria-label':'Running servers'},
   el('div',{class:'list-head'},...['IP','Port','Password'].map(text=>el('span',{class:'list-column',text}))),el('div',{class:'list-body'}));
  const connectButton=button('connect',()=>activate(selected));
  const select=id=>{
   selected=id;const row=rows.find(r=>r.id===id);
   connectButton.disabled=!row;
   [...view.querySelectorAll('.list-row')].forEach((node,index)=>{const active=rows[index]?.id===id;node.classList.toggle('selected',active);node.setAttribute('aria-selected',String(active));});
  };
  const finish=record=>{
   wm.close(id);if(c.connection)c.disconnect();
   c.host=c.hostInput.value='127.0.0.1';c.port=c.portInput.value=String(record.port);
   // These are the fictional credentials shown in this local demonstration.
   c.connect(record.password||'',{serverId:record.id});wm.changed();
  };
  const activate=serverId=>{
   if(!serverId)return;
   const record=c.servers.model.records.get(serverId);
   if(!record?.running){description.textContent='This server is no longer running. Refresh the list to see the running servers.';return;}
   finish(record);
  };
  const refresh=()=>{
   rows=[...c.servers.model.records.values()].filter(r=>r.running).map(r=>({...r}));
   description.textContent=rows.length?'Double-click a running server to connect.':'No server is currently running. Double-click a generated server on the desktop to start it.';
   fillList(view,rows.map(r=>['127.0.0.1',r.port,r.password||'(none)']),{columns:true,onSelect:index=>select(rows[index].id),onDouble:index=>activate(rows[index].id)});
   select(rows.some(r=>r.id===selected)?selected:rows[0]?.id||null);
  };
  w.content.append(el('div',{class:'server-picker-layout'},description,view,
   el('div',{class:'server-picker-actions'},button('refresh',refresh),connectButton,button('cancel',()=>wm.close(id)))));
  (w.disposers??=[]).push(installListColumns(view,[{Caption:'IP',Width:130},{Caption:'Port',Width:65},{Caption:'Password',Width:170,AutoSize:true}]));
  view.addEventListener('keydown',event=>{
   if(event.target.closest?.('.column-resizer'))return;
   const current=rows.findIndex(r=>r.id===selected);let next;
   if(event.key==='ArrowDown')next=Math.min(rows.length-1,current+1);
   if(event.key==='ArrowUp')next=Math.max(0,current-1);
   if(event.key==='Home')next=0;if(event.key==='End')next=rows.length-1;
   if(next!==undefined){event.preventDefault();select(rows[next]?.id||null);view.querySelectorAll('.list-row')[next]?.scrollIntoView({block:'nearest'});}
   if(event.key==='Enter'){event.preventDefault();activate(selected);}
   if(event.key==='F5'){event.preventDefault();refresh();}
  });
  w.sessionRecipe={type:'server-picker'};refresh();view.focus();return w;
 }
}
