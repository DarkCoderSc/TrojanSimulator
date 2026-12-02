// Local to one explorer window; never changes browser history or storage.
export class FolderHistory{
 constructor(initial){this.reset(initial);}
 reset(folder){this.visits=[folder];this.index=0;}
 get current(){return this.visits[this.index];}
 get canBack(){return this.index>0;}
 get canForward(){return this.index<this.visits.length-1;}
 visit(folder){
  if(folder===this.current)return false;
  this.visits.splice(this.index+1);this.visits.push(folder);this.index++;return true;
 }
 go(index){
  if(!Number.isInteger(index)||index<0||index>=this.visits.length||index===this.index)return false;
  this.index=index;return true;
 }
 entries(direction){
  const entries=this.visits.map((folder,index)=>({folder,index}));
  return direction<0?entries.slice(0,this.index).reverse():entries.slice(this.index+1);
 }
}
