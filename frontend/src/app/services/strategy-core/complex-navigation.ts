import {terrainConfig} from './navigation-config';
import type {Cell} from './grid';
import type {StrategyConfig,StrategyState,Troop} from './simulation';
import type {MovementProfile,NavCell,TerrainChange} from './terrain';
import {structureFootprint} from './structure-geometry';

const SECTOR=16,OUT=0xffff,DELTA=[[0,-1],[1,0],[0,1],[-1,0]] as const,MAX_FIELDS=448;
const ground=(p:NavCell)=>p.level??0;
const profileKey=(p:MovementProfile)=>p.kind+':'+(p.max_slope??1)+':'+(p.width??1);
const status=(f:string|undefined,open:boolean|undefined,ready:boolean)=>!ready?1:f==='ramp'?2:f==='wall'?3:f==='gate'?open?5:4:f==='tower'?6:f==='bridge'?7:1;
type TerrainState=Pick<StrategyState,'structures'|'tick'>&{terrainRuntime?:StrategyState['terrainRuntime'];scenario?:StrategyState['scenario']};
interface Graph {profile:MovementProfile;key:string;groundOnly:boolean;pass:Uint8Array;edges:Uint8Array;versions:Int32Array;links:Map<number,number[]>}
interface Corridor {id:number;axis:'x'|'y';low:number;high:number;sideLow:number;sideHigh:number}
interface Field {distance:Uint16Array;goals:Set<number>;graph:Graph}
interface TopologyStats {sectorsBuilt:number;fieldsBuilt:number;fieldsHit:number;invalidations:number}
const topologyCache=new WeakMap<StrategyConfig,Topology>();
const occupancyCache=new WeakMap<StrategyState,Occupancy>();
class Topology {
  readonly n:number;readonly sw:number;readonly sh:number;
  readonly staticBlocked:Uint8Array;readonly surface:Uint8Array;readonly height:Uint8Array;readonly tunnel:Uint8Array;
  readonly structure:Uint8Array;readonly blockedOverlay:Uint8Array;readonly originalSurface:Uint8Array;readonly originalHeight:Uint8Array;readonly originalTunnel:Uint8Array;
  readonly versions:Int32Array;readonly floodQueue:Int32Array;
  readonly stats:TopologyStats={sectorsBuilt:0,fieldsBuilt:0,fieldsHit:0,invalidations:0};
  private buildings=new Map<number,number>();private mutations=new Map<number,number>();private overlay=new Set<number>();
  private corridors:Corridor[]=[];private graphs=new Map<string,Graph>();private fields=new Map<string,Field>();
  owner:TerrainState|null=null;
  constructor(readonly c:StrategyConfig){
    this.n=c.columns*c.rows;this.sw=Math.ceil(c.columns/SECTOR);this.sh=Math.ceil(c.rows/SECTOR);
    this.staticBlocked=new Uint8Array(this.n);this.surface=new Uint8Array(this.n);this.height=new Uint8Array(this.n);this.tunnel=new Uint8Array(this.n);this.structure=new Uint8Array(this.n);this.blockedOverlay=new Uint8Array(this.n);
    for(const p of c.blocked)this.staticBlocked[this.index(p)]=1;
    for(const p of c.terrain?.tiles??[]){const i=this.index(p);this.surface[i]=p.surface==='water'?1:p.surface==='rock'?2:0;this.height[i]=p.height;this.tunnel[i]=p.tunnel?1:0;}
    this.originalSurface=this.surface.slice();this.originalHeight=this.height.slice();this.originalTunnel=this.tunnel.slice();
    this.floodQueue=new Int32Array(2*this.n);this.versions=new Int32Array(this.sw*this.sh);this.versions.fill(1);
  }
  index(p:NavCell):number{
    return p.x<0||p.y<0||p.x>=this.c.columns||p.y>=this.c.rows?-1:p.x+p.y*this.c.columns+ground(p)*this.n;
  }
  cell(i:number):NavCell{const layer=i>=this.n?1:0,j=i%this.n;return {x:j%this.c.columns,y:Math.floor(j/this.c.columns),level:layer};}
  private touch(i:number,dirty:Set<number>):void{
    if(i<0||i>=this.n)return;
    const x=i%this.c.columns,y=Math.floor(i/this.c.columns);
    // Width is bounded to 3; affected anchors and cardinal edges can begin
    // up to three cells before the changed cell. Update only local sectors.
    for(let sy=Math.max(0,Math.floor((y-3)/SECTOR));sy<=Math.min(this.sh-1,Math.floor((y+3)/SECTOR));sy++)
      for(let sx=Math.max(0,Math.floor((x-3)/SECTOR));sx<=Math.min(this.sw-1,Math.floor((x+3)/SECTOR));sx++)dirty.add(sx+sy*this.sw);
  }
  sync(s:TerrainState):void{
    if(this.owner===s)return;this.owner=s;
    const b=new Map<number,number>();
    for(const e of s.structures){if(e.hp<=0)continue;const f=this.c.terrain?.fortifications.find(f=>f.building===e.type);const a=structureFootprint(this.c,e),code=status(f?.kind,e.open,e.ready<=s.tick);
      for(let y=a.y;y<a.y+a.rows;y++)for(let x=a.x;x<a.x+a.columns;x++){const i=this.index({x,y});if(i>=0)b.set(i,code);}}
    const dirty=new Set<number>();
    for(const [i,old] of this.buildings)if(b.get(i)!==old){this.structure[i]=b.get(i)??0;this.touch(i,dirty);}
    for(const [i,code] of b)if(this.buildings.get(i)!==code){this.structure[i]=code;this.touch(i,dirty);}
    this.buildings=b;
    const changes=new Map<number,TerrainChange>();
    for(const p of s.terrainRuntime?.permanent??[])changes.set(this.index(p),p.change);
    for(const p of s.terrainRuntime?.temporary??[])if((p.until??0)>s.tick){const i=this.index(p);changes.set(i,{...changes.get(i),...p.change});}
    const mutations=new Map<number,number>();
    for(const [i,v] of changes){if(i<0)continue;const surface=v.surface===undefined?this.originalSurface[i]:v.surface==='water'?1:v.surface==='rock'?2:0;
      const height=v.height??this.originalHeight[i],tunnel=v.tunnel===undefined?this.originalTunnel[i]:v.tunnel?1:0;mutations.set(i,surface+height*4+tunnel*64);}
    const setTerrain=(i:number,code:number|undefined)=>{this.surface[i]=code===undefined?this.originalSurface[i]:code&3;this.height[i]=code===undefined?this.originalHeight[i]:(code>>2)&15;this.tunnel[i]=code===undefined?this.originalTunnel[i]:(code>>6)&1;this.touch(i,dirty);};
    for(const [i,v] of this.mutations)if(mutations.get(i)!==v)setTerrain(i,mutations.get(i));
    for(const [i,v] of mutations)if(this.mutations.get(i)!==v)setTerrain(i,v);
    this.mutations=mutations;
    const overlay=new Set((s.scenario?.blocked??[]).filter(p=>p.until>s.tick).map(p=>this.index(p)));
    for(const i of this.overlay)if(!overlay.has(i)){this.blockedOverlay[i]=0;this.touch(i,dirty);}
    for(const i of overlay)if(!this.overlay.has(i)){this.blockedOverlay[i]=1;this.touch(i,dirty);}
    this.overlay=overlay;
    if(dirty.size){for(const i of dirty)this.versions[i]++;this.corridors=this.findCorridors();this.stats.invalidations++;}
  }

