import {validHazard,hazardNotices,type ScenarioHazard} from './scenario-hazards';
import {resolvedMembers,battleOutcome} from './combat-primitives';
import {factionExploredCount,validFactionSide,type FactionSide} from './factions';
import {seenCount,type SeenTerrain} from './large-vision';
import {initialCombatUnit} from './terrain-combat';
import {isEmbarked} from './terrain';
import type {DataObject} from '../../models/dynamic-data.types';
import type {Cell} from './grid';
import type {StrategyConfig,StrategyState} from './simulation';
import {population} from './civic';

type Side=FactionSide;
export type Objective =
 | {id:string;label:string;kind:'all'|'any'|'sequence';items:string[]}
 | {id:string;label:string;kind:'stockpile'|'population'|'delivery'|'production'|'explored'|'time';amount:number;resource?:string;site?:string}
 | {id:string;label:string;kind:'alive'|'destroyed';entity:string}
 | {id:string;label:string;kind:'defeat';side:Side}
 | {id:string;label:string;kind:'research'|'era';target:string}
 | {id:string;label:string;kind:'occupy';side:Side;area:{x:number;y:number;width:number;height:number};amount:number}
 | {id:string;label:string;kind:'arrive';entity:string;area:{x:number;y:number;width:number;height:number}}
 | {id:string;label:string;kind:'waves_resolved';triggers:string[];amount:number}
 | {id:string;label:string;kind:'production_window';resource:string;site:string;start_tick:number;end_tick:number;amount:number}
 | {id:string;label:string;kind:'deadline';item:string;end_tick:number}
 | {id:string;label:string;kind:'score';items:{goal:string;points:number}[];amount:number}
 | {id:string;label:string;kind:'hold';item:string;amount:number;interruption:'reset'|'pause'};
export type TriggerAction =
 | {kind:'announce';label:string;duration:number;style:'warning'|'success'|'info'}
 | {kind:'block';cells:Cell[];duration:number;label:string}
 | {kind:'grant';resource:string;amount:number;label:string}
 | {kind:'reinforce';type:string;side:Side;at:Cell;label:string}
 | ScenarioHazard;
