import type {Cell} from './grid';
import type {StrategyConfig,StrategyState,Troop} from './simulation';

/** Opt-in versioned profile. The legacy 20×20/BFS path remains unchanged. */
export const LARGE_MAP=128,LARGE_BUILDINGS=100,LARGE_TROOPS=200,LARGE_ENTITIES=300,LARGE_BLOCKED=4096,LARGE_COMMANDS=384,LARGE_BOLTS=300,LARGE_RAW=180000,LARGE_ZOOM=32;
const SEARCH_QUOTA=16000,QUERY_QUOTA=2048;
export const isLarge=(c:{scale?:unknown})=>c.scale==='large';
export const largeCompatible=(c:StrategyConfig)=>['management','operations'].every(k=>!Object.hasOwn(c,k));
export const largeSnapshotCompatible=(s:StrategyState)=>['management','operations'].every(k=>!Object.hasOwn(s,k));
export function largeTurnOffset(tick:number,count:number):number{
  if(count<=1)return 0;
  const gcd=(a:number,b:number):number=>b===0?a:gcd(b,a%b);let step=17;while(gcd(step,count)>1)step++;return (tick*step)%count;
}
export const buildingLimit=(c:StrategyConfig,s:StrategyState)=>isLarge(c)?s.structures.length<LARGE_BUILDINGS:s.structures.length+s.troops.length<40;
export const troopLimit=(c:StrategyConfig,s:StrategyState)=>isLarge(c)?s.troops.length<LARGE_TROOPS:s.structures.length+s.troops.length<40;
const staticGrid=new WeakMap<StrategyConfig,Uint8Array>();
function blockedGrid(c:StrategyConfig):Uint8Array{
  const cached=staticGrid.get(c);if(cached)return cached;
  const cells=new Uint8Array(c.columns*c.rows);for(const p of c.blocked)cells[p.x+p.y*c.columns]=1;
  staticGrid.set(c,cells);return cells;
}
interface Node{idx:number;f:number;h:number;g:number;order:number;}
const earlier=(a:Node,b:Node)=>a.f<b.f||a.f===b.f&&(a.h<b.h||a.h===b.h&&a.order<b.order);
class MinHeap{
  private readonly data:Node[]=[];
  get length(){return this.data.length;}
  push(n:Node):void{const a=this.data;let i=a.length;a.push(n);while(i>0){const parent=(i-1)>>1;if(!earlier(n,a[parent]))break;a[i]=a[parent];i=parent;}a[i]=n;}
  pop():Node|undefined{const a=this.data,n=a[0],last=a.pop();if(!last||!a.length)return n;let i=0;while(i*2+1<a.length){let child=i*2+1;if(child+1<a.length&&earlier(a[child+1],a[child]))child++;if(!earlier(a[child],last))break;a[i]=a[child];i=child;}a[i]=last;return n;}
}
export type LargePath={first:Cell|null;length:number;goal:Cell}|null|'defer';
/** Built once for each advancing tick; occupancy is updated synchronously on
 * every move. Scratch arrays and static terrain aren't serialized. The search
 * result depends exclusively on the current tick state and fixed tie order. */
