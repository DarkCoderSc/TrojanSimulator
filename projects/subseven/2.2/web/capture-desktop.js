import {DESKTOP_ACCOUNT} from '../../../../shared/desktop-account.js';

// The remote capture is a separate, fictional computer. Only fixed local assets
// and this bounded model are drawn; no browser/OS screen-reading API is used.
export const CAPTURE_WIDTH=800;
export const CAPTURE_HEIGHT=600;

const assetPaths={
 wallpaper:'/shared/windows-xp/wallpapers/luna.jpg',
 computer:'/shared/windows-xp/hires/my-computer.png',
 documents:'/shared/windows-xp/hires/my-documents.png',
 recycle:'/shared/windows-xp/png/recycle-empty-32.png',
 recycleFull:'/shared/windows-xp/png/recycle-full-32.png',
 folder:'/shared/windows-xp/hires/folder.png',
 drive:'/shared/windows-xp/hires/local-disk.png',
 file:'/shared/windows-xp/hires/default.png',
 notepad:'/shared/windows-xp/hires/notepad.png',
 text:'/shared/windows-xp/hires/txt.png',
 picture:'/shared/windows-xp/hires/jpg.png',
 flag:'/shared/windows-xp/png/windows-flag.png',
 postcard:'/shared/documents/assets/postcard.svg',
};
function loadImage(src){
 return new Promise(resolve=>{
  const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src=src;
 });
}
let assetsPromise;
function assets(){
 assetsPromise??=Promise.all(Object.entries(assetPaths).map(async([name,path])=>[name,await loadImage(path)])).then(Object.fromEntries);
 return assetsPromise;
}
let avatarSource,avatarPromise;
function loadAvatar(src){
 if(src!==avatarSource){avatarSource=src;avatarPromise=loadImage(src);}
 return avatarPromise;
}

