// The original client owns these preferences; closing its main window does
// not stop the virtual proxy. Resetting the desktop restores the defaults.
export class ClientProxy {
 constructor(client){this.client=client;}
 attach(w){
  w.node.classList.add('client-proxies');
  const config=this.client.desktopServices.socks.snapshot();
  const input=name=>w.get(name).input||w.get(name).querySelector('input');
  input('FlatCheckBox1').checked=config.enabled;
  input('FlatCheckBox2').checked=config.authentication;
  setSimulatedPassword(w.get('FlatEdit4'));w.get('FlatEdit4').dataset.sessionExclude='true';
  for(const [name,key] of [['FlatEdit1','host'],['FlatEdit2','port'],['FlatEdit3','username'],['FlatEdit4','password']]){const field=w.get(name);field.value=String(config[key]);field.maxLength=key==='port'?5:255;field.setAttribute('aria-label','SOCKS '+key);}
  w.get('FlatComboBox1').value='socks '+config.version;w.get('FlatComboBox1').setAttribute('aria-label','SOCKS version');
  // Only OK commits changes. Restored generic fields retain an unfinished draft.
  w.proxyApply=()=>{
   try{
    this.client.desktopServices.socks.configure({enabled:input('FlatCheckBox1').checked,host:w.get('FlatEdit1').value,port:w.get('FlatEdit2').value,username:w.get('FlatEdit3').value,password:w.get('FlatEdit4').value,version:w.get('FlatComboBox1').selectedIndex===1?5:4,authentication:input('FlatCheckBox2').checked});
    this.client.log('SOCKS support '+(input('FlatCheckBox1').checked?'enabled.':'disabled.'),false);this.client.wm.close(w.id);
   }catch(error){if(error.code==='PORT_IN_USE')showMessageBox(this.client.wm,{id:'client-port-error',title:'Windows',message:error.message,kind:'error',parent:w.id});else this.client.help('proxies',error.message,undefined,undefined,undefined,undefined,w.id);}
  };
 }
 action(name,w){if(name==='OutlookBtn1')w.proxyApply();}
}
import {showMessageBox} from '/shared/message-box.js';
import {setSimulatedPassword} from '/shared/dom.js';

