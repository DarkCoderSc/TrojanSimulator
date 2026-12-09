import {showMessageBox} from '../../message-box.js';

export function createCrystalClearAbout(wm){
 const entry={id:'shared-about-crystal-clear',name:'About Crystal Clear',file:'Crystal Clear theme credits',
  icon:'/shared/windows-xp/crystal-clear/icons/globe.png',desktop:false};
 function launch(){
  if(wm.windows.has(entry.id)){wm.restore(entry.id);return wm.windows.get(entry.id);}
  return showMessageBox(wm,{id:entry.id,title:entry.name,icon:entry.icon,captionIcon:null,kind:'application',width:440,
   message:[
    'Crystal Clear 1.0 · CrystalXP.net Team · 2006',
    'dlb created the BricoPack and its Windows XP visual style. Everaldo Coelho designed the Crystal icons. Nelson contributed the Windows icon, k-millio the penguin artwork and animations, and Bricomix the installer.',
    'CrystalXP.net was a neOceane.com production. The original pack license restricts use to personal use and requires permission for off-site distribution. Ten upstream KDE icons and their derivatives use LGPL 2.1 or later.',
    'This edition recreates and enhances certain assets from the original Crystal Clear theme using native web technologies.'
   ].join('\n\n')});
 }
 return {entry,launch};
}
