import {el,button,place} from './controls.js';
import {TicTacToeModel} from './tictactoe-model.js';

export class ClientTicTacToe{
 constructor(client){
  this.client=client;this.model=new TicTacToeModel();this.intent=0;
  this.unsubscribe=client.servers.subscribe(()=>{if(this.model.running&&!client.servers.model.records.get(this.model.server)?.running)this.stop();});
 }
 attach(w){
  w.node.classList.add('client-tictactoe');
  for(let i=0;i<9;i++){w.get('Shape'+(i+1)).hidden=true;w.get('Label'+(i+2)).hidden=true;}
  const board=place(el('div',{class:'ttt-client-board','aria-label':'Client tic-tac-toe board'}),8,8,145,145);
  w.tttCells=Array.from({length:9},(_,i)=>button('',()=>this.move('X',i),{'aria-label':'Client square '+(i+1),class:'ttt-cell'}));
  board.append(...w.tttCells);w.get('Panel1').append(board);
  w.onClose=()=>{if(!this.stopping)this.stop();};this.refresh();
 }
 start(){
  if(!this.client.connection)return this.client.connect();
  const intent=this.intent;
  if(this.client.plugins?.require('TTTInitiate 1 TIC-TAC-TOE',()=>{if(intent===this.intent)this.start();})===false)return;
  if(this.client.wireCommand('TTTInitiate 1 TIC-TAC-TOE')===false)return;
  this.intent++;this.model.start(this.client.connection.id);this.openTerminal();this.refresh();
  this.client.wireReply('tic-tac-toe started');
 }
 move(side,square){
  if(side==='X'&&(!this.client.connection||this.client.connection.id!==this.model.server))return this.client.connect();
  const model=this.model;
  if(!model.running||model.winner||model.draw||side!==model.turn||!Number.isInteger(square)||square<0||square>8||model.board[square])return;
  const request='TTTDoClick '+(square%3)+' '+Math.floor(square/3)+' '+side,intent=this.intent,moves=model.moves.join(',');
  if(side==='X'){
   if(this.client.plugins?.require(request,()=>{if(intent===this.intent&&model.moves.join(',')===moves)this.move(side,square);})===false)return;
  }else if(this.client.plugins?.canRun('TTTDoClick',this.client.servers.model.records.get(model.server))===false)return;
  if(side==='X'&&this.client.wireCommand(request)===false)return;
  if(this.model.move(side,square)){
   const m=this.model,position=(square%3)+' '+Math.floor(square/3);
   if(side==='O')this.client.wireReply('TTT click '+position+' O');
   if(m.line){const [a,,b]=m.line;if(this.client.wireCommand('TTTDrawLine '+m.winner+' '+a%3+' '+Math.floor(a/3)+' '+b%3+' '+Math.floor(b/3))===false)return;}
   this.client.wireReply('tic-tac-toe board: '+m.board.map(cell=>cell||'.').join('')+'; '+(m.winner?'winner: '+m.winner:m.draw?'draw':'turn: '+m.turn));
   if(m.turn==='O'&&!m.winner&&!m.draw)if(this.client.wireCommand('TTTWaitForClick')===false)return;
   this.refresh();
  }
 }
 refresh(){
  const m=this.model,board=m.board,line=m.line,client=this.client.wm.windows.get('client-window-TTT');
  if(client?.tttCells){
   client.tttCells.forEach((cell,i)=>{cell.textContent=board[i];cell.dataset.mark=board[i];cell.classList.toggle('winner',!!line?.includes(i));cell.setAttribute('aria-disabled',String(!m.running||m.turn!=='X'||!!m.winner||m.draw||!!board[i]));});
   client.get('Label1').textContent=!m.running?"hit 'start game' to start the game":m.winner==='X'?'YOU WON!':m.winner==='O'?'YOU LOST! HAHAHAHAHA':m.draw?'DRAW!':m.turn==='X'?"it's YOUR turn!":'waiting for server...';
  }
  const remote=this.client.wm.windows.get('client-tictactoe-terminal');if(!remote)return;
  remote.tttCells.forEach((cell,i)=>{cell.dataset.mark=board[i];cell.setAttribute('aria-label','Server square '+(i+1)+(board[i]?' — '+board[i]:''));cell.setAttribute('aria-disabled',String(!m.running||m.turn!=='O'||!!m.winner||m.draw||!!board[i]));});
  remote.tttStatus.textContent=m.winner==='X'?'You lost! HAHAHAHAHA':m.winner==='O'?'You won!':m.draw?'Draw!':m.turn==='O'?'Your turn. Click on the desired square.':'wait...';
  remote.tttLine.replaceChildren();
  if(line){const a=line[0],b=line[2],stroke=document.createElementNS('http://www.w3.org/2000/svg','line');
   for(const [key,value]of Object.entries({x1:(a%3+.5)*100,y1:(Math.floor(a/3)+.5)*100,x2:(b%3+.5)*100,y2:(Math.floor(b/3)+.5)*100,stroke:m.winner==='X'?'#ffff00':'#ff0000','stroke-width':12,'stroke-linecap':'round'}))stroke.setAttribute(key,String(value));
   remote.tttLine.append(stroke);
  }
 }
 openTerminal(){
  if(!this.model.running)return;
  const {wm}=this.client,id='client-tictactoe-terminal';if(wm.windows.has(id)){wm.restore(id);return wm.windows.get(id);}
  const width=Math.max(260,Math.round(wm.stage.clientWidth*.36)),height=Math.max(260,Math.round(wm.stage.clientHeight*.42));
  const w=wm.open({id,title:'TIC-TAC-TOE',width,height,x:Math.max(0,wm.stage.clientWidth-width-16),y:16,className:'ttt-terminal',maximize:true,minimize:false,resizable:true,minWidth:230,minHeight:250,icon:this.client.data.icons['16'],onClose:()=>{this.expanded(false);if(!this.stopping)this.stop();}});
  const board=el('div',{class:'ttt-server-board','aria-label':'Server tic-tac-toe board'});
  w.tttCells=Array.from({length:9},(_,i)=>button('',()=>this.move('O',i),{class:'ttt-cell','aria-label':'Server square '+(i+1)}));board.append(...w.tttCells);
  w.tttLine=document.createElementNS('http://www.w3.org/2000/svg','svg');w.tttLine.setAttribute('viewBox','0 0 300 300');w.tttLine.setAttribute('aria-hidden','true');board.append(w.tttLine);
  w.tttStatus=el('div',{class:'ttt-server-status',role:'status'});
  const screen=el('div',{class:'ttt-screen'},el('h2',{text:'TIC-TAC-TOE'}),board,w.tttStatus);
  const toggle=button('Full screen',()=>wm.toggleMaximize(id),{class:'ttt-size-toggle'});w.content.append(screen,toggle);
  w.onResize=()=>{const full=!!w.maximized;w.node.classList.toggle('ttt-expanded',full);this.expanded(full);toggle.textContent=full?'Reduce Tic-Tac-Toe':'Full screen';};
  w.node.addEventListener('keydown',event=>{if(event.key==='Escape'&&w.maximized){event.preventDefault();wm.toggleMaximize(id);}});
  this.refresh();return w;
 }
 expanded(full){
  const shell=this.client.wm.stage.closest('.desktop-shell');if(shell.classList.contains('ttt-fullscreen')===full)return;
  shell.classList.toggle('ttt-fullscreen',full);queueMicrotask(()=>window.dispatchEvent(new Event('resize')));
 }
 stop(){
  if(this.stopping)return;this.intent++;this.stopping=true;const running=this.model.running;this.model.running=false;
  this.client.wm.close('client-tictactoe-terminal');this.expanded(false);this.stopping=false;this.refresh();if(running){if(this.client.wireCommand('TTTClose',{silent:true})===false)return;this.client.log('tic-tac-toe closed');}
 }
 dispose(){this.stop();this.unsubscribe();}
}