const int=(value,fallback,max=9999)=>Number.isInteger(value)&&value>=0&&value<=max?value:fallback;
const bool=(value,fallback)=>typeof value==='boolean'?value:fallback;
const ids=['notes','picture','explorer'];
const iconRows=[['computer','My Computer','computer'],['documents','My Documents','documents'],['text','Read me.txt','welcome'],['recycle','Recycle Bin','recycle']];
const textFiles={
 welcome:'Welcome to Windows XP!\n\nA little desktop to explore.\nOpen the icons with a double click,\nor try the buttons below.\n\nChanges appear in the next capture.',
 shopping:'Shopping list\n\n- Coffee\n- Milk\n- Apples\n- A new mouse pad\n\nRemember the camera for Saturday!',
 meeting:'Project notes\n\nMonday, 10:00 - review the sketches.\nTuesday - choose the desktop colours.\nFriday - bring the holiday pictures.\n\nHave a good week!',
 readme:'Welcome to DESKTOP-XP\n\nC:\\ contains a small collection of files.\nDouble-click a folder to explore it.\n\nYou can run notepad.exe, read documents,\nand browse the pictures in My Documents.',
 winini:'; Windows XP configuration\n[fonts]\n[extensions]\n[mci extensions]\n[files]',
 deleted:'First draft\n\nThe old version of my letter.\nI will rewrite this later.\n\nP.S. Keep the holiday photographs!',
 todo:'Old to-do list\n\n[x] Install Windows XP\n[x] Set up the desktop\n[ ] Tidy my folders',
 untitled:'',
};
const fileEntries={
 drive:{name:'Local Disk (C:)',type:'Local Disk',icon:'drive',folder:'c'},
 documents:{name:'My Documents',type:'File Folder',icon:'documents',folder:'documents'},
 profiles:{name:'Documents and Settings',type:'File Folder',icon:'folder',folder:'profiles'},
 administrator:{name:'Administrator',type:'File Folder',icon:'folder',folder:'administrator'},
 windows:{name:'WINDOWS',type:'File Folder',icon:'folder',folder:'windows'},
 programs:{name:'Program Files',type:'File Folder',icon:'folder',folder:'programs'},
 accessories:{name:'Accessories',type:'File Folder',icon:'folder',folder:'accessories'},
 system32:{name:'system32',type:'File Folder',icon:'folder',folder:'system32'},
 pictures:{name:'My Pictures',type:'File Folder',icon:'folder',folder:'pictures'},
 welcome:{name:'Read me.txt',type:'Text Document',icon:'text',text:'welcome'},
 shopping:{name:'Shopping list.txt',type:'Text Document',icon:'text',text:'shopping'},
 meeting:{name:'Project notes.txt',type:'Text Document',icon:'text',text:'meeting'},
 readme:{name:'README.txt',type:'Text Document',icon:'text',text:'readme'},
 winini:{name:'win.ini',type:'Configuration Settings',icon:'file',text:'winini'},
 notepad:{name:'notepad.exe',type:'Application',icon:'notepad',text:'untitled'},
 postcard:{name:'Autumn postcard.jpg',type:'JPEG Image',icon:'picture',picture:0},
 evening:{name:'Summer evening.jpg',type:'JPEG Image',icon:'picture',picture:1},
 mountain:{name:'Mountains.jpg',type:'JPEG Image',icon:'picture',picture:2},
 deleted:{name:'Old letter.txt',type:'Text Document',icon:'text',text:'deleted'},
 todo:{name:'Old to-do list.txt',type:'Text Document',icon:'text',text:'todo'},
 oldphoto:{name:'Last holiday.jpg',type:'JPEG Image',icon:'picture',picture:1},
};
const deletedEntries=['deleted','todo','oldphoto'];
const locations={
 computer:{title:'My Computer',path:'My Computer',parent:null,entries:['drive','documents']},
 c:{title:'Local Disk (C:)',path:'C:\\',parent:'computer',entries:['profiles','programs','windows','readme','notepad']},
 profiles:{title:'Documents and Settings',path:'C:\\Documents and Settings',parent:'c',entries:['administrator']},
 administrator:{title:'Administrator',path:'C:\\Documents and Settings\\Administrator',parent:'profiles',entries:['documents']},
 documents:{title:'My Documents',path:'C:\\Documents and Settings\\Administrator\\My Documents',parent:'administrator',entries:['pictures','welcome','shopping','meeting']},
 pictures:{title:'My Pictures',path:'C:\\Documents and Settings\\Administrator\\My Documents\\My Pictures',parent:'documents',entries:['postcard','evening','mountain']},
 windows:{title:'WINDOWS',path:'C:\\WINDOWS',parent:'c',entries:['system32','notepad','winini']},
 system32:{title:'system32',path:'C:\\WINDOWS\\system32',parent:'windows',entries:['notepad']},
 programs:{title:'Program Files',path:'C:\\Program Files',parent:'c',entries:['accessories']},
 accessories:{title:'Accessories',path:'C:\\Program Files\\Accessories',parent:'programs',entries:['notepad']},
 recycle:{title:'Recycle Bin',path:'Recycle Bin',parent:'computer',entries:deletedEntries},
};
const known=(object,key)=>typeof key==='string'&&Object.hasOwn(object,key);
function folderEntries(state){
 const entries=locations[state.location].entries;
 if(state.location==='recycle')return state.recycleEmpty?[]:entries.filter(id=>!state.restoredFiles.includes(id));
 return state.location==='documents'?[...entries,...state.restoredFiles]:entries;
}
const contains=(r,x,y)=>x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h;
function rectFor(id,maximized){
 if(maximized)return{x:1,y:1,w:798,h:568};
 if(id==='explorer')return{x:156,y:82,w:588,h:443};
 return id==='notes'?{x:106,y:146,w:351,h:322}:{x:470,y:231,w:308,h:302};
}
const activeRect=(state,id)=>rectFor(id,state.maximized===id);
function visible(state,id){return state[id]&&!state.minimized[id];}
function order(state){return ids.filter(id=>id!==state.active).concat(state.active).filter(id=>visible(state,id));}