  /** Group contiguous bridge decks and open gates into crossing corridors.
   * A river bridge's orientation comes from opposing passable dry banks;
   * for a gate the same axis is the direction between blocking walls. */
  private findCorridors():Corridor[]{
    const eligible=new Set<number>();for(const [i,code] of this.buildings)if(code===7||code===5)eligible.add(i);
    const result:Corridor[]=[];
    for(const start of eligible){
      const queue=[start];eligible.delete(start);
      for(const index of queue){const p=this.cell(index);for(const [dx,dy] of DELTA){const j=this.index({x:p.x+dx,y:p.y+dy});if(this.structure[j]===this.structure[start]&&eligible.delete(j))queue.push(j);}}
      const cells=queue.map(i=>this.cell(i)),x0=Math.min(...cells.map(p=>p.x)),x1=Math.max(...cells.map(p=>p.x)),y0=Math.min(...cells.map(p=>p.y)),y1=Math.max(...cells.map(p=>p.y));
      if(x1-x0>12||y1-y0>12)continue;
      const dry=(x:number,y:number)=>{const i=this.index({x,y});return i>=0&&this.surface[i]===0&&!this.staticBlocked[i]&&(!this.structure[i]||[2,5,7].includes(this.structure[i]));};
      let horizontal=0,vertical=0;
      for(let y=y0;y<=y1;y++)if(dry(x0-1,y)&&dry(x1+1,y))horizontal++;
      for(let x=x0;x<=x1;x++)if(dry(x,y0-1)&&dry(x,y1+1))vertical++;
      if(!horizontal&&!vertical||horizontal===vertical&&horizontal>0)continue;const axis=horizontal>vertical?'x':'y';
      result.push({id:start,axis,low:axis==='x'?x0:y0,high:axis==='x'?x1:y1,sideLow:axis==='x'?y0:x0,sideHigh:axis==='x'?y1:x1});
    }
    return result.sort((a,b)=>a.id-b.id);
  }
  crossing(u:Troop,target:NavCell,profile:MovementProfile):Corridor|undefined{
    if(profile.kind!=='land'||ground(u)!==0||ground(target)!==0)return undefined;
    let best:Corridor|undefined,score=Infinity;
    for(const q of this.corridors){const a=u[q.axis],b=target[q.axis],perp=q.axis==='x'?'y':'x',width=profile.width??1;
      if(!(a<q.low&&b>q.high||a>q.high&&b<q.low))continue;
      // A broken deck cannot be reserved for a footprint wider than the lane.
      if(q.sideHigh-q.sideLow+1<width)continue;
      const graph=this.graph(profile);let lane=false;
      for(let b=q.sideLow;b<=q.sideHigh-width+1&&!lane;b++){let ok=true;
        for(let a=q.low-width;a<=q.high+1;a++){const i=this.index(q.axis==='x'?{x:a,y:b}:{x:b,y:a});if(i<0||!graph.pass[i]){ok=false;break;}}
        lane=ok;
      }if(!lane)continue;
      const d=(a<q.low?q.low-a:a-q.high)+Math.max(q.sideLow-u[perp],u[perp]-q.sideHigh,0);
      if(d<score){score=d;best=q;}
    }return best;
  }
  onePass(profile:MovementProfile,p:NavCell,overlay=true):boolean{
    const index=this.index(p);if(index<0)return false;const i=index%this.n,f=this.structure[i];if(overlay&&this.blockedOverlay[i])return false;
    if(ground(p)===1)return profile.kind==='land'&&f>=2&&f<=6;
    if(profile.kind==='air')return true;if(profile.kind==='underground')return !!this.tunnel[i];
    if(this.staticBlocked[i])return false;if(profile.kind==='water')return this.surface[i]===1&&(!f||f===7);
    return f===7||this.surface[i]===0&&(!f||f===2||f===5);
  }
  private pass(profile:MovementProfile,i:number):boolean{
    const p=this.cell(i),width=profile.width??1;
    for(let y=0;y<width;y++)for(let x=0;x<width;x++)if(!this.onePass(profile,{x:p.x+x,y:p.y+y,level:p.level}))return false;
    return true;
  }
  private slope(profile:MovementProfile,a:number,b:number):boolean{
    if(profile.kind!=='land'||a>=this.n)return true;
    const w=profile.width??1;
    for(let y=0;y<w;y++)for(let x=0;x<w;x++){
      const i=a+y*this.c.columns+x,j=b+y*this.c.columns+x,fi=this.structure[i],fj=this.structure[j];
      if(Math.abs(this.height[i]-this.height[j])>(profile.max_slope??1)&&fi!==2&&fi!==7&&fj!==2&&fj!==7)return false;
    }
    return true;
  }
  graph(profile:MovementProfile,groundOnly=false):Graph{
    const id=profileKey(profile)+(groundOnly?':ground':'');let g=this.graphs.get(id);
    if(!g){g={profile,key:id,groundOnly,pass:new Uint8Array(2*this.n),edges:new Uint8Array(2*this.n),versions:new Int32Array(this.versions.length),links:new Map()};
      for(const p of this.c.terrain?.passages??[])if(p.profiles.includes(profile.kind)){
        const a=this.index(p.from),b=this.index(p.to);if(a<0||b<0||groundOnly&&(a>=this.n||b>=this.n))continue;
        g.links.set(a,[...(g.links.get(a)??[]),b]);g.links.set(b,[...(g.links.get(b)??[]),a]);
      }
      this.graphs.set(id,g);
    }
    const dirty:number[]=[];for(let i=0;i<g.versions.length;i++)if(g.versions[i]!==this.versions[i])dirty.push(i);if(!dirty.length)return g;
    const changed=new Set<number>();
    const each=(sector:number,fn:(i:number)=>void)=>{
      const x0=sector%this.sw*SECTOR,y0=Math.floor(sector/this.sw)*SECTOR;
      for(let y=y0;y<Math.min(this.c.rows,y0+SECTOR);y++)for(let x=x0;x<Math.min(this.c.columns,x0+SECTOR);x++){
        const i=x+y*this.c.columns;fn(i);fn(i+this.n);}
    };
    for(const sector of dirty)each(sector,i=>{const next=(!groundOnly||i<this.n)&&this.pass(profile,i)?1:0;if(g!.pass[i]!==next)changed.add(i);g!.pass[i]=next;});
    for(const sector of dirty){each(sector,i=>{
      if(!g!.pass[i]){if(g!.edges[i])changed.add(i);g!.edges[i]=0;return;}
      const p=this.cell(i);let bits=0;for(let d=0;d<4;d++){
         const [dx,dy]=DELTA[d],j=this.index({x:p.x+dx,y:p.y+dy,level:p.level});
         if(j>=0&&g!.pass[j]&&this.slope(profile,i,j))bits|=1<<d;
      }
      if(profile.kind==='land'&&this.structure[i%this.n]===2&&g!.pass[(i+this.n)%(2*this.n)])bits|=16;
      if(g!.edges[i]!==bits)changed.add(i);g!.edges[i]=bits;});
      g.versions[sector]=this.versions[sector];this.stats.sectorsBuilt++;
    }
    if(changed.size){
      // A cached distance field is still exact iff all changed local Bellman
      // equations remain satisfied. Invalidate only fields actually affected.
      // Non-local links can change their far endpoint's edge equation too.
      for(const i of [...changed])for(const j of g.links.get(i)??[])changed.add(j);
      for(const [key,f] of this.fields){if(f.graph!==g)continue;let valid=true;
        for(const i of changed){let expected=OUT;
          if(g.pass[i]){if(f.goals.has(i))expected=0;else this.neighbors(g,i,j=>{if(f.distance[j]!==OUT)expected=Math.min(expected,f.distance[j]+1);});}
          if(f.distance[i]!==expected){valid=false;break;}}
        if(!valid)this.fields.delete(key);
      }
    }
    return g;
  }
  departure(g:Graph,i:number,visit:(j:number)=>void):void{
    if(g.pass[i]){this.neighbors(g,i,visit);return;}
    // A transient overlay may close under a unit. It can leave but not enter.
    const p=this.cell(i);
    if(!this.blockedOverlay[i%this.n])return;
    for(const [dx,dy] of DELTA){const j=this.index({x:p.x+dx,y:p.y+dy,level:p.level});if(j>=0&&g.pass[j]&&this.slope(g.profile,i,j))visit(j);}
    for(const j of g.links.get(i)??[])if(g.pass[j])visit(j);
  }
  neighbors(g:Graph,i:number,visit:(j:number)=>void):void{
    const bits=g.edges[i],w=this.c.columns;
    if(bits&1)visit(i-w);if(bits&2)visit(i+1);if(bits&4)visit(i+w);if(bits&8)visit(i-1);if(bits&16)visit((i+this.n)%(2*this.n));
    for(const j of g.links.get(i)??[])if(g.pass[j])visit(j);
  }
  field(g:Graph,targets:readonly number[]):Field|null{
    const ids=[...new Set(targets.filter(i=>i>=0&&g.pass[i]))].sort((a,b)=>a-b);if(!ids.length)return null;
    const key=g.key+'|'+ids.join(',');let f=this.fields.get(key);
    if(f){this.fields.delete(key);this.fields.set(key,f);this.stats.fieldsHit++;return f;}
    const distance=new Uint16Array(2*this.n);distance.fill(OUT);
    const q=this.floodQueue,edges=g.edges,w=this.c.columns,n=this.n,links=g.links;let head=0,tail=0;for(const i of ids){q[tail++]=i;distance[i]=0;}
    while(head<tail){
      const i=q[head++],bits=edges[i],d=distance[i]+1;
      if(bits&1){const j=i-w;if(distance[j]===OUT){distance[j]=d;q[tail++]=j;}}
      if(bits&2){const j=i+1;if(distance[j]===OUT){distance[j]=d;q[tail++]=j;}}
      if(bits&4){const j=i+w;if(distance[j]===OUT){distance[j]=d;q[tail++]=j;}}
      if(bits&8){const j=i-1;if(distance[j]===OUT){distance[j]=d;q[tail++]=j;}}
      if(bits&16){const j=i<n?i+n:i-n;if(distance[j]===OUT){distance[j]=d;q[tail++]=j;}}
      if(links.size)for(const j of links.get(i)??[])if(g.pass[j]&&distance[j]===OUT){distance[j]=d;q[tail++]=j;}
    }
    f={distance,goals:new Set(ids),graph:g};this.fields.set(key,f);this.stats.fieldsBuilt++;
    if(this.fields.size>MAX_FIELDS)this.fields.delete(this.fields.keys().next().value!);
    return f;
  }
}
function topology(c:StrategyConfig,s:TerrainState):Topology{
  const staticConfig=terrainConfig(c);let t=topologyCache.get(staticConfig);if(!t){t=new Topology(staticConfig);topologyCache.set(staticConfig,t);}
  t.sync(s);return t;
}
export function complexTopologyStats(c:StrategyConfig):Readonly<TopologyStats>|undefined{return topologyCache.get(terrainConfig(c))?.stats;}
export function invalidateComplex(c:StrategyConfig,s:StrategyState):void{
  const t=topologyCache.get(terrainConfig(c));if(t?.owner===s)t.owner=null;
  occupancyCache.delete(s);
}
class Occupancy {
  readonly ids=new Map<string,number>();readonly units=new Map<number,Troop>();readonly layers:Int32Array[];
  readonly length:number;
  constructor(readonly c:StrategyConfig,readonly troops:readonly Troop[]){
    this.length=troops.length;const n=c.columns*c.rows;
    this.layers=Array.from({length:4},()=>new Int32Array(n));
    for(const u of troops)if(u.hp>0&&!u.embarkedOn){const id=this.ids.size+1;this.ids.set(u.id,id);this.units.set(id,u);this.write(u,u,id);}
  }
  private profile(type:string):MovementProfile{return this.c.terrain?.movement.find(p=>p.unit===type)??{unit:type,kind:'land',max_slope:1};}
  private layer(profile:MovementProfile,p:NavCell):number{return profile.kind==='air'?2:profile.kind==='underground'?3:ground(p);}
  private write(u:Troop,p:NavCell,id:number,only?:number):void{
    const profile=this.profile(u.type),w=profile.width??1,layer=this.layers[this.layer(profile,p)];
    for(let y=p.y;y<p.y+w;y++)for(let x=p.x;x<p.x+w;x++)if(x>=0&&x<this.c.columns&&y>=0&&y<this.c.rows){const i=x+y*this.c.columns;if(only===undefined||layer[i]===only)layer[i]=id;}
  }
  move(u:Troop,target:NavCell):void{const id=this.ids.get(u.id);if(id){this.write(u,u,0,id);this.write(u,target,id);}}
  occupant(profile:MovementProfile,p:NavCell):Troop|undefined{
    const i=p.x+p.y*this.c.columns;return this.units.get(this.layers[this.layer(profile,p)][i]);
  }
  swap(a:Troop,b:Troop):void{
    const aid=this.ids.get(a.id)!,bid=this.ids.get(b.id)!,ap={x:a.x,y:a.y,level:a.level},bp={x:b.x,y:b.y,level:b.level};
    this.write(a,ap,0,aid);this.write(b,bp,0,bid);this.write(a,bp,aid);this.write(b,ap,bid);
    a.x=bp.x;a.y=bp.y;a.level=bp.level??0;b.x=ap.x;b.y=ap.y;b.level=ap.level??0;
  }
  free(profile:MovementProfile,p:NavCell,id:string):boolean{
    const owner=this.ids.get(id)??-1,w=profile.width??1,layer=this.layers[this.layer(profile,p)];
    for(let y=p.y;y<p.y+w;y++)for(let x=p.x;x<p.x+w;x++){if(x<0||y<0||x>=this.c.columns||y>=this.c.rows)return false;const v=layer[x+y*this.c.columns];if(v&&v!==owner)return false;}
    return true;
  }
}
function occupancy(c:StrategyConfig,s:StrategyState):Occupancy{
  let o=occupancyCache.get(s);if(!o||o.troops!==s.troops||o.length!==s.troops.length){o=new Occupancy(c,s.troops);occupancyCache.set(s,o);}return o;
}
export function complexMove(c:StrategyConfig,s:StrategyState,u:Troop,p:NavCell):void{occupancy(c,s).move(u,p);}
export function complexSurface(c:StrategyConfig,s:TerrainState,profile:MovementProfile,p:NavCell,overlay=true):boolean{return topology(c,s).onePass(profile,p,overlay);}
export function complexCanOccupy(c:StrategyConfig,s:StrategyState,profile:MovementProfile,u:Troop,p:NavCell):boolean{
  const t=topology(c,s),i=t.index(p);return i>=0&&!!t.graph(profile).pass[i]&&occupancy(c,s).free(profile,p,u.id);
}
function pickNext(t:Topology,g:Graph,field:Field,start:number,free:(i:number)=>boolean):number{
  let next=-1;const d=field.distance[start];
  t.departure(g,start,j=>{if(field.distance[j]<d&&free(j)&&(next<0||field.distance[j]<field.distance[next]))next=j;});
  if(next>=0)return next;
  // A briefly occupied choke does not invalidate the common field. Find a
  // nearby legal detour; if everyone is waiting, retain the assigned destination.
  const visited=new Set([start]),queue=[{i:start,first:-1}];
  for(let head=0;head<queue.length&&head<192;head++){
    const p=queue[head];if(p.first>=0&&field.distance[p.i]<d)return p.first;
    t.neighbors(g,p.i,j=>{if(visited.has(j)||!free(j)||field.distance[j]===OUT||queue.length>=192)return;visited.add(j);queue.push({i:j,first:p.first<0?j:p.first});});
  }
  return -1;
}
export function complexRoute(c:StrategyConfig,s:StrategyState,profile:MovementProfile,u:Troop,targets:readonly NavCell[],firstOnly=false):NavCell[]|null{
  const t=topology(c,s),g=t.graph(profile),o=occupancy(c,s),start=t.index(u);
  const free=(i:number)=>o.free(profile,t.cell(i),u.id),goals=targets.map(p=>t.index(p)).filter(i=>i>=0&&g.pass[i]&&(firstOnly||free(i)));
  const f=t.field(g,goals);if(start<0||!f)return null;if(f.goals.has(start))return [];
  const first=pickNext(t,g,f,start,free);if(first<0)return null;
  if(firstOnly)return [t.cell(first)];
  // The rest is the static route preview; next tick rechecks dynamic occupancy.
  const path=[t.cell(first)];let i=first;
  for(let step=0;step<2*t.n&&!f.goals.has(i);step++){
    let j=-1;t.neighbors(g,i,n=>{if(j<0&&f.distance[n]<f.distance[i])j=n;});if(j<0)return null;
    i=j;path.push(t.cell(i));
  }
  return path;
}
export function complexGoalRoute(c:StrategyConfig,s:StrategyState,profile:MovementProfile,u:Troop,targets:readonly NavCell[],bias:(p:NavCell)=>number):{goal:NavCell;path:NavCell[]}|null{
  const t=topology(c,s),g=t.graph(profile),o=occupancy(c,s),start=t.index(u);
  if(start<0)return null;
  const goals=new Map(targets.map(p=>[t.index(p),p] as const).filter(([i,p])=>i>=0&&g.pass[i]&&o.free(profile,p,u.id)));
  if(!goals.size)return null;
  const minBias=Math.min(...[...goals.values()].map(bias));
  const queue=new Int32Array(2*t.n),distance=new Uint16Array(2*t.n);distance.fill(OUT);
  let head=0,tail=0,best=-1,bestScore=Infinity;queue[tail++]=start;distance[start]=0;
  while(head<tail){
    const i=queue[head++],d=distance[i];if(d*100+minBias>bestScore)break;
    const goal=goals.get(i);if(goal){const score=d*100+bias(goal);if(score<bestScore){best=i;bestScore=score;}}
    (i===start?t.departure.bind(t):t.neighbors.bind(t))(g,i,j=>{if(distance[j]!==OUT)return;distance[j]=d+1;queue[tail++]=j;});
  }
  if(best<0)return null;
  const goal=t.cell(best),path=complexRoute(c,s,profile,u,[goal]);return path?{goal,path}:null;
}
export function complexCarrierRoute(c:StrategyConfig,s:StrategyState,starts:readonly Cell[],targets:readonly Cell[]):Cell[]|null{
  const t=topology(c,s),g=t.graph({unit:'',kind:'land',max_slope:1},true),f=t.field(g,targets.map(p=>t.index(p)).filter(i=>i>=0&&i<t.n));
  if(!f)return null;let start=-1,d=OUT;
  for(const p of starts){const i=t.index(p);if(i>=0&&i<t.n&&f.distance[i]<d){start=i;d=f.distance[i];}}
  if(start<0)return null;const p=[t.cell(start)];let i=start;
  for(let step=0;step<t.n&&!f.goals.has(i);step++){
    let j=-1;t.neighbors(g,i,n=>{if(n<t.n&&j<0&&f.distance[n]<f.distance[i])j=n;});if(j<0)return null;i=j;p.push(t.cell(i));
  }
  return p.map(({x,y})=>({x,y}));
}

