export const DESKTOP_THEME_OPTIONS=[
 ['luna','Windows XP'],['classic','Windows Classic'],['silver','XP Silver'],
 ['olive','XP Olive Green'],['royale','Royale Blue'],['royal-black','Royal Black'],
 ['trojansim','TrojanSim'],['crystal-clear','Crystal Clear']
];
export const DESKTOP_THEMES=DESKTOP_THEME_OPTIONS.map(([value])=>value);
export const validColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
export function colorSettings(value){return value&&['menu','face','window'].every(key=>validColor(value[key]))?{menu:value.menu,face:value.face,window:value.window}:null;}
export function colorInk(color){const rgb=color.slice(1).match(/../g).map(hex=>parseInt(hex,16));return rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>145?'#000000':'#ffffff';}
export const trailLength=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(10,Math.round(Number(value)))):0;
export const reverseButton=button=>button===0?2:button===2?0:button;
export const reverseButtons=buttons=>(buttons&~3)|((buttons&1)<<1)|((buttons&2)>>1);

export class SystemColors{
 constructor({getTheme,setTheme,paint}){Object.assign(this,{getTheme,setTheme,paint});this.colors=null;this.previous=null;}
 apply(value){const colors=colorSettings(value);if(!colors)return false;
  if(!this.colors)this.previous=this.getTheme();this.colors=colors;this.setTheme('classic');this.paint(colors);return true;
 }
 clear(restoreTheme=true){const previous=this.previous;this.colors=null;this.previous=null;this.paint(null);if(restoreTheme&&DESKTOP_THEMES.includes(previous))this.setTheme(previous);}
 snapshot(){return this.colors?{colors:this.colors,previous:this.previous}:null;}
 restore(value){const colors=colorSettings(value?.colors);if(!colors)return;
  this.previous=DESKTOP_THEMES.includes(value.previous)?value.previous:'classic';this.colors=colors;this.setTheme('classic');this.paint(colors);
 }
}
