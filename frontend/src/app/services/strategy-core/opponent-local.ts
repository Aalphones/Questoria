import {terrainProjection} from './navigation-config';
import type {FactionSide} from './factions';
import {resolveCarrierCollapse} from './terrain';
import type {DataObject} from '../../models/dynamic-data.types';
import type {StrategyConfig,StrategyState,Structure,Decision,Command} from './simulation';
import {advanceLogistics,initialLogistics,isLogisticsConfig,logisticsCommand,readLogistics,reservedInbound,freeSpace,logisticsRouteStatus,type LogisticsState,type RouteDefinition,type RoutePlan} from './logistics';
import {advanceCivic,housingFor,initialCivic,readCivic,tradeCommand,tradeReason,type CivicState} from './civic';
import {advanceEconomy,assignWorkforce,effectiveHousing,initialEconomy,jobFor,marketPrice,readEconomy,reconcileEconomy,workforce,type EconomyState} from './economy';
import {aggregate} from '../material.rules';
import {factionUnlocked,factionTypeAllowed,researchForSide} from './development';
export interface OpponentLocalConfig {starting_routes?:RouteDefinition[];plans?:RoutePlan[];max_carriers?:number}
export type OpponentLocalState=DataObject & {logistics:LogisticsState;civic?:CivicState;economy?:EconomyState};
const switchSide=(side:FactionSide,actor:FactionSide='enemy'):'player'|'enemy'=>side===actor?'player':'enemy';
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
/** Same catalogs and same simulation functions, viewed from the opponent's ownership.
 * External supplier stocks stay in the one shared economy, never cloned into a second treasury. */
