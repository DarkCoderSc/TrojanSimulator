const bounded=(value,max,fallback='')=>typeof value==='string'?value.slice(0,max):fallback;
export function freshState(){return {hosts:[],host:'localhost',port:'12345',interval:false,seconds:'60',delay:'0',mouseX:'0',mouseY:'0',memo:''};}
export function restoreState(value){
 const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{},state=freshState();
 for(const key of ['host','port','seconds','delay','mouseX','mouseY','memo'])state[key]=bounded(input[key],key==='memo'?16000:key==='host'?255:8,state[key]);
 state.interval=input.interval===true;
 state.hosts=[...new Set((Array.isArray(input.hosts)?input.hosts:[]).slice(0,64).filter(host=>typeof host==='string'&&host.length>0&&host.length<=255&&!/[\x00-\x20\x7f]/.test(host)))].sort();
 return state;
}
export function addHost(state,value){
 const host=String(value).trim();
 if(!host||host.length>255||/[\x00-\x20\x7f]/.test(host))return false;
 if(!state.hosts.includes(host)){if(state.hosts.length>=64)return false;state.hosts.push(host);state.hosts.sort();}
 return true;
}