export class LargeNavigation {
  private readonly w:number;private readonly h:number;
  private readonly ground:Uint8Array;
  private readonly occupancy:Int32Array;
  private readonly ids=new Map<string,number>();
  private readonly seen:Uint32Array;
  private readonly closed:Uint32Array;
  private readonly g:Uint16Array;
  private readonly first:Int32Array;
  private epoch=0;
  private remaining=SEARCH_QUOTA;
  constructor(c:StrategyConfig,s:StrategyState){
    this.w=c.columns;this.h=c.rows;this.ground=blockedGrid(c);this.occupancy=new Int32Array(this.w*this.h);
    this.seen=new Uint32Array(this.occupancy.length);this.closed=new Uint32Array(this.occupancy.length);this.g=new Uint16Array(this.occupancy.length);this.first=new Int32Array(this.occupancy.length);
    const types=new Map(c.buildings.map(b=>[b.id,b]));let id=1;
    for(const b of s.structures){const d=types.get(b.type);if(!d||b.hp<=0)continue;for(let y=b.y;y<b.y+d.height;y++)for(let x=b.x;x<b.x+d.width;x++)this.occupancy[x+y*this.w]=-1;}
    for(const u of s.troops)if(u.hp>0){this.ids.set(u.id,id);this.occupancy[u.x+u.y*this.w]=id++;}
  }
  private index(p:Cell):number{return Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.y)&&p.x>=0&&p.x<this.w&&p.y>=0&&p.y<this.h?p.x+p.y*this.w:-1;}
  private cell(idx:number):Cell{return {x:idx%this.w,y:Math.floor(idx/this.w)};}
  private clear(idx:number,owner:number):boolean{return idx>=0&&!this.ground[idx]&&(this.occupancy[idx]===0||this.occupancy[idx]===owner);}
  move(u:Troop,p:Cell):void{const old=this.index(u),next=this.index(p),owner=this.ids.get(u.id)!;if(old>=0&&this.occupancy[old]===owner)this.occupancy[old]=0;if(next>=0)this.occupancy[next]=owner;u.x=p.x;u.y=p.y;}
  /** Deterministic A* (N,E,S,W). One multi-goal search replaces up to 20 BFS
   * passes for approaching a structure. Global quota is shared by all units. */
  path(u:Troop,targets:readonly Cell[]):LargePath{
    const owner=this.ids.get(u.id)??-2,start=this.index(u);
    const goals=targets.map(p=>this.index(p)).filter(i=>this.clear(i,owner));if(start<0||goals.length===0)return null;
    if(goals.includes(start))return {first:null,length:0,goal:this.cell(start)};
    if(this.remaining<=0)return 'defer';
    const dest=new Set(goals),points=goals.map(i=>this.cell(i));
    const heuristic=(idx:number)=>{const x=idx%this.w,y=Math.floor(idx/this.w);let best=Infinity;for(const p of points)best=Math.min(best,Math.abs(p.x-x)+Math.abs(p.y-y));return best;};
    const epoch=++this.epoch,heap=new MinHeap();let order=0,expanded=0;
    this.seen[start]=epoch;this.g[start]=0;this.first[start]=-1;
    const h=heuristic(start);heap.push({idx:start,h,f:h,g:0,order:order++});
    while(heap.length){
      const n=heap.pop()!;if(this.closed[n.idx]===epoch||this.g[n.idx]!==n.g)continue;
      if(dest.has(n.idx))return {first:this.cell(this.first[n.idx]),length:n.g,goal:this.cell(n.idx)};
      if(this.remaining<=0)return 'defer';if(expanded>=QUERY_QUOTA)return null;
      this.remaining--;expanded++;this.closed[n.idx]=epoch;
      const x=n.idx%this.w,y=Math.floor(n.idx/this.w),next=[y>0?n.idx-this.w:-1,x+1<this.w?n.idx+1:-1,y+1<this.h?n.idx+this.w:-1,x>0?n.idx-1:-1];
      for(const i of next){if(!this.clear(i,owner)||this.closed[i]===epoch||(this.seen[i]===epoch&&this.g[i]<=n.g+1))continue;
        this.seen[i]=epoch;this.g[i]=n.g+1;this.first[i]=n.idx===start?i:this.first[n.idx];const h=heuristic(i);heap.push({idx:i,g:n.g+1,h,f:n.g+1+h,order:order++});}
    }
    return null;
  }
}
/** Visible ground buttons; if even the overview crop has more than 1024
 * cells, the background grid and sparse obstacle markers represent the map.
 * Pointer projection still uses full board bounds; zoom gives keyboard cells. */
export function largeVisibleTiles(columns:number,rows:number,vw:number,vh:number,bw:number,bh:number,camera:{zoom:number;x:number;y:number}):Cell[]{
  if(vw<=0||vh<=0||bw<=0||bh<=0)return [];
  const cellW=bw*camera.zoom/columns,cellH=bh*camera.zoom/rows;
  const left=(vw-bw*camera.zoom)/2+camera.x,top=(vh-bh*camera.zoom)/2+camera.y;
  const x0=Math.max(0,Math.floor(-left/cellW)-1),x1=Math.min(columns-1,Math.ceil((vw-left)/cellW));
  const y0=Math.max(0,Math.floor(-top/cellH)-1),y1=Math.min(rows-1,Math.ceil((vh-top)/cellH));
  if((x1-x0+1)*(y1-y0+1)>1024)return [];
  const cells:Cell[]=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)cells.push({x,y});return cells;
}

/** Complete, compact obstacle layer for sparse overview, no per-cell DOM.
 * Only integer validated coordinates enter this SVG; no external resources. */
export function largeOverviewSvg(columns:number,rows:number,blocked:readonly Cell[],terrain:readonly (Cell&{surface?:string})[]=[],seenBits?:string,transparentLand=false,registeredBoard=false):string{
  const known=(x:number,y:number)=>{const index=x+y*columns;return seenBits===undefined||!!(Number.parseInt(seenBits[index>>2]??'0',16)&(1<<(index&3)));};
  const cells=new Map(terrain.map(p=>[p.x+p.y*columns,p.surface]));const obstacles=new Set(blocked.map(p=>p.x+p.y*columns));
  const paths:Record<string,string[]>={unknown:[],land:[],water:[],rock:[],blocked:[]};
  const surface=(x:number,y:number)=>!known(x,y)?'unknown':obstacles.has(x+y*columns)?'blocked':
    registeredBoard?(cells.get(x+y*columns)??'clear'):cells.get(x+y*columns)==='water'?'water':cells.get(x+y*columns)==='rock'?'rock':'land';
  for(let y=0;y<rows;y++){let start=0,kind=surface(0,y);for(let x=1;x<=columns;x++){const next=x===columns?'':surface(x,y);if(next===kind)continue;if(paths[kind]&&(registeredBoard||kind!=='land'||seenBits!==undefined&&!transparentLand))paths[kind].push(`M${start} ${y}h${x-start}v1h-${x-start}z`);start=x;kind=next;}}
  const colors:Record<string,string>={unknown:'#17292c',land:'#647e54',water:'#397f94',rock:'#7b7771',blocked:'#3d5656'};
  const layers=Object.entries(paths).filter(([,p])=>p.length).map(([k,p])=>`<path fill="${colors[k]}" d="${p.join('')}"/>`).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${columns} ${rows}" preserveAspectRatio="none">${layers}</svg>`)}")`;
}
