import {el} from '../dom.js';
import {upgradeFileIcon} from './file-icons.js';

// The supplied overlay already contains its lower-left placement and padding.
// Draw it over the unchanged artwork at the same size as the original icon.
export function shellIcon(icon,shortcut=false){
 const image=el('img',{src:upgradeFileIcon(icon),alt:'',draggable:false});
 return shortcut?el('i',{class:'shell-shortcut-icon','aria-hidden':'true'},image,
  el('img',{class:'shortcut-overlay',src:'/shared/windows-xp/hires/shortcut-overlay.png',alt:'',draggable:false})):image;
}
