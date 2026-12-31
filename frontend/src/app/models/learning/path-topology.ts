/** Shared four-neighbour raster geometry used by existing robot/network and semantic chains. */
export function gridNeighbor(pos: number, heading: number, columns: number, length: number): number {
  const dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0];
  if (!Number.isInteger(heading) || heading < 0 || heading > 3 || columns < 1 || pos < 0 || pos >= length) return -1;
  const x = pos % columns + dx[heading], y = Math.floor(pos / columns) + dy[heading];
  return x < 0 || x >= columns || y < 0 || y * columns + x >= length ? -1 : y * columns + x;
}
export function gridAdjacent(a: readonly [number, number], b: readonly [number, number], diagonal = false): boolean {
  const row = Math.abs(a[0] - b[0]), col = Math.abs(a[1] - b[1]);
  return diagonal ? Math.max(row, col) === 1 : row + col === 1;
}

export interface Point { readonly x:number; readonly y:number }
export interface Hit { readonly id:string; readonly left:number; readonly top:number; readonly right:number; readonly bottom:number }
/** Continuous segment hit order, independent of sample rate; touches only actual CSS button targets. */
export function chainHitOrder(a:Point,b:Point,targets:readonly Hit[]): readonly string[] {
  const dx=b.x-a.x,dy=b.y-a.y;
  return targets.flatMap(t=>{
    let lo=0,hi=1;
    for(const [start,delta,min,max] of [[a.x,dx,t.left,t.right],[a.y,dy,t.top,t.bottom]]){
      if(delta===0){if(start<min||start>max)return [];continue;}
      const p=(min-start)/delta,q=(max-start)/delta;
      lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));
      if(lo>hi)return [];
    }
    return [{id:t.id,t:lo}];
  }).sort((x,y)=>x.t-y.t).map(x=>x.id);
}
