import {factionExplored,factionCells,type FactionSide} from './factions';
import {seenContains} from './large-vision';
import {isLarge} from './large-battlefield';
import {bestTacticalAttackPoint,tacticalOrder,tacticalSafeHere} from './tactics';
import {fortFor} from './terrain';
import {isOpponentLocalConfig, localBuildPriority, opponentLocalProposals, type OpponentLocalConfig} from './opponent-local';
import {structureFootprint} from './structure-geometry';
import type {Material} from '../../models/economy.types';
import type {DataObject} from '../../models/dynamic-data.types';
import {aggregate} from '../material.rules';
import {debit,type Balances} from './ledger';
import {marketPrice,settleSupplier,supplierTradeReason} from './economy';
import {canSee, factionUnlocked, factionTypeAllowed, hostile, researchForSide, advancedResearchAvailability} from './development';
import type {Command,Decision,StrategyConfig,StrategyState,Structure,Troop} from './simulation';
import {contains,type Cell} from './grid';
export interface OpponentTarget {type:string;count:number;priority:number}
export interface OpponentConfig {
  initial:Material[]; reserve:Material[]; think_ticks:number; max_buildings:number;max_units:number;build_radius:number;
  risk:number; aggression:number; building_targets?:OpponentTarget[];unit_targets?:OpponentTarget[];research_priority?:string[];trade_offers?:string[];local?:OpponentLocalConfig;
}
export interface OpponentState extends DataObject {nextThink:number;decisions:number;traded:Record<string,number>;lastAction:string|null}
export interface OpponentTradeCommand extends DataObject {kind:'opponent_trade';seq:number;site:string;offer:string}
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const list=<T>(v:unknown,max:number,check:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length<=max&&v.every(x=>obj(x)&&check(x as T));
const unique=(v:readonly string[])=>new Set(v).size===v.length;
const known=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
const distance=(a:Cell,b:Cell)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const enemy=(b:Structure|Troop,actor:FactionSide='enemy')=>b.side===actor&&b.hp>0;
const targetTypes=(v:OpponentTarget[]|undefined,type:string)=>v?.find(x=>x.type===type);
export function isOpponentConfig(c:StrategyConfig):boolean{
  const a=c.opponent;if(a===undefined)return true;if(!obj(a as unknown)||!c.starting_buildings.some(b=>b.side==='enemy'))return false;
  const amounts=(v:unknown)=>list<Material>(v,6,m=>known(c,m.resource_id)&&int(m.amount,0,100000))&&aggregate(v)!==null&&[...aggregate(v)!].every(([key,n])=>n<=c.resources.find(r=>r.id===key)!.capacity);
  return isOpponentLocalConfig(c)&&amounts(a.initial)&&amounts(a.reserve)&&int(a.think_ticks,1,200)&&int(a.max_buildings,1,40)&&int(a.max_units,0,40)&&int(a.build_radius,1,20)&&int(a.risk,0,100)&&int(a.aggression,0,100)&&
    (a.building_targets===undefined||list<OpponentTarget>(a.building_targets,12,t=>c.buildings.some(b=>b.id===t.type)&&factionTypeAllowed(c,'enemy','building',t.type)&&int(t.count,1,a.max_buildings)&&int(t.priority,1,100))&&unique(a.building_targets.map(t=>t.type)))&&
    (a.unit_targets===undefined||list<OpponentTarget>(a.unit_targets,12,t=>c.units.some(b=>b.id===t.type)&&factionTypeAllowed(c,'enemy','unit',t.type)&&int(t.count,1,a.max_units)&&int(t.priority,1,100))&&unique(a.unit_targets.map(t=>t.type)))&&
    (a.research_priority===undefined||Array.isArray(a.research_priority)&&(!a.research_priority.length||!!c.development)&&a.research_priority.length<=12&&unique(a.research_priority)&&a.research_priority.every(k=>c.research?.some(t=>t.id===k)&&(!c.development?.factions?.enemy?.research||c.development.factions.enemy.research.includes(k))))&&
    (a.trade_offers===undefined||Array.isArray(a.trade_offers)&&(!a.trade_offers.length||!!c.economy)&&a.trade_offers.length<=12&&unique(a.trade_offers)&&a.trade_offers.every(k=>c.civic?.offers.some(o=>o.id===k)&&c.economy?.prices?.some(p=>p.offer===k)));
}
export function initialOpponent(c:StrategyConfig):{opponent:OpponentState;enemyResources:Balances}{
  const initial=aggregate(c.opponent!.initial)!;return {opponent:{nextThink:c.opponent!.think_ticks,decisions:0,traded:{},lastAction:null},enemyResources:Object.fromEntries(c.resources.map(r=>[r.id,initial.get(r.id)??0]))};
}
function budget(c:StrategyConfig,s:StrategyState,costs:Material[],essential=false):boolean{
  if(!s.enemyResources)return false;const paid=debit(s.enemyResources,costs,k=>known(c,k));if(!paid.ok)return false;
  // Emergency recovery may spend the reserve, but never invent money.
  const spent=aggregate(costs)!;return essential||[...aggregate(c.opponent!.reserve)!].every(([key,n])=>!spent.get(key)||(paid.resources[key]??0)>=n);
}
function friendlyCount(s:StrategyState,type:string,kind:'building'|'unit',actor:FactionSide='enemy'):number{return kind==='building'?s.structures.filter(b=>enemy(b,actor)&&b.type===type).length:s.troops.filter(u=>enemy(u,actor)&&u.type===type).length+s.structures.filter(b=>enemy(b,actor)&&b.training===type).length;}
function desiredResources(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy'):Map<string,number>{
  const demanded=new Map<string,number>(),a=c.opponent!;const add=(m:Material)=>demanded.set(m.resource_id,Math.max(demanded.get(m.resource_id)??0,m.amount));
  a.reserve.forEach(add);for(const d of c.buildings){if(factionTypeAllowed(c,actor,'building',d.id)&&(targetTypes(a.building_targets,d.id)||d.produces||d.trains?.length))d.costs.forEach(add);}
  for(const u of c.units)if(factionTypeAllowed(c,actor,'unit',u.id)&&a.max_units>0&&(!a.unit_targets?.length||targetTypes(a.unit_targets,u.id)))u.costs.forEach(add);
  for(const t of c.research??[])if(a.research_priority?.includes(t.id)&&!researchForSide(s,actor)?.completed.includes(t.id))t.costs.forEach(add);
  return demanded;
}
function visibleEnemies(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy',observed?:Set<number>):(Structure|Troop)[]{const vision=observed??(c.factions?.vision?factionCells(c,s,actor):null);return [...s.structures,...s.troops].filter(e=>e.side!==actor&&hostile(s,actor,e.side)&&(vision?vision.has(e.y*c.columns+e.x)&&('ready' in e||!e.embarkedOn):canSee(c,s,actor,e)));}
function cells(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy'):Cell[]{const bases=s.structures.filter(b=>enemy(b,actor)),fallback=c.starting_buildings.filter(b=>b.side===actor);const anchors=bases.length?bases:fallback,visible=visibleEnemies(c,s,actor);const seen=s.development?.fog?.enemy;
  const a:Cell[]=[];if(c.scale==='large'){const found=new Set<number>(),radius=c.opponent!.build_radius;for(const b of anchors)for(let y=Math.max(0,b.y-radius);y<=Math.min(c.rows-1,b.y+radius);y++){const dx=radius-Math.abs(y-b.y);for(let x=Math.max(0,b.x-dx);x<=Math.min(c.columns-1,b.x+dx);x++){const key=y*c.columns+x;if(found.has(key)||seen&&!seenContains(seen,key))continue;found.add(key);a.push({x,y});}}}else for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++){const p={x,y};if(seen&&!seenContains(seen,y*c.columns+x))continue;if(!anchors.some(b=>distance(b,p)<=c.opponent!.build_radius))continue;a.push(p);}
  return a.sort((p,q)=>{const score=(p:Cell)=>Math.min(...anchors.map(b=>distance(b,p)))*3-(visible.length?Math.min(...visible.map(b=>distance(b,p)))*2:0);return score(p)-score(q)||p.y-q.y||p.x-q.x;});
}
function occupiedTarget(c:StrategyConfig,s:StrategyState,p:Cell,known:ReadonlySet<string>,actor:FactionSide='enemy'):boolean{return c.blocked.some(b=>distance(b,p)===0)||s.structures.some(b=>(b.side===actor||known.has(b.id))&&contains(structureFootprint(c,b),p))||s.troops.some(u=>(u.side===actor||known.has(u.id))&&distance(u,p)===0);}
function adjacentCandidates(c:StrategyConfig,s:StrategyState,target:Structure|Troop,u:Troop,known:ReadonlySet<string>,actor:FactionSide='enemy'):Cell[]{const r='ready' in target?structureFootprint(c,target):{x:target.x,y:target.y,columns:1,rows:1};const candidates:Cell[]=[];for(let x=r.x;x<r.x+r.columns;x++)candidates.push({x,y:r.y-1},{x,y:r.y+r.rows});for(let y=r.y;y<r.y+r.rows;y++)candidates.push({x:r.x-1,y},{x:r.x+r.columns,y});return candidates.filter(p=>p.x>=0&&p.x<c.columns&&p.y>=0&&p.y<c.rows&&!occupiedTarget(c,s,p,known,actor)).sort((a,b)=>distance(a,u)-distance(b,u)||a.y-b.y||a.x-b.x);}
/** Enemy trade uses the explicitly authored global-account economic profile,
 * and settles against the same finite suppliers as the player's local market. */
export function opponentTrade(c:StrategyConfig,s:StrategyState,cmd:OpponentTradeCommand):Decision{
  const a=c.opponent,o=c.civic?.offers.find(o=>o.id===cmd.offer),state=s.opponent;const deny=(reason:string):Decision=>({ok:false,reason});
  if(a?.local||!a?.trade_offers?.includes(cmd.offer)||!o||!state||!s.enemyResources||!s.economy||!c.civic||!c.economy?.prices?.some(p=>p.offer===o.id))return deny('unavailable');
  if(!s.structures.some(b=>enemy(b)&&b.id===cmd.site&&b.type===o.market&&b.ready<=s.tick)||(state.traded[o.id]??0)>=o.lots)return deny('unavailable');
  const blocked=supplierTradeReason(c,s,o);if(blocked)return deny(blocked);
  const cash=c.civic.currency,price=marketPrice(c,s,o),sign=o.direction==='import'?1:-1;const next={...s.enemyResources,[cash]:(s.enemyResources[cash]??0)-sign*price,[o.resource_id]:(s.enemyResources[o.resource_id]??0)+sign*o.amount};
  if([cash,o.resource_id].some(k=>next[k]<0||next[k]>c.resources.find(r=>r.id===k)!.capacity))return deny('insufficient');
  return {ok:true,state:{...s,enemyResources:next,economy:settleSupplier(c,s,o),opponent:{...state,traded:{...state.traded,[o.id]:(state.traded[o.id]??0)+1}}}};
}
interface Proposal {score:number;key:string;cmd:Command}
/** Chooses one legal command per think interval. All execution uses the same
 * validated command entry point as the player, with an explicit AI actor. */
export function advanceOpponent(c:StrategyConfig,s:StrategyState,apply:(s:StrategyState,cmd:Command)=>Decision,actor:FactionSide='enemy'):StrategyState{
  const a=c.opponent,ai=s.opponent;if(!a||!ai||!s.enemyResources||ai.nextThink>s.tick||s.phase!=='active')return s;
  const next={...s,opponent:{...ai,nextThink:s.tick+a.think_ticks,lastAction:null}},seq=s.sequence+1,demand=desiredResources(c,s,actor),proposals:Proposal[]=opponentLocalProposals(c,s,seq,actor);
  const vision=c.factions?.vision?factionCells(c,s,actor):undefined;const buildings=s.structures.filter(b=>enemy(b,actor)),units=s.troops.filter(b=>enemy(b,actor)),visible=visibleEnemies(c,s,actor,vision),research=researchForSide(s,actor);const knownPositions=new Set([...s.structures,...s.troops].filter(e=>e.side!==actor&&(vision?vision.has(e.y*c.columns+e.x):canSee(c,s,actor,e))).map(e=>e.id));
  const need=(key:string)=>(demand.get(key)??0)>(s.enemyResources?.[key]??0);
  // Recovery takes precedence over expansion when a necessary producer was lost.
  if(buildings.length<a.max_buildings){const allPlaces=cells(c,s,actor).filter(p=>!occupiedTarget(c,s,p,knownPositions,actor));const offset=(Math.floor(s.tick/a.think_ticks)*48)%Math.max(1,allPlaces.length);const places=[...new Map([...allPlaces.slice(0,16),...allPlaces.slice(offset,offset+48),...allPlaces.slice(0,Math.max(0,offset+48-allPlaces.length))].map(p=>[p.x+':'+p.y,p])).values()];
    for(const d of c.buildings){if(!factionTypeAllowed(c,actor,'building',d.id)||!factionUnlocked(c,s,actor,d.requires_research,d.requires_era))continue;
      const count=friendlyCount(s,d.id,'building',actor),target=targetTypes(a.building_targets,d.id),producer=d.produces&&need(d.produces.resource_id),neededFacility=c.research?.some(t=>a.research_priority?.includes(t.id)&&!research?.completed.includes(t.id)&&t.facility===d.id),neededTrain=d.trains?.some(k=>a.max_units>friendlyCount(s,k,'unit',actor)&&(!a.unit_targets?.length||targetTypes(a.unit_targets,k)));
      const recovery=!!d.produces&&!buildings.some(b=>c.buildings.find(q=>q.id===b.type)?.produces?.resource_id===d.produces!.resource_id);
      let score=localBuildPriority(c,s,d.id,actor);if(target&&count<target.count)score=Math.max(score,50+target.priority);if(recovery&&producer)score=Math.max(score,220);else if(producer&&count<2)score=Math.max(score,120);if(count===0&&(neededFacility||neededTrain))score=Math.max(score,100);if(!score||!budget(c,s,d.costs,recovery||score>=215))continue;
      for(const [index,p] of places.entries()){proposals.push({score:score-index/1000,key:'b:'+d.id+':'+index,cmd:{kind:'build',seq,type:d.id,...p}});}
    }
  }
  if(units.length+buildings.filter(b=>b.training).length<a.max_units){
    for(const b of buildings){if(b.ready>s.tick||b.training)continue;for(const type of c.buildings.find(d=>d.id===b.type)?.trains??[]){const d=c.units.find(u=>u.id===type)!;if(!factionTypeAllowed(c,actor,'unit',d.id)||!factionUnlocked(c,s,actor,d.requires_research,d.requires_era))continue;const target=targetTypes(a.unit_targets,type),count=friendlyCount(s,type,'unit',actor);if(a.unit_targets?.length&&(!target||count>=target.count))continue;const emergency=!!visible.length&&!units.length;if(!budget(c,s,d.costs,emergency))continue;proposals.push({score:emergency?210:65+(target?.priority??25),key:'t:'+b.id+':'+type,cmd:{kind:'train',seq,structure:b.id,type}});}}
  }
  for(const [index,type] of (a.research_priority??[]).entries()){const t=c.research?.find(t=>t.id===type);if(!t||advancedResearchAvailability(c,s,actor,t)||!budget(c,s,t.costs))continue;proposals.push({score:125-index,key:'r:'+type,cmd:{kind:'research',seq,type,side:actor}});}
  for(const id of a.local?[]:a.trade_offers??[]){const o=c.civic?.offers.find(o=>o.id===id);if(!o||!c.civic||o.direction==='import'&&!need(o.resource_id)||o.direction==='export'&&!need(c.civic.currency))continue;
    if(o.direction==='export'&&(s.enemyResources[o.resource_id]??0)-o.amount<(demand.get(o.resource_id)??0))continue;
    if(o.direction==='import'&&!budget(c,s,[{resource_id:c.civic.currency,amount:marketPrice(c,s,o)}]))continue;
    for(const b of buildings)if(b.ready<=s.tick&&b.type===o.market)proposals.push({score:145,key:'x:'+id+':'+b.id,cmd:{kind:'opponent_trade',seq,site:b.id,offer:o.id}});
  }
  // Terrain uses the same validated repair/gate/formation/atomic-wall commands and actor ledger.
  if(c.terrain){
    for(const b of buildings){const f=fortFor(c,b.type),d=c.buildings.find(d=>d.id===b.type);if(!f||!d||b.ready>s.tick)continue;
      if(f.repair&&b.hp<d.health*.75&&budget(c,s,f.repair.costs,true))proposals.push({score:215,key:'repair:'+b.id,cmd:{kind:'repair',seq,structure:b.id}});
      if(f.kind==='gate'){const threat=visible.some(e=>distance(e,b)<=2);if(threat&&b.open)proposals.push({score:240,key:'gate:'+b.id,cmd:{kind:'gate',seq,structure:b.id,open:false}});else if(!threat&&!b.open)proposals.push({score:125,key:'gate:'+b.id,cmd:{kind:'gate',seq,structure:b.id,open:true}});}
    }
    if(visible.length&&buildings.length<a.max_buildings){const base=buildings.find(b=>!fortFor(c,b.type))??buildings[0];if(base){const foe=[...visible].sort((a,b)=>distance(a,base)-distance(b,base))[0];const dx=Math.sign(foe.x-base.x),dy=Math.sign(foe.y-base.y),horizontal=Math.abs(foe.x-base.x)>=Math.abs(foe.y-base.y);
      for(const f of c.terrain.fortifications.filter(f=>f.kind==='wall')){const def=c.buildings.find(d=>d.id===f.building),target=targetTypes(a.building_targets,f.building);if(!def||!target||!factionTypeAllowed(c,actor,'building',f.building)||!factionUnlocked(c,s,actor,def.requires_research,def.requires_era))continue;const count=Math.min(3,target.count-friendlyCount(s,f.building,'building',actor),a.max_buildings-buildings.length);if(count<2)continue;
        const segments=Array.from({length:count},(_,i)=>({type:f.building,x:base.x+(horizontal?dx*2:i-1),y:base.y+(horizontal?i-1:dy*2)}));if(!segments.every(p=>p.x>=0&&p.x<c.columns&&p.y>=0&&p.y<c.rows&&!occupiedTarget(c,s,p,knownPositions,actor)))continue;
        const costs=segments.flatMap(()=>def.costs);if(budget(c,s,costs,true))proposals.push({score:205,key:'wall:'+f.building,cmd:{kind:'fortify',seq,segments}});
      }
    }}
    if(a.aggression>0&&visible.length&&units.filter(u=>u.x===u.targetX&&u.y===u.targetY&&!tacticalOrder(s,u)).length>=2){const group=units.filter(u=>u.x===u.targetX&&u.y===u.targetY&&!tacticalOrder(s,u)).slice(0,4);const target=visible[0],p=adjacentCandidates(c,s,target,group[0],knownPositions,actor)[0];if(p)proposals.push({score:45+a.aggression/2,key:'formation:'+target.id,cmd:{kind:'formation',seq,troops:group.map(u=>u.id),...p}});}
  }
  // Tactics: wounded units retreat to a safe own building; healthy units pursue
  // only visible foes. When no foe is visible, explore reachable unseen frontier.
  const rotation=Math.floor(s.tick/a.think_ticks)%Math.max(1,units.length);const tacticalUnits=c.scale==='large'?[...units.slice(rotation),...units.slice(0,rotation)].filter(u=>u.x===u.targetX&&u.y===u.targetY||u.hp*100<c.units.find(t=>t.id===u.type)!.health*(100-a.risk)/2).slice(0,6):units;
  for(const u of tacticalUnits){const type=c.units.find(v=>v.id===u.type)!;if(u.embarkedOn)continue;const order=tacticalOrder(s,u),threshold=c.tactics?.bot_retreat_hp_percent??(100-a.risk)/2,retreat=u.hp*100<type.health*threshold;
    if(c.tactics){
      if(order?.kind==='retreat')continue;
      if(retreat){if(order?.kind==='hold'&&tacticalSafeHere(c,s,u)&&!visible.some(v=>distance(v,u)<=3))continue;
        proposals.push({score:250,key:'retreat:'+u.id,cmd:{kind:'stance',seq,troops:[u.id],stance:'retreat'}});continue;}
      if(order?.kind==='defend'||order?.kind==='escort')continue;
      if(u.x!==u.targetX||u.y!==u.targetY)continue;
      if(a.aggression>0&&visible.length){const p=bestTacticalAttackPoint(c,s,u,visible);if(p&&(p.x!==u.x||p.y!==u.y||(p.level??0)!==(u.level??0)))proposals.push({score:45+a.aggression/2,key:'cover:'+u.id,cmd:{kind:'move',seq,troop:u.id,x:p.x,y:p.y,...(c.terrain?{level:p.level??0}:{})}});continue;}
      if(a.aggression===0&&visible.length&&!order){proposals.push({score:60,key:'defend:'+u.id,cmd:{kind:'stance',seq,troops:[u.id],stance:'defend'}});continue;}
    }
    if(u.x!==u.targetX||u.y!==u.targetY)continue;
    if(retreat&&buildings.some(b=>distance(b,u)<=2)&&!visible.some(v=>distance(v,u)<=3))continue;
    const targets=retreat?[...buildings].sort((x,y)=>distance(u,x)-distance(u,y)):visible.filter(v=>distance(u,v)>type.range).sort((x,y)=>distance(u,x)-distance(u,y));
    if(retreat||a.aggression>0){for(const [i,target] of (isLarge(c)?targets.slice(0,8):targets).entries())for(const [j,p] of (isLarge(c)?adjacentCandidates(c,s,target,u,knownPositions,actor).slice(0,8):adjacentCandidates(c,s,target,u,knownPositions,actor)).entries())proposals.push({score:(retreat?250:35+a.aggression/2)-i/10-j/100,key:'m:'+u.id+':'+i+':'+j,cmd:{kind:'move',seq,troop:u.id,...p}});}
    if(!retreat&&a.aggression>0&&!visible.length&&c.factions?.vision){
      const frontier:Cell[]=[];for(let radius=1;radius<=Math.max(c.columns,c.rows)&&frontier.length<12;radius++)for(let dx=-radius;dx<=radius&&frontier.length<12;dx++){const dy=radius-Math.abs(dx);for(const y of new Set([u.y-dy,u.y+dy])){const p={x:u.x+dx,y};if(p.x<0||p.y<0||p.x>=c.columns||p.y>=c.rows||factionExplored(c,s,actor,p.x,p.y)||occupiedTarget(c,s,p,knownPositions,actor))continue;frontier.push(p);}}
      for(const [i,p] of frontier.entries())proposals.push({score:15-i/100,key:'f:'+u.id+':'+i,cmd:{kind:'move',seq,troop:u.id,...p}});
    }
    if(!retreat&&a.aggression>0&&!visible.length&&s.development?.fog){const seen=s.development.fog.enemy;const frontier:Cell[]=[];for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)if(!seenContains(seen,y*c.columns+x)&&!occupiedTarget(c,s,{x,y},knownPositions,actor))frontier.push({x,y});frontier.sort((a,b)=>distance(a,u)-distance(b,u)||a.y-b.y||a.x-b.x);for(const [i,p] of frontier.slice(0,12).entries())proposals.push({score:15-i/100,key:'e:'+u.id+':'+i,cmd:{kind:'move',seq,troop:u.id,...p}});}
  }
  proposals.sort((a,b)=>b.score-a.score||(a.key<b.key?-1:a.key>b.key?1:0));
  // Bounded validation work each planning step. Invalid placements fail atomically.
  for(const p of proposals.slice(0,200)){const result=apply(next,p.cmd);if(result.ok){const state=result.state;return {...state,opponent:{...state.opponent!,decisions:ai.decisions+1,lastAction:p.cmd.kind}};}}
  return next;
}
export function readOpponent(value:unknown,resources:unknown,c?:StrategyConfig,large=false):boolean{
  if(!obj(value)||!obj(resources)||Object.keys(resources).length>6||!Object.entries(resources).every(([k,n])=>id(k)&&int(n,0,100000)&&(!c||!!c.resources.some(r=>r.id===k&&n<=r.capacity))))return false;
  return int(value['nextThink'],0,large?12200:6200)&&int(value['decisions'],0,large?12000:6000)&&(value['lastAction']===null||id(value['lastAction']))&&obj(value['traded'])&&Object.keys(value['traded']).length<=12&&Object.entries(value['traded']).every(([k,n])=>id(k)&&int(n,0,100))&&(!c||!!c.opponent);
}
