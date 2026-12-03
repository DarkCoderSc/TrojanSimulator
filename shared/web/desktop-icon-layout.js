const cellKey=(column,row)=>column+':'+row;
const intersects=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
const validCell=cell=>Number.isInteger(cell?.column)&&Number.isInteger(cell?.row)&&cell.column>=0&&cell.row>=0&&cell.column<=16384&&cell.row<=16384;
const locked=item=>item.locked===true||item.position==='watermark';
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
export const DESKTOP_ICON_LAYOUT_VERSION=5;

// Update only the old automatic arrangement. Files and unrelated saved icon
// positions are retained; fixed/default cells must be available on migration.
export function migrateDesktopIconPositions(saved,programs,version){
 if(!Array.isArray(saved))return [];
 if(version===DESKTOP_ICON_LAYOUT_VERSION)return saved;
 // Only apply a default-cell change once, at its declared layout revision.
 const previous=new Map(programs.filter(program=>(version??0)<(program.desktopCellVersion??4)&&validCell(program.desktopPreviousCell)&&validCell(program.desktopCell)&&
  cellKey(program.desktopPreviousCell.column,program.desktopPreviousCell.row)!==cellKey(program.desktopCell.column,program.desktopCell.row))
  .map(program=>[program.id,program.desktopPreviousCell]));
 const migratePrevious=items=>items.filter(item=>{
  const old=previous.get(item?.id);return !old||old.column!==item.column||old.row!==item.row;
 });
 if(version===3||version===4)return migratePrevious(saved);
 if(version===2){
  // v2 recorded every automatic cell as a saved position. Upgrade only those
  // exact old defaults; an icon moved elsewhere remains the user's choice.
  const previousRows=new Map([
   ['shared-documents',0],['modplug-player',1],['shared-task-manager',2],
   ['shared-bonus',3],['shared-about',4],['shared-my-computer',5]
  ]);
  const fixed=new Set(programs.filter(program=>program.desktopLocked).map(program=>program.id));
  return migratePrevious(saved.filter(item=>!fixed.has(item?.id)&&!(previousRows.has(item?.id)&&item.column===0&&item.row===previousRows.get(item.id))));
 }
 const defaults=programs.filter(program=>program.desktopLocked||validCell(program.desktopCell));
 const ids=new Set(defaults.map(program=>program.id));
 const cells=new Set(defaults.filter(program=>validCell(program.desktopCell)).map(program=>cellKey(program.desktopCell.column,program.desktopCell.row)));
 return saved.filter(item=>!ids.has(item?.id)&&!cells.has(cellKey(item?.column,item?.row)));
}

export function desktopGrid(width,height,{iconWidth=86,iconHeight=74,gapX=20,gapY=20}={}){
 width=Math.max(iconWidth,Number(width)||iconWidth);height=Math.max(iconHeight,Number(height)||iconHeight);
 const stepX=iconWidth+gapX,stepY=iconHeight+gapY;
 return {width,height,iconWidth,iconHeight,stepX,stepY,columns:Math.max(1,Math.floor((width+gapX)/stepX)),rows:Math.max(1,Math.floor((height+gapY)/stepY))};
}

function cells(grid,x,y){
 const result=[];
 for(let column=0;column<grid.columns;column++)for(let row=0;row<grid.rows;row++)result.push({column,row,distance:(column*grid.stepX-x)**2+(row*grid.stepY-y)**2});
 return result.sort((a,b)=>a.distance-b.distance||a.column-b.column||a.row-b.row);
}
function reserve(occupied,grid,position){
 const rectangle={...position,width:grid.iconWidth,height:grid.iconHeight};
 for(const cell of cells(grid,position.x,position.y))if(intersects(rectangle,{x:cell.column*grid.stepX,y:cell.row*grid.stepY,width:grid.iconWidth,height:grid.iconHeight}))occupied.add(cellKey(cell.column,cell.row));
}

