import type {StrategyConfig,StrategyState} from './simulation';
/** Nibble bitset for explored cells. 128² cells fit 4,096 ASCII bytes;
 * the old small-map array stays unchanged. No hidden unit information encoded. */
export interface SeenTerrain {seen:readonly number[];seenBits?:string}
const HEX='0123456789abcdef',BITS=[0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4];
export const emptySeen=(c:StrategyConfig):SeenTerrain=>({seen:[],...(c.scale==='large'?{seenBits:'0'.repeat(Math.ceil(c.columns*c.rows/4))}:{})});
export function seenContains(f:SeenTerrain|undefined,index:number):boolean{
  if(!f||index<0)return false;return f.seenBits!==undefined?!!(HEX.indexOf(f.seenBits[index>>2]??'0')&(1<<(index&3))):f.seen.includes(index);
}
export function seenCount(f:SeenTerrain|undefined):number{
  if(!f)return 0;return f.seenBits!==undefined?[...f.seenBits].reduce((n,v)=>n+BITS[HEX.indexOf(v)],0):f.seen.length;
}
export function mergeSeen(c:StrategyConfig,previous:SeenTerrain,visible:ReadonlySet<number>):SeenTerrain{
  if(c.scale!=='large')return {seen:[...new Set([...previous.seen,...visible])].sort((a,b)=>a-b)};
  const prior=previous.seenBits??'0'.repeat(Math.ceil(c.columns*c.rows/4));let next:string[]|undefined;
  for(const i of visible){
    const at=i>>2,bit=1<<(i&3),value=HEX.indexOf(next?.[at]??prior[at]??'0');
    if(value&bit)continue;next??=prior.split('');next[at]=HEX[value|bit];
  }
  return {seen:[],seenBits:next?.join('')??prior};
}
export function validSeen(v:unknown,large:boolean,c?:StrategyConfig):boolean{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  const f=v as SeenTerrain;if(!Array.isArray(f.seen))return false;
  if(!large)return f.seenBits===undefined&&f.seen.length<=400&&new Set(f.seen).size===f.seen.length&&f.seen.every(n=>Number.isSafeInteger(n)&&n>=0&&n<400);
  const size=c?c.columns*c.rows:16384,length=Math.ceil(size/4);
  return f.seen.length===0&&typeof f.seenBits==='string'&&f.seenBits.length>=4&&f.seenBits.length<=length&&(!c||f.seenBits.length===length)&&/^[0-9a-f]+$/.test(f.seenBits)&&(!c||size%4===0||HEX.indexOf(f.seenBits.at(-1)!)<(1<<(size%4)));
}
const cache=new WeakMap<StrategyState,Map<string,Set<number>>>();
const full=new WeakMap<StrategyConfig,Set<number>>();
export function largeVisibility(c:StrategyConfig,s:StrategyState,side:string,compute:()=>Set<number>):Set<number>{
  if(c.scale!=='large'&&!c.moba)return compute();
  let v=cache.get(s);if(!v){v=new Map();cache.set(s,v);}let cells=v.get(side);if(!cells){cells=compute();v.set(side,cells);}return cells;
}
export function clearLargeVision(c:StrategyConfig,s:StrategyState):void{if(c.scale==='large'||c.moba)cache.delete(s);}
export function allVisible(c:StrategyConfig):Set<number>{
  if(c.scale!=='large'&&!c.moba)return new Set(Array.from({length:c.columns*c.rows},(_,i)=>i));
  let a=full.get(c);if(!a){a=new Set(Array.from({length:c.columns*c.rows},(_,i)=>i));full.set(c,a);}return a;
}
const blockCache=new WeakMap<StrategyConfig,Set<number>>();
export function visionBlocked(c:StrategyConfig,x:number,y:number):boolean{
  if(c.scale!=='large')return c.blocked.some(p=>p.x===x&&p.y===y);
  let b=blockCache.get(c);if(!b){b=new Set(c.blocked.map(p=>p.x+p.y*c.columns));blockCache.set(c,b);}return b.has(x+y*c.columns);
}

/** Static LOS footprints share immutable typed arrays among entities at the
 * same origin/range. A bounded LRU avoids recalculating stationary buildings. */
const footprintCache=new WeakMap<StrategyConfig,Map<number,Uint16Array>>();
export function visionFootprint(c:StrategyConfig,x:number,y:number,r:number,visible:(x:number,y:number)=>boolean):Uint16Array{
  let cache=footprintCache.get(c);if(!cache){cache=new Map();footprintCache.set(c,cache);}
  const key=x+y*c.columns+r*c.columns*c.rows,prior=cache.get(key);
  if(prior){cache.delete(key);cache.set(key,prior);return prior;}
  const cells:number[]=[];
  for(let yy=Math.max(0,y-r);yy<Math.min(c.rows,y+r+1);yy++)for(let xx=Math.max(0,x-r);xx<Math.min(c.columns,x+r+1);xx++)if(Math.abs(xx-x)+Math.abs(yy-y)<=r&&visible(xx,yy))cells.push(xx+yy*c.columns);
  const result=Uint16Array.from(cells);cache.set(key,result);if(cache.size>1024)cache.delete(cache.keys().next().value!);return result;
}