/** Reciprocal friendly transit at a choke: both ready single-tile units want
 * the other's legal cell. Exchange the positions atomically, never overlap
 * occupancy or give the second unit a duplicate move this tick. */
export function complexFriendlyPass(c:StrategyConfig,s:StrategyState,u:Troop,profile:MovementProfile,target:NavCell):Troop|null{
  if((profile.width??1)!==1||u.embarkedOn)return null;
  const t=topology(c,s),g=t.graph(profile),o=occupancy(c,s),start=t.index(u),goal=t.index(target);
  if(start<0||goal<0||start===goal)return null;
  const f=t.field(g,[goal]);if(!f||f.distance[start]===OUT)return null;
  let freeNext=false;const candidates:number[]=[];
  t.departure(g,start,j=>{if(f.distance[j]<f.distance[start]){if(o.free(profile,t.cell(j),u.id))freeNext=true;else candidates.push(j);}});
  if(freeNext)return null;
  for(const i of candidates){
    const p=t.cell(i),other=o.occupant(profile,p);
    if(!other||other.id===u.id||other.side!==u.side||other.hp<=0||other.moveReady>s.tick||other.embarkedOn)continue;
    const profile2=c.terrain?.movement.find(m=>m.unit===other.type)??{unit:other.type,kind:'land',max_slope:1} as MovementProfile;
    if((profile2.width??1)!==1||profile2.kind!==profile.kind)continue;
    const g2=t.graph(profile2),otherGoal=t.index({x:other.targetX,y:other.targetY,level:other.targetLevel??0});
    if(otherGoal<0||otherGoal===i)continue;
    const f2=t.field(g2,[otherGoal]);if(!f2||f2.distance[start]>=f2.distance[i])continue;
    let reciprocal=false;t.departure(g2,i,j=>{if(j===start)reciprocal=true;});if(!reciprocal)continue;
    o.swap(u,other);return other;
  }
  return null;
}

