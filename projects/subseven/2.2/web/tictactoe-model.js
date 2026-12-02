export const WIN_LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export class TicTacToeModel{
 constructor(){this.running=false;this.server=null;this.moves=[];}
 get board(){const board=Array(9).fill('');this.moves.forEach((square,i)=>{board[square]=i%2?'O':'X';});return board;}
 get line(){const b=this.board;return WIN_LINES.find(line=>b[line[0]]&&line.every(i=>b[i]===b[line[0]]))||null;}
 get winner(){return this.line?this.board[this.line[0]]:null;}
 get draw(){return !this.winner&&this.moves.length===9;}
 get turn(){return this.moves.length%2?'O':'X';}
 start(server){this.server=server;this.moves=[];this.running=true;}
 move(side,square){
  if(!this.running||this.winner||this.draw||side!==this.turn||!Number.isInteger(square)||square<0||square>8||this.board[square])return false;
  this.moves.push(square);return true;
 }
 snapshot(){return {running:this.running,server:this.server,moves:[...this.moves]};}
 restore(value){
  this.running=false;this.moves=[];this.server=null;
  if(!value||typeof value.server!=='string'||value.server.length>100)return;
  this.start(value.server);
  for(const square of (Array.isArray(value.moves)?value.moves:[]).slice(0,9))if(!this.move(this.turn,square))break;
  this.running=value.running===true;
 }
}
