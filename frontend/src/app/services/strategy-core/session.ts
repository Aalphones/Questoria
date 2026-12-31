import type {StrategyCampaign} from './campaign';
import { advanceStrategy, command, initialStrategy, readStrategySnapshot, restoreStrategy, strategyBatch,
  type Command, type StrategyConfig, type StrategyState } from './simulation';

export type StrategyFlow = {readonly mode:'realtime'} |
  {readonly mode:'turn_based';readonly ticks_per_round:number;readonly action_budget:number};

export function isStrategyFlow(value:unknown):value is StrategyFlow{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as Record<string,unknown>,n=(x:unknown,a:number,b:number)=>Number.isInteger(x)&&Number(x)>=a&&Number(x)<=b;
  return v['mode']==='realtime'?Object.keys(v).length===1:
    v['mode']==='turn_based'&&Object.keys(v).length===3&&n(v['ticks_per_round'],1,400)&&n(v['action_budget'],1,40);
}
export function roundOf(c:StrategyConfig,s:StrategyState):number{
  return c.flow?.mode==='turn_based'?Math.floor(s.tick/c.flow.ticks_per_round)+1:0;
}
export function actionsLeft(c:StrategyConfig,s:StrategyState):number{
  if(c.flow?.mode!=='turn_based')return Number.MAX_SAFE_INTEGER;
  const start=Math.floor(s.tick/c.flow.ticks_per_round)*c.flow.ticks_per_round;
  return Math.max(0,c.flow.action_budget-s.history.filter(m=>m.tick>=start).reduce((n,m)=>n+(m.kind==='build_batch'?m.points.length:m.kind==='building_demolish_batch'?m.structures.length:1),0));
}
export function atPlanningTick(c:StrategyConfig,s:StrategyState):boolean{
  return c.flow?.mode!=='turn_based'||s.tick%c.flow.ticks_per_round===0;
}
export function nextWorldRound(c:StrategyConfig,s:StrategyState,observe?:(state:StrategyState)=>void):StrategyState{
  if(c.flow?.mode!=='turn_based'||s.phase!=='active'||!atPlanningTick(c,s))return s;
  return strategyBatch(c,s,Math.min(c.flow.ticks_per_round,c.duration_ticks-s.tick),observe);
}
/** Only the existing deterministic primitives change the game. UI, wall time and camera cannot change progress. */
export function strategyCursor(raw:string):number{
  const s=readStrategySnapshot(raw);return s?s.tick+s.sequence:-1;
}
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?
  Object.fromEntries(Object.keys(v as object).sort().map(k=>[k,canonical((v as Record<string,unknown>)[k])])):v;
const same=(a:unknown,b:unknown):boolean=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const gameState=(s:StrategyState)=>({...s,view:null});

/** An untrusted next checkpoint must continue the current authoritative local journal,
 * never replace history, jump time or substitute a fresh match. */
export function continueStrategy(c:StrategyConfig,beforeRaw:string,afterRaw:string):StrategyState|null{
  const before=readStrategySnapshot(beforeRaw,c),after=readStrategySnapshot(afterRaw,c);
  if(!before||!after||before.phase!=='active'||after.tick<before.tick||after.sequence<before.sequence||
    !before.history.every((entry,i)=>same(entry,after.history[i])))return null;
  const delta=after.tick-before.tick,commands=after.sequence-before.sequence;
  if(commands>1||delta>0&&commands>0)return null; // one atomic command OR one batch
  if(commands===0&&delta===0)return same(gameState(before),gameState(after))?after:null; // view-only
  if(c.flow?.mode==='turn_based'){
    if(!atPlanningTick(c,before))return null;
    if(delta>0){
      const expected=nextWorldRound(c,before);
      return same(gameState(expected),gameState(after))?after:null;
    }
  }else if(delta>20)return null;
  let state=before;
  for(const entry of after.history.slice(before.history.length)){
    if(entry.tick!==state.tick)return null;
    const {tick,...cmd}=entry;void tick;
    const applied=command(c,state,cmd as Command);if(!applied.ok)return null;state=applied.state;
  }
  while(state.tick<after.tick&&state.phase==='active'){const next=advanceStrategy(c,state);if(next===state)return null;state=next;}
  return same(gameState(state),gameState(after))?after:null;
}
export const startStrategy=(c:StrategyConfig,prior?:StrategyCampaign):string=>JSON.stringify(initialStrategy(c,prior));
export function verifiedStrategyResult(c:StrategyConfig,replay:string,prior?:StrategyCampaign):'win'|'loss'|'draw'|null{
  const s=restoreStrategy(c,replay,prior);
  if(!s||s.phase==='active')return null;
  return c.sandbox||String(s.phase)==='draw'?'draw':s.phase==='won'?'win':'loss';
}