export function complexDistance(c:StrategyConfig,s:StrategyState,u:Troop,profile:MovementProfile,target:NavCell):number{
  const t=topology(c,s),g=t.graph(profile),i=t.index(u),f=t.field(g,[t.index(target)]);return i>=0&&f?f.distance[i]:OUT;
}
/** Reversible staging outside the current choke. This is not a new order:
 * the final formation slot / waypoint remains intact, and the checkpoint
 * retains this temporary sidestep so reload cannot change traffic decisions. */
export function complexYieldPoint(c:StrategyConfig,s:StrategyState,u:Troop,profile:MovementProfile,target:NavCell):NavCell|null{
  const t=topology(c,s),g=t.graph(profile),o=occupancy(c,s),start=t.index(u),f=t.field(g,[t.index(target)]);
  if(start<0||!f||f.distance[start]===OUT)return null;
  const visited=new Set([start]),queue=[{i:start,depth:0}];let best=-1,score=-Infinity;
  const original=f.distance[start],reserved=new Set(s.troops.flatMap(v=>v.id!==u.id&&v.navAside?[t.index(v.navAside)]:[]));
  for(let head=0;head<queue.length&&head<240;head++){
    const {i,depth}=queue[head];
    if(depth>=3&&f.distance[i]!==OUT&&f.distance[i]>=original+2&&!reserved.has(i)){
      let choices=0;t.neighbors(g,i,j=>{if(o.free(profile,t.cell(j),u.id))choices++;});
      const value=choices*32+(f.distance[i]-original)*4-depth;
      if(choices>=2&&value>score){best=i;score=value;}
    }
    if(depth>=9)continue;
    t.departure(g,i,j=>{if(queue.length>=240||visited.has(j)||!o.free(profile,t.cell(j),u.id))return;visited.add(j);queue.push({i:j,depth:depth+1});});
  }
  return best<0?null:t.cell(best);
}
export function navStagger(id:string):number{let hash=0;for(let i=0;i<id.length;i++)hash=(Math.imul(hash,33)+id.charCodeAt(i))>>>0;return hash%61;}

