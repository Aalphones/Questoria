import {isLarge} from './large-battlefield';
import {canWork, effectiveHousing, housingServicesReady, marketPrice, processHousingTier, settleSupplier, supplierTradeReason} from './economy';
import type {Material} from '../../models/economy.types';
import type {DataObject} from '../../models/dynamic-data.types';
import {aggregate} from '../material.rules';
import {debit} from './ledger';
import {freeSpace} from './logistics';
import type {StrategyConfig,StrategyState,Structure} from './simulation';

export interface Housing {building:string;capacity:number;initial:number;needs:Material[]}
export interface TradeOffer {id:string;market:string;direction:'import'|'export';resource_id:string;amount:number;price:number;lots:number}
export interface CivicConfig {cycle_ticks:number;housing:Housing[];currency:string;offers:TradeOffer[]}
export interface Household extends DataObject {residents:number;happiness:number;nextCycle:number}
export interface CivicState extends DataObject {homes:Record<string,Household>;trades:Record<string,number>}
export interface TradeCommand extends DataObject {kind:'trade';seq:number;offer:string;site:string}
const integer=(v:unknown,min:number,max:number):v is number=>Number.isSafeInteger(v)&&typeof v==='number'&&v>=min&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const rows=<T>(v:unknown,max:number,check:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length<=max&&v.every(x=>obj(x)&&check(x as T));
const definition=(c:StrategyConfig,type:string)=>c.buildings.find(b=>b.id===type);
const known=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
export function housingFor(c:StrategyConfig,b:Structure):Housing|undefined{return b.side==='player'?c.civic?.housing.find(h=>h.building===b.type):undefined;}
export function isCivicConfig(c:StrategyConfig):boolean{
  const d=c.civic;
  if(d===undefined)return c.goal.kind!=='population';
  if(!obj(d)||!c.logistics||!integer(d.cycle_ticks,20,1200)||!known(c,d.currency)||!rows<Housing>(d.housing,12,h=>{
    const b=definition(c,h.building);return !!b&&integer(h.capacity,1,100)&&integer(h.initial,0,h.capacity)&&rows<Material>(h.needs,6,m=>known(c,m.resource_id)&&integer(m.amount,1,100000))&&h.needs.length>0&&aggregate(h.needs)!==null&&[...aggregate(h.needs)!].every(([key,n])=>n*h.capacity<=(b.storage?.find(s=>s.resource_id===key)?.capacity??0));
  })||new Set(d.housing.map(h=>h.building)).size!==d.housing.length||!rows<TradeOffer>(d.offers,12,o=>{
    const cap=definition(c,o.market)?.storage?.find(s=>s.resource_id===o.resource_id)?.capacity??0;
    return id(o.id)&&['import','export'].includes(o.direction)&&o.resource_id!==d.currency&&known(c,o.resource_id)&&integer(o.amount,1,cap)&&integer(o.price,1,c.resources.find(r=>r.id===d.currency)!.capacity)&&integer(o.lots,1,100);
  })||new Set(d.offers.map(o=>o.id)).size!==d.offers.length||!d.housing.length&&!d.offers.length)return false;
  if(c.goal.kind==='population')return c.goal.resource===undefined&&c.goal.destination===undefined&&integer(c.goal.amount,1,4000)&&d.housing.length>0&&c.goal.amount<=(isLarge(c)?100:40)*Math.max(...d.housing.map(h=>h.capacity));
  return true;
}
export function initialCivic(c:StrategyConfig):CivicState{
  const d=c.civic!;
  return {homes:Object.fromEntries(c.starting_buildings.filter(b=>b.side==='player'&&d.housing.some(h=>h.building===b.type)).map(b=>[b.id,{residents:d.housing.find(h=>h.building===b.type)!.initial,happiness:50,nextCycle:d.cycle_ticks}])),trades:Object.fromEntries(d.offers.map(o=>[o.id,0]))};
}
export function population(s:StrategyState):number{return Object.values(s.civic?.homes??{}).reduce((n,h)=>n+h.residents,0);}
/** Local consumption is atomic per household per cycle; every supplied cycle
 * raises happiness and permits one new resident, prolonged shortages reduce both. */
export function advanceCivic(c:StrategyConfig,s:StrategyState):Pick<StrategyState,'civic'|'logistics'|'economy'|'resources'>{
  if(!s.civic||!c.civic||!s.logistics)return {civic:s.civic,logistics:s.logistics,economy:s.economy,resources:s.resources};
  const homes:Record<string,Household>={},sites={...s.logistics.sites};let economy=s.economy,resources=s.resources;
  for(const b of s.structures){
    const base=housingFor(c,b);if(!base||b.ready>s.tick)continue;const d=effectiveHousing(c,{...s,economy},b,base);
    const h={...(s.civic.homes[b.id]??{residents:0,happiness:50,nextCycle:s.tick+c.civic.cycle_ticks})};
    if(h.nextCycle<=s.tick){
      h.nextCycle=s.tick+c.civic.cycle_ticks;const consumedResidents=h.residents;
      const site=sites[b.id];const payment=site&&debit(site.stock,d.needs.map(m=>({...m,amount:m.amount*Math.max(1,h.residents)})),k=>known(c,k));
      const supplied=!!payment&&payment.ok&&housingServicesReady(c,{...s,economy},b);
      if(supplied&&payment.ok){sites[b.id]={...site,stock:payment.resources};h.happiness=Math.min(100,h.happiness+25);if(h.happiness>=75)h.residents=Math.min(d.capacity,h.residents+1);}
      else{h.happiness=Math.max(0,h.happiness-25);if(h.happiness<=25)h.residents=Math.max(0,h.residents-1);}
      const next=processHousingTier(c,{...s,economy,resources},b,h,supplied,consumedResidents);economy=next.economy;resources=next.resources;
    }
    homes[b.id]=h;
  }
  return {civic:{...s.civic,homes},logistics:{...s.logistics,sites},economy,resources};
}
export function tradeReason(c:StrategyConfig,s:StrategyState,offer:TradeOffer,site:string):string|null{
  if(!c.civic||!s.civic||!s.logistics||s.phase!=='active')return 'unavailable';
  const b=s.structures.find(b=>b.id===site&&b.side==='player'&&b.type===offer.market&&b.ready<=s.tick);
  if(!b||!s.logistics.sites[b.id]||!canWork(c,s,b,'service'))return 'unavailable';
  if((s.civic.trades[offer.id]??0)>=offer.lots)return 'contract_done';
  const supplierReason=supplierTradeReason(c,s,offer);if(supplierReason)return supplierReason;const price=marketPrice(c,s,offer),money=s.resources[c.civic.currency]??0;
  if(offer.direction==='export'){
    if((s.logistics.sites[b.id].stock[offer.resource_id]??0)<offer.amount)return 'insufficient';
    return money+price>c.resources.find(r=>r.id===c.civic!.currency)!.capacity?'wallet_full':null;
  }
  if(money<price)return 'insufficient';
  return freeSpace(c,s.logistics,b,offer.resource_id)<offer.amount?'storage_full':null;
}
export function tradeCommand(c:StrategyConfig,s:StrategyState,cmd:TradeCommand):{ok:true;state:StrategyState}|{ok:false;reason:string}{
  const o=c.civic?.offers.find(o=>o.id===cmd.offer);if(!o||!s.civic||!s.logistics||!c.civic)return {ok:false,reason:'unknown'};
  const reason=tradeReason(c,s,o,cmd.site);if(reason)return {ok:false,reason};
  const site=s.logistics.sites[cmd.site],direction=o.direction==='import'?1:-1;
  const stock={...site.stock,[o.resource_id]:(site.stock[o.resource_id]??0)+direction*o.amount};
  const money=c.civic.currency,price=marketPrice(c,s,o);
  return {ok:true,state:{...s,...(s.economy?{economy:settleSupplier(c,s,o)}:{}),resources:{...s.resources,[money]:s.resources[money]-direction*price},logistics:{...s.logistics,sites:{...s.logistics.sites,[cmd.site]:{...site,stock}}},civic:{...s.civic,trades:{...s.civic.trades,[o.id]:(s.civic.trades[o.id]??0)+1}}}};
}
export function readCivic(value:unknown,c?:StrategyConfig,large=false):value is CivicState{
  if(!obj(value)||!obj(value['homes'])||!obj(value['trades'])||Object.keys(value['homes']).length>(large||c&&isLarge(c)?100:40)||Object.keys(value['trades']).length>12)return false;
  return Object.entries(value['homes']).every(([key,h])=>id(key)&&obj(h)&&integer(h['residents'],0,100)&&integer(h['happiness'],0,100)&&integer(h['nextCycle'],0,large||c&&isLarge(c)?13200:7200))&&Object.entries(value['trades']).every(([key,n])=>id(key)&&integer(n,0,100)&&(!c||!!c.civic?.offers.some(o=>o.id===key&&n<=o.lots)))&&(!c||!!c.civic);
}
