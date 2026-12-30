import type {DataObject} from '../../models/dynamic-data.types';
import type {StrategyConfig,StrategyState} from './simulation';
import type {HeroProgress} from './development';
export interface CampaignMember {spawn:string;hero_id:string}
export interface CampaignConfig {slot:string;members:CampaignMember[]}
export type CampaignHero=DataObject & {xp:number;talents:string[];inventory:string[];equipped:string|null};
export type StrategyCampaign=DataObject & {heroes:Record<string,CampaignHero>;cleared:string[]};
const ident=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(x)&&!['constructor','prototype'].includes(x);
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const ids=(x:unknown,n:number):x is string[]=>Array.isArray(x)&&x.length<=n&&x.every(ident)&&new Set(x).size===x.length;
export function isCampaign(v:unknown):v is StrategyCampaign{
 if(!obj(v)||Object.keys(v).some(k=>!['heroes','cleared'].includes(k))||!obj(v['heroes'])||Object.keys(v['heroes']).length>24||!ids(v['cleared'],128))return false;
 return Object.entries(v['heroes']).every(([id,h])=>ident(id)&&obj(h)&&Object.keys(h).every(k=>['xp','talents','inventory','equipped'].includes(k))&&Number.isInteger(h['xp'])&&Number(h['xp'])>=0&&Number(h['xp'])<=1e6&&ids(h['talents'],32)&&ids(h['inventory'],24)&&(h['equipped']===null||ident(h['equipped'])&&h['inventory'].includes(h['equipped'])));
}
export function validCampaignConfig(c:StrategyConfig):boolean{
 const campaign=c.development?.campaign;if(campaign===undefined)return true;
 if(!campaign||!ident(campaign.slot)||!Array.isArray(campaign.members)||!campaign.members.length||campaign.members.length>12)return false;
 return campaign.members.every(m=>m&&ident(m.hero_id)&&ident(m.spawn)&&c.starting_units.some(u=>u.id===m.spawn&&u.side==='player'&&c.development?.heroes?.some(h=>h.unit===u.type)))&&new Set(campaign.members.map(m=>m.spawn)).size===campaign.members.length&&new Set(campaign.members.map(m=>m.hero_id)).size===campaign.members.length;
}
export function campaignFor(c:StrategyConfig,all?:Readonly<Record<string,StrategyCampaign>>):StrategyCampaign|undefined{
 const slot=c.development?.campaign?.slot;return slot&&all&&Object.hasOwn(all,slot)&&isCampaign(all[slot])?all[slot]:undefined;
}
export function campaignSeed(c:StrategyConfig,prior?:StrategyCampaign):Record<string,HeroProgress>{
 const result:Record<string,HeroProgress>={};if(!prior||!isCampaign(prior))return result;
 for(const row of c.development?.campaign?.members??[]){
   const h=prior.heroes[row.hero_id];if(!h)continue;const unit=c.starting_units.find(u=>u.id===row.spawn),def=c.development?.heroes?.find(v=>v.unit===unit?.type);
   const talents=def?.talents.filter(t=>h.talents.includes(t.id)).map(t=>t.id)??[];
   const inventory=h.inventory.filter(id=>c.development?.equipment?.some(e=>e.id===id));
   result[row.spawn]={xp:h.xp,talents,loot:[],inventory,equipped:h.equipped&&inventory.includes(h.equipped)?h.equipped:null};
 }
 return result;
}
/** Commit only a verified winning run. A stable authored scenario ID is credited once per slot. */
export function campaignCommit(c:StrategyConfig,s:StrategyState,prior?:StrategyCampaign):StrategyCampaign|null{
 if(!c.development?.campaign||!s.development||s.phase!=='won'||prior&&!isCampaign(prior))return null;
 const base:StrategyCampaign=prior??{heroes:{},cleared:[]};if(base.cleared.includes(c.id))return base;
 if(base.cleared.length>=128)return null;const heroes={...base.heroes};
 for(const row of c.development.campaign.members){
   const p=s.development.heroes[row.spawn];if(!p)continue;
   const old=heroes[row.hero_id],knownTalent=new Set(c.development.heroes?.find(h=>h.unit===c.starting_units.find(u=>u.id===row.spawn)?.type)?.talents.map(t=>t.id)??[]),knownEquipment=new Set(c.development.equipment?.map(e=>e.id)??[]);
   const talents=[...new Set([...(old?.talents??[]).filter(t=>!knownTalent.has(t)),...p.talents])];
   const inventory=[...new Set([...(old?.inventory??[]).filter(t=>!knownEquipment.has(t)),...(p.inventory??[])])];
   const equipped=p.equipped??(old?.equipped&&!knownEquipment.has(old.equipped)?old.equipped:null);
   heroes[row.hero_id]={xp:Math.max(old?.xp??0,p.xp),talents,inventory,equipped:equipped&&inventory.includes(equipped)?equipped:null};
 }
 const next={heroes,cleared:[...base.cleared,c.id]};return isCampaign(next)?next:null;
}
