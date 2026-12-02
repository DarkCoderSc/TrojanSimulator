// The typewriter keeps the common opening when it rewrites the credit.
export const PREFIX='Coded with ';
export const ORIGINAL=PREFIX+'<3 by DarkCoderSc with the help of Codex.';
export const CORRECTED=PREFIX+'Codex, driven by DarkCoderSc. <3';
const paragraphs=[
 'Jokes aside, AI writes the code, but a human sets the course. The imagination, the research, the design decisions, the way every interaction should feel: that is where my work lives. Every detail has to earn its place. AI turns that vision into working code; I shape it, challenge it, and decide when it feels right. Bringing a lost world back to life takes both.',
 'This started as something just for me. I wanted to feel a little of what I felt as a teenager in the 2000s, spending nights testing these programs and finding my way into the Trojan Scene. The odd interfaces, the curiosity, the feeling that there was always one more thing to discover.',
 'It means a lot to me. It is one part of a much bigger private project about that time, and I decided to share this corner of it. For people who grew up with these programs, and for those who never got to see them back then. A small time machine, built from memory, obsession, and a refusal to let that feeling disappear.'
];
export const STORY=[...paragraphs,'For those who were there. And those who are curious.\n— DarkCoderSc','Special thanks to @Dimillian — you know why, bro.'].join('\n\n');
export const creditParts=text=>{const index=text.indexOf('<3');return index<0?[text]:[text.slice(0,index),text.slice(index+2)];};
const TYPE=48,ERASE=26,PARAGRAPH=18;
export const FIRST_DONE=400+ORIGINAL.length*TYPE;
export const ERASE_START=FIRST_DONE+1500;
export const ERASE_DONE=ERASE_START+(ORIGINAL.length-PREFIX.length)*ERASE;
export const REWRITE_START=ERASE_DONE+350;
export const REWRITE_DONE=REWRITE_START+(CORRECTED.length-PREFIX.length)*TYPE;
export const STORY_START=REWRITE_DONE+850;
export const COMPLETE_AT=STORY_START+STORY.length*PARAGRAPH;
export const LAST_PARAGRAPH_AT=STORY_START+(STORY.indexOf(paragraphs[2])+1)*PARAGRAPH;

export function creditsFrame(elapsed,reducedMotion=false){
 const t=Math.max(0,elapsed);
 if(reducedMotion||t>=COMPLETE_AT)return {credit:CORRECTED,story:STORY,cursor:null,done:true};
 if(t>=STORY_START)return {credit:CORRECTED,story:STORY.slice(0,Math.floor((t-STORY_START)/PARAGRAPH)),cursor:'story',done:false};
 const frame={credit:CORRECTED,story:'',cursor:'credit',done:false};
 if(t<FIRST_DONE)frame.credit=ORIGINAL.slice(0,Math.max(0,Math.floor((t-400)/TYPE)));
 else if(t<ERASE_START)frame.credit=ORIGINAL;
 else if(t<ERASE_DONE)frame.credit=ORIGINAL.slice(0,ORIGINAL.length-Math.floor((t-ERASE_START)/ERASE));
 else if(t<REWRITE_START)frame.credit=PREFIX;
 else if(t<REWRITE_DONE)frame.credit=CORRECTED.slice(0,PREFIX.length+Math.floor((t-REWRITE_START)/TYPE));
 else frame.cursor=null;
 return frame;
}
