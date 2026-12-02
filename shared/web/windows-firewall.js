import {el} from './dom.js';
import {showMessageBox} from './message-box.js';

// Shared Windows firewall presentation. The caller owns the fictional rule.
export function showWindowsFirewall({wm,id,name,icon,onDecision=()=>{}}){
 if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
 let decided=false;
 const choose=allowed=>{decided=true;onDecision(allowed);wm.close(id);};
 const w=wm.open({id,title:'Windows Security Alert',width:434,height:312,
  className:'xp-dialog windows-firewall-alert',processId:false,minimize:false,taskbar:false,centerOnDesktop:true,sound:'warning',
  captionIcon:'/shared/windows-xp/security-shield.svg',onClose:()=>{if(!decided)onDecision(false);}});
 w.content.append(
  el('div',{class:'firewall-banner'},el('img',{src:'/shared/windows-xp/security-shield.svg',alt:'',draggable:false}),
   el('strong',{text:'To help protect your computer, Windows Firewall has blocked\nsome features of this program.'})),
  el('strong',{class:'firewall-question',text:'Do you want to keep blocking this program?'}),
  el('img',{class:'firewall-program-icon',src:icon||'/shared/windows-xp/png/executable-32.png',alt:'',draggable:false}),
  el('dl',{class:'firewall-program'},el('dt',{text:'Name:'}),el('dd',{},el('strong',{text:name})),el('dt',{text:'Publisher:'}),el('dd',{text:'Unknown Publisher'})),
  el('div',{class:'firewall-actions'},...['Keep Blocking','Unblock','Ask Me Later'].map(label=>el('button',{
   class:'xp-button',text:label,onclick:()=>choose(label==='Unblock')}))),
  el('div',{class:'firewall-explanation'},'Windows Firewall has blocked this program from accepting connections from the Internet or a network. If you recognize the program or trust the publisher, you can unblock it. ',
   el('button',{class:'firewall-help',text:'When should I unblock a program?',onclick:()=>showMessageBox(wm,{id:'firewall-help',title:'Windows Firewall',width:350,parent:w.id,kind:'[none]',
    message:'Choose Unblock to allow this simulated server to accept connections from the client. Keep Blocking and Ask Me Later leave it blocked. You can double-click the server again to reopen this alert.'})}))
 );
 w.node.setAttribute('role','alertdialog');w.content.querySelectorAll('.firewall-actions button')[0].focus();return w;
}
