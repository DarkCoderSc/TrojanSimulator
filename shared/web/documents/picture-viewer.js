import {el} from '../dom.js';
import {bitmapBytes,bitmapSize} from '../filesystem/bitmap.js';
import {fileIcon} from '../windows-xp/file-icons.js';

export function pictureType(file){
 if(file.bitmap||(/\.bmp$/i.test(file.name)&&file.content?.startsWith('BM')))return 'Bitmap image';
 if(!file.image)return '';
 if(/\.gif$/i.test(file.name))return 'GIF image';
 if(/\.png$/i.test(file.name))return 'PNG image';
 return 'JPEG image';
}

export function frameChanged(previous,next){
 const a=previous.bitmap,b=next.bitmap;
 if(a||b)return a?.width!==b?.width||a?.height!==b?.height||a?.bits!==b?.bits;
 return previous.content!==next.content&&pictureType(previous)==='Bitmap image';
}

function frameBytes(file){
 if(file.bitmap)return bitmapBytes(file.bitmap);
 const content=file.content;
 if(typeof content!=='string'||!content.startsWith('BM')||content.length<54||content.length>65536)return null;
 // Some older transfers stored one character per byte without an encoding flag.
 if(!/[^\x00-\xff]/.test(content)){
  const raw=Uint8Array.from(content,c=>c.charCodeAt(0));
  if(file.byteString||new DataView(raw.buffer).getUint32(2,true)===raw.length)return validatedFrame(raw);
 }
 if(file.byteString)return null;
 return validatedFrame(new TextEncoder().encode(content));
}

function validatedFrame(bytes){
 if(bytes.length>65536)return null;
 const header=new DataView(bytes.buffer);
 const format={width:header.getInt32(18,true),height:header.getInt32(22,true),bits:header.getUint16(28,true)};
 // Named desktop snapshots use top-down, uncompressed 24-bit rows.
 if(format.height<0&&format.bits===24&&format.width>0&&header.getUint32(2,true)===bytes.length&&
    header.getUint32(10,true)===54&&header.getUint32(14,true)===40&&header.getUint16(26,true)===1&&
    header.getUint32(30,true)===0&&54+Math.ceil(format.width*3/4)*4*(-format.height)===bytes.length)return bytes;
 if(bitmapSize(format)!==bytes.length)return null;
 const expected=bitmapBytes(format);
 return expected.every((byte,i)=>byte===bytes[i])?expected:null;
}

export function openPicture(wm,windowId,file){
 const w=wm.open({id:windowId,title:file.name+' - Windows Picture and Fax Viewer',width:Math.min(660,wm.stage.clientWidth-24),height:Math.min(470,wm.stage.clientHeight-24),minWidth:300,minHeight:200,className:'xp-dialog document-picture',processName:'rundll32.exe',icon:fileIcon(file),resizable:true,maximize:true});
 const canvas=el('div',{class:'document-picture-canvas'}),image=el('img',{alt:file.name,draggable:false});
 const unavailable=()=>{canvas.textContent='No preview available.';};
 canvas.append(image);
 w.content.append(canvas,el('div',{class:'document-picture-caption',text:file.name}));
 if(file.image&&!file.bitmap){image.src=file.image;return w;}
 const bytes=frameBytes(file);
 if(!bytes){unavailable();return w;}
 // Only the open viewer owns the preview; the session retains the virtual file.
 const reader=new FileReader();
 reader.onload=()=>{image.src=reader.result;};
 reader.onerror=image.onerror=unavailable;
 (w.disposers??=[]).push(()=>{
  reader.onload=reader.onerror=image.onerror=null;
  if(reader.readyState===FileReader.LOADING)reader.abort();
  image.removeAttribute('src');
 });
 reader.readAsDataURL(new Blob([bytes],{type:'image/bmp'}));
 return w;
}
