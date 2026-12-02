import {Notepad} from './notepad.js';

export function createChangelog({wm}){
 const entry={id:'shared-changelog',name:'changelog.txt',file:'Simulator release notes (read-only)',
  icon:'/shared/windows-xp/hires/txt.png',desktop:false,readOnly:true,sourceUrl:'/shared/changelog.txt'};
 const viewer=new Notepad(wm,{id:entry.id,title:'changelog.txt - Notepad (Read-only)',
  source:'/shared/changelog.txt',icon:entry.icon,readOnly:true});
 return {entry,launch:()=>viewer.launch()};
}
