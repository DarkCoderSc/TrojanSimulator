import {el} from '/shared/dom.js';

const assets='/projects/subseven/2.2/assets/';

// A local skin reconstructed from the supplied ICQ screenshot. The fields are
// fixed demonstration values, and signing in only calls the simulator callback.
export function openICQSignIn(wm,{id,account,password,onSignIn}){
 const w=wm.open({id,title:'ICQ',width:195,height:515,minimize:true,
  className:'xp-dialog icq-signin',processId:'subseven-client',
  icon:assets+'icq-flower.svg',captionIcon:assets+'icq-flower.svg'});
 w.chrome.querySelector('.window-title').textContent='icq.';
 let submitted=false;
 const submit=event=>{
  event?.preventDefault();
  if(submitted)return;
  submitted=true;onSignIn();
 };
 const enter=event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();submit();}};
 const accountInput=el('input',{class:'icq-account-input',type:'text',value:account,readOnly:true,
  'aria-label':'Account',onkeydown:enter});
 const passwordInput=el('input',{class:'icq-password-input',type:'password',value:password,readOnly:true,
  'aria-label':'Password',onkeydown:enter});
 const checkbox=(text,checked,disabled=false)=>el('label',{class:'icq-option'+(disabled?' icq-option-disabled':'')},
  el('input',{type:'checkbox',checked,disabled}),el('span',{text}));
 const form=el('div',{class:'icq-signin-form',role:'group','aria-label':'ICQ sign in'},
  el('label',{class:'icq-account-label',text:'Account:'},
   el('span',{class:'icq-account-field'},accountInput,el('span',{class:'icq-account-arrow','aria-hidden':'true'}))),
  el('button',{type:'button',class:'icq-unavailable icq-new-account',disabled:true,text:'Get a new account'}),
  el('label',{class:'icq-password-label',text:'Password:'},passwordInput),
  el('button',{type:'button',class:'icq-unavailable icq-forgot-password',disabled:true,text:'Forgot my password'}),
  el('div',{class:'icq-options'},checkbox('Save my password',true),checkbox('Auto Sign-In',false),
   checkbox("Don't remember me",false,true),checkbox('Open on startup',true)),
  el('div',{class:'icq-signin-rule','aria-hidden':'true'}),
  el('button',{type:'button',class:'icq-signin-button',onclick:submit},
   el('span',{class:'icq-status-badge','aria-hidden':'true'},el('img',{src:assets+'icq-flower.svg',alt:'',draggable:false}),el('span',{class:'icq-status-arrow'})),
   el('span',{class:'icq-signin-label',text:'Sign in'})));
 w.content.append(
  el('div',{class:'icq-tabs','aria-hidden':'true'},el('span',{class:'icq-tab-main',text:'Main'}),el('span',{class:'icq-tab-contacts',text:'Contacts'})),
  el('div',{class:'icq-avatar-frame'},el('img',{src:assets+'icq-demo-avatar.png',alt:'DarkCoderSc avatar',draggable:false})),form);
 return w;
}
