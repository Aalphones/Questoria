import type {StrategyConfig,StrategyState,Structure,Troop} from './simulation';
import {structureFootprint} from './structure-geometry';
import type {ScenarioTrigger,ScenarioNotice} from './scenario';
import {activeUntil} from './combat-primitives';

export interface ScenarioHazard extends Record<string,unknown> {
 kind:'hazard'; hazard:'weather'|'fire'|'outage'; label:string; active_label:string; clear_label:string;
 area:{x:number;y:number;width:number;height:number}; warning_ticks:number; duration:number;
 power:number; interval_ticks?:number;
}
export interface ActiveHazard {trigger:string;action:ScenarioHazard;start:number;end:number;phase:'warning'|'active'}
const int=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const label=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=120;
/** Hazard state is a projection of already-checkpointed trigger counts and last ticks, not a second clock. */
export function validHazard(c:StrategyConfig,t:ScenarioTrigger,a:ScenarioHazard):boolean {
 const area=a.area;
 return ['weather','fire','outage'].includes(a.hazard)&&label(a.active_label)&&label(a.clear_label)&&!!area&&
  int(area.x,0,c.columns-1)&&int(area.y,0,c.rows-1)&&int(area.width,1,c.columns-area.x)&&int(area.height,1,c.rows-area.y)&&
  int(a.warning_ticks,1,1200)&&int(a.duration,1,1200)&&t.at+a.warning_ticks+a.duration<=c.duration_ticks&&
  (t.max===1||int(t.repeat,a.warning_ticks+a.duration+1,c.duration_ticks))&&
  (a.hazard==='weather'?int(a.power,1,90)&&a.interval_ticks===undefined:a.hazard==='fire'?int(a.power,1,1000)&&int(a.interval_ticks,1,a.duration):a.power===1&&a.interval_ticks===undefined);
}
export function activeHazards(c:StrategyConfig,s:StrategyState):ActiveHazard[]{
 if(!s.scenario)return [];
 return (c.scenario?.triggers??[]).flatMap(t=>{
  if(t.action.kind!=='hazard'||!(s.scenario!.triggerCounts[t.id]>0))return [];
  const start=(s.scenario!.triggerLast[t.id]??0)+t.action.warning_ticks,end=start+t.action.duration;
  return activeUntil(s.tick,end)?[{trigger:t.id,action:t.action,start,end,phase:s.tick<start?'warning' as const:'active' as const}]:[];
 });
}
export function inHazard(a:ScenarioHazard,p:{x:number;y:number}):boolean{
 return p.x>=a.area.x&&p.x<a.area.x+a.area.width&&p.y>=a.area.y&&p.y<a.area.y+a.area.height;
}
function covers(c:StrategyConfig,a:ScenarioHazard,e:Structure|Troop):boolean{
 if('ready' in e){
  const b=c.buildings.find(d=>d.id===e.type);if(!b)return false;
  const cells=structureFootprint(c,e);
  return cells.x<a.area.x+a.area.width&&cells.x+cells.columns>a.area.x&&cells.y<a.area.y+a.area.height&&cells.y+cells.rows>a.area.y;
 }
 return inHazard(a,e);
}
export function outageAt(c:StrategyConfig,s:StrategyState,b:Structure):boolean{
 return activeHazards(c,s).some(h=>h.phase==='active'&&h.action.hazard==='outage'&&covers(c,h.action,b));
}
export function weatherMoveTicks(c:StrategyConfig,s:StrategyState,u:Troop,base:number):number{
 const slow=Math.max(0,...activeHazards(c,s).filter(h=>h.phase==='active'&&h.action.hazard==='weather'&&inHazard(h.action,u)).map(h=>h.action.power));
 return Math.min(1200,Math.ceil(base*100/(100-slow)));
}
/** Damage is combined at each authored cadence; all affected entities resolve in the same combat phase. */
export function fireHits(c:StrategyConfig,s:StrategyState):Map<string,number>{
 const hits=new Map<string,number>();
 for(const h of activeHazards(c,s))if(h.phase==='active'&&h.action.hazard==='fire'&&(s.tick-h.start)%(h.action.interval_ticks ?? 1)===0){
  for(const e of [...s.structures,...s.troops])if(e.hp>0&&covers(c,h.action,e)&&!('embarkedOn' in e&&e.embarkedOn)){
   hits.set(e.id,(hits.get(e.id)??0)+h.action.power);
  }
 }
 return hits;
}
/** Notices survive resume since the canonical trigger tick is saved; no unbounded event queue. */
export function hazardNotices(c:StrategyConfig,s:StrategyState):ScenarioNotice[]{
 if(!s.scenario)return [];
 return (c.scenario?.triggers??[]).flatMap<ScenarioNotice>(t=>{
  if(t.action.kind!=='hazard'||!(s.scenario!.triggerCounts[t.id]>0))return [];
  const start=s.scenario!.triggerLast[t.id]+t.action.warning_ticks,end=start+t.action.duration,key=t.id+'-'+s.scenario!.triggerCounts[t.id];
  if(s.tick===start)return [{key:key+'-on',label:t.action.active_label,style:'warning' as const,until:Math.min(end,start+80)}];
  if(s.tick===end)return [{key:key+'-off',label:t.action.clear_label,style:'success' as const,until:end+80}];
  return [];
 });
}
