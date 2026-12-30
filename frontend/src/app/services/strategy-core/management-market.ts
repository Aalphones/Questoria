import type {ManagementConfig,ManagementState,VisitorArrival} from './management';
import type {StrategyConfig,StrategyState} from './simulation';

export interface MarketCompetitor {id:string;label:string;arrival:string;price:number;quality:number;ambience?:number;tags?:string[];capacity:number;capital:number;cost:number}
export interface FranchiseAgreement {id:string;label:string;offers:string[];royalty_percent:number;period_fee:number}
export interface BranchManager {id:string;label:string;site:string;offer:string;budget:number;adjust_cost:number;every_ticks:number;min_price:number;max_price:number;step:number;target_queue:number}
export interface ManagementMarketConfig {period_ticks:number;competitors?:MarketCompetitor[];franchises?:FranchiseAgreement[];managers?:BranchManager[]}
export interface ManagementMarketState {
  period:number;ordinal:number;player:number;external:number;
  competitors:Record<string,{served:number;periodServed:number;capital:number;revenue:number;costs:number}>;
  franchises:Record<string,{gross:number;remainder:number;due:number;paid:number;period:number}>;
  managers:Record<string,{spent:number;changes:number;next:number}>;
}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const nat=(v:unknown,max=1000000000,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const label=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
function rows<T extends {id:string}>(v:unknown,guard:(v:T)=>boolean):v is T[]{return Array.isArray(v)&&v.length<=12&&v.every(r=>obj(r)&&id(r['id'])&&guard(r as unknown as T))&&new Set(v.map(r=>r.id)).size===v.length;}
export function isMarketConfig(c:StrategyConfig,d:ManagementConfig):boolean{
  const v=d.market;if(v===undefined)return true;
  if(!obj(v as unknown)||!nat(v.period_ticks,6000,20))return false;
  const offers=d.offers;
  return (v.competitors===undefined||rows<MarketCompetitor>(v.competitors,r=>label(r.label)&&d.arrivals.some(a=>a.id===r.arrival)&&nat(r.price,10000)&&nat(r.quality,100)&&nat(r.ambience??50,100)&&(r.tags===undefined||Array.isArray(r.tags)&&r.tags.length<=16&&r.tags.every(id)&&new Set(r.tags).size===r.tags.length)&&nat(r.capacity,1000,1)&&nat(r.capital,10000000)&&nat(r.cost,10000)))&&
    (v.franchises===undefined||rows<FranchiseAgreement>(v.franchises,r=>label(r.label)&&Array.isArray(r.offers)&&r.offers.length>=1&&r.offers.length<=24&&new Set(r.offers).size===r.offers.length&&r.offers.every(o=>offers.some(x=>x.id===o))&&nat(r.royalty_percent,100)&&nat(r.period_fee,100000)))&&
    new Set((v.franchises??[]).flatMap(r=>r.offers)).size===(v.franchises??[]).reduce((n,r)=>n+r.offers.length,0)&&
    (v.managers===undefined||rows<BranchManager>(v.managers,r=>label(r.label)&&c.operations?.sites?.some(s=>s.id===r.site&&s.buildings.includes(offers.find(o=>o.id===r.offer)?.site??''))===true&&offers.some(o=>o.id===r.offer&&!o.ticket_sale)&&nat(r.budget,10000000)&&nat(r.adjust_cost,100000,1)&&nat(r.every_ticks,6000,20)&&nat(r.min_price,100000)&&nat(r.max_price,100000,r.min_price)&&nat(r.step,100000,1)&&nat(r.target_queue,160)))&&
    new Set((v.managers??[]).map(r=>r.offer)).size===(v.managers??[]).length;
}
export function initialMarket(d:ManagementMarketConfig):ManagementMarketState{return {period:0,ordinal:0,player:0,external:0,
  competitors:Object.fromEntries((d.competitors??[]).map(r=>[r.id,{served:0,periodServed:0,capital:r.capital,revenue:0,costs:0}])),
  franchises:Object.fromEntries((d.franchises??[]).map(r=>[r.id,{gross:0,remainder:0,due:0,paid:0,period:0}])),
  managers:Object.fromEntries((d.managers??[]).map(r=>[r.id,{spent:0,changes:0,next:r.every_ticks}]))};}
export function cloneMarket(s:ManagementMarketState):ManagementMarketState{return {...s,competitors:Object.fromEntries(Object.entries(s.competitors).map(([k,v])=>[k,{...v}])),franchises:Object.fromEntries(Object.entries(s.franchises).map(([k,v])=>[k,{...v}])),managers:Object.fromEntries(Object.entries(s.managers).map(([k,v])=>[k,{...v}]))};}

/** Demand is decided once, before the admission/backlog. Competitors consume their own
 * capacity and working capital, earn only external receipts, and never credit the player. */
export function marketTakes(c:StrategyConfig,d:ManagementConfig,s:StrategyState,m:ManagementState,a:VisitorArrival):boolean{
  const market=m.market,conf=d.market;if(!market||!conf||a.reservation)return false;
  const candidates=(conf.competitors??[]).filter(r=>r.arrival===a.id);if(!candidates.length)return false;
  const period=Math.floor(s.tick/conf.period_ticks);
  if(period!==market.period){market.period=period;for(const x of Object.values(market.competitors))x.periodServed=0;}
  const profile=d.profiles.find(p=>p.id===a.profile)!;const budget=profile.budget;
  const configured=profile.quality_weight!==undefined||profile.ambience_weight!==undefined||d.explain_choices;
  const allowed=(tags?:string[])=>!configured||!profile.avoid?.some(tag=>tags?.includes(tag));
  const attractiveness=(price:number,quality:number,ambience=50,tags?:string[])=>{
    const taste=configured?(quality*(profile.quality_weight??1)+ambience*(profile.ambience_weight??0)+(profile.prefer??[]).filter(t=>tags?.includes(t)).length*50):quality;
    const affordability=configured?Math.max(1,budget+1-price*(profile.price_weight??1)):Math.max(1,budget-price+1);
    return Math.max(1,Math.floor((50+taste)*affordability/Math.max(1,budget+1)));
  };
  const player=Math.max(0,...d.offers.filter(o=>m.offers[o.id].open&&s.structures.some(b=>b.id===o.site&&b.side==='player'&&b.hp>0&&b.ready<=s.tick)&&
    (!a.site||c.operations?.sites?.some(site=>site.id===a.site&&site.buildings.includes(o.site)))&&a.size<=o.capacity&&(!o.permission||profile.permissions?.includes(o.permission))&&!o.zone&&!o.requires_ticket&&allowed(o.tags)).map(o=>{const price=o.ticket_sale?d.tickets?.find(t=>t.id===o.ticket_sale)?.price??m.offers[o.id].price:m.offers[o.id].price;return price<=budget?attractiveness(price,o.quality??50,o.ambience,o.tags):0;}));
  const options=candidates.filter(r=>{const x=market.competitors[r.id];return allowed(r.tags)&&r.price<=budget&&x.periodServed+a.size<=r.capacity&&x.capital>=r.cost*a.size&&x.revenue+r.price*a.size<=1000000000&&x.costs+r.cost*a.size<=1000000000&&x.capital+(r.price-r.cost)*a.size<=1000000000;}).map(r=>({r,weight:attractiveness(r.price,r.quality,r.ambience,r.tags)}));
  const sum=player+options.reduce((n,x)=>n+x.weight,0);market.ordinal++;
  // Golden-ratio low-discrepancy integer draw, independent of frame/time randomness.
  let draw=Math.floor((Math.imul(market.ordinal,2654435761)>>>0)/4294967296*sum);
  if(sum&&draw>=player){draw-=player;for(const {r,weight} of options){if(draw<weight){const x=market.competitors[r.id],revenue=r.price*a.size,cost=r.cost*a.size;x.periodServed+=a.size;x.served+=a.size;x.revenue+=revenue;x.costs+=cost;x.capital+=revenue-cost;market.external+=a.size;return true;}draw-=weight;}}
  market.player+=a.size;return false;
}
export function accrueFranchise(d:ManagementConfig,m:ManagementState,offer:string,gross:number):void{
  const agreement=d.market?.franchises?.find(r=>r.offers.includes(offer));if(!agreement||!m.market)return;
  const f=m.market.franchises[agreement.id];f.gross+=gross;const amount=f.remainder+gross*agreement.royalty_percent;f.due+=Math.floor(amount/100);f.remainder=amount%100;
}
export function readMarket(v:unknown,config?:ManagementMarketConfig):v is ManagementMarketState{
  if(!obj(v)||Object.keys(v).length!==7||!nat(v['period'],300)||!nat(v['ordinal'])||!nat(v['player'])||!nat(v['external']))return false;
  const map=(k:string,ids:string[]|undefined,fields:string[])=>{const x=v[k];return obj(x)&&Object.keys(x).length<=12&&(!ids||ids.length===Object.keys(x).length&&ids.every(id=>Object.hasOwn(x,id)))&&Object.entries(x).every(([key,row])=>id(key)&&obj(row)&&Object.keys(row).length===fields.length&&fields.every(f=>nat(row[f] as unknown)));};
  if(!map('competitors',config?.competitors?.map(x=>x.id)??(config?[]:undefined),['served','periodServed','capital','revenue','costs'])||!map('franchises',config?.franchises?.map(x=>x.id)??(config?[]:undefined),['gross','remainder','due','paid','period'])||!map('managers',config?.managers?.map(x=>x.id)??(config?[]:undefined),['spent','changes','next']))return false;
  const state=v as unknown as ManagementMarketState;
  return Object.values(state.competitors).reduce((n,r)=>n+r.served,0)===state.external&&Object.values(state.competitors).every(r=>r.periodServed<=r.served)&&Object.values(state.franchises).every(r=>r.remainder<100&&r.period<=300);
}
