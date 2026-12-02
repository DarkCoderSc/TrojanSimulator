import {fillList,surface} from './controls.js';
import {windowRows,controlWindow} from './window-control-model.js';
import {FILE_WINDOW_STATUS as status} from './file-window-status.js';
import {windowPayload} from './client-wire-data.js';

const wire={focus:'FocusWindow',close:'CloseWindow',disableClose:'DisableClose',show:'ShowWindow',hide:'HideWindow',enable:'EnableWindow',disable:'DisableWindow'};
const actions={ToolbarButton971:'focus',ToolbarButton972:'close',ToolbarButton974:'disableClose',ToolbarButton975:'show',ToolbarButton976:'hide',ToolbarButton977:'enable',ToolbarButton978:'disable',ToolbarButton979:'rename'};
export function attachWindowControl(client,w){
 const {wm}=client,list=w.get('Wins'),all=w.get('FlatCheckBox1').input;
 let rows=[],selected=new Set();
 surface(w.get('Panel1'),'chrome','page');
 const refresh=()=>{
  rows=client.connection&&client.authorize?.('RefreshWindows '+Number(all.checked),{silent:true})!==false?windowRows(wm,all.checked):[];
  const keep=new Set(rows.map(row=>row.id));if(!wm.stage.inert)selected=new Set([...selected].filter(id=>keep.has(id)));
  fillList(list,rows.map(row=>[row.title]),{columns:true,multi:true,icon:()=>client.data.lists['WinM.ImageList1']?.[0]?.url||'/shared/windows-xp/png/executable-16.png',onSelect:()=>{selected=new Set([...list.selection].map(index=>rows[index].id));}});
  rows.forEach((row,index)=>{if(selected.has(row.id)){list.selection.add(index);const element=list.querySelectorAll('.list-row')[index];element.classList.add('selected');element.setAttribute('aria-selected','true');}});
 };
 all.addEventListener('change',()=>{refresh();if(client.connection){capture();client.log(status.windowsReceived,false);}});
 w.renameWindow=id=>{
  const target=wm.windows.get(id);if(!target)return;
  const dialog=client.editor.prompt(status.renamePrompt,target.title,value=>{if(client.wireCommand('SetWindowText '+target.id+' '+value)===false)return;client.log(controlWindow(wm,target.id,'rename',value));refresh();},w.id,{width:320});
  dialog.sessionRecipe={type:'window-caption',target:id};return dialog;
 };
 w.windowAction=name=>{
  if(!client.connection)return client.connect();
  if(name==='ToolbarButton973'){refresh();capture();client.log(status.windowsReceived,false);return;}
  const action=actions[name];if(!action)return;
  const ids=[...selected];if(!ids.length)return;
  if(action==='rename'){
   w.renameWindow(ids[0]);return;
  }
  for(const id of ids){if(client.wireCommand(wire[action]+' '+id)===false)return;client.log(controlWindow(wm,id,action));}
  refresh();
 };
 const capture=()=>{if(client.wireCommand('RefreshWindows '+Number(all.checked))===false)return;client.wireReply(windowPayload(rows));};
 w.captureWindows=capture;
 w.refreshMachine=refresh;w.disposers??=[];
 w.sessionCapture=()=>({selected:[...selected]});
 w.sessionRestore=s=>{selected=new Set((Array.isArray(s.selected)?s.selected:[]).filter(id=>typeof id==='string').slice(0,64));refresh();};
 refresh();if(client.connection&&!wm.stage.inert){capture();client.log(status.windowsReceived,false);}
}