export function localOpponentConfig(c:StrategyConfig,actor:FactionSide='enemy'):StrategyConfig{
  const local=c.opponent!.local!;
  return terrainProjection({...c,factions:undefined,opponent:undefined,goal:{kind:'defeat'},starting_buildings:c.starting_buildings.map(b=>{const {stock,...rest}=b;return {...rest,side:switchSide(b.side,actor),...(b.side===actor&&stock!==undefined?{stock}:{})};}),starting_units:c.starting_units.map(u=>({...u,side:switchSide(u.side,actor)})),logistics:{...c.logistics!,starting_routes:local.starting_routes??[],plans:local.plans,max_carriers:local.max_carriers??c.logistics!.max_carriers}},c);
}
export function isOpponentLocalConfig(c:StrategyConfig):boolean{
  const local=c.opponent?.local;if(local===undefined)return true;// PHP associative decoding of an empty authored object may serialize it as [];
  // accept only the empty legacy array, not arbitrary malformed lists.
  if((!obj(local as unknown)&&!(Array.isArray(local)&&local.length===0))||!c.logistics)return false;
  return isLogisticsConfig(localOpponentConfig(c));
}
function actorView(s:StrategyState,l:OpponentLocalState,actor:FactionSide='enemy'):StrategyState{
  return {...s,factions:undefined,opponent:undefined,opponentLocal:undefined,structures:s.structures.map(b=>({...b,side:switchSide(b.side,actor)})),troops:s.troops.map(u=>({...u,side:switchSide(u.side,actor)})),resources:s.enemyResources??{},logistics:l.logistics,civic:l.civic,economy:l.economy?{...l.economy,suppliers:s.economy?.suppliers??{}}:undefined};
}
export function opponentLocalView(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy'):{config:StrategyConfig;state:StrategyState}|null{
  return c.opponent?.local&&s.opponentLocal?{config:localOpponentConfig(c,actor),state:actorView(s,s.opponentLocal,actor)}:null;
}
function remember(s:StrategyState,view:StrategyState):StrategyState{
  const economy=view.economy,suppliers=economy?.suppliers;const logistics=view.logistics!;const produced=logistics.produced?Object.fromEntries(Object.entries(logistics.produced).filter(([id])=>!id.startsWith('spawn-')||view.structures.some(b=>b.id===id&&b.side==='player'))):undefined;
  return {...s,enemyResources:view.resources,opponentLocal:{logistics:{...logistics,...(produced?{produced}:{})},...(view.civic?{civic:view.civic}:{}),...(economy?{economy:{...economy,suppliers:{}}}:{})},...(s.economy&&suppliers?{economy:{...s.economy,suppliers}}:{})};
}
export function initialOpponentLocal(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy'):OpponentLocalState{
  const cfg=localOpponentConfig(c,actor),l:OpponentLocalState={logistics:initialLogistics(cfg),...(cfg.civic?{civic:initialCivic(cfg)}:{})};
  if(cfg.economy)l.economy={...initialEconomy(cfg,actorView(s,l,actor)),suppliers:{}};
  return l;
}
export function advanceOpponentLocal(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy'):StrategyState{
  const scope=opponentLocalView(c,s,actor);if(!scope)return s;const cfg=scope.config;let v=scope.state;
  if(v.economy)v={...v,...advanceEconomy(cfg,v)};
  if(cfg.terrain)resolveCarrierCollapse(cfg,v);
  v={...v,logistics:advanceLogistics(cfg,v)!};
  if(v.civic){v={...v,...advanceCivic(cfg,v)};if(v.economy)v.economy=reconcileEconomy(cfg,v);}
  return remember(s,v);
}
export function applyOpponentLocal(c:StrategyConfig,s:StrategyState,cmd:Command,actor:FactionSide='enemy'):Decision{
  const scope=opponentLocalView(c,s,actor);if(!scope)return {ok:false,reason:'unavailable'};const cfg=scope.config,v=scope.state;
  if(cmd.kind==='route'||cmd.kind==='cancel_route'||cmd.kind==='itinerary'){const result=logisticsCommand(cfg,v,{...cmd,seq:(s.opponent?.decisions??0)+1});return result.ok?{ok:true,state:remember(s,{...v,logistics:result.logistics})}:result;}
  if(cmd.kind==='workforce'){const result=assignWorkforce(cfg,v,cmd);return result.ok?{ok:true,state:remember(s,{...v,economy:result.economy})}:result;}
  if(cmd.kind==='trade'){if(!c.opponent?.trade_offers?.includes(cmd.offer))return {ok:false,reason:'unavailable'};const result=tradeCommand(cfg,v,cmd);return result.ok?{ok:true,state:remember(s,result.state)}:result;}
  return {ok:false,reason:'unknown'};
}
export function readOpponentLocal(value:unknown,c?:StrategyConfig,actor:FactionSide='enemy',large=false):value is OpponentLocalState{
  if(!obj(value))return false;const l=value as unknown as OpponentLocalState,cfg=c?.opponent?.local?localOpponentConfig(c,actor):undefined;
  if(c&&!cfg)return false;
  return readLogistics(l.logistics,cfg,large)&&(l.civic!==undefined?readCivic(l.civic,cfg,large):!cfg?.civic)&&(l.economy!==undefined?!!l.civic&&readEconomy(l.economy,cfg,large)&&Object.keys(l.economy.suppliers).length===0:!cfg?.economy);
}
export interface LocalProposal {score:number;key:string;cmd:Command}
const cap=(c:StrategyConfig,b:Structure,key:string)=>c.buildings.find(d=>d.id===b.type)?.storage?.find(v=>v.resource_id===key)?.capacity??0;
const distance=(a:Structure,b:Structure)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
interface Need {site:string;key:string;amount:number;priority:number}
/** Local consumption/production demands; no knowledge of the other player's warehouses. */
export function opponentLocalNeeds(c:StrategyConfig,s:StrategyState,actor:FactionSide='enemy'):Need[]{
  const scope=opponentLocalView(c,s,actor);if(!scope)return [];const cfg=scope.config,v=scope.state,l=v.logistics!,needs:Need[]=[];
  const push=(b:Structure,key:string,amount:number,priority:number)=>{const desired=Math.min(cap(cfg,b,key),amount);if(desired>0)needs.push({site:b.id,key,amount:desired,priority});};
  for(const b of v.structures){if(b.side!=='player'||b.ready>v.tick||!l.sites[b.id])continue;
    const base=housingFor(cfg,b),home=v.civic?.homes[b.id],recipe=cfg.buildings.find(d=>d.id===b.type)?.recipe;
    if(base&&home){const d=effectiveHousing(cfg,v,b,base);for(const [key,n] of aggregate(d.needs)!)push(b,key,n*Math.max(1,home.residents)*2,95);}
    if(recipe){const outputFull=recipe.outputs.every(o=>freeSpace(cfg,l,b,o.resource_id)<o.amount);if(!outputFull)for(const [key,n] of aggregate(recipe.inputs)!)push(b,key,n*2,80);}
    for(const o of cfg.civic?.offers??[]){if(o.market!==b.type||o.direction!=='export'||!c.opponent?.trade_offers?.includes(o.id)||(v.civic?.trades[o.id]??0)>=o.lots)continue;const money=cfg.civic!.currency;const reserve=aggregate(c.opponent.reserve)?.get(money)??0;if((v.resources[money]??0)<Math.max(reserve,o.price))push(b,o.resource_id,o.amount,65);}
  }
  return needs;
}
export function localProductionDemand(c:StrategyConfig,s:StrategyState,key:string,actor:FactionSide='enemy'):boolean{
  const l=s.opponentLocal?.logistics;return !!l&&opponentLocalNeeds(c,s,actor).some(n=>n.key===key&&(l.sites[n.site]?.stock[key]??0)+reservedInbound(l,n.site,key)<n.amount);
}
/** Per think-tick recommendations use only real local stocks, route reservations,
 * jobs and supplier offers. Shared reducer confirms each proposed action. */