export class CaptureDesktop {
 constructor(saved={}){
  const s=saved&&typeof saved==='object'?saved:{};
  this.state={notes:bool(s.notes,true),picture:bool(s.picture,true),explorer:bool(s.explorer,false),active:ids.includes(s.active)?s.active:'picture',
   minimized:{notes:bool(s.minimized?.notes,false),picture:bool(s.minimized?.picture,false),explorer:bool(s.minimized?.explorer,false)},
   maximized:ids.includes(s.maximized)?s.maximized:null,selectedIcon:int(s.selectedIcon,-1,3),
   startMenu:bool(s.startMenu,false),clicks:int(s.clicks,0),pictureIndex:int(s.pictureIndex,0,2),
   notePage:int(s.notePage,0,1),recycled:bool(s.recycled,false),
   location:known(locations,s.location)?s.location:'computer',selectedFile:known(fileEntries,s.selectedFile)?s.selectedFile:null,
   folderHistory:Array.isArray(s.folderHistory)?s.folderHistory.filter(id=>known(locations,id)).slice(-16):[],
   restoredFiles:Array.isArray(s.restoredFiles)?[...new Set(s.restoredFiles.filter(id=>deletedEntries.includes(id)))]:[],recycleEmpty:bool(s.recycleEmpty,false),
   noteFile:known(textFiles,s.noteFile)?s.noteFile:'welcome',noteContents:Object.fromEntries(Object.keys(textFiles).filter(id=>typeof s.noteContents?.[id]==='string').map(id=>[id,s.noteContents[id].slice(0,4096)])),
   noteFocused:bool(s.noteFocused,false),caret:int(s.caret,0,4096),selectionAll:bool(s.selectionAll,false)};
 }
 snapshot(){return {...this.state,minimized:{...this.state.minimized},folderHistory:[...this.state.folderHistory],restoredFiles:[...this.state.restoredFiles],noteContents:{...this.state.noteContents}};}
 open(id){if(!ids.includes(id))return;this.state[id]=true;this.state.minimized[id]=false;this.state.active=id;}
 navigate(location,{history=true}={}){
  if(!known(locations,location))return;
  const s=this.state;if(history&&s.location!==location)s.folderHistory=[...s.folderHistory,s.location].slice(-16);
  s.location=location;s.selectedFile=null;this.open('explorer');
 }
 openFile(id){
  if(!known(fileEntries,id))return;const entry=fileEntries[id],s=this.state;
  if(entry.folder){this.navigate(entry.folder);return;}
  if(entry.text){s.noteFile=entry.text;s.notePage=0;s.noteFocused=true;s.selectionAll=false;s.caret=this.noteText().length;this.open('notes');}
  else if(Number.isInteger(entry.picture)){s.pictureIndex=entry.picture;this.open('picture');}
 }
 noteText(){const s=this.state;return s.noteContents[s.noteFile]??textFiles[s.noteFile];}
 key(key,{ctrlKey=false,metaKey=false,altKey=false}={}){
  const s=this.state;if(typeof key!=='string'||s.active!=='notes'||!visible(s,'notes')||!s.noteFocused||s.notePage===1)return false;
  const before=JSON.stringify(s),value=this.noteText();s.caret=Math.min(s.caret,value.length);
  if(ctrlKey||metaKey){if(key.toLowerCase()==='a'){s.selectionAll=true;s.caret=value.length;}return before!==JSON.stringify(s);}
  if(altKey)return false;
  const start=s.selectionAll?0:s.caret,end=s.selectionAll?value.length:s.caret;
  let next=value;
  if(typeof key==='string'&&key.length===1){next=value.slice(0,start)+key+value.slice(end);s.caret=start+1;}
  else if(key==='Enter'){next=value.slice(0,start)+'\n'+value.slice(end);s.caret=start+1;}
  else if(key==='Backspace'){const left=s.selectionAll?0:Math.max(0,start-1);next=value.slice(0,left)+value.slice(end);s.caret=left;}
  else if(key==='Delete'){next=value.slice(0,start)+value.slice(s.selectionAll?end:Math.min(value.length,end+1));s.caret=start;}
  else if(key==='ArrowLeft')s.caret=Math.max(0,start-1);
  else if(key==='ArrowRight')s.caret=Math.min(value.length,end+1);
  else if(key==='Home')s.caret=value.lastIndexOf('\n',Math.max(0,s.caret-1))+1;
  else if(key==='End'){const newline=value.indexOf('\n',s.caret);s.caret=newline<0?value.length:newline;}
  else return false;
  if(next.length>4096){s.caret=Math.min(s.caret,value.length);return false;}
  s.noteContents[s.noteFile]=next;s.selectionAll=false;return before!==JSON.stringify(s);
 }
 interact(x,y,{doubleClick=false}={}){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>=CAPTURE_WIDTH||y<0||y>=CAPTURE_HEIGHT)return false;
  const before=JSON.stringify(this.state),s=this.state;
  if(y>=570){
   if(x<99)s.startMenu=!s.startMenu;
   else {const id=x<285?'notes':x<474?'picture':x<663?'explorer':null;if(id&&s[id]){s.minimized[id]=s.active===id&&!s.minimized[id];s.active=id;}s.startMenu=false;}
  }else if(s.startMenu&&contains({x:0,y:310,w:270,h:260},x,y)){
   if(y>=363&&y<408)this.openFile('notepad');
   else if(y>=408&&y<453)this.navigate('documents');
   else if(y>=453&&y<498)this.navigate('computer');
   s.startMenu=false;
  }else{
   s.startMenu=false;
   const id=order(s).reverse().find(id=>contains(activeRect(s,id),x,y));
   if(id){
    s.active=id;const r=activeRect(s,id),rx=x-r.x,ry=y-r.y;
    if(ry<28&&rx>r.w-27){s[id]=false;if(s.maximized===id)s.maximized=null;}
    else if(ry<28&&rx>r.w-51)s.maximized=s.maximized===id?null:id;
    else if(ry<28&&rx>r.w-75)s.minimized[id]=true;
    else if(ry<28&&doubleClick)s.maximized=s.maximized===id?null:id;
    else if(id==='notes'){
     const buttons=s.noteFile==='welcome';
     if(buttons&&contains({x:16,y:r.h-54,w:112,h:27},rx,ry))s.clicks=(s.clicks+1)%10000;
     else if(buttons&&contains({x:137,y:r.h-54,w:81,h:27},rx,ry))s.clicks=0;
     else if(buttons&&contains({x:226,y:r.h-54,w:105,h:27},rx,ry))s.notePage=1-s.notePage;
     else if(ry>=51&&ry<r.h-(buttons?66:24)){s.noteFocused=true;s.caret=this.noteText().length;s.selectionAll=false;}
    }else if(id==='explorer'){
     if(contains({x:12,y:56,w:61,h:27},rx,ry)){const back=s.folderHistory.pop();if(back)this.navigate(back,{history:false});}
     else if(contains({x:81,y:56,w:55,h:27},rx,ry)){const parent=locations[s.location].parent;if(parent)this.navigate(parent);}
     else if(contains({x:146,y:56,w:100,h:27},rx,ry))this.navigate('documents');
     else if(s.location!=='recycle'&&contains({x:16,y:253,w:125,h:28},rx,ry))this.navigate('computer');
     else if(s.location!=='recycle'&&contains({x:16,y:283,w:125,h:28},rx,ry))this.navigate('documents');
     else if(contains({x:12,y:177,w:125,h:26},rx,ry)&&s.location==='recycle'){if(s.selectedFile&&folderEntries(s).includes(s.selectedFile)){s.restoredFiles=[...s.restoredFiles,s.selectedFile];s.selectedFile=null;}}
     else if(contains({x:12,y:212,w:125,h:26},rx,ry)&&s.location==='recycle'){s.recycleEmpty=true;s.selectedFile=null;}
     else if(rx>=153&&ry>=151&&ry<r.h-23){const entry=folderEntries(s)[Math.floor((ry-151)/31)];s.selectedFile=entry??null;if(entry&&doubleClick)this.openFile(entry);}
    }else if(contains({x:14,y:r.h-47,w:r.w-28,h:26},rx,ry))s.pictureIndex=(s.pictureIndex+1)%3;
   }else if(x<89){
    const index=Math.floor((y-15)/88);
    if(index>=0&&index<iconRows.length&&y<15+index*88+71){
     s.selectedIcon=index;
     if(doubleClick){const target=iconRows[index][2];if(known(locations,target))this.navigate(target);else this.openFile(target);}
    }else s.selectedIcon=-1;
   }else s.selectedIcon=-1;
  }
  return before!==JSON.stringify(s);
 }
 async draw(canvas){
  const state=this.snapshot(),accountName=DESKTOP_ACCOUNT.name;
  const [images,avatar]=await Promise.all([assets(),state.startMenu?loadAvatar(DESKTOP_ACCOUNT.avatar):null]);
  if(canvas.width!==CAPTURE_WIDTH)canvas.width=CAPTURE_WIDTH;
  if(canvas.height!==CAPTURE_HEIGHT)canvas.height=CAPTURE_HEIGHT;
  const c=canvas.getContext('2d');if(!c)throw Error('Canvas rendering is unavailable.');
  c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,CAPTURE_WIDTH,CAPTURE_HEIGHT);
  c.imageSmoothingEnabled=true;c.fillStyle='#4382d6';c.fillRect(0,0,800,600);
  if(images.wallpaper)c.drawImage(images.wallpaper,0,0,800,570);
  else{const g=c.createLinearGradient(0,0,0,570);g.addColorStop(0,'#2563ca');g.addColorStop(.65,'#9bcdf4');g.addColorStop(.66,'#67a13b');g.addColorStop(1,'#316b0c');c.fillStyle=g;c.fillRect(0,0,800,570);}
  drawIcons(c,images,state);
  for(const id of order(state))drawWindow(c,images,state,id);
  drawTaskbar(c,images,state);
  if(state.startMenu)drawStart(c,images,accountName,avatar);
  c.restore();return canvas;
 }
}

