// Original XP samples, bundled locally. Restoring saved windows stays silent.
import {createSystemSound} from './system-sound.js';
const samples={error:'critical-stop.mp3',warning:'exclamation.mp3',info:'ding.mp3',question:'default.mp3','[none]':'default.mp3',attention:'modal-attention.wav'};
const players=new Map();
export function prepareDialogSound(wm,kind){
 if(wm.stage.inert||!Object.hasOwn(samples,kind))return;
 const sample=samples[kind];
 let player=players.get(sample);
 if(!player){player=createSystemSound('/shared/assets/external/windows-xp/dialogs/'+sample);players.set(sample,player);}
 player.prepare();
 return player;
}
export function playDialogSound(wm,kind='info'){
 const player=prepareDialogSound(wm,kind);
 if(!player)return;
 for(const sound of players.values())sound.stop();
 void player.play();
}