// Layout identities are icon IDs, never paths or drop targets. Moving an icon
// only changes its preferred grid cell; a folder is just another occupied cell.
export class DesktopIconLayout{
 constructor(){this.entries=new Map();this.fixedCells=new Map();this.items=[];}
 sync(items){
  this.items=items.filter(item=>typeof item.id==='string'&&item.id.length<=4096);
  const live=new Set(this.items.filter(item=>!locked(item)).map(item=>item.id));
  for(const id of this.entries.keys())if(!live.has(id))this.entries.delete(id);
  const fixed=new Set(this.items.filter(locked).map(item=>item.id));
  for(const id of this.fixedCells.keys())if(!fixed.has(id))this.fixedCells.delete(id);
 }
 positions(grid){
  const result=new Map(),occupied=new Set();
  const documents=this.items.filter(item=>item.position==='watermark').sort((a,b)=>(Number(a.slot)||0)-(Number(b.slot)||0));
  if(documents.length){
   const columns=Math.min(documents.length,grid.columns),rows=Math.ceil(documents.length/columns);
   const width=(columns-1)*grid.stepX+grid.iconWidth,height=(rows-1)*grid.stepY+grid.iconHeight;
   const mark=grid.watermark||{x:0,y:0,width:grid.width,height:0};
   const x=clamp(mark.x+mark.width-width,0,Math.max(0,grid.width-width)),y=clamp(mark.y+mark.height+14,0,Math.max(0,grid.height-height));
   for(const [index,item]of documents.entries()){
    const position={x:x+(index%columns)*grid.stepX,y:y+Math.floor(index/columns)*grid.stepY,anchored:true};
    result.set(item.id,position);reserve(occupied,grid,position);
   }
  }
  for(const item of this.items){
   if(!result.has(item.id)&&item.pinned&&!this.entries.has(item.id)){
    const position={x:Math.max(0,grid.width-grid.iconWidth-(Number(item.slot)||0)*grid.stepX),y:Math.max(0,grid.height-grid.iconHeight),anchored:true};
    result.set(item.id,position);reserve(occupied,grid,position);
   }
  }
  // Preserve every existing cell before choosing positions for new files.
  const priority=item=>locked(item)?3:this.entries.has(item.id)?2:validCell(item.defaultCell)?1:0;
  const regular=this.items.filter(item=>!result.has(item.id)).sort((a,b)=>priority(b)-priority(a));
  const preferred=item=>this.entries.get(item.id)||(validCell(item.defaultCell)?item.defaultCell:this.fixedCells.get(item.id));
  const place=(item,cell)=>{
   occupied.add(cellKey(cell.column,cell.row));
   result.set(item.id,{...cell,x:cell.column*grid.stepX,y:cell.row*grid.stepY,anchored:false});
   if(!locked(item)&&!this.entries.has(item.id)){
    const saved=preferred(item)||cell;this.entries.set(item.id,{column:saved.column,row:saved.row});
   }
   if(locked(item)&&!validCell(item.defaultCell)&&!this.fixedCells.has(item.id))this.fixedCells.set(item.id,{column:cell.column,row:cell.row});
  };
  // Reserve exact cells before reflowing out-of-bounds icons. This keeps a short
  // viewport from displacing every valid default below an overflowed icon.
  for(const item of regular){
   const cell=preferred(item);
   if(cell&&cell.column<grid.columns&&cell.row<grid.rows&&!occupied.has(cellKey(cell.column,cell.row)))place(item,{...cell,distance:0});
  }
  let overflow=0;
  for(const item of regular){
   if(result.has(item.id))continue;
   const target=preferred(item);
   const candidates=target?cells(grid,target.column*grid.stepX,target.row*grid.stepY):
    Array.from({length:grid.columns*grid.rows},(_,index)=>({column:Math.floor(index/grid.rows),row:index%grid.rows}));
   const cell=candidates.find(cell=>!occupied.has(cellKey(cell.column,cell.row)))||{column:grid.columns+Math.floor(overflow/grid.rows),row:overflow++%grid.rows};
   place(item,cell);
  }
  return result;
 }
 move(ids,anchorId,delta,grid){
  const movable=new Set(this.items.filter(item=>!locked(item)).map(item=>item.id));
  const selected=new Set(ids.filter(id=>movable.has(id))),positions=this.positions(grid),anchor=positions.get(anchorId);
  if(!anchor||!selected.has(anchorId))return false;
  const moving=[anchorId,...this.items.map(item=>item.id).filter(id=>id!==anchorId&&selected.has(id))].filter(id=>positions.has(id));
  const occupied=new Set();for(const [id,position] of positions)if(!selected.has(id))reserve(occupied,grid,position);
  const target={x:anchor.x+delta.x,y:anchor.y+delta.y};
  const offsets=moving.map(id=>({id,column:Math.round((positions.get(id).x-anchor.x)/grid.stepX),row:Math.round((positions.get(id).y-anchor.y)/grid.stepY)}));
  let placement;
  // Prefer a single translation so a multi-selection keeps its arrangement.
  for(const candidate of cells(grid,target.x,target.y)){
   const taken=new Set(occupied),next=[];
   for(const offset of offsets){
    const column=candidate.column+offset.column,row=candidate.row+offset.row,key=cellKey(column,row);
    if(column<0||row<0||column>=grid.columns||row>=grid.rows||taken.has(key))break;
    taken.add(key);next.push({id:offset.id,column,row});
   }
   if(next.length===moving.length){placement=next;break;}
  }
  // If the group cannot fit as one shape, keep each icon nearest its target.
  if(!placement){
   const taken=new Set(occupied),next=[];
   for(const id of moving){
    const p=positions.get(id),cell=cells(grid,p.x+delta.x,p.y+delta.y).find(c=>!taken.has(cellKey(c.column,c.row)));
    if(!cell)return false;
    taken.add(cellKey(cell.column,cell.row));next.push({id,column:cell.column,row:cell.row});
   }
   placement=next;
  }
  let changed=false;
  for(const p of placement){const previous=this.entries.get(p.id);if(previous?.column!==p.column||previous?.row!==p.row)changed=true;this.entries.set(p.id,{column:p.column,row:p.row});}
  return changed;
 }
 snapshot(){return [...this.entries].map(([id,cell])=>({id,...cell}));}
 restore(saved){
  this.entries.clear();const live=new Set(this.items.filter(item=>!locked(item)).map(item=>item.id));
  for(const item of (Array.isArray(saved)?saved:[]).slice(0,2048))if(live.has(item?.id)&&validCell(item))this.entries.set(item.id,{column:item.column,row:item.row});
 }
 reset(){this.entries.clear();this.fixedCells.clear();}
}

