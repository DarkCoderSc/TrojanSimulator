import {el,setHint} from './controls.js';
import {showMessageBox} from '/shared/message-box.js';
import {WebcamStream,webcamErrorMessage} from './webcam-stream.js';

export class ClientWebcam{
 constructor(client){
  this.client=client;this.sequence=0;this.intent=0;this.disposed=false;
  this.capture=new WebcamStream({onState:state=>this.changed(state),onStream:stream=>this.attachStream(stream),onError:error=>this.error(error)});
  this.pagehide=()=>this.stop();window.addEventListener('pagehide',this.pagehide);
 }
 attach(w){
  this.window=w;w.node.classList.add('client-webcam');w.node.dataset.form='Webcam';
  const image=this.client.data.lists['Main.ImageList1'][74];
  this.glyph=el('img',{src:image.url,width:16,height:16,alt:'',draggable:false});
  this.toggleButton=setHint(el('button',{type:'button',class:'retro-button webcam-toggle','aria-label':'enable/disable webcam capture','data-control':'tbtn',onclick:()=>this.toggle()},this.glyph),'enable/disable webcam capture');
  const save=el('input',{type:'checkbox',checked:true,disabled:true});
  const saveLabel=el('label',{class:'webcam-save','data-control':'FlatCheckBox1'},save,el('span',{text:'save captures'}));
  const playback={muted:true,playsInline:true,disablePictureInPicture:true,hidden:true};
  this.backdrop=el('video',{...playback,class:'webcam-backdrop','aria-hidden':'true'});
  this.video=el('video',{...playback,class:'webcam-video','aria-label':'Local webcam preview'});
  const pane=el('div',{class:'webcam-pane','data-control':'Panel2'},this.backdrop,this.video);
  const toolbar=el('div',{class:'webcam-toolbar','data-control':'Panel1'},this.toggleButton,saveLabel);
  this.root=el('div',{class:'webcam-view','data-font':'sans'},toolbar,pane);w.content.replaceChildren(this.root);
  w.onClose=()=>{this.stop();this.root=null;this.video=null;this.backdrop=null;this.toggleButton=null;this.glyph=null;this.window=null;};
  w.sessionRestore=()=>this.changed(this.capture.state);
  this.changed(this.capture.state);return w;
 }
 available(){return !this.disposed&&this.window&&!this.client.wm.stage.inert&&!this.client.wm.stage.closest?.('[inert]');}
 toggle(){
  if(!this.available())return;
  if(this.capture.state!=='idle'){const pending=this.capture.state==='requesting';this.stop();this.client.log(pending?'webcam request cancelled.':'webcam capture disabled.',false);return;}
  if(!this.client.connection){this.client.connect();return;}
  const intent=this.intent,w=this.window;
  if(this.client.plugins?.require('WebcamCapture',()=>{
   // Installation never inherits the activation required for browser media.
   if(intent===this.intent&&this.window===w&&this.available()&&this.capture.state==='idle')this.client.log('Webcam plugin installed. Click Start again to enable webcam capture.',false);
  },{owner:w})===false)return;
  if(this.client.wireCommand('WebcamCapture')===false)return;
  this.client.log('requesting webcam access...',false);void this.capture.start();
 }
 changed(state){
  if(this.toggleButton){
   const pending=state==='requesting',active=state==='active';
   this.glyph.src=this.client.data.lists['Main.ImageList1'][active||pending?75:74].url;
   const label=pending?'cancel webcam request':'enable/disable webcam capture';
   this.toggleButton.setAttribute('aria-label',label);setHint(this.toggleButton,label);
   this.toggleButton.setAttribute('aria-pressed',String(active));this.toggleButton.setAttribute('aria-busy',String(pending));
   this.video.hidden=!active;
   this.backdrop.hidden=!active||!this.backdrop.srcObject;
  }
  if(state==='active')this.client.log('webcam capture enabled.',false);
 }
 attachStream(stream){
  if(stream&&this.client.plugins?.canRun('WebcamCapture')===false){this.stop();return;}
  const {video,backdrop}=this;if(!video)return;
  for(const layer of [video,backdrop]){
   layer.pause();layer.srcObject=stream;
   if(!stream)layer.hidden=true;
  }
  if(!stream)return;
  // Both layers present the same granted stream. The decoration is optional.
  Promise.resolve(backdrop.play()).catch(()=>{
   if(backdrop.srcObject===stream){backdrop.srcObject=null;backdrop.hidden=true;}
  });
  Promise.resolve(video.play()).catch(error=>{
   if(this.capture.stream!==stream||this.video!==video)return;
   this.stop();this.error(error);
  });
 }
 error(error){
  if(!this.available())return;
  const message=webcamErrorMessage(error);this.client.log(message,false);
  showMessageBox(this.client.wm,{id:'client-webcam-message-'+ ++this.sequence,title:'webcam',message,kind:'error',icon:this.client.data.icons['16']});
 }
 stop(){this.intent++;this.capture.stop();}
 suspend(){this.stop();}
 dispose(){if(this.disposed)return;this.disposed=true;this.capture.dispose();window.removeEventListener('pagehide',this.pagehide);}
}
