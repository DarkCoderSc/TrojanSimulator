import {el} from '/shared/dom.js';
import {creditsFrame,creditParts,CORRECTED,STORY} from './credits-sequence.js';
import {createAboutMusic} from './music.js';
import {createCometScene,COMET_END} from './comet.js';

const id='shared-about',icon='/shared/assets/trojan-simulator/trojan-horse.png';
const profiles=new Map([['DarkCoderSc','https://x.com/darkcodersc'],['@Dimillian','https://x.com/dimillian']]);
const linkedText=text=>text.split(/(DarkCoderSc|@Dimillian)/g).map(part=>profiles.has(part)?el('a',{class:'about-profile',text:part,href:profiles.get(part),target:'_blank',rel:'noopener noreferrer'}):part);

// Shared desktop application. It has no dependencies on an emulated project.
export function createAbout({wm}){
 let activeMusic=null;
 const entry={id,name:'About',file:'About.exe',icon,desktopPosition:'watermark',desktopSlot:1,desktopLocked:true};
 const launch=()=>{
  if(wm.windows.has(id)){wm.restore(id);return;}
  const w=wm.open({id,title:'About Trojan Simulator',width:Math.min(520,wm.stage.clientWidth-20),height:Math.min(545,wm.stage.clientHeight-20),
   className:'xp-dialog simulator-about',processName:'about.exe',icon,minimize:false,centerOnDesktop:true});
  const credit=el('p',{class:'about-credit','aria-hidden':'true'});
  const story=el('p',{class:'about-story','aria-hidden':'true'});
  const accessible=el('p',{class:'about-accessible',text:CORRECTED.replace('<3','love')+' '+STORY});
  const ok=el('button',{class:'xp-button',text:'OK',onclick:()=>wm.close(id)});
  const musicLabel=el('span',{text:'Play music'});
  const mutedBadge=el('img',{class:'about-mute-badge',src:'/shared/windows-xp/png/volume-muted-overlay.png',alt:''});
  const musicButton=el('button',{class:'about-music',type:'button'},
   el('span',{class:'about-speaker','aria-hidden':'true'},
    el('img',{src:'/shared/windows-xp/png/volume-speaker.png',alt:'',width:16,height:16}),mutedBadge),musicLabel);
  const music=createAboutMusic({onState:state=>{
   const playing=state==='playing';
   musicLabel.textContent=playing?'Pause music':'Play music';
   mutedBadge.hidden=playing;
  }});
  activeMusic=music;
  musicButton.onclick=()=>music.toggle();music.audio.className='about-audio';music.audio.hidden=true;
  const comet=el('canvas',{class:'about-comet','aria-hidden':'true',hidden:true});
  const scene=createCometScene(comet);
  w.content.append(
   el('div',{class:'about-banner'},el('div',{class:'about-sky','aria-hidden':'true'},comet),el('img',{src:icon,alt:'',draggable:false}),
    el('div',{},el('strong',{text:'Trojan Simulator'}),el('span',{text:'The nostalgia edition'}))),
   el('div',{class:'about-body'},el('p',{class:'about-intro',text:'A small trip back to the Trojan Scene.'}),
    credit,story,accessible,
    el('div',{class:'about-footer'},musicButton,ok)),music.audio
  );
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let frame,last,lastCredit,lastStory,elapsed=0;
  w.sessionCapture=()=>({elapsed,musicTime:music.audio.currentTime,paused:music.audio.paused});
  w.sessionRestore=s=>{elapsed=typeof s.elapsed==='number'&&Number.isFinite(s.elapsed)?Math.max(0,Math.min(3600000,s.elapsed)):0;if(typeof s.musicTime==='number'&&Number.isFinite(s.musicTime))music.audio.currentTime=Math.max(0,Math.min(3600,s.musicTime));if(s.paused===true)music.pause();};
  const animate=now=>{
   if(!wm.windows.has(id))return;
   if(last!==undefined&&!document.hidden&&!w.minimized&&!w.rolledUp)elapsed+=Math.min(now-last,100);
   last=now;
   scene.render(elapsed,motion.matches);
   const state=creditsFrame(elapsed,motion.matches);
   if(lastCredit!==state.credit){
    const parts=creditParts(state.credit);
    const complete=state.credit===CORRECTED;
    credit.replaceChildren(parts[0],...(parts.length===2?[el('span',{class:'about-heart',role:'img','aria-label':'love'}),parts[1]]:[]));
    credit.setAttribute('aria-hidden',String(!complete));
    if(complete)accessible.textContent=STORY;
    lastCredit=state.credit;
   }
   if(lastStory!==state.story){
    // Link only completed text, so typing never recreates a focused anchor.
    if(state.done){story.replaceChildren(...linkedText(state.story));story.removeAttribute('aria-hidden');accessible.hidden=true;}
    else story.textContent=state.story;
    lastStory=state.story;
   }
   credit.classList.toggle('typing',state.cursor==='credit');story.classList.toggle('typing',state.cursor==='story');
   w.node.dataset.creditsState=state.done?'complete':'typing';
   if(!state.done||(!motion.matches&&elapsed<COMET_END))frame=requestAnimationFrame(animate);
  };
  w.disposers=[()=>cancelAnimationFrame(frame),()=>scene.dispose(),()=>{music.dispose();if(activeMusic===music)activeMusic=null;}];
  music.play();
  frame=requestAnimationFrame(animate);
  w.node.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();wm.close(id);}});
  ok.focus();
 };
 return {entry,launch,recoverAudio:()=>activeMusic?.recover(),pauseMusic:()=>{if(activeMusic){activeMusic.pause();wm.changed();}},reset:()=>wm.close(id)};
}
