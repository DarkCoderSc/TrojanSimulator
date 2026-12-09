const base='/shared/windows-xp/png/';
export const HIRES_ICONS='/shared/windows-xp/hires/';
const messagebox='/shared/assets/werewolf/windows-xp-msgbox/';
export const MESSAGE_BOX_ICONS={error:messagebox+'Critical.png',warning:messagebox+'Alert.png',info:messagebox+'Information.png',question:messagebox+'Question.png'};
const aboutIcon='/shared/assets/trojan-simulator/trojan-horse.png';
const aboutOrigin='c:\\documents and settings\\administrator\\desktop\\about';
const legacyKinds={'folder':'folder','folder-open':'folder','mail-folder':'folder','web-folder':'folder','my-documents':'my-documents',computer:'my-computer',drive:'local-disk',file:'default',text:'txt',printer:'printer'};

// Saved virtual-file icon hints may still refer to the old 16/32/48px assets.
// Retain custom application icons while upgrading only known shell artwork.
export function upgradeFileIcon(icon,size=32){
 const match=/^\/shared\/windows-xp\/png\/(folder-open|folder|mail-folder|web-folder|my-documents|computer|drive|file|text|printer)-(16|32|48)\.png$/.exec(icon||'');
 if(match)return HIRES_ICONS+legacyKinds[match[1]]+'.png';
 if(/^\/shared\/windows-xp\/png\/(txt|notepad|command-prompt)\.png$/.test(icon||''))return icon.replace('/png/','/hires/');
 if(icon===HIRES_ICONS+'application-window.png')return base+'executable-'+(size<=16?16:32)+'.png';
 if(icon===HIRES_ICONS+'task-manager.png'||icon==='/shared/task-manager/icon.svg')return base+'task-manager-'+(size<=16?16:32)+'.png';
 if(/^\/shared\/windows-xp\/png\/(executable|task-manager)-48\.png$/.test(icon||''))return icon.replace('-48.png','-32.png');
 const symbol=/^\/shared\/windows-xp\/(?:png|hires)\/(error|warning|information|question)\.png$/.exec(icon||'');
 if(symbol)return MESSAGE_BOX_ICONS[symbol[1]==='information'?'info':symbol[1]];
 if(icon==='/shared/documents/assets/document-file.svg')return base+'word-document-32.png';
 if(icon==='/shared/documents/assets/sheet-file.svg')return base+'excel-document-32.png';
 if(icon==='/shared/about/assets/darkcomet.png')return aboutIcon;
 if(icon==='/shared/windows-xp/volume.svg')return base+'volume-speaker.png';
 if(['/shared/internet-explorer/assets/external/ie6.png','/shared/internet-explorer/assets/external/ie-shortcut.png'].includes(icon))return HIRES_ICONS+'internet-explorer-6.png';
 if(/^\/shared\/windows-xp\/png\/recycle-(empty|full)-(16|48)\.png$/.test(icon||''))return icon.replace(/-(16|48)\.png$/,'-32.png');
 if(/^\/shared\/windows-xp\/png\/search-(16|32|48)\.png$/.test(icon||''))return '/shared/internet-explorer/assets/external/search.png';
 return icon;
}

// Office XP file associations, shared by the document library and virtual drive.
// Preserve the generic icon when the ransomware simulation renames a file.
export function fileIcon(file,size=32){
 if(file.locked)return HIRES_ICONS+'default.png';
 if(file.kind==='directory')return HIRES_ICONS+(/^\\\\[^\\]+\\[^\\]+\\?$/.test(file.path||'')?'network-folder.png':'folder.png');
 const extension=String(file.name||file.path||'').split('.').pop().toLowerCase();
 if(['gif','png'].includes(extension))return HIRES_ICONS+'gif.png';
 if(['jpg','jpeg','jpe'].includes(extension))return HIRES_ICONS+'jpg.png';
 if(extension==='bmp'||file.bitmap)return '/shared/documents/assets/picture-file.svg';
 if(extension==='dll')return HIRES_ICONS+'dll.png';
 if(file.icon){
  const icon=upgradeFileIcon(file.icon,size);
  // Old copied About files retain their original path and information artwork.
  // Only that identity upgrades; genuine information symbols stay unchanged.
  const about=file.programId==='shared-about'||typeof file.originPath==='string'&&file.originPath.toLowerCase()===aboutOrigin;
  return about&&icon===MESSAGE_BOX_ICONS.info?aboutIcon:icon;
 }
 if(file.image)return '/shared/documents/assets/picture-file.svg';
 if(['doc','rtf'].includes(extension))return base+'word-document-32.png';
 if(['csv','xls'].includes(extension))return base+'excel-document-32.png';
 if(['exe','com','bat','cmd'].includes(extension))return base+'executable-'+(size<=16?16:32)+'.png';
 if(['zip','rar','7z'].includes(extension))return base+'archive-16.png';
 if(['txt','log','ini','cfg','s7p','md'].includes(extension))return HIRES_ICONS+'txt.png';
 return HIRES_ICONS+'default.png';
}
