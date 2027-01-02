import type {ClimbLook,TerrainChunk} from './climb-look';
import {tileAt,type Level} from './level';
import type {LookImages} from './look-images';
import {mergeTiles,type Rectangle} from './masonry';

export interface TerrainArtwork {
  readonly url:string|undefined;
  readonly bounds:Rectangle;
  readonly cells:readonly Rectangle[];
  readonly decorativeOverhang?:boolean;
}
const BOARD_HEIGHT=.3;
function makeArtwork(level:Level,chunk:TerrainChunk):TerrainArtwork {
  const {x,y,width,height,kind,url}=chunk;
  const cells=mergeTiles(level.rows,{from:x,to:x+width-1},(col,row)=>row>=y&&row<y+height&&tileAt(level,col,row)===kind);
  return {url,decorativeOverhang:chunk.decorative_overhang===true,bounds:{left:x,top:y,width,height:kind==='platform'?BOARD_HEIGHT:height},
    cells:kind==='platform'?cells.map(cell=>({...cell,height:BOARD_HEIGHT})):cells};
}
/** Previously modern levels have no registered chunks. Draw one graphic across each connected
 * collider island, never one repetition per row/rectangle. New levels use exact authored chunks. */
export function terrainArtwork(level:Level,chunks:readonly TerrainChunk[],tiles:ClimbLook['tiles']):readonly TerrainArtwork[] {
  if(chunks.length)return chunks.map(chunk=>makeArtwork(level,chunk));
  const result:TerrainArtwork[]=[];
  for(const kind of ['solid','platform'] as const){
    const visited=new Set<number>();
    const key=(x:number,y:number)=>y*level.columns+x;
    for(let y=0;y<level.rows;y++)for(let x=0;x<level.columns;x++){
      if(visited.has(key(x,y))||tileAt(level,x,y)!==kind)continue;
      const cells=new Set<number>(),queue=[[x,y]];
      let left=x,right=x,top=y,bottom=y;
      while(queue.length){
        const [cx,cy]=queue.pop()!;
        if(cx<0||cy<0||cx>=level.columns||cy>=level.rows||visited.has(key(cx,cy))||tileAt(level,cx,cy)!==kind)continue;
        const id=key(cx,cy);visited.add(id);cells.add(id);
        left=Math.min(left,cx);right=Math.max(right,cx);top=Math.min(top,cy);bottom=Math.max(bottom,cy);
        queue.push([cx-1,cy],[cx+1,cy]);
        if(kind==='solid')queue.push([cx,cy-1],[cx,cy+1]);
      }
      const mask=mergeTiles(level.rows,{from:left,to:right},(col,row)=>cells.has(key(col,row)));
      result.push({url:tiles.get(kind),bounds:{left,top,width:right-left+1,height:kind==='platform'?BOARD_HEIGHT:bottom-top+1},
        cells:kind==='platform'?mask.map(cell=>({...cell,height:BOARD_HEIGHT})):mask});
    }
  }
  return result;
}
/** One source across the whole registered chunk. Cache slices crop it in world coordinates,
 * The explicit decorative overhang allows sculpted transparent rock silhouettes; their
 * non-colliding edges must remain visually distinct from the aligned walkable surface. */
export function paintTerrain(context:CanvasRenderingContext2D,chunk:TerrainArtwork,images:LookImages,fallback:string):void {
  if(!chunk.cells.length)return;
  const {left,top,width,height}=chunk.bounds,image=images.image(chunk.url);
  context.save();context.beginPath();
  for(const cell of chunk.cells)context.rect(cell.left,cell.top,cell.width,cell.height);
  if(!chunk.decorativeOverhang||!image)context.clip();
  if(image)context.drawImage(image,left,top,width,height);
  else{context.fillStyle=fallback;context.fillRect(left,top,width,height);}
  context.restore();
}
