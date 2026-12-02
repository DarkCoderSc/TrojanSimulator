import {text,number,list,record} from '../session/data.js';
// A fictional collection. These records never represent files on the host.
export function createDocumentLibrary(random=Math.random){
 const folders=[{id:'root',name:'My Documents',parent:null},{id:'pictures',name:'My Pictures',parent:'root'},
  {id:'school',name:'School',parent:'root'},{id:'movies',name:'Movie nights',parent:'root'},{id:'letters',name:'Letters',parent:'root'},
  {id:'xfiles',name:'The X-Files',parent:'root'}];
 const files=[],listeners=new Set();
 const add=(folder,name,content,extra={})=>files.push({id:'doc-'+files.length,folder,name,content,locked:false,
  size:extra.image?48_000+Math.floor(random()*180_000):new TextEncoder().encode(content).length,
  modified:new Date(2004,8,1+Math.floor(random()*27),16+Math.floor(random()*6),Math.floor(random()*60)),...extra});
 add('root','things to remember.txt','THINGS TO REMEMBER\n\nReturn the DVDs.\nBuy blank CD-Rs.\nDo not overwrite the good mixtape.\nAsk Sam about the song at the end of Donnie Darko.\nBack up the photos. Seriously.\n');
 add('root','weekend plans.doc','Friday: movie night at 8.\nSaturday: bike ride if it stops raining.\nSunday: finish the essay. Or at least start it.\n\nBring popcorn. Someone else is choosing the film this time.');
 add('root','pocket money.csv','Date,Description,Amount\n09/04,Allowance,20.00\n09/05,Second-hand DVD,-6.50\n09/07,Blank CDs,-4.99\n09/08,Bus ticket,-1.20');
 add('root','read this first.txt','MY DOCUMENTS\n\nA pile of school work, photos and half-finished ideas.\n\nEvery file in this folder was made for this simulated desktop.\nNothing here comes from your real computer.\n');
 add('root','mix tape.m3u','#EXTM3U\n# A handwritten track list, not playable audio.\nEcho & the Bunnymen - The Killing Moon\nTears for Fears - Head Over Heels\nGary Jules - Mad World');
 add('root','desktop notes.rtf','Remember when a whole evening disappeared into changing the desktop wallpaper?\n\nCurrent favourite: that blue sky and the hill.');
 add('movies','Donnie Darko - notes.txt','DONNIE DARKO / movie night notes\n\n"Destruction is a form of creation."\n\nThe rabbit. The countdown. The empty streets at night.\nI am still not sure I understand the ending, but I want to watch it again.\n\n28 days, 6 hours, 42 minutes, 12 seconds.\n\nPersonal notes for a fictional collection.');
 add('movies','watchlist.txt','[x] Donnie Darko\n[x] The Truman Show\n[x] Blade Runner (1982, the original)\n[x] The Matrix (1999)\n[ ] Dark City\n[ ] The Iron Giant\n[ ] Back to the Future (again)\n\nTV night: more The X-Files. Let someone else pick the episodes.\nNo spoilers in the group chat, please.');
 add('movies','tangent universe.doc','A theory, probably wrong\n\nWhat if the ordinary things in the story are the clues?\nDraw a timeline before watching it again.\n\nQuestions:\n- Why does the countdown feel like a memory?\n- Is the ending sad, hopeful, or both?');
 add('movies','DVD collection.csv','Title,Year,Shelf\nDonnie Darko,2001,2\nBlade Runner,1982,2\nThe Matrix,1999,2\nDark City,1998,2\nThe Truman Show,1998,1\nThe Iron Giant,1999,1');
 add('school','physics homework.txt','PHYSICS / waves\n\nFrequency: cycles per second.\nPeriod: time for one cycle.\n\nf = 1 / T\n\nExample: a period of 0.02 seconds means 50 Hz.\nFinish questions 4 and 5 before Monday.');
 add('school','english essay - final.doc','The ordinary and the strange\n\nA familiar place can feel completely different at night. The streets have not changed, but the story we tell ourselves about them has.\n\n[Need a better ending. This is definitely not the final version.]');
 add('school','english essay - REALLY final.doc','The ordinary and the strange\n\nSometimes a film stays with you because of a feeling, not because you can explain its plot.\n\nThere. That is a better ending.');
 add('school','timetable.csv','Time,Monday,Tuesday,Wednesday\n09:00,English,Physics,History\n10:00,Maths,English,Art\n11:00,History,Maths,Physics');
 add('letters','to future me.txt','Hey,\n\nDid you ever work out what you wanted to do?\nI hope there is still time for films, late-night projects and making things just because they seem interesting.\n\nDo not throw the old notebooks away.\n');
 add('letters','unsent email.txt','Subject: you have to see this\n\nI found another weird little program last night. The interface looks like something out of a film.\n\nAnyway, see you on Friday. Bring the DVD.');
 // File extensions belong to the fictional collection; the viewer continues
 // to use the existing local display assets. Keep the seed order/IDs stable.
 const pictureRenames=new Map(),pictures=[
  ['night ride.jpg','/shared/documents/assets/night-ride.svg'],
  ['Frank - notebook sketch.gif','/shared/documents/assets/rabbit.svg','Frank - notebook sketch.png'],
  ['autumn postcard.jpg','/shared/documents/assets/postcard.svg'],
  ['northern lights.gif','/shared/windows-xp/wallpapers/royal-black.jpg','northern lights.jpg'],
  ['summer hills.jpg','/shared/windows-xp/wallpapers/luna.jpg']
 ];
 for(const [name,image,previousName] of pictures){
  add('pictures',name,'',{image});
  if(previousName)pictureRenames.set(files.at(-1).id,{previousName,name});
 }
 const previousPhotoNotes='night ride.jpg — the road home, or how I remember it.\nFrank - notebook sketch.png — a drawing after movie night.\nautumn postcard.jpg — wish you were here.\n';
 const photoNotes=previousPhotoNotes.replace('Frank - notebook sketch.png','Frank - notebook sketch.gif');
 add('pictures','photo notes.txt',photoNotes);
 const photoNotesId=files.at(-1).id;
 const subjects=['CD labels','birthday ideas','bike repairs','library books','late night ideas','shopping'];
 for(let i=0;i<8;i++){
  const subject=subjects[Math.floor(random()*subjects.length)],number=100+Math.floor(random()*900);
  add(i%2?'letters':'root',subject+' '+number+'-'+(i+1)+'.txt',subject.toUpperCase()+'\n\nNotebook entry '+number+'\n\n'+[
   'Write it down before I forget. Another idea for the weekend.','Meet by the old cinema at half past seven.','Found a photograph inside a book. No date, no name.','Remember to leave enough space on the last CD.'
  ][Math.floor(random()*4)]+'\n');
 }
 // Append new keepsakes so existing document IDs stay stable.
 add('movies','Blade Runner 1982 - rainy night.txt','BLADE RUNNER / the original, 1982\n\nWatched it with the lights off and the rain against the window. Perfect timing.\n\nThe city feels impossibly huge, but everyone in it seems alone. Neon, steam, those enormous adverts. I kept pausing just to look at the streets.\n\nRoy on the roof stayed with me more than the chase. Someone made to be disposable still has memories that matter to him.\n\nFind the Vangelis soundtrack. Listen on headphones.\nNext viewing: pay attention to the photographs and the little paper animals.');
 add('movies','replicants and memories.doc','FILM CLUB / probably overthinking it again\n\nBlade Runner asks a question I cannot leave alone: if a memory feels real, how much does it matter where it came from?\n\nRachel keeps a photograph as proof. Deckard has questions instead of answers. I like that the film does not tidy everything up for us.\n\nEssay idea: compare the crowded city with the empty rooms.\nReminder: this is the 1982 film. Borrowed DVD is still at Sam\'s.');
 add('movies','The Matrix - after midnight.txt','THE MATRIX / 1999\n\nThe phone rang halfway through and everyone looked at it.\n\nGreen text on black. Office corridors that suddenly feel wrong. Neo at his computer, waiting for something he cannot name. This film understands staying up far too late.\n\nQuestions for next time:\n- Would I actually want to know?\n- Is comfort a good enough reason to stop asking questions?\n- How did the lobby scene become our entire conversation?\n\nDo not spend the whole weekend changing the desktop into a green terminal again.');
 add('xfiles','late night viewing.txt','THE X-FILES / tape night\n\nMulder believes first. Scully checks the evidence. The interesting part is watching them trust each other without always agreeing.\n\nThe opening music still makes an empty hallway feel suspicious.\n\nKeep the lamp on for the strange standalone episodes. Remember which tape is borrowed. Do not record over the season finale with cartoons.\n\nPinboard idea: road maps, newspaper scraps, a terrible photograph of the woods. Absolutely no idea what any of it proves.');
 add('xfiles','case notes - the light in the woods.txt','UNOFFICIAL CASE NOTES\n\nTuesday, 23:17. A light moved behind the trees near the football field.\n\nMy theory: something very interesting.\nSister\'s theory: a bicycle.\nEvidence: one blurry photo and a dog that would not stop barking.\n\nUpdate, Wednesday: it was probably a bicycle. Keeping the folder anyway.\n\nMade-up mystery for our next X-Files evening. Someone needs to be the sensible one.');
 add('xfiles','borrowed tapes.csv','Tape,Label,Lent to,Reminder\n01,The X-Files - favourites,Sam,Get it back before Friday\n02,The X-Files - late night episodes,At home,Do not record over\n03,The X-Files - rewatch pile,Alex,Bring snacks too');
 const emit=()=>listeners.forEach(fn=>fn());
 return {folders,files,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  snapshot(){return files.map(f=>({id:f.id,name:f.name,content:f.content,locked:f.locked,size:f.size,modified:f.modified.toISOString()}));},
  addCapture(capture,image){
   if(files.some(f=>f.id===capture.id))return files.find(f=>f.id===capture.id);
   const file={id:capture.id,folder:capture.destination==='desktop'?'desktop':'pictures',name:capture.name,content:'',locked:false,size:capture.size,modified:new Date(capture.capturedAt),image,capture:true};
   files.push(file);emit();return file;
  },
  clearCaptures(){for(let i=files.length-1;i>=0;i--)if(files[i].capture)files.splice(i,1);emit();},
  edit(id,value){const f=files.find(f=>f.id===id);if(f&&!f.image&&!f.locked){f.content=text(value,65536);f.size=new TextEncoder().encode(f.content).length;emit();}},
  restore(saved){
   const rows=list(saved,128),names=new Map();
   for(const input of rows){const r=record(input),file=files.find(f=>f.id===r.id);if(!file)continue;
    if(typeof r.name==='string'&&r.name.length>0&&r.name.length<=255&&!/[\\/<>:"|?*\x00-\x1f]/.test(r.name)&&!/[. ]$/.test(r.name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(r.name)){
     const seed=pictureRenames.get(file.id);
     names.set(file.id,seed&&r.name===seed.previousName?seed.name:r.name);
    }
   }
   const counts=new Map();for(const f of files){const key=f.folder+'\\'+(names.get(f.id)||f.name).toLowerCase();counts.set(key,(counts.get(key)||0)+1);}
   for(const f of files){const name=names.get(f.id);if(name&&counts.get(f.folder+'\\'+name.toLowerCase())===1)f.name=name;}
   for(const input of rows){const r=record(input),file=files.find(f=>f.id===r.id);if(!file)continue;
   if(!file.image)file.content=file.id===photoNotesId&&r.content===previousPhotoNotes?photoNotes:text(r.content,65536,file.content);file.locked=r.locked===true;file.size=number(r.size,0,1e9,file.size);
   const date=typeof r.modified==='string'?new Date(r.modified):null;if(date&&Number.isFinite(date.getTime()))file.modified=date;
  }emit();},
  displayName(file){return file.name+(file.locked?'.WNCRY':'');},
  setLockedCount(count){let changed=false;files.forEach((file,index)=>{const locked=index<count;if(file.locked!==locked){file.locked=locked;changed=true;}});if(changed)emit();},
  restoreCount(count){let changed=false;files.slice(0,count).forEach(file=>{if(file.locked){file.locked=false;changed=true;}});if(changed)emit();},
  reset(){this.setLockedCount(0);},get lockedCount(){return files.filter(file=>file.locked).length;}};
}
