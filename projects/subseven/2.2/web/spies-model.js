// Inert fixtures, written for this simulator. No real accounts or messages are
// read. Window-title filters and the polling interval follow the historical UI;
// conversation contents are fictional.
export const SPY_SERVICES=Object.freeze([
 {id:'icq',name:'icq',button:'ToolbarButton973',index:1,icon:64,activeIcon:67,filters:['Incoming Message [','Incoming URL Message [','Incoming WWPager Message [',' - Message Session']},
 {id:'msn',name:'msn messenger',button:'ToolbarButton971',index:2,icon:68,activeIcon:69,filters:[' - Instant Message']},
 {id:'aim',name:'aol instant messenger',button:'ToolbarButton972',index:3,icon:70,activeIcon:71,filters:[' - Instant Message',' - Direct Instant Message']},
 {id:'yahoo',name:'yahoo! messenger',button:'ToolbarButton974',index:4,icon:72,activeIcon:73,filters:[' -- Instant Message']},
].map(service=>Object.freeze({...service,filters:Object.freeze(service.filters)})));
const handles=['amberpixel','orbitfern','cassettetide','juniperbyte','velvetmodem','papercomet','mintfloppy','cobaltcloud','saffronwave','quietaster','copperkite','silveracorn','mapleecho','lilacdisk','indigofinch','pebbleclock'];
const topics=[
 ['the LAN evening','I can bring the spare network cable.','Good, the little switch has enough ports.','Meet at seven?','Seven is perfect. I will bring snacks.'],
 ['a new desktop','I finally found the wallpaper I wanted.','The mountain picture or the blue one?','The mountain picture. It looks great at 1024 by 768.','Send me the name later.'],
 ['the music collection','The tracker tune is stuck in my head again.','The one with the very long intro?','Yes! I put it beside the other modules.','I will listen after dinner.'],
 ['Saturday plans','Are we still going to the arcade on Saturday?','Yes, after lunch works for me.','I have a pocket full of coins ready.','Save a few for the bus home.'],
 ['the photo album','The holiday photos are finally sorted.','Did the blurry beach picture survive?','Of course. It is the best one.','Put that one at the end of the album.'],
 ['an old computer','The old machine boots again.','What was wrong with it?','A loose cable behind the drive.','Excellent. Another weekend project finished.'],
 ['a shared recipe','How much cinnamon goes into those biscuits?','Just half a teaspoon for one tray.','That explains my first attempt.','Keep the next batch away from the keyboard.'],
 ['a school project','I finished the first page of our astronomy project.','I can draw the planet diagram.','Leave some room for the captions.','I have the coloured pencils ready.'],
 ['a borrowed book','I found the book you lent me.','It was hiding under the magazines, right?','Almost. Behind the stack of empty CD cases.','Bring it when we meet next week.'],
 ['a game save','I finally got past the bridge level.','Without using the shortcut?','Yes, although it took three tries.','Keep a copy of that save this time.'],
 ['a personal homepage','The guestbook on my homepage is working.','Does it still have the dancing star?','Two dancing stars now.','The web was clearly waiting for that.'],
 ['a rainy afternoon','It has been raining since breakfast.','Perfect weather for sorting the disk drawer.','There are labels I cannot read any more.','Mystery disks are half the fun.'],
 ['a film night','Which film are we watching on Friday?','Something short enough to catch the last train.','I will bring the popcorn.','I will check the timetable.'],
 ['a weekend walk','The path by the river is open again.','Shall we try it on Sunday morning?','Yes, if the weather stays clear.','I will bring a camera and a spare battery.'],
 ['the printer','The printer made one page and then gave up.','Is the paper tray actually full?','That would be a very sensible thing to check.','It always helps to start with the easy answer.'],
];
const pad=n=>String(n).padStart(2,'0');
function candidate(service,person,topic,index){
 const sender=handles[person],other=handles[(person+5)%handles.length],subject=topic[0];
 const hour=17+(index%5),minute=(index*7)%56;
 let title=sender+' - Instant Message',lines=topic.slice(1).map((line,i)=>'['+pad(hour)+':'+pad(minute+i)+'] '+(i%2?other:sender)+': '+line);
 if(service.id==='yahoo')title=sender+' -- Instant Message';
 if(service.id==='aim'&&index%3===0)title=sender+' - Direct Instant Message';
 if(service.id==='icq'){
  const uin=70000000+person*17381+index*29,type=index%4;
  title=['Incoming Message [','Incoming URL Message [','Incoming WWPager Message [',sender+' - Message Session'][type]+(type<3?uin+']':'');
  if(type===0)lines=['From: '+sender+' ('+uin+')','Subject: '+subject,'',...lines];
  if(type===1)lines=['From: '+sender+' ('+uin+')','URL: https://retro.example/'+subject.replaceAll(' ','-'),'Description: A page about '+subject+'.','',topic[1]];
  if(type===2)lines=['From: '+sender,'Pager: '+sender+'@pager.example','',topic[1],topic[2]];
 }
 return Object.freeze({id:service.id+'-'+index,service:service.id,title,text:lines.join('\r\n')});
}
// 240 candidates per service (960 total), selected without replacement. The
// generator is data-only and stays constant so saved IDs remain reproducible.
export const SPY_CANDIDATES=Object.freeze(Object.fromEntries(SPY_SERVICES.map(service=>[service.id,Object.freeze(handles.flatMap((_,person)=>topics.map((topic,t)=>candidate(service,person,topic,person*topics.length+t))))])));
const seeded=seed=>()=>{seed=(seed+0x6d2b79f5)>>>0;let n=Math.imul(seed^(seed>>>15),1|seed);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296;};
export function spyCommands(serviceId,enabled){
 const service=SPY_SERVICES.find(s=>s.id===serviceId);
 return service?service.filters.map(filter=>(enabled?'StartSpy ':'StopSpy ')+filter):[];
}
export class SpiesModel{
 constructor(seed=Math.floor(Math.random()*4294967296)){this.reset(seed);}
 reset(seed){
  this.seed=Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff?seed:0;this.services={};
  const random=seeded(this.seed);
  for(const service of SPY_SERVICES){
   let available=[...SPY_CANDIDATES[service.id]];const count=4+Math.floor(random()*5),ids=[];
   for(let i=0;i<count;i++){const chosen=available[Math.floor(random()*available.length)];ids.push(chosen.id);available=available.filter(row=>row.title!==chosen.title);}
   this.services[service.id]={ids,captured:0,cleared:0,selected:null,enabled:false,server:null,generation:null};
  }
 }
 setEnabled(id,enabled,server,generation=0){const state=this.services[id];if(!state)return;state.enabled=enabled===true;state.server=state.enabled?String(server).slice(0,200):null;state.generation=state.enabled?generation:null;}
 connectionChanged(server,generation=0){
  let changed=false;
  for(const state of Object.values(this.services))if(state.enabled&&(state.server!==server||state.generation!==generation)){
   state.enabled=false;state.server=null;state.generation=null;changed=true;
  }
  return changed;
 }
 poll(server,generation=0){
  let changed=this.connectionChanged(server,generation);
  for(const state of Object.values(this.services)){
   if(!state.enabled)continue;
   if(state.captured<state.ids.length){state.captured++;changed=true;}
  }
  return changed;
 }
 stop(){for(const state of Object.values(this.services)){state.enabled=false;state.server=null;state.generation=null;}}
 records(id){const state=this.services[id];return state?state.ids.slice(state.cleared,state.captured).map(key=>SPY_CANDIDATES[id].find(row=>row.id===key)):[];}
 select(id,key){const state=this.services[id];if(state)state.selected=this.records(id).some(row=>row.id===key)?key:null;}
 clear(id){const state=this.services[id];if(state){state.cleared=state.captured;state.selected=null;}}
 export(id){return this.records(id).map(row=>row.title+'\r\n'+row.text).join('\r\n\r\n');}
 snapshot(){return {version:1,seed:this.seed,services:Object.fromEntries(SPY_SERVICES.map(({id})=>{const {captured,cleared,selected,enabled,server,generation}=this.services[id];return [id,{captured,cleared,selected,enabled,server,generation}];}))};}
 restore(saved){
  if(saved?.version!==1||!Number.isInteger(saved.seed)||saved.seed<0||saved.seed>0xffffffff)return;
  this.reset(saved.seed);
  for(const {id}of SPY_SERVICES){
   const input=saved.services?.[id],state=this.services[id];if(!input||typeof input!=='object')continue;
   state.captured=Number.isInteger(input.captured)?Math.max(0,Math.min(state.ids.length,input.captured)):0;
   state.cleared=Number.isInteger(input.cleared)?Math.max(0,Math.min(state.captured,input.cleared)):0;
   state.server=typeof input.server==='string'&&input.server.length<=200?input.server:null;
   state.generation=Number.isSafeInteger(input.generation)&&input.generation>=0?input.generation:null;
   state.enabled=input.enabled===true&&state.server!==null&&state.generation!==null;
   if(!state.enabled){state.server=null;state.generation=null;}this.select(id,input.selected);
  }
 }
}
