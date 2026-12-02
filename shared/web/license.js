import {Notepad} from './notepad.js';

// One immutable notice for all project desktops, outside their simulated files.
export function createLicense({wm}){
 const entry={id:'shared-license',name:'license.txt',file:'License and disclaimer (read-only)',
  icon:'/shared/windows-xp/hires/txt.png',desktopPosition:'watermark',desktopSlot:0,desktopLocked:true};
 const viewer=new Notepad(wm,{id:entry.id,title:'license.txt - Notepad (Read-only)',
  source:'/shared/license.txt',icon:entry.icon,readOnly:true});
 return {entry,launch:()=>viewer.launch()};
}