/** Traffic reservations are pure functions of the stored tick and movement
 * orders. The 320-tick alternating time windows are replayable without another
 * mutable state field. Opposing units clear the approach rather than queue
 * nose-to-nose against the other party. Units already on a deck always leave
 * via their original order, never reverse on the crossing. */
export function complexTrafficStep(c:StrategyConfig,s:StrategyState,u:Troop,profile:MovementProfile,target:NavCell):{step:NavCell|null}|null{
  const t=topology(c,s),q=t.crossing(u,target,profile);if(!q)return null;
  const a=u[q.axis],perp=q.axis==='x'?'y':'x',dir=target[q.axis]>a?1:-1;
  const distance=dir===1?q.low-a:a-q.high;
  if(distance<1||distance>18||Math.max(q.sideLow-u[perp],u[perp]-q.sideHigh,0)>24)return null;
  // Only reserve a corridor when there are real conflicting approach orders.
  const opposing=s.troops.some(v=>v.id!==u.id&&!v.embarkedOn&&v.hp>0&&ground(v)===0&&(c.terrain?.movement.find(p=>p.unit===v.type)?.kind??'land')==='land'&&
    (dir===1?v[q.axis]>q.high&&(q.axis==='x'?v.targetX:v.targetY)<q.low:v[q.axis]<q.low&&(q.axis==='x'?v.targetX:v.targetY)>q.high)&&Math.max(q.sideLow-v[perp],v[perp]-q.sideHigh,0)<=24&&Math.abs(v[q.axis]-(dir===1?q.high:q.low))<=22);
  if(!opposing)return null;
  const favored=(Math.floor(s.tick/320)+(q.id%2))%2===0?1:-1;if(dir===favored)return null;
  // A line of staging cells, not individual destinations; the reverse field
  // is shared by the entire waiting convoy and physical occupancy still wins.
  const boundary=dir===1?q.low-18:q.high+18;if(boundary<0||boundary>=(q.axis==='x'?c.columns:c.rows))return null;
  if(distance>=18)return {step:null};
  const targets:NavCell[]=[];
  for(let b=Math.max(0,q.sideLow-24);b<=Math.min((perp==='x'?c.columns:c.rows)-1,q.sideHigh+24);b++)targets.push(q.axis==='x'?{x:boundary,y:b,level:0}:{x:b,y:boundary,level:0});
  const route=complexRoute(c,s,profile,u,targets,true);return {step:route?.[0]??null};
}