export function installIconLayout(stage,icons,getItems){
 const model=new DesktopIconLayout();let grid;
 const describe=item=>({id:item.dataset.program,pinned:item.dataset.position==='bottom-right',position:item.dataset.position,
  locked:item.dataset.locked==='true',slot:Number(item.style.getPropertyValue('--desktop-slot'))||0,
  defaultCell:item.dataset.defaultColumn!==undefined&&item.dataset.defaultRow!==undefined?{column:Number(item.dataset.defaultColumn),row:Number(item.dataset.defaultRow)}:null});
 const usable=()=>typeof icons.getBoundingClientRect==='function'&&typeof stage.getBoundingClientRect==='function';
 const layout=()=>{
  if(!usable())return;
  const items=getItems();model.sync(items.map(describe));
  // Hidden icons and an intermediate fullscreen/resize layout have no useful
  // dimensions. Keep their preferred cells until the desktop is visible again.
  if(icons.clientWidth<=0||icons.clientHeight<=0)return;
  const first=items[0],style=typeof getComputedStyle==='function'?getComputedStyle(icons):null;
  grid=desktopGrid(icons.clientWidth,icons.clientHeight,{iconWidth:first?.offsetWidth||86,iconHeight:74,gapX:parseFloat(style?.columnGap)||20,gapY:parseFloat(style?.rowGap)||20});
  const watermark=stage.querySelector?.('.desktop-watermark');
  if(watermark&&!watermark.hidden){
   const area=icons.getBoundingClientRect(),mark=watermark.getBoundingClientRect();
   const sx=area.width/icons.clientWidth||1,sy=area.height/icons.clientHeight||1;
   if([mark.left,mark.top,mark.width,mark.height,area.left,area.top].every(Number.isFinite))grid.watermark={x:(mark.left-area.left)/sx,y:(mark.top-area.top)/sy,width:mark.width/sx,height:mark.height/sy};
  }
  const positions=model.positions(grid);
  for(const item of items){
   const p=positions.get(item.dataset.program);if(!p)continue;
   Object.assign(item.style,{position:'absolute',left:p.x+'px',top:p.y+'px',right:'auto',bottom:'auto',height:grid.iconHeight+'px'});
  }
  return {grid,positions};
 };
 return {layout,move(ids,anchorId,delta){if(!grid)layout();return grid?model.move(ids,anchorId,delta,grid):false;},
  snapshot:()=>model.snapshot(),restore(saved){if(!usable())return;model.sync(getItems().map(describe));model.restore(saved);layout();},
  reset(){model.reset();layout();}};
}