export interface ScenarioTrigger {id:string;at:number;condition?:string;repeat?:number;max:number;action:TriggerAction}
export interface ScenarioDefinition {
  goals:Objective[];win:string;lose?:string;
  simultaneous?:'draw'|'win'|'lose';triggers?:ScenarioTrigger[];
}
export interface ObjectiveProgress extends DataObject {value:number;complete:boolean}
export interface ScenarioBlock extends DataObject,Cell {until:number}
export interface ScenarioNotice extends DataObject {key:string;label:string;style:'warning'|'success'|'info';until:number}
export type ScenarioState = DataObject & {
  goals:Record<string,ObjectiveProgress>;triggerCounts:Record<string,number>;triggerLast:Record<string,number>;
  blocked: ScenarioBlock[];
  notices: ScenarioNotice[];
  spawned?:Record<string,string[]>;
  productionBaseline?:Record<string,number>;
}
interface DevSelector {eras?:{player?:string|null};fog?:{player?:SeenTerrain}}
interface ProductionSelector {produced?:Record<string,Record<string,number>>}
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const label=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=120;
const side=(c:StrategyConfig,v:unknown):v is Side=>validFactionSide(v)&&(c.factions?c.factions.parties.some(p=>p.side===v):v==='player'||v==='enemy');
const point=(c:StrategyConfig,p:unknown):p is Cell=>object(p)&&integer(p['x'],0,c.columns-1)&&integer(p['y'],0,c.rows-1);
const rows=<T>(v:unknown,min:number,max:number,check:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(x=>object(x)&&check(x as T));
export function isScenarioConfig(c:StrategyConfig):boolean {
  const d=c.scenario;if(d===undefined)return true;
  if(!object(d)||!Array.isArray(d.goals)||d.goals.length<1||d.goals.length>32||
    !d.goals.every(g=>object(g)&&id(g.id)&&label(g.label))||new Set(d.goals.map(g=>g.id)).size!==d.goals.length)return false;
  const known=(key:unknown)=>d.goals.some(g=>g.id===key);
  const resource=(key:unknown)=>c.resources.some(r=>r.id===key);
  const entity=(key:unknown)=>[...c.starting_buildings,...c.starting_units].some(e=>e.id===key);
  const site=(key:unknown)=>c.starting_buildings.some(b=>b.id===key);
  if(!known(d.win)||(d.lose!==undefined&&!known(d.lose))||
    (d.simultaneous!==undefined&&!['draw','win','lose'].includes(d.simultaneous)))return false;
  const refs=(g:Objective):string[]=>g.kind==='all'||g.kind==='any'||g.kind==='sequence'?g.items:g.kind==='hold'||g.kind==='deadline'?[g.item]:g.kind==='score'?g.items.map(i=>i.goal):[];
  for(const g of d.goals){
    switch(g.kind){
      case 'all': case 'any': case 'sequence':
        if(!Array.isArray(g.items)||g.items.length<1||g.items.length>12||new Set(g.items).size!==g.items.length||!g.items.every(known))return false;
        break;
      case 'hold': if(!known(g.item)||!integer(g.amount,1,c.duration_ticks)||!['reset','pause'].includes(g.interruption))return false; break;
      case 'stockpile': if(!resource(g.resource)||!integer(g.amount,1,c.resources.find(r=>r.id===g.resource)!.capacity))return false;break;
      case 'delivery': case 'production': if(!c.logistics||g.kind==='production'&&!c.economy&&!c.logistics.track_production||!resource(g.resource)||!site(g.site)||!integer(g.amount,1,100000))return false;break;
      case 'population': if(!c.civic||!integer(g.amount,1,4000))return false;break;
      case 'time': if(!integer(g.amount,1,c.duration_ticks))return false;break;
      case 'explored': if(!(c.development?.fog||c.factions?.vision)||!integer(g.amount,1,c.columns*c.rows))return false;break;
      case 'alive':case 'destroyed': if(!entity(g.entity))return false;break;
      case 'defeat': if(!side(c,g.side))return false;break;
      case 'research': if(!c.research?.some(t=>t.id===g.target))return false;break;
      case 'era': if(!c.development?.eras?.some(era=>era.id===g.target))return false;break;
      case 'arrive':
        if(!c.starting_units.some(u=>u.id===g.entity)||!point(c,g.area)||!integer(g.area.width,1,c.columns-g.area.x)||!integer(g.area.height,1,c.rows-g.area.y))return false;
        break;
      case 'waves_resolved': {
        const t=Array.isArray(d.triggers)?d.triggers:[];
        if(!Array.isArray(g.triggers)||!g.triggers.length||g.triggers.length>20||new Set(g.triggers).size!==g.triggers.length||!g.triggers.every(id=>t.some(x=>object(x)&&x.id===id&&x.action?.kind==='reinforce'))||!integer(g.amount,1,t.filter(x=>object(x)&&g.triggers.includes(x.id)).reduce((sum,x)=>sum+x.max,0)))return false;
        break;
      }
      case 'production_window': if(!c.logistics||!c.economy&&!c.logistics.track_production||!resource(g.resource)||!site(g.site)||!integer(g.amount,1,100000)||!integer(g.start_tick,0,c.duration_ticks-1)||!integer(g.end_tick,g.start_tick+1,c.duration_ticks))return false;break;
      case 'deadline': if(!known(g.item)||!integer(g.end_tick,1,c.duration_ticks))return false;break;
      case 'score': if(!rows<{goal:string;points:number}>(g.items,1,12,i=>known(i.goal)&&integer(i.points,1,1000))||new Set(g.items.map(i=>i.goal)).size!==g.items.length||!integer(g.amount,1,g.items.reduce((sum,i)=>sum+i.points,0)))return false;break;
      case 'occupy':
        if(!side(c,g.side)||!point(c,g.area)||!integer(g.area.width,1,c.columns-g.area.x)||!integer(g.area.height,1,c.rows-g.area.y)||!integer(g.amount,1,40))return false;
        break;
      default:return false;
    }
  }
  const visiting=new Set<string>(),done=new Set<string>();
  const check=(key:string):boolean=>{
    if(visiting.has(key))return false;if(done.has(key))return true;
    visiting.add(key);const g=d.goals.find(g=>g.id===key)!;
    if(!refs(g).every(check))return false;visiting.delete(key);done.add(key);return true;
  };
  if(!d.goals.every(g=>check(g.id)))return false;
  const triggers=d.triggers??[];
  if(!rows<ScenarioTrigger>(triggers,0,20,t=>{
    if(!id(t.id)||!integer(t.at,1,c.duration_ticks)||(t.condition!==undefined&&!known(t.condition))||
      !integer(t.max,1,20)||(t.max>1&&!integer(t.repeat,1,c.duration_ticks))||!object(t.action)||!label(t.action.label))return false;
    const a=t.action;
    if(a.kind==='hazard')return validHazard(c,t,a);
    if(a.kind==='announce')return integer(a.duration,1,1200)&&['warning','success','info'].includes(a.style);
    if(a.kind==='block')return rows<Cell>(a.cells,1,64,p=>point(c,p))&&new Set(a.cells.map(p=>p.x+':'+p.y)).size===a.cells.length&&integer(a.duration,1,1200);
    if(a.kind==='grant')return resource(a.resource)&&integer(a.amount,1,c.resources.find(r=>r.id===a.resource)!.capacity);
    return a.kind==='reinforce'&&c.units.some(u=>u.id===a.type)&&side(c,a.side)&&point(c,a.at);
  })||new Set(triggers.map(t=>t.id)).size!==triggers.length)return false;
  return true;
}
export function initialScenario(c:StrategyConfig):ScenarioState{
  return {goals:Object.fromEntries(c.scenario!.goals.map(g=>[g.id,{value:0,complete:false}])),
    triggerCounts:{},triggerLast:{},blocked:[],notices:[],
    ...(c.scenario!.goals.some(g=>g.kind==='waves_resolved')?{spawned:{}}:{}),
    ...(c.scenario!.goals.some(g=>g.kind==='production_window')?{productionBaseline:Object.fromEntries(c.scenario!.goals.filter(g=>g.kind==='production_window'&&g.start_tick===0).map(g=>[g.id,0]))}:{})};
}
export function scenarioCellBlocked(s:StrategyState,p:Cell):boolean {
  return !!s.scenario?.blocked.some(b=>b.x===p.x&&b.y===p.y&&b.until>s.tick);
}
export function updateGoals(c:StrategyConfig,s:StrategyState):ScenarioState {
  const old=s.scenario!,goals:Record<string,ObjectiveProgress>={};
  const entities=[...s.structures,...s.troops];
  const baseline=old.productionBaseline&&{...old.productionBaseline};
  const dev=(s as unknown as {development?:DevSelector}).development;
  const production=(s.logistics as unknown as ProductionSelector|undefined)?.produced;
  const resolve=(key:string):ObjectiveProgress=>{
    if(goals[key])return goals[key];
    const g=c.scenario!.goals.find(g=>g.id===key)!;
    const before=old.goals[key]??{value:0,complete:false};
    let value=0,target=1;
    switch(g.kind){
      case 'all':value=g.items.filter(i=>resolve(i).complete).length;target=g.items.length;break;
      case 'any':value=g.items.filter(i=>resolve(i).complete).length;break;
      case 'sequence':
        value=before.value;target=g.items.length;
        // Only one step per tick; later conditions cannot skip earlier ones.
        if(value<target&&resolve(g.items[value]).complete)value++;
        break;
      case 'hold':target=g.amount;value=resolve(g.item).complete?Math.min(target,before.value+1):g.interruption==='pause'?before.value:0;break;
      case 'stockpile':value=s.resources[g.resource!]??0;target=g.amount;break;
      case 'delivery':value=s.logistics?.delivered[g.site!]?.[g.resource!]??0;target=g.amount;break;
      case 'production':value=production?.[g.site!]?.[g.resource!]??0;target=g.amount;break;
      case 'population':value=population(s);target=g.amount;break;
      case 'time':value=s.tick;target=g.amount;break;
      case 'explored':value=s.factions?factionExploredCount(s,'player'):seenCount(dev?.fog?.player);target=g.amount;break;
      case 'alive':value=entities.some(e=>e.id===g.entity&&e.hp>0)?1:0;break;
      case 'destroyed':value=entities.some(e=>e.id===g.entity&&e.hp>0)?0:1;break;
      case 'defeat':value=entities.some(e=>e.side===g.side&&e.hp>0)?0:1;break;
      case 'research':value=s.research?.completed.includes(g.target)?1:0;break;
      case 'era':value=dev?.eras?.player===g.target?1:0;break;
      case 'arrive':value=before.complete||s.troops.some(u=>u.id===g.entity&&u.hp>0&&!isEmbarked(u)&&u.x>=g.area.x&&u.x<g.area.x+g.area.width&&u.y>=g.area.y&&u.y<g.area.y+g.area.height)?1:0;break;
      case 'waves_resolved':target=g.amount;value=resolvedMembers(g.triggers.flatMap(t=>old.spawned?.[t]??[]),new Set(entities.filter(e=>e.hp>0).map(e=>e.id)));break;
      case 'production_window': {
        target=g.amount;
        if(s.tick<g.start_tick)break;
        const total=production?.[g.site]?.[g.resource]??0;
        if(baseline&&baseline[g.id]===undefined)baseline[g.id]=total;
        value=s.tick>g.end_tick?before.value:Math.max(0,total-(baseline?.[g.id]??total));
        break;
      }
      case 'deadline':value=before.complete||s.tick<=g.end_tick&&resolve(g.item).complete?1:0;break;
      case 'score':value=g.items.reduce((sum,i)=>sum+(resolve(i.goal).complete?i.points:0),0);target=g.amount;break;
      case 'occupy':value=s.troops.filter(u=>u.side===g.side&&u.hp>0&&!isEmbarked(u)&&u.x>=g.area.x&&u.x<g.area.x+g.area.width&&u.y>=g.area.y&&u.y<g.area.y+g.area.height).length;target=g.amount;break;
    }
    const progress={value:Math.min(value,target),complete:value>=target};goals[key]=progress;return progress;
  };
  for(const g of c.scenario!.goals)resolve(g.id);
  return {...old,goals,...(baseline?{productionBaseline:baseline}:{})};
}
export function advanceScenario(c:StrategyConfig,s:StrategyState,canSpawn:(state:StrategyState,p:Cell,type:string,side:Side)=>boolean,entityLimit:number):StrategyState {
  if(!c.scenario||!s.scenario)return s;
  const previous=s.scenario;
  const scenario=updateGoals(c,s);
  const next={...s,scenario:{...scenario,triggerCounts:{...scenario.triggerCounts},triggerLast:{...scenario.triggerLast},
    blocked:scenario.blocked.filter(b=>b.until>s.tick),notices:[...scenario.notices.filter(n=>n.until>s.tick),...hazardNotices(c,s)].slice(-8),...(scenario.spawned?{spawned:{...scenario.spawned}}:{})}};
  let units=s.troops,resources=s.resources,nextId=s.nextId;
  for(const trigger of c.scenario.triggers??[]){
    const count=previous.triggerCounts[trigger.id]??0,last=previous.triggerLast[trigger.id]??0;
    if(count>=trigger.max||s.tick<trigger.at||(count>0&&s.tick-last<(trigger.repeat??1))||
      (trigger.condition!==undefined&&!scenario.goals[trigger.condition]?.complete))continue;
    const a=trigger.action,key=trigger.id+'-'+count;
    if(a.kind==='hazard'&&s.tick+a.warning_ticks+a.duration>c.duration_ticks)continue;
    if(a.kind==='reinforce'){
      const model=c.units.find(u=>u.id===a.type)!;
      if(units.length+s.structures.length>=entityLimit||entityLimit===300&&units.length>=200||!canSpawn({...next,troops:units,nextId},a.at,a.type,a.side))continue;
      const uid='spawn-'+nextId++;
      if([...units,...s.structures].some(e=>e.id===uid))continue;
      if(next.scenario.spawned&&c.scenario.goals.some(g=>g.kind==='waves_resolved'&&g.triggers.includes(trigger.id)))next.scenario.spawned[trigger.id]=[...(next.scenario.spawned[trigger.id]??[]),uid];
      units=[...units,{id:uid,type:a.type,side:a.side,...a.at,hp:model.health,moveReady:s.tick,attackReady:s.tick,targetX:a.at.x,targetY:a.at.y,...(c.terrain?{level:0 as const,targetLevel:0 as const}:{}),...initialCombatUnit(c,a.type)}];
    }else if(a.kind==='grant'){
      const maximum=c.resources.find(r=>r.id===a.resource)!.capacity;
      if((resources[a.resource]??0)+a.amount>maximum)continue;
      resources={...resources,[a.resource]:(resources[a.resource]??0)+a.amount};
    }else if(a.kind==='block'){
      const cells=new Map(next.scenario.blocked.map(b=>[b.x+':'+b.y,b]));
      for(const cell of a.cells){const k=cell.x+':'+cell.y;
        cells.set(k,{...cell,until:Math.max(cells.get(k)?.until??0,s.tick+a.duration)});}
      if(cells.size>128)continue;next.scenario.blocked=[...cells.values()];
    }
    if(a.kind==='hazard'){
      next.scenario.notices=[...next.scenario.notices,{key,label:a.label,style:'warning' as const,until:s.tick+a.warning_ticks}].slice(-8);
    }else if(next.scenario.notices.length<8)next.scenario.notices.push({key,label:a.label,style:a.kind==='announce'?a.style:a.kind==='block'?'warning':'info',until:s.tick+(a.kind==='announce'?a.duration:80)});
    next.scenario.triggerCounts[trigger.id]=count+1;next.scenario.triggerLast[trigger.id]=s.tick;
  }
  return {...next,troops:units,resources,nextId};
}
export function scenarioResult(c:StrategyConfig,s:StrategyState):'won'|'lost'|'draw'|null{
  if(!c.scenario||!s.scenario)return null;
  const win=s.scenario.goals[c.scenario.win]?.complete,lose=c.scenario.lose?s.scenario.goals[c.scenario.lose]?.complete:false;
  return battleOutcome(!!win,!!lose,c.scenario.simultaneous);
}
export function readScenario(raw:unknown,c?:StrategyConfig,large=false):raw is ScenarioState {
  if(!object(raw))return false;
  const v=raw as unknown as ScenarioState;
  const counts=(value:unknown,max:number)=>object(value)&&Object.keys(value).length<=20&&Object.entries(value).every(([key,n])=>id(key)&&integer(n,0,max));
  const expectedWaves=c?.scenario?.goals.filter(g=>g.kind==='waves_resolved').flatMap(g=>g.triggers);
  const expectedWindows=c?.scenario?.goals.filter(g=>g.kind==='production_window').map(g=>g.id);
  if(v.spawned!==undefined){
    if(!object(v.spawned)||Object.keys(v.spawned).length>20||!Object.entries(v.spawned).every(([key,ids])=>id(key)&&Array.isArray(ids)&&ids.length===(v.triggerCounts?.[key]??0)&&ids.length<=20&&ids.every(i=>typeof i==='string'&&/^spawn-[1-9][0-9]{0,6}$/.test(i))&&(!c||expectedWaves?.includes(key)))||new Set(Object.values(v.spawned).flat()).size!==Object.values(v.spawned).flat().length)return false;
  }else if(expectedWaves?.length)return false;
  if(expectedWaves?.some(key=>(v.triggerCounts?.[key]??0)!==(v.spawned?.[key]?.length??0)))return false;
  if(v.productionBaseline!==undefined){
    if(!object(v.productionBaseline)||Object.keys(v.productionBaseline).length>32||!Object.entries(v.productionBaseline).every(([key,n])=>id(key)&&integer(n,0,100000)&&(!c||expectedWindows?.includes(key))))return false;
  }else if(expectedWindows?.length)return false;
  return object(v.goals)&&Object.keys(v.goals).length<=32&&Object.entries(v.goals).every(([key,p])=>id(key)&&object(p)&&integer(p.value,0,100000)&&typeof p.complete==='boolean'&&(!c||!!c.scenario?.goals.some(g=>g.id===key)))&&
    counts(v.triggerCounts,20)&&counts(v.triggerLast,large?12000:6000)&&rows<ScenarioBlock>(v.blocked,0,128,b=>integer(b.x,0,c?c.columns-1:127)&&integer(b.y,0,c?c.rows-1:127)&&integer(b.until,1,large?13200:7200))&&
    rows<ScenarioState['notices'][number]>(v.notices,0,8,n=>typeof n.key==='string'&&n.key.length<=64&&label(n.label)&&integer(n.until,1,large?13200:7200)&&['warning','info','success'].includes(n.style))&&(!c||!!c.scenario);
}
