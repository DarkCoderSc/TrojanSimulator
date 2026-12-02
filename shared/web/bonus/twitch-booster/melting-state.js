export const MELT_FRAME_MS=60;

// A tiny replay recipe, never a persisted screenshot or executable state.
export function meltingSequence(saved={}){
 const seed=Number.isInteger(saved.seed)&&saved.seed>=1&&saved.seed<=0xffffffff?saved.seed:Math.floor(Math.random()*0xfffffffe)+1;
 const replay=Number.isInteger(saved.steps)?Math.max(0,Math.min(5000,saved.steps)):0;
 let state=seed,steps=0;
 const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
 return {replay,next(){steps++;return [random(),random(),random()];},snapshot:()=>({seed,steps:Math.max(replay,steps)})};
}