function text(c,value,x,y,{color='#000',size=12,bold=false,align='left',font='Tahoma, Arial, sans-serif'}={}){
 c.font=`${bold?'bold ':''}${size}px ${font}`;c.fillStyle=color;c.textAlign=align;c.textBaseline='alphabetic';c.fillText(value,x,y);
}
function gradient(c,x,y,w,h,top,bottom){const g=c.createLinearGradient(x,y,x,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);c.fillStyle=g;c.fillRect(x,y,w,h);}
function bevel(c,x,y,w,h,inset=false){
 c.strokeStyle=inset?'#777':'#fff';c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y);c.lineTo(x+w,y);c.stroke();
 c.strokeStyle=inset?'#fff':'#777';c.beginPath();c.moveTo(x+w,y);c.lineTo(x+w,y+h);c.lineTo(x,y+h);c.stroke();
}
function button(c,label,x,y,w,h){gradient(c,x,y,w,h,'#fff','#e1dfcf');c.strokeStyle='#194080';c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);text(c,label,x+w/2,y+h/2+4,{align:'center'});}
function icon(c,image,x,y,w=32,h=w){if(image)c.drawImage(image,x,y,w,h);else {c.fillStyle='#e6d27d';c.fillRect(x+3,y+3,w-6,h-6);bevel(c,x+3,y+3,w-6,h-6);}}
function clippedText(c,value,x,y,width,options={}){c.save();c.beginPath();c.rect(x,y-17,width,24);c.clip();text(c,value,x,y,options);c.restore();}
function noteTitle(state){if(state.noteFile==='untitled')return 'Untitled - Notepad';const entry=Object.values(fileEntries).find(entry=>entry.text===state.noteFile);return(entry?.name||'Read me.txt')+' - Notepad';}
function windowTitle(state,id){return id==='notes'?noteTitle(state):id==='explorer'?locations[state.location].title:'Holiday pictures';}
function windowIcon(state,id){return id==='notes'?'notepad':id==='explorer'?state.location==='computer'?'computer':state.location==='recycle'?'recycleFull':'folder':'picture';}
function drawIcons(c,images,state){
 iconRows.forEach(([asset,label],index)=>{
  const y=15+index*88;
  if(state.selectedIcon===index){c.fillStyle='#235bbb';c.fillRect(3,y+37,84,32);c.strokeStyle='#b6d0ff';c.setLineDash([1,1]);c.strokeRect(3.5,y+37.5,83,31);c.setLineDash([]);}
  icon(c,images[index===3&&!state.recycleEmpty&&state.restoredFiles.length<deletedEntries.length?'recycleFull':asset],29,y,32);
  const words=label.split(' '),lines=label.length>13?[words.shift(),words.join(' ')]:[label];
  lines.forEach((line,n)=>{text(c,line,46,y+51+n*14,{color:'#33496b',align:'center',size:11});text(c,line,45,y+50+n*14,{color:'#fff',align:'center',size:11});});
 });
}
function frame(c,images,r,title,asset,active){
 c.fillStyle='#0026a7';c.fillRect(r.x,r.y,r.w,r.h);
 gradient(c,r.x+1,r.y+1,r.w-2,27,active?'#4c9dff':'#91b7e9',active?'#0754dc':'#668bc4');
 c.strokeStyle='#76a5ff';c.strokeRect(r.x+1.5,r.y+1.5,r.w-3,r.h-3);
 c.fillStyle='#ece9d8';c.fillRect(r.x+4,r.y+29,r.w-8,r.h-33);
 icon(c,images[asset],r.x+6,r.y+6,16);
 clippedText(c,title,r.x+26,r.y+19,r.w-104,{bold:true,color:'#fff',size:13});
 for(let i=0;i<3;i++){
  const x=r.x+r.w-73+i*24;gradient(c,x,r.y+4,21,21,i===2?'#f8b6a3':'#92b9ff',i===2?'#dc3b22':'#3575dc');
  c.strokeStyle='#fff';c.strokeRect(x+.5,r.y+4.5,20,20);c.lineWidth=2;
  if(i===0){c.strokeStyle='#fff';c.beginPath();c.moveTo(x+5,r.y+20);c.lineTo(x+15,r.y+20);c.stroke();}
  if(i===1){c.strokeStyle='#fff';c.strokeRect(x+5,r.y+9,10,10);}
  if(i===2){c.strokeStyle='#fff';c.beginPath();c.moveTo(x+6,r.y+9);c.lineTo(x+15,r.y+18);c.moveTo(x+15,r.y+9);c.lineTo(x+6,r.y+18);c.stroke();}
  c.lineWidth=1;
 }
}
function drawWindow(c,images,state,id){
 const r=activeRect(state,id);frame(c,images,r,windowTitle(state,id),windowIcon(state,id),state.active===id);
 if(id==='notes'){
  text(c,'File   Edit   Format   View   Help',r.x+10,r.y+45);
  const welcome=state.noteFile==='welcome',body={x:r.x+5,y:r.y+51,w:r.w-10,h:r.h-(welcome?117:75)};
  c.fillStyle='#fff';c.fillRect(body.x,body.y,body.w,body.h);
  const value=welcome&&state.notePage===1?'My Computer\n\nMicrosoft Windows XP\nProfessional - Service Pack 3\n\nComputer: DESKTOP-XP\nOpen My Computer to browse files.':state.noteContents[state.noteFile]??textFiles[state.noteFile];
  const columns=Math.max(1,Math.floor((body.w-16)/7.8)),lines=value.split('\n').flatMap(line=>line?line.match(new RegExp(`.{1,${columns}}`,'g')):['']);
  if(welcome)lines.push(`Mouse clicks received: ${state.clicks}`);
  c.save();c.beginPath();c.rect(body.x,body.y,body.w,body.h);c.clip();
  lines.forEach((line,index)=>{
   if(state.selectionAll&&state.active==='notes'){c.fillStyle='#316ac5';c.fillRect(r.x+12,r.y+58+index*20,Math.max(2,line.length*7.8),18);}
   text(c,line,r.x+13,r.y+72+index*20,{font:'"Courier New", monospace',size:13,color:state.selectionAll&&state.active==='notes'?'#fff':'#000'});
  });
  if(state.noteFocused&&state.active==='notes'&&!state.selectionAll&&state.notePage!==1){
   const before=value.slice(0,Math.min(state.caret,value.length)),parts=before.split('\n');
   const row=parts.slice(0,-1).reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/columns)),0)+Math.floor(parts.at(-1).length/columns),column=parts.at(-1).length%columns;
   c.fillStyle='#000';c.fillRect(r.x+13+column*7.8,r.y+59+row*20,1,16);
  }
  c.restore();
  if(welcome){button(c,'Click me',r.x+16,r.y+r.h-54,112,27);button(c,'Reset',r.x+137,r.y+r.h-54,81,27);button(c,state.notePage?'Read me':'Computer info',r.x+226,r.y+r.h-54,105,27);}
  text(c,state.noteFocused?'Ln '+((value.slice(0,state.caret).match(/\n/g)||[]).length+1)+'   Ready':'Ready',r.x+10,r.y+r.h-10,{size:11});
 }else if(id==='explorer')drawExplorer(c,images,state,r);
 else{
  text(c,`Picture ${state.pictureIndex+1} of 3`,r.x+12,r.y+47);
  const p={x:r.x+14,y:r.y+57,w:r.w-28,h:r.h-114};
  c.save();c.beginPath();c.rect(p.x,p.y,p.w,p.h);c.clip();
  if(state.pictureIndex===0&&images.postcard)c.drawImage(images.postcard,p.x,p.y,p.w,p.h);
  else drawPicture(c,p,state.pictureIndex);
  c.restore();bevel(c,p.x-.5,p.y-.5,p.w+1,p.h+1,true);
  button(c,'Next picture  ▶',r.x+14,r.y+r.h-47,r.w-28,26);
  text(c,'Windows Picture and Fax Viewer',r.x+12,r.y+r.h-9,{size:10,color:'#555'});
 }
}
function drawExplorer(c,images,state,r){
 const location=locations[state.location],entries=folderEntries(state);
 text(c,'File   Edit   View   Favorites   Tools   Help',r.x+11,r.y+45);
 button(c,'◀ Back',r.x+12,r.y+56,61,27);button(c,'Up',r.x+81,r.y+56,55,27);button(c,'My Documents',r.x+146,r.y+56,100,27);
 text(c,'Address',r.x+12,r.y+105,{color:'#555'});
 c.fillStyle='#fff';c.fillRect(r.x+65,r.y+89,r.w-80,23);bevel(c,r.x+65,r.y+89,r.w-80,23,true);
 icon(c,images[windowIcon(state,'explorer')],r.x+69,r.y+93,16);clippedText(c,location.path,r.x+90,r.y+105,r.w-113,{size:11});
 gradient(c,r.x+4,r.y+119,145,r.h-143,'#7da3dd','#c6d5f0');
 c.fillStyle='#fff';c.fillRect(r.x+151,r.y+119,r.w-155,r.h-143);
 gradient(c,r.x+12,r.y+131,125,27,'#fff','#d9e5fa');text(c,state.location==='recycle'?'Recycle Bin Tasks':'File and Folder Tasks',r.x+20,r.y+149,{color:'#2154a1',bold:true,size:11});
 if(state.location==='recycle'){
  button(c,'Restore selected',r.x+12,r.y+177,125,26);button(c,'Empty Recycle Bin',r.x+12,r.y+212,125,26);
  text(c,'Deleted files remain',r.x+20,r.y+270,{size:11,color:'#184991'});text(c,'here until restored.',r.x+20,r.y+286,{size:11,color:'#184991'});
 }else{
  text(c,'Open a file or folder',r.x+20,r.y+181,{size:11,color:'#184991'});text(c,'with a double click.',r.x+20,r.y+197,{size:11,color:'#184991'});
  text(c,'Other Places',r.x+20,r.y+244,{bold:true,color:'#2154a1',size:11});
  icon(c,images.computer,r.x+20,r.y+259,16);text(c,'My Computer',r.x+41,r.y+271,{size:11,color:'#184991'});
  icon(c,images.documents,r.x+20,r.y+288,16);text(c,'My Documents',r.x+41,r.y+300,{size:11,color:'#184991'});
 }
 c.fillStyle='#ece9d8';c.fillRect(r.x+152,r.y+120,r.w-156,29);bevel(c,r.x+152,r.y+120,r.w-156,29);
 text(c,'Name',r.x+167,r.y+139,{size:12});text(c,'Type',r.x+r.w-143,r.y+139,{size:12});
 entries.forEach((id,index)=>{
  const entry=fileEntries[id],y=r.y+151+index*31,selected=state.selectedFile===id;
  if(selected){c.fillStyle='#316ac5';c.fillRect(r.x+153,y,r.w-158,30);}
  icon(c,images[entry.icon],r.x+159,y+4,22);
  clippedText(c,entry.name,r.x+188,y+20,r.w-340,{size:12,color:selected?'#fff':'#000'});
  clippedText(c,entry.type,r.x+r.w-143,y+20,132,{size:11,color:selected?'#fff':'#555'});
 });
 if(!entries.length)text(c,'This folder is empty.',r.x+169,r.y+180,{color:'#666'});
 text(c,`${entries.length} object${entries.length===1?'':'s'}`,r.x+10,r.y+r.h-10,{size:11});
}
function drawPicture(c,r,index){
 gradient(c,r.x,r.y,r.w,r.h,index===1?'#0b2d78':'#bbe4f0',index===1?'#e48583':'#f8f2d4');
 c.fillStyle=index===1?'#ffc796':'#ffe57a';c.beginPath();c.arc(r.x+r.w*.72,r.y+r.h*.25,r.h*.12,0,Math.PI*2);c.fill();
 for(let i=0;i<3;i++){
  c.fillStyle=['#78959c','#386875','#204857'][i];c.beginPath();c.moveTo(r.x,r.y+r.h);
  for(let n=0;n<=8;n++)c.lineTo(r.x+n*r.w/8,r.y+r.h*(.45+i*.13+Math.sin(n*1.7+i)*.12));
  c.lineTo(r.x+r.w,r.y+r.h);c.closePath();c.fill();
 }
 text(c,index===1?'Summer evening':'A day in the mountains',r.x+r.w/2,r.y+r.h-14,{color:'#fff',font:'Georgia, serif',size:16,align:'center'});
}
function drawTaskbar(c,images,state){
 gradient(c,0,570,800,30,'#4393fa','#1558cf');c.fillStyle='#69a0f2';c.fillRect(0,570,800,2);
 gradient(c,0,571,98,29,'#73b979','#168d24');icon(c,images.flag,8,577,19);
 text(c,'start',34,592,{bold:true,color:'#fff',size:19});
 for(const [index,id]of ids.entries())if(state[id]){
  const x=104+index*189,active=state.active===id&&!state.minimized[id];
  gradient(c,x,575,183,22,active?'#1748ab':'#438cf0',active?'#2865c5':'#2b74df');c.strokeStyle=active?'#123c8c':'#7aa9ff';c.strokeRect(x+.5,575.5,182,21);
  icon(c,images[windowIcon(state,id)],x+5,578,16);clippedText(c,windowTitle(state,id),x+26,590,153,{color:'#fff',size:11});
 }
 gradient(c,704,572,96,28,'#1bace9','#0981d1');text(c,'13:37',758,590,{color:'#fff',size:12,align:'center'});
}
function drawStart(c,images,accountName,avatar){
 c.fillStyle='#1c5dd0';c.fillRect(0,310,270,260);gradient(c,2,312,266,48,'#599cfa','#1460d4');
 if(avatar){c.fillStyle='#fff';c.fillRect(9,318,37,37);c.drawImage(avatar,11,320,33,33);}
 clippedText(c,accountName,avatar?54:17,343,avatar?208:240,{color:'#fff',size:17,bold:true});
 c.fillStyle='#fff';c.fillRect(2,362,266,172);
 [['notepad','Notepad'],['documents','My Documents'],['computer','My Computer']].forEach(([asset,label],index)=>{
  icon(c,images[asset],14,370+index*45,26);text(c,label,54,389+index*45,{size:14});
 });
 text(c,'Click a program to open it',15,552,{color:'#fff',size:11});
}
