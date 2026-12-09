import {el} from '../dom.js';
import {upgradeFileIcon} from './file-icons.js';

// Inspect the decoded artwork at native size. Scaling down can erase a faint
// pixel and turn a partly transparent icon into an empty one.
const emptyBySource = new Map();
function hasEmptyArtwork(image) {
 const source = image.currentSrc;
 if (!source || !image.naturalWidth || !image.naturalHeight) return false;
 if (emptyBySource.has(source)) return emptyBySource.get(source);
 const canvas = image.ownerDocument.createElement('canvas');
 canvas.width = image.naturalWidth;
 canvas.height = image.naturalHeight;
 const context = canvas.getContext('2d');
 if (!context) return false;
 context.drawImage(image, 0, 0);
 const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
 let empty = true;
 for (let alpha = 3; alpha < pixels.length; alpha += 4) {
  if (pixels[alpha] !== 0) { empty = false; break; }
 }
 if (emptyBySource.size >= 256) emptyBySource.delete(emptyBySource.keys().next().value);
 emptyBySource.set(source, empty);
 return empty;
}

export function updateShellIconOutline({type, currentTarget: image}) {
 try {
  image.classList.toggle('shell-empty-icon', type === 'load' && hasEmptyArtwork(image));
 } catch {
  // An unreadable image has no verified alpha information.
  image.classList.remove('shell-empty-icon');
 }
}

export function shellIconImage(src, attrs = {}) {
 return el('img', {src, alt:'', draggable:false, onload:updateShellIconOutline, onerror:updateShellIconOutline, ...attrs});
}

// The supplied overlay already contains its lower-left placement and padding.
// Draw it over the unchanged artwork at the same size as the original icon.
export function shellIcon(icon,shortcut=false){
 const image=shellIconImage(upgradeFileIcon(icon));
 return shortcut?el('i',{class:'shell-shortcut-icon','aria-hidden':'true'},image,
  el('img',{class:'shortcut-overlay',src:'/shared/windows-xp/hires/shortcut-overlay.png',alt:'',draggable:false})):image;
}
