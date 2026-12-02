// Original XP samples, bundled locally. Restoring saved windows stays silent.
import {createSystemSound} from './system-sound.js';
const samples={error:'critical-stop',warning:'exclamation',info:'ding',question:'default','[none]':'default'};
const players=new Map();
export function playDialogSound(wm,kind='info'){
 if(wm.stage.inert||!Object.hasOwn(samples,kind))return;
 let player=players.get(kind);
 if(!player){player=createSystemSound('/shared/assets/external/windows-xp/dialogs/'+samples[kind]+'.mp3',{resumable:true});players.set(kind,player);}
 for(const sound of players.values())sound.stop();
 player.prepare();void player.play();
}