export function opponentLocalProposals(c:StrategyConfig,s:StrategyState,seq:number,actor:FactionSide='enemy'):LocalProposal[]{
  const scope=opponentLocalView(c,s,actor);if(!scope)return [];const cfg=scope.config,v=scope.state,l=v.logistics!,a=c.opponent!,needs=opponentLocalNeeds(c,s,actor),own=v.structures.filter(b=>b.side==='player'),proposals:LocalProposal[]=[];
  const needAt=(site:string,key:string)=>Math.max(0,...needs.filter(n=>n.site===site&&n.key===key).map(n=>n.amount));
  const missing=(n:Need)=>Math.max(0,n.amount-(l.sites[n.site]?.stock[n.key]??0)-reservedInbound(l,n.site,n.key));
  const shortages=needs.filter(n=>missing(n)>0).sort((a,b)=>b.priority-a.priority||a.site.localeCompare(b.site)||a.key.localeCompare(b.key));
  const work=workforce(v);
  const staffing=own.map(b=>{const j=jobFor(cfg,b),d=cfg.buildings.find(d=>d.id===b.type);let rank=0;
    if(j){if(j.roles.includes('construction')&&b.ready>v.tick)rank=Math.max(rank,200);if(b.ready<=v.tick){
      if(j.roles.includes('recipe')&&d?.recipe&&(l.sites[b.id]?.remaining||d.recipe.outputs.some(o=>shortages.some(n=>n.key===o.resource_id))))rank=Math.max(rank,180);
      if(j.roles.includes('transport')){const readyCargo=l.routes.some(r=>{const src=l.sites[r.source];return !!src&&(src.stock[r.resource_id]??0)>=r.amount+(r.reserve??0);});if(l.carriers.length)rank=Math.max(rank,225);else if(readyCargo||shortages.some(n=>own.some(src=>src.id!==n.site&&(l.sites[src.id]?.stock[n.key]??0)>needAt(src.id,n.key))))rank=Math.max(rank,205);}
      if(j.roles.includes('service')&&cfg.economy?.services?.some(svc=>svc.building===b.type)&&Object.keys(v.civic?.homes??{}).length)rank=Math.max(rank,165);
      if(j.roles.includes('research')&&c.research?.some(t=>t.facility===b.type&&a.research_priority?.includes(t.id)&&!researchForSide(s,actor)?.completed.includes(t.id)))rank=Math.max(rank,150);
      if(j.roles.includes('training')&&(b.training||d?.trains?.some(k=>a.unit_targets?.some(t=>t.type===k))))rank=Math.max(rank,140);
      if(j.roles.includes('production')&&d?.produces)rank=Math.max(rank,130);
    }}return {b,j,rank,workers:v.economy?.jobs[b.id]?.workers??0};});
  const posts=staffing.filter(x=>x.j&&x.rank>0).sort((a,b)=>b.rank-a.rank||a.b.id.localeCompare(b.b.id));
  for(const x of posts){const j=x.j!,desired=j.roles.includes('transport')?Math.min(j.slots,Math.max(j.minimum,l.routes.length,shortages.length?1:0)):j.minimum;
    if(x.workers>=desired)continue;if(work.free>0)proposals.push({score:230+x.rank/10,key:'job:'+x.b.id,cmd:{kind:'workforce',seq,site:x.b.id,workers:Math.min(desired,x.workers+work.free)}});
    else{const lower=staffing.filter(q=>q.b.id!==x.b.id&&q.workers>0&&q.rank<x.rank&&(q.workers>(q.rank>0?q.j?.minimum??0:0)||x.rank-q.rank>=25)).sort((a,b)=>a.rank-b.rank||a.b.id.localeCompare(b.b.id))[0];if(lower)proposals.push({score:232+x.rank/10,key:'release:'+lower.b.id,cmd:{kind:'workforce',seq,site:lower.b.id,workers:lower.workers-1}});}
  }
  for(const n of shortages){const target=own.find(b=>b.id===n.site);if(!target||target.ready>v.tick||l.routes.some(r=>r.target===n.site&&r.resource_id===n.key&&logisticsRouteStatus(cfg,v,r)!=='blocked'))continue;
    for(const source of own.filter(b=>b.id!==target.id&&b.ready<=v.tick).sort((a,b)=>distance(a,target)-distance(b,target)||a.id.localeCompare(b.id))){
      const available=(l.sites[source.id]?.stock[n.key]??0)-needAt(source.id,n.key),amount=Math.min(missing(n),available,freeSpace(cfg,l,target,n.key),cap(cfg,source,n.key));
      if(amount<=0||l.routes.some(r=>r.source===source.id&&r.target===target.id&&r.resource_id===n.key))continue;
      const reserve=Math.min(cap(cfg,source,n.key)-amount,needAt(source.id,n.key));
      proposals.push({score:185+n.priority/10-distance(source,target)/10,key:'route:'+source.id+':'+target.id+':'+n.key,cmd:{kind:'route',seq,source:source.id,target:target.id,resource_id:n.key,amount,reserve}});
    }
  }
  for(const r of l.routes){if(r.plan||l.carriers.some(p=>p.route===r.id))continue;const source=own.find(b=>b.id===r.source),target=own.find(b=>b.id===r.target);if(!source||!target)continue;const status=logisticsRouteStatus(cfg,v,r),recipe=cfg.buildings.find(d=>d.id===source.type)?.recipe;
    const pendingSource=recipe?.outputs.some(o=>o.resource_id===r.resource_id)||l.routes.some(o=>o.target===source.id&&o.resource_id===r.resource_id),available=(l.sites[source.id]?.stock[r.resource_id]??0)-(r.reserve??0);
    const dynamic=r.id.startsWith('route-')&&!r.plan;
    if(dynamic&&needAt(target.id,r.resource_id)===0||status==='source'&&!pendingSource&&(l.routes.length>=12||available>0&&available<r.amount))proposals.push({score:220,key:'cancel:'+r.id,cmd:{kind:'cancel_route',seq,route:r.id}});
  }
  for(const id of a.trade_offers??[]){const o=cfg.civic?.offers.find(o=>o.id===id);if(!o||!cfg.civic)continue;
    for(const b of own.filter(b=>b.type===o.market&&b.ready<=v.tick)){if(tradeReason(cfg,v,o,b.id))continue;
      const price=marketPrice(cfg,v,o),reserve=aggregate(a.reserve)?.get(cfg.civic.currency)??0;
      if(o.direction==='import'&&(!shortages.some(n=>n.key===o.resource_id)||(v.resources[cfg.civic.currency]??0)-price<reserve))continue;
      if(o.direction==='export'&&((v.resources[cfg.civic.currency]??0)>=Math.max(reserve,price*2)||(l.sites[b.id]?.stock[o.resource_id]??0)-o.amount<Math.max(0,...needs.filter(n=>n.site===b.id&&n.key===o.resource_id&&n.priority>=80).map(n=>n.amount))))continue;
      proposals.push({score:225,key:'trade:'+id+':'+b.id,cmd:{kind:'trade',seq,site:b.id,offer:o.id}});
    }
  }
  // Idle authored circuits can activate when they feed a currently short site.
  for(const p of cfg.logistics?.plans??[]){if(!l.routes.some(r=>r.plan?.id===p.id)&&p.stops.some((stop,i)=>shortages.some(n=>n.site===p.stops[(i+1)%p.stops.length].site&&n.key===stop.resource_id)))proposals.push({score:193,key:'plan:'+p.id,cmd:{kind:'itinerary',seq,plan:p.id}});}
  return proposals;
}
/** For build scoring: actual local demand and missing labor/essential suppliers. */
export function localBuildPriority(c:StrategyConfig,s:StrategyState,type:string,actor:FactionSide='enemy'):number{
  const scope=opponentLocalView(c,s,actor);if(!scope)return 0;const cfg=scope.config,v=scope.state,d=cfg.buildings.find(b=>b.id===type),own=v.structures.filter(b=>b.side==='player');if(!d||!factionTypeAllowed(c,actor,'building',type)||!factionUnlocked(c,s,actor,d.requires_research,d.requires_era))return 0;
  const shortages=opponentLocalNeeds(c,s,actor).filter(n=>(v.logistics!.sites[n.site]?.stock[n.key]??0)+reservedInbound(v.logistics!,n.site,n.key)<n.amount);
  if(d.recipe?.outputs.some(o=>shortages.some(n=>n.key===o.resource_id))&&!own.some(b=>cfg.buildings.find(t=>t.id===b.type)?.recipe?.outputs.some(o=>d.recipe?.outputs.some(x=>x.resource_id===o.resource_id))))return 215;
  const housing=cfg.civic?.housing.find(h=>h.building===type),capacity=own.reduce((n,b)=>n+(cfg.civic?.housing.find(h=>h.building===b.type)?.capacity??0),0),needed=own.reduce((n,b)=>n+(jobFor(cfg,b)?.minimum??0),0);
  if(housing&&capacity<needed&&own.filter(b=>b.type===type).length<2)return 160;
  if(cfg.economy?.services?.some(svc=>svc.building===type)&&!own.some(b=>b.type===type)&&Object.keys(v.civic?.homes??{}).length)return 130;
  return 0;
}
