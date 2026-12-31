import {mobaHero,mobaTargetAllowed,mobaCampReward,mobaKillPassive,mobaGold} from './moba';
import {shieldAbsorption,stackTimedEffect,activeUntil} from './combat-primitives';
import {partyRelation,factionVision,factionCells,factionExplored,validFactionSide,partyResource,putPartyResource,type FactionSide} from './factions';
import {emptySeen,seenContains,mergeSeen,validSeen,largeVisibility,allVisible,visionBlocked,clearLargeVision,visionFootprint} from './large-vision';
import {isLarge} from './large-battlefield';
import {troopFootprint,movementRoute} from './terrain';
import {validAbilityAreaVisual,type AbilityAreaVisual} from './projectile-visuals';
import {structureFootprint,rotationAllowed} from './structure-geometry';
import {canWork} from './economy';
import {campaignSeed,validCampaignConfig,type CampaignConfig,type StrategyCampaign} from './campaign';
import type {Material} from '../../models/economy.types';
import type {DataObject} from '../../models/dynamic-data.types';
import type {Command,Decision,ResearchJob,ResearchState,StrategyConfig,StrategyResearch,StrategyState,Structure,Troop} from './simulation';
import {debit,type Balances} from './ledger';
import {contains,pathTo} from './grid';

export type StrategySide=FactionSide;
export type Relation='hostile'|'neutral'|'allied';
export type AdvancedCommand =
 | {kind:'research_cancel'|'research_pause';seq:number;type:string;side?:StrategySide}
 | {kind:'modernize';seq:number;entity:string;type:string;side?:StrategySide}
 | {kind:'diplomacy';seq:number;relation:Relation;side?:StrategySide}
 | {kind:'ability';seq:number;troop:string;type:string;target:string;side?:StrategySide}
 | {kind:'ability_area';seq:number;troop:string;type:string;x:number;y:number;side?:StrategySide}
 | {kind:'hero_talent';seq:number;troop:string;type:string;side?:StrategySide}
 | {kind:'hero_loot'|'hero_equip'|'hero_drop';seq:number;troop:string;type:string;side?:StrategySide}
 | {kind:'hero_pickup';seq:number;troop:string;type:string;side?:StrategySide}
 | {kind:'encounter';seq:number;troop:string;type:string;choice:string;side?:StrategySide};
export interface Era {id:string;label:string}
export interface FactionProfile {id:string;label:string;start_era?:string;end_era?:string;research?:string[];buildings?:string[];units?:string[];parallel?:number;queue?:number;damage_percent?:number}
export interface Modernization {id:string;label:string;kind:'building'|'unit';from:string;to?:string;mode:'automatic'|'paid'|'new_only'|'appearance';requires_research?:string[];requires_era?:string;costs?:Material[];sprite_asset_id?:string}
export interface AbilityDef {windup_ticks?:number;interrupt_on_damage?:boolean;area_radius?:number;visual?:AbilityAreaVisual;id:string;label:string;unit:string;target:'enemy'|'ally'|'self';effect:'damage'|'heal'|'shield'|'slow'|'dash'|'stun';amount:number;range:number;cooldown_ticks:number;duration_ticks?:number;costs:Material[];requires_research?:string[];talent?:string;auto?:boolean;stacking?:'refresh'|'replace'|'add';sprite_asset_id?:string}
export interface Talent {id:string;label:string;level:number;damage_bonus?:number;ability?:string}
export interface HeroDef {unit:string;thresholds:number[];xp_hit:number;xp_kill:number;talents:Talent[]}
export interface HeroLoot {id:string;label:string;x:number;y:number;xp:number;damage_bonus?:number;equipment?:string;sprite_asset_id?:string}
export interface Equipment {id:string;label:string;damage_bonus?:number;sprite_asset_id?:string}
export interface EncounterChoice {id:string;label:string;costs:Material[];xp:number;equipment?:string}
export interface Encounter {id:string;label:string;x:number;y:number;choices:EncounterChoice[];sprite_asset_id?:string}
export interface Stealth {unit:string;detection_range:number}
export interface DevelopmentConfig {
 eras?:Era[];factions?:Partial<Record<StrategySide,FactionProfile>>;
 diplomacy?:{initial:Relation;player_offers?:Relation[];enemy_accepts?:Relation[];share_vision?:boolean};
 fog?:{unit_range:number;building_range:number;line_of_sight?:boolean};
 modernizations?:Modernization[];abilities?:AbilityDef[];heroes?:HeroDef[];loot?:HeroLoot[];equipment?:Equipment[];encounters?:Encounter[];stealth?:Stealth[];campaign?:CampaignConfig;
}
export type HeroProgress=DataObject & {xp:number;talents:string[];loot:string[];inventory?:string[];equipped?:string|null};
export interface DroppedEquipment extends DataObject {id:string;item:string;x:number;y:number}
export interface PendingAbility extends DataObject {caster:string;ability:string;target:string;due:number;x:number;y:number;hp:number}
export interface UnitEffect extends DataObject {target:string;type:'shield'|'slow'|'stun';amount:number;until:number;source:string}
export interface LastSeen extends DataObject {id:string;type:string;x:number;y:number;tick:number}
export type FogSide = DataObject & {seen:readonly number[];seenBits?:string;memory:LastSeen[]}
export type DevelopmentState=DataObject & {
 eras:{player:string|null;enemy:string|null};enemyResearch:ResearchState;relation:Relation;
 fog?:{player:FogSide;enemy:FogSide};heroes:Record<string,HeroProgress>;claimed:string[];
 cooldowns:Record<string,Record<string,number>>;effects:UnitEffect[];casts?:PendingAbility[];dropped?:DroppedEquipment[];encountered?:string[];
}
const SIDES=['player','enemy'] as const;
const ident=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const str=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const int=(v:unknown,a:number,b:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=a&&Number(v)<=b;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isObject=(v:unknown):boolean=>object(v);
const isStructure=(e:Structure|Troop):e is Structure=>Object.hasOwn(e,'ready');
const embarked=(e:object)=>'embarkedOn' in e&&typeof e.embarkedOn==='string';
const validSide=(v:unknown):v is StrategySide=>v==='player'||v==='enemy';
const relation=(v:unknown):v is Relation=>v==='hostile'||v==='neutral'||v==='allied';
const array=<T>(v:unknown,n:number,p:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length<=n&&v.every(x=>object(x)&&p(x as T));
const list=(v:unknown,n:number,guard:(v:unknown)=>boolean)=>v===undefined||Array.isArray(v)&&v.length<=n&&new Set(v).size===v.length&&v.every(guard);
const unique=(v:readonly {id:string}[])=>new Set(v.map(x=>x.id)).size===v.length;
const dist=(a:{x:number;y:number},b:{x:number;y:number})=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const image=(x:unknown)=>x===undefined||typeof x==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|svg|jpe?g|avif)$/i.test(x);
const faction=(c:StrategyConfig,side:StrategySide)=>c.development?.factions?.[side];
const technologies=(c:StrategyConfig)=>c.research??[];
const eraIndex=(c:StrategyConfig,id:string|null|undefined)=>c.development?.eras?.findIndex(e=>e.id===id)??-1;
export function isDevelopmentConfig(c:StrategyConfig):boolean{
 const d=c.development;if(d===undefined)return ![...c.units,...c.buildings].some(x=>x.requires_era)&&!(c.research??[]).some(t=>t.requires_any||t.excludes||t.requires_era||t.grants_era||t.cancel_refund_percent!==undefined);
 if(!isObject(d))return false;
 const tech=(v:unknown)=>typeof v==='string'&&technologies(c).some(t=>t.id===v);
 const unit=(v:unknown)=>typeof v==='string'&&c.units.some(t=>t.id===v);
 const building=(v:unknown)=>typeof v==='string'&&c.buildings.some(t=>t.id===v);
 const material=(m:Material)=>ident(m.resource_id)&&c.resources.some(r=>r.id===m.resource_id)&&int(m.amount,1,100000);
 const costs=(v:unknown)=>array<Material>(v,6,material);
 if(d.eras!==undefined&&(!array<Era>(d.eras,8,e=>ident(e.id)&&str(e.label))||!d.eras.length||!unique(d.eras)))return false;
 const era=(v:unknown)=>typeof v==='string'&&eraIndex(c,v)>=0;
 if(d.factions!==undefined&&(!isObject(d.factions)||Object.keys(d.factions).some(k=>c.factions?!validFactionSide(k):!validSide(k))||Object.values(d.factions).some(f=>!f||!ident(f.id)||!str(f.label)||f.start_era!==undefined&&!era(f.start_era)||f.end_era!==undefined&&!era(f.end_era)||f.start_era&&f.end_era&&eraIndex(c,f.start_era)>eraIndex(c,f.end_era)||!list(f.research,12,tech)||!list(f.units,12,unit)||!list(f.buildings,12,building)||f.parallel!==undefined&&!int(f.parallel,1,4)||f.queue!==undefined&&!int(f.queue,1,4)||f.damage_percent!==undefined&&!int(f.damage_percent,25,200))))return false;
 if(d.diplomacy!==undefined&&(!isObject(d.diplomacy)||!relation(d.diplomacy.initial)||!list(d.diplomacy.player_offers,3,relation)||!list(d.diplomacy.enemy_accepts,3,relation)||d.diplomacy.share_vision!==undefined&&typeof d.diplomacy.share_vision!=='boolean'))return false;
 if(d.fog!==undefined&&(!isObject(d.fog)||!int(d.fog.unit_range,1,12)||!int(d.fog.building_range,1,12)||d.fog.line_of_sight!==undefined&&typeof d.fog.line_of_sight!=='boolean'))return false;
 if(![...c.units,...c.buildings].every(x=>x.requires_era===undefined||era(x.requires_era)))return false;
 for(const t of technologies(c)){
   if(!list(t.requires_any,12,tech)||!list(t.excludes,12,tech)||t.requires_any?.includes(t.id)||t.excludes?.includes(t.id)||
     t.requires_era!==undefined&&!era(t.requires_era)||t.grants_era!==undefined&&!era(t.grants_era)||t.requires_era&&t.grants_era&&eraIndex(c,t.grants_era)<=eraIndex(c,t.requires_era)||
     t.cancel_refund_percent!==undefined&&!int(t.cancel_refund_percent,0,100))return false;
 }
 // Include alternative edges in a strict DAG. A graph may branch but cannot cycle through an OR arm.
 const visiting=new Set<string>(),done=new Set<string>();const visit=(id:string):boolean=>{
   if(visiting.has(id))return false;if(done.has(id))return true;visiting.add(id);
   const t=technologies(c).find(x=>x.id===id);if(!t)return false;const facility=c.buildings.find(b=>b.id===t.facility);const startsReady=c.starting_buildings.some(b=>b.side==='player'&&b.type===t.facility);if(![...(t.requires??[]),...(t.requires_any??[]),...(startsReady?[]:facility?.requires_research??[])].every(visit))return false;
   visiting.delete(id);done.add(id);return true;
 };if(!technologies(c).every(t=>visit(t.id)))return false;
 if(d.modernizations!==undefined&&(!array<Modernization>(d.modernizations,24,m=>ident(m.id)&&str(m.label)&&['building','unit'].includes(m.kind)&&
   (m.kind==='building'?building(m.from):unit(m.from))&&['automatic','paid','new_only','appearance'].includes(m.mode)&&
   (m.mode==='appearance'?m.to===undefined&&!!m.sprite_asset_id:(m.kind==='building'?building(m.to):unit(m.to))&&m.from!==m.to)&&image(m.sprite_asset_id)&&
   list(m.requires_research,12,tech)&&(m.requires_era===undefined||era(m.requires_era))&&(m.costs===undefined||costs(m.costs))&&
   (m.mode==='paid'||!(m.costs?.length)))||!unique(d.modernizations)))return false;
 // Type-change graph has no cycles, including mixed modes.
 const edges=d.modernizations?.filter(m=>m.to)??[];
 const visitType=(kind:string,type:string,path:Set<string>):boolean=>{
   if(path.has(type))return false;const next=new Set(path).add(type);
   return edges.filter(m=>m.kind===kind&&m.from===type).every(m=>visitType(kind,m.to!,next));
 };if(!edges.every(m=>visitType(m.kind,m.from,new Set())))return false;
 if(d.abilities!==undefined&&(!array<AbilityDef>(d.abilities,c.moba?80:24,a=>ident(a.id)&&str(a.label)&&unit(a.unit)&&['enemy','ally','self'].includes(a.target)&&
   ['damage','heal','shield','slow','dash','stun'].includes(a.effect)&&int(a.amount,1,a.effect==='slow'?90:a.effect==='dash'?6:a.effect==='stun'?1:1000)&&(a.effect!=='dash'||a.target==='ally'&&a.area_radius===1&&int(a.range,1,6)&&!a.windup_ticks)&&(a.effect!=='stun'||a.target==='enemy'&&int(a.duration_ticks,1,120))&&int(a.range,0,12)&&int(a.cooldown_ticks,1,1200)&&
   (a.effect==='shield'||a.effect==='slow'||a.effect==='stun'?int(a.duration_ticks,1,1200):a.duration_ticks===undefined)&&costs(a.costs)&&list(a.requires_research,12,tech)&&
   (a.talent===undefined||ident(a.talent))&&(a.auto===undefined||typeof a.auto==='boolean')&&(a.windup_ticks===undefined||int(a.windup_ticks,1,120)&&a.area_radius===undefined)&&(a.interrupt_on_damage===undefined||a.windup_ticks!==undefined&&typeof a.interrupt_on_damage==='boolean')&&(a.area_radius===undefined||int(a.area_radius,1,5)&&a.target!=='self'&&!a.auto)&&(a.visual===undefined||a.area_radius!==undefined&&validAbilityAreaVisual(a.visual))&&(a.stacking===undefined||['refresh','replace','add'].includes(a.stacking)&&(a.effect==='shield'||a.effect==='slow'))&&image(a.sprite_asset_id))||!unique(d.abilities)))return false;
 if(d.heroes!==undefined&&(!array<HeroDef>(d.heroes,c.moba?20:12,h=>unit(h.unit)&&Array.isArray(h.thresholds)&&h.thresholds.length<=8&&h.thresholds.every((t,i)=>int(t,1,1e6)&&(i===0||t>h.thresholds[i-1]))&&int(h.xp_hit,0,1000)&&int(h.xp_kill,0,10000)&&
   array<Talent>(h.talents,16,t=>ident(t.id)&&str(t.label)&&int(t.level,2,h.thresholds.length+1)&&(t.damage_bonus===undefined||int(t.damage_bonus,1,100))&&(t.ability===undefined||d.abilities?.some(a=>a.id===t.ability&&a.unit===h.unit)===true))&&unique(h.talents))||new Set(d.heroes.map(h=>h.unit)).size!==d.heroes.length))return false;
 if(d.abilities?.some(a=>a.talent&&!d.heroes?.some(h=>h.unit===a.unit&&h.talents.some(t=>t.id===a.talent))))return false;
 if(d.loot!==undefined&&(!array<HeroLoot>(d.loot,24,l=>ident(l.id)&&str(l.label)&&int(l.x,0,c.columns-1)&&int(l.y,0,c.rows-1)&&!c.blocked.some(p=>dist(p,l)===0)&&int(l.xp,0,10000)&&(l.damage_bonus===undefined||int(l.damage_bonus,1,100))&&image(l.sprite_asset_id))||!unique(d.loot)))return false;
 const equipment=(x:unknown)=>typeof x==='string'&&d.equipment?.some(e=>e.id===x)===true;
 if(d.equipment!==undefined&&(!array<Equipment>(d.equipment,24,e=>ident(e.id)&&str(e.label)&&(e.damage_bonus===undefined||int(e.damage_bonus,1,100))&&image(e.sprite_asset_id))||!unique(d.equipment)))return false;
 if(d.loot?.some(l=>l.equipment!==undefined&&!equipment(l.equipment)))return false;
 if(d.encounters!==undefined&&(!array<Encounter>(d.encounters,24,e=>ident(e.id)&&str(e.label)&&int(e.x,0,c.columns-1)&&int(e.y,0,c.rows-1)&&!c.blocked.some(p=>dist(p,e)===0)&&array<EncounterChoice>(e.choices,4,x=>ident(x.id)&&str(x.label)&&costs(x.costs)&&int(x.xp,0,10000)&&(x.equipment===undefined||equipment(x.equipment)))&&e.choices.length>0&&unique(e.choices)&&image(e.sprite_asset_id))||!unique(d.encounters)))return false;
 if(d.stealth!==undefined&&(!d.fog||!array<Stealth>(d.stealth,12,e=>unit(e.unit)&&int(e.detection_range,1,8))||new Set(d.stealth.map(x=>x.unit)).size!==d.stealth.length))return false;
 return validCampaignConfig(c);
}
export function initialDevelopment(c:StrategyConfig,prior?:StrategyCampaign):DevelopmentState|undefined{
 if(!c.development)return undefined;
 const start=(side:StrategySide)=>faction(c,side)?.start_era??c.development?.eras?.[0]?.id??null;
 return {eras:{player:start('player'),enemy:start('enemy')},enemyResearch:{completed:[],queue:[]},relation:c.development.diplomacy?.initial??'hostile',
   ...(c.development.fog?{fog:{player:{...emptySeen(c),memory:[]},enemy:{...emptySeen(c),memory:[]}}}:{}),heroes:campaignSeed(c,prior),claimed:[],cooldowns:{},effects:[],...(c.development.equipment?{dropped:[]}:{}),...(c.development.encounters?{encountered:[]}: {})};
}
export function researchForSide(s:StrategyState,side:StrategySide):ResearchState|undefined{return side==='player'?s.research:s.factions?s.factions.bots[side]?.research:s.development?.enemyResearch;}
function withResearch(s:StrategyState,side:StrategySide,r:ResearchState):StrategyState{return side==='player'?{...s,research:r}:s.factions?{...s,factions:{...s.factions,bots:{...s.factions.bots,[side]:{...s.factions.bots[side]!,research:r}}}}:{...s,development:{...s.development!,enemyResearch:r}};}
function eraForSide(s:StrategyState,side:StrategySide):string|null|undefined{return side==='player'?s.development?.eras.player:s.factions?s.factions.bots[side]?.era:s.development?.eras.enemy;}
function withEra(s:StrategyState,side:StrategySide,era:string):StrategyState{return side!=='player'&&s.factions?{...s,factions:{...s.factions,bots:{...s.factions.bots,[side]:{...s.factions.bots[side]!,era}}}}:{...s,development:{...s.development!,eras:{...s.development!.eras,[side]:era}}};}
export function factionUnlocked(c:StrategyConfig,s:StrategyState,side:StrategySide,requires?:readonly string[],era?:string):boolean{
 return (requires??[]).every(k=>researchForSide(s,side)?.completed.includes(k)===true)&&(!era||eraIndex(c,eraForSide(s,side))>=eraIndex(c,era));
}
export function factionTypeAllowed(c:StrategyConfig,side:StrategySide,kind:'building'|'unit',type:string):boolean{
 const allow=faction(c,side)?.[kind==='building'?'buildings':'units'];return !allow||allow.includes(type);
}
function availableResources(s:StrategyState,side:StrategySide):Balances{
 return side==='player'?s.resources:s.factions?(s.enemyResources??partyResource(s,side)):((s as StrategyState&{enemyResources?:Balances}).enemyResources??{});
}
function withResources(s:StrategyState,side:StrategySide,resources:Balances):StrategyState{
 if(side==='player')return {...s,resources};if(s.factions){const next={...s};putPartyResource(next,side,resources);if(s.opponent)next.enemyResources=resources;return next;}return s.moba?s:{...s,enemyResources:resources};
}
const isKnown=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
function refund(c:StrategyConfig,s:StrategyState,side:StrategySide,costs:Material[],percent:number){
 const r={...availableResources(s,side)};
 for(const m of costs){const cap=c.resources.find(x=>x.id===m.resource_id)?.capacity??0;r[m.resource_id]=Math.min(cap,(r[m.resource_id]??0)+Math.floor(m.amount*percent/100));}
 return withResources(s,side,r);
}
function eligible(c:StrategyConfig,s:StrategyState,side:StrategySide,t:StrategyResearch,includeQueued=false):boolean{
 const r=researchForSide(s,side),keys=new Set([...(r?.completed??[]),...(includeQueued?r?.queue.map(j=>j.id)??[]:[])]);
 if(!(t.requires??[]).every(k=>keys.has(k))||t.requires_any?.length&&!t.requires_any.some(k=>keys.has(k)))return false;
 if(t.requires_era&&!factionUnlocked(c,s,side,undefined,t.requires_era)){
   if(!includeQueued||!r?.queue.some(j=>{const k=technologies(c).find(x=>x.id===j.id)?.grants_era;return eraIndex(c,k)>=eraIndex(c,t.requires_era);}))return false;
 }
 return true;
}
function facilities(c:StrategyConfig,s:StrategyState,side:StrategySide,t:StrategyResearch):Structure[]{return s.structures.filter(b=>b.side===side&&b.type===t.facility&&b.hp>0&&b.ready<=s.tick&&canWork(c,s,b,'research')).sort((a,b)=>a.id.localeCompare(b.id));}
export function advancedResearchAvailability(c:StrategyConfig,s:StrategyState,side:StrategySide,t:StrategyResearch):string|null{
 const r=researchForSide(s,side),f=faction(c,side);
 if(!r||s.phase!=='active'||f?.research&&!f.research.includes(t.id))return 'unavailable';
 if(r.completed.includes(t.id)||r.queue.some(j=>j.id===t.id))return 'already';
 if(r.queue.length>=(f?.queue??4))return 'queue';
 const keys=[...r.completed,...r.queue.map(j=>j.id)];
 if(keys.some(k=>t.excludes?.includes(k)||technologies(c).find(x=>x.id===k)?.excludes?.includes(t.id)))return 'excluded';
 if(t.grants_era&&(eraIndex(c,t.grants_era)<=eraIndex(c,eraForSide(s,side))||f?.end_era&&eraIndex(c,t.grants_era)>eraIndex(c,f.end_era)))return 'era';
 if(!eligible(c,s,side,t,true))return 'research_locked';
 if(!facilities(c,s,side,t).length)return 'facility';
 const paid=debit(availableResources(s,side),t.costs,k=>isKnown(c,k));return paid.ok?null:paid.error;
}
function updateResearch(c:StrategyConfig,s:StrategyState,side:StrategySide):StrategyState{
 const r=researchForSide(s,side);if(!r?.queue.length)return s;
 let working=s;const completed=[...r.completed],queue:ResearchJob[]=[];const used=new Set<string>();let parallel=0;
 const limit=faction(c,side)?.parallel??1;
 for(const job of r.queue){
   const t=technologies(c).find(x=>x.id===job.id);
   const ready=t&&facilities(c,working,side,t).find(f=>!used.has(f.id));
   if(!t||job.paused||parallel>=limit||!ready||!eligible(c,working,side,t)){
     queue.push(job);continue;
   }
   parallel++;used.add(ready.id);
   if(job.remaining>1){queue.push({...job,remaining:job.remaining-1});continue;}
   completed.push(job.id);
   if(t.grants_era&&working.development&&eraIndex(c,t.grants_era)>eraIndex(c,eraForSide(working,side)))
     working=withEra(working,side,t.grants_era);
 }
 return withResearch(working,side,{completed,queue});
}
function modernReady(c:StrategyConfig,s:StrategyState,side:StrategySide,m:Modernization):boolean{return factionUnlocked(c,s,side,m.requires_research,m.requires_era);}
export function resolvedModernType(c:StrategyConfig,s:StrategyState,side:StrategySide,kind:'building'|'unit',type:string):string{
 const m=c.development?.modernizations?.find(x=>x.mode==='new_only'&&x.kind===kind&&x.from===type&&modernReady(c,s,side,x));
 return m?.to??type;
}
export function modernSprite(c:StrategyConfig,s:StrategyState,side:StrategySide,kind:'building'|'unit',type:string):string|undefined{
 return c.development?.modernizations?.find(x=>x.mode==='appearance'&&x.kind===kind&&x.from===type&&modernReady(c,s,side,x))?.sprite_asset_id;
}
export function modernOptions(c:StrategyConfig,s:StrategyState,entity:Structure|Troop):Modernization[]{
 return c.development?.modernizations?.filter(m=>m.mode==='paid'&&m.kind===('ready' in entity?'building':'unit')&&m.from===entity.type&&modernReady(c,s,entity.side,m))??[];
}
function transform(c:StrategyConfig,s:StrategyState,e:Structure|Troop,m:Modernization):StrategyState|null{
 if(!m.to||e.type!==m.from||!modernReady(c,s,e.side,m)||!factionTypeAllowed(c,e.side,m.kind,m.to))return null;
 const catalog=m.kind==='building'?c.buildings:c.units,old=catalog.find(x=>x.id===m.from),next=catalog.find(x=>x.id===m.to);
 if(!old||!next)return null;
 const hp=Math.max(1,Math.min(next.health,Math.floor(e.hp*next.health/old.health)));
 if(isStructure(e)){
   const b=next as typeof c.buildings[number];
   // Active production/storage/queued training must retain its definition until emptied.
   const before=old as typeof c.buildings[number];
   if(e.ready>s.tick||e.training&&!b.trains?.includes(e.training)||JSON.stringify(before.storage??[])!==JSON.stringify(b.storage??[])||JSON.stringify(before.recipe??null)!==JSON.stringify(b.recipe??null))return null;
   if(!rotationAllowed(b,e.rotation)||e.rally&&!b.construction?.rally)return null;
   if((before.construction||b.construction)&&(before.width!==b.width||before.height!==b.height))return null;
   const area=structureFootprint(c,{...e,type:b.id});
   for(let y=area.y;y<area.y+area.rows;y++)for(let x=area.x;x<area.x+area.columns;x++){
     const p={x,y};if(x<0||y<0||x>=c.columns||y>=c.rows||c.blocked.some(q=>dist(p,q)===0)||s.troops.some(q=>dist(p,q)===0)||s.structures.some(q=>q.id!==e.id&&contains(structureFootprint(c,q),p)))return null;
   }
   return {...s,structures:s.structures.map(x=>x.id===e.id?{...e,type:b.id,hp,nextProduction:s.tick+(b.interval_ticks??0)}:x)};
 }
 return {...s,troops:s.troops.map(x=>x.id===e.id?{...e,type:next.id,hp}:x)};
}
export function hostile(s:StrategyState,a:StrategySide,b:StrategySide):boolean{return a!==b&&(s.factions?partyRelation(s,a,b)==='hostile':!s.development||s.development.relation==='hostile');}
function lineVisible(c:StrategyConfig,a:{x:number;y:number},b:{x:number;y:number}):boolean{
 if(!c.development?.fog?.line_of_sight)return true;
 const count=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 for(let i=1;i<count;i++){const x=Math.round(a.x+(b.x-a.x)*i/count),y=Math.round(a.y+(b.y-a.y)*i/count);if(visionBlocked(c,x,y))return false;}
 return true;
}
export function visibleCells(c:StrategyConfig,s:StrategyState,side:StrategySide):Set<number>{
 if(c.factions)return factionCells(c,s,side);
 const fog=c.development?.fog;if(!fog)return allVisible(c);
 return largeVisibility(c,s,side,()=>{
 const shared=s.development?.relation==='allied'&&c.development?.diplomacy?.share_vision;
 const result=new Set<number>();
 for(const e of [...s.structures,...s.troops].filter(e=>!embarked(e)&&(e.side===side||shared))){
   const r='ready' in e?fog.building_range:fog.unit_range;
   if(isLarge(c)||c.moba){for(const cell of visionFootprint(c,e.x,e.y,r,(x,y)=>lineVisible(c,e,{x,y})))result.add(cell);continue;}
   for(let y=Math.max(0,e.y-r);y<Math.min(c.rows,e.y+r+1);y++)for(let x=Math.max(0,e.x-r);x<Math.min(c.columns,e.x+r+1);x++){
     if(dist(e,{x,y})<=r&&lineVisible(c,e,{x,y}))result.add(y*c.columns+x);
   }
 }
 return result;
 });
}
export function canSee(c:StrategyConfig,s:StrategyState,side:StrategySide,e:{x:number;y:number;side?:StrategySide;type?:string;embarkedOn?:unknown}):boolean{
 if(typeof e.embarkedOn==='string')return false;if(e.side===side)return true;if(c.factions)return factionVision(c,s,side,e);
 if(c.development?.fog&&!visibleCells(c,s,side).has(e.y*c.columns+e.x))return false;
 const stealth=e.side&&c.development?.stealth?.find(x=>x.unit===e.type);
 return !stealth||[...s.structures,...s.troops].some(a=>a.side===side&&!embarked(a)&&dist(a,e)<=stealth.detection_range&&lineVisible(c,a,e));
}
export function explored(c:StrategyConfig,s:StrategyState,side:StrategySide,p:{x:number;y:number}):boolean{return c.factions?factionExplored(c,s,side,p.x,p.y):!c.development?.fog||seenContains(s.development?.fog?.[side==='player'?'player':'enemy'],p.y*c.columns+p.x);}
export function updateFog(c:StrategyConfig,s:StrategyState):StrategyState{
 const d=s.development;if(!d?.fog)return s;
 clearLargeVision(c,s);
 const fog={...d.fog};
 for(const side of SIDES){
   const visible=visibleCells(c,s,side),old=fog[side],seen=mergeSeen(c,old,visible);
   const memory=old.memory.filter(e=>!visible.has(e.y*c.columns+e.x));
   for(const e of [...s.structures,...s.troops].filter(e=>e.side!==side&&!embarked(e)&&canSee(c,s,side,e))){
     const at=memory.findIndex(x=>x.id===e.id);const known={id:e.id,type:e.type,x:e.x,y:e.y,tick:s.tick};if(at>=0)memory[at]=known;else memory.push(known);
   }
   fog[side]={...seen,memory:memory.slice(-40)};
 }
 return {...s,development:{...d,fog}};
}
const heroDef=(c:StrategyConfig,u:Troop)=>c.development?.heroes?.find(h=>h.unit===u.type);
export function heroLevel(c:StrategyConfig,s:StrategyState,u:Troop):number{return 1+(heroDef(c,u)?.thresholds.filter(t=>(s.development?.heroes[u.id]?.xp??0)>=t).length??0);}
function heroProgress(s:StrategyState,id:string):HeroProgress{return s.development?.heroes[id]??{xp:0,talents:[],loot:[]};}
function updateHero(s:StrategyState,id:string,p:HeroProgress):StrategyState{return {...s,development:{...s.development!,heroes:{...s.development!.heroes,[id]:p}}};}
export function heroHit(c:StrategyConfig,s:StrategyState,id:string|undefined,kill:boolean):StrategyState{
 const u=s.troops.find(x=>x.id===id),d=u&&heroDef(c,u);if(!d||!u||!s.development)return s;
 const p=heroProgress(s,u.id);let next=updateHero(s,u.id,{...p,xp:Math.min(1e6,p.xp+d.xp_hit+(kill?d.xp_kill:0))});if(kill)next=mobaKillPassive(c,next,u);const g=c.moba?.gold;return kill&&g?mobaGold(c,next,u.id,g.kill):next;
}
export function heroDamage(c:StrategyConfig,s:StrategyState,u:Troop,base:number):number{
 const d=heroDef(c,u),p=heroProgress(s,u.id);
 const equipment=c.moba?(c.development?.equipment?.filter(e=>p.inventory?.includes(e.id)).reduce((n,e)=>n+(e.damage_bonus??0),0)??0):(c.development?.equipment?.find(e=>e.id===p.equipped)?.damage_bonus??0);
 const bonus=equipment+(d?.talents.filter(t=>p.talents.includes(t.id)).reduce((n,t)=>n+(t.damage_bonus??0),0)??0)+(c.development?.loot?.filter(l=>p.loot.includes(l.id)).reduce((n,l)=>n+(l.damage_bonus??0),0)??0);
 return Math.max(1,Math.min(1000,Math.floor((base+bonus)*(faction(c,u.side)?.damage_percent??100)/100)));
}
export function effectiveMoveTicks(s:StrategyState,u:Troop,ticks:number):number{
 const effect=s.development?.effects.find(e=>e.target===u.id&&e.type==='slow'&&e.until>s.tick);
 return effect?Math.min(1200,Math.ceil(ticks*100/(100-effect.amount))):ticks;
}
export function shieldDamage(s:StrategyState,target:string,damage:number):{state:StrategyState;damage:number}{
 const d=s.development,e=d?.effects.find(e=>e.target===target&&e.type==='shield'&&e.until>s.tick);
 if(!d||!e)return {state:s,damage};
 const absorbed=shieldAbsorption(damage,e.amount),amount=absorbed.remaining;
 return {state:{...s,development:{...d,effects:amount?d.effects.map(x=>x===e?{...e,amount}:x):d.effects.filter(x=>x!==e)}},damage:absorbed.damage};
}
export function dropDefeated(s:StrategyState,u:Troop,c?:StrategyConfig):StrategyState{
 if(c&&mobaHero(c,u.id))return s;
 const d=s.development,p=d?.heroes[u.id];if(!d||!p?.inventory?.length)return s;
 const dropped=[...(d.dropped??[])];let nextId=s.nextId;const remaining:string[]=[];
 for(const item of p.inventory){if(dropped.length>=40){remaining.push(item);continue;}dropped.push({id:'fallen-'+nextId++,item,x:u.x,y:u.y});}
 return updateHero({...s,nextId,development:{...d,dropped}},u.id,{...p,inventory:remaining,equipped:p.equipped&&remaining.includes(p.equipped)?p.equipped:null});
}
export function abilitiesFor(c:StrategyConfig,u:Troop):AbilityDef[]{return c.development?.abilities?.filter(a=>a.unit===u.type)??[];}
export function stunned(s:StrategyState,u:Troop):boolean{return !!s.development?.effects.some(e=>e.target===u.id&&e.type==='stun'&&e.until>s.tick);}
function dashRoute(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,p:{x:number;y:number}):boolean{
 const distance=dist(u,p);if(!distance||distance>a.amount)return false;
 const route=c.terrain?movementRoute(c,s,u,{...p,level:u.level??0}):pathTo(u,p,q=>contains({x:0,y:0,columns:c.columns,rows:c.rows},q)&&!c.blocked.some(b=>b.x===q.x&&b.y===q.y)&&!s.troops.some(t=>t.id!==u.id&&t.x===q.x&&t.y===q.y)&&!s.structures.some(b=>contains(structureFootprint(c,b),q)),c.columns*c.rows);
 // Reject any blocked or detouring route; no wall crossing or displacement through another entity.
 return !!route&&route.length===distance&&route.every((q,i)=>dist(q,i?route[i-1]:u)===1);
}
function castReadyReason(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef):string|null{
 if(embarked(u)||u.hp<=0||stunned(s,u))return 'target';
 if(s.development?.casts?.some(c=>c.caster===u.id))return 'casting';
 if(a.windup_ticks&&(u.x!==u.targetX||u.y!==u.targetY||(u.level??0)!==(u.targetLevel??0)))return 'moving';
 if(a.unit!==u.type||!factionUnlocked(c,s,u.side,a.requires_research)||a.talent&&!heroProgress(s,u.id).talents.includes(a.talent))return 'research_locked';
 const gated=heroDef(c,u)?.talents.filter(t=>t.ability===a.id)??[];if(gated.length&&!gated.some(t=>heroProgress(s,u.id).talents.includes(t.id)))return 'research_locked';
 if((s.development?.cooldowns[u.id]?.[a.id]??0)>s.tick)return 'cooldown';
 const paid=debit(availableResources(s,u.side),a.costs,k=>isKnown(c,k));return paid.ok?null:paid.error;
}
function castReason(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,target:Structure|Troop):string|null{
 if(a.area_radius!==undefined||embarked(target)||target.hp<=0||a.effect==='stun'&&isStructure(target))return 'target';
 const reason=castReadyReason(c,s,u,a);if(reason)return reason;
 if(a.target==='self'&&target.id!==u.id||a.target==='ally'&&target.side!==u.side||a.target==='enemy'&&(!hostile(s,u.side,target.side)||!mobaTargetAllowed(c,s,u,target)))return 'target';
 if(!canSee(c,s,u.side,target)||dist(u,target)>a.range)return 'range';
 return null;
}
export function abilityAreaReason(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,p:{x:number;y:number}):string|null{
 if(!a.area_radius||a.target==='self'||!int(p.x,0,c.columns-1)||!int(p.y,0,c.rows-1))return 'target';
 const reason=castReadyReason(c,s,u,a);if(reason)return reason;
 if(dist(u,p)>a.range||c.development?.fog&&!visibleCells(c,s,u.side).has(p.y*c.columns+p.x))return 'range';
 if(a.effect==='dash'&&!dashRoute(c,s,u,a,p))return 'target';
 return null;
}
export function abilityReason(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,target:Structure|Troop):string|null{return castReason(c,s,u,a,target);}
function spendAbility(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef):StrategyState|null{
 const paid=debit(availableResources(s,u.side),a.costs,k=>isKnown(c,k));if(!paid.ok)return null;
 const next=withResources(s,u.side,paid.resources),d=next.development!;
 return {...next,development:{...d,cooldowns:{...d.cooldowns,[u.id]:{...d.cooldowns[u.id],[a.id]:s.tick+a.cooldown_ticks}}}};
}
function applyAbilityEffect(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,target:Structure|Troop):StrategyState{
 let next=s;
 if(a.effect==='dash'||a.effect==='stun'&&isStructure(target))return next;
 if(a.effect==='damage'||a.effect==='heal'){
   const shield=a.effect==='damage'?shieldDamage(next,target.id,a.amount):{state:next,damage:0};next=shield.state;
   const max=('ready' in target?c.buildings:c.units).find(x=>x.id===target.type)!.health;
   const hp=a.effect==='heal'?Math.min(max,target.hp+a.amount):Math.max(0,target.hp-shield.damage);
   if(hp===0&&!isStructure(target))next=dropDefeated(next,target,c);
   next={...next,structures:next.structures.map(x=>x.id===target.id?{...x,hp}:x).filter(e=>e.hp>0),troops:next.troops.map(x=>x.id===target.id?{...x,hp}:x).filter(e=>e.hp>0)};
   if(a.effect==='damage'&&shield.damage>0){next=heroHit(c,next,u.id,hp===0);if(hp===0)next=mobaCampReward(c,next,u.id,target.id);}
 }else{
   const d=next.development!;const before=d.effects.find(e=>e.target===target.id&&e.type===a.effect&&e.until>s.tick);
   const stacked=stackTimedEffect(before,a.amount,s.tick,a.duration_ticks!,a.effect==='slow'?90:a.effect==='stun'?1:1000,a.stacking);
   const effect:UnitEffect={target:target.id,type:a.effect,...stacked,source:u.id};
   next={...next,development:{...d,effects:[...d.effects.filter(e=>!(e.target===target.id&&e.type===a.effect)),effect].slice(-80)}};
 }
 return next;
}
function cast(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,target:Structure|Troop):StrategyState|null{
 if(castReason(c,s,u,a,target))return null;
 const paid=spendAbility(c,s,u,a);if(!paid)return null;
 if(!a.windup_ticks)return applyAbilityEffect(c,paid,u,a,target);
 const d=paid.development!;
 if((d.casts?.length??0)>=40)return null;
 const pending:PendingAbility={caster:u.id,ability:a.id,target:target.id,due:s.tick+a.windup_ticks,x:u.x,y:u.y,hp:u.hp};
 return {...paid,development:{...d,casts:[...(d.casts??[]),pending]}};

}
function castArea(c:StrategyConfig,s:StrategyState,u:Troop,a:AbilityDef,p:{x:number;y:number}):StrategyState|null{
 if(abilityAreaReason(c,s,u,a,p))return null;
 let next=spendAbility(c,s,u,a);if(!next)return null;
 if(a.effect==='dash'){
   next={...next,troops:next.troops.map(t=>t.id===u.id?{...t,x:p.x,y:p.y,targetX:p.x,targetY:p.y,moveReady:s.tick+1}:t)};
   clearLargeVision(c,next);return next;
 }
 const radius=a.area_radius!;
 // Stable entity order; every member is affected at most once and one cooldown/cost is booked.
 const targets=[...s.troops,...s.structures].filter(e=>e.hp>0&&!embarked(e)&&(a.target==='enemy'?hostile(s,u.side,e.side)&&mobaTargetAllowed(c,s,u,e):e.side===u.side)&&
   ('ready' in e?(()=>{const a=structureFootprint(c,e);const dx=Math.max(0,a.x-p.x,p.x-(a.x+a.columns-1)),dy=Math.max(0,a.y-p.y,p.y-(a.y+a.rows-1));return dx*dx+dy*dy<=radius*radius;})():troopFootprint(c,e.type,e).some(q=>Math.pow(q.x-p.x,2)+Math.pow(q.y-p.y,2)<=radius*radius))).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 for(const target of targets)next=applyAbilityEffect(c,next,u,a,target);
 return next;
}
export function advancedCommand(c:StrategyConfig,s:StrategyState,cmd:Command,actor:StrategySide):Decision|null{
 if(!c.development||!s.development)return null;
 const deny=(reason:string):Decision=>({ok:false,reason}),ok=(state:StrategyState):Decision=>({ok:true,state});
 if(cmd.kind==='research'){
   const t=technologies(c).find(x=>x.id===cmd.type);if(!t)return deny('unknown');
   const reason=advancedResearchAvailability(c,s,actor,t);if(reason)return deny(reason);
   const paid=debit(availableResources(s,actor),t.costs,k=>isKnown(c,k));if(!paid.ok)return deny(paid.error);
   const r=researchForSide(s,actor)!;return ok(withResearch(withResources(s,actor,paid.resources),actor,{completed:r.completed,queue:[...r.queue,{id:t.id,remaining:t.duration_ticks}]}));
 }
 if(cmd.kind==='research_cancel'||cmd.kind==='research_pause'){
   const r=researchForSide(s,actor),job=r?.queue.find(j=>j.id===cmd.type),t=technologies(c).find(x=>x.id===cmd.type);
   if(!r||!job||!t)return deny('unknown');
   if(cmd.kind==='research_pause')return ok(withResearch(s,actor,{...r,queue:r.queue.map(j=>j===job?{...j,paused:!j.paused}:j)}));
   // Remove dependent queued jobs as well; each reservation is refunded exactly once.
   let next=s,queue=[...r.queue];const removed=new Set([job.id]),preceding=new Set(r.completed);let era=eraIndex(c,eraForSide(s,actor));
   for(const q of queue){const a=technologies(c).find(x=>x.id===q.id)!;if(removed.has(q.id)||a.requires?.some(k=>!preceding.has(k))||a.requires_any?.length&&!a.requires_any.some(k=>preceding.has(k))||a.requires_era&&eraIndex(c,a.requires_era)>era){removed.add(q.id);continue;}preceding.add(q.id);if(a.grants_era)era=Math.max(era,eraIndex(c,a.grants_era));}
   for(const q of queue.filter(j=>removed.has(j.id))){const a=technologies(c).find(x=>x.id===q.id)!;next=refund(c,next,actor,a.costs,a.cancel_refund_percent??100);}
   queue=queue.filter(j=>!removed.has(j.id));return ok(withResearch(next,actor,{completed:r.completed,queue}));
 }
 if(cmd.kind==='modernize'){
   const e=[...s.structures,...s.troops].find(x=>x.id===cmd.entity&&x.side===actor);
   const m=c.development.modernizations?.find(x=>x.id===cmd.type&&x.mode==='paid');
   if(!e||!m)return deny('unknown');
   const changed=transform(c,s,e,m);if(!changed)return deny('terrain');
   const paid=debit(availableResources(s,actor),m.costs??[],k=>isKnown(c,k));return paid.ok?ok(withResources(changed,actor,paid.resources)):deny(paid.error);
 }
 if(cmd.kind==='diplomacy'){
   const d=c.development.diplomacy;if(actor!=='player'||!d||!d.player_offers?.includes(cmd.relation)||!d.enemy_accepts?.includes(cmd.relation)||cmd.relation===s.development.relation)return deny('unavailable');
   return ok({...s,bolts:cmd.relation==='hostile'?s.bolts:[],development:{...s.development,relation:cmd.relation}});
 }
 if(cmd.kind==='ability_area'){
   const u=s.troops.find(x=>x.id===cmd.troop&&x.side===actor),a=c.development.abilities?.find(x=>x.id===cmd.type);
   if(!u||!a)return deny('unknown');const reason=abilityAreaReason(c,s,u,a,cmd);if(reason)return deny(reason);
   const changed=castArea(c,s,u,a,cmd);return changed?ok(changed):deny('invalid');
 }
 if(cmd.kind==='ability'){
   const u=s.troops.find(x=>x.id===cmd.troop&&x.side===actor),a=c.development.abilities?.find(x=>x.id===cmd.type),target=[...s.troops,...s.structures].find(x=>x.id===cmd.target);
   if(!u||!a||!target)return deny('unknown');const reason=castReason(c,s,u,a,target);if(reason)return deny(reason);const changed=cast(c,s,u,a,target);return changed?ok(changed):deny('invalid');
 }
 if(cmd.kind==='hero_talent'||cmd.kind==='hero_loot'||cmd.kind==='hero_equip'||cmd.kind==='hero_drop'||cmd.kind==='hero_pickup'||cmd.kind==='encounter'){
   const u=s.troops.find(x=>x.id===cmd.troop&&x.side===actor),d=u&&heroDef(c,u);if(!u||!d||embarked(u))return deny('unknown');
   const p=heroProgress(s,u.id);
   if(cmd.kind==='hero_talent'){
     const t=d.talents.find(x=>x.id===cmd.type);
     if(!t||heroLevel(c,s,u)<t.level||d.talents.some(x=>x.level===t.level&&p.talents.includes(x.id)))return deny('unavailable');
     return ok(updateHero(s,u.id,{...p,talents:[...p.talents,t.id]}));
   }
   const withItem=(p:HeroProgress,item?:string):HeroProgress=>item?{...p,inventory:[...new Set([...(p.inventory??[]),item])].slice(0,24)}:p;
   if(cmd.kind==='hero_equip'||cmd.kind==='hero_drop'){
     if(!p.inventory?.includes(cmd.type)||!c.development.equipment?.some(e=>e.id===cmd.type))return deny('unavailable');
     if(cmd.kind==='hero_equip')return ok(updateHero(s,u.id,{...p,equipped:p.equipped===cmd.type?null:cmd.type}));
     const drops=s.development.dropped??[];if(drops.length>=40)return deny('limit');
     return ok(updateHero({...s,development:{...s.development,dropped:[...drops,{id:'drop-'+cmd.seq,item:cmd.type,x:u.x,y:u.y}]}},u.id,{...p,inventory:p.inventory.filter(x=>x!==cmd.type),equipped:p.equipped===cmd.type?null:p.equipped??null}));
   }
   if(cmd.kind==='hero_pickup'){
     const found=s.development.dropped?.find(x=>x.id===cmd.type);if(!found||dist(u,found)>1||p.inventory?.includes(found.item))return deny('unavailable');
     return ok(updateHero({...s,development:{...s.development,dropped:s.development.dropped!.filter(x=>x.id!==found.id)}},u.id,withItem(p,found.item)));
   }
   if(cmd.kind==='encounter'){
     const npc=c.development.encounters?.find(e=>e.id===cmd.type),choice=npc?.choices.find(e=>e.id===cmd.choice);
     if(actor!=='player'||!npc||!choice||s.development.encountered?.includes(npc.id)||dist(u,npc)>1||!canSee(c,s,actor,npc))return deny('unavailable');
     const pay=debit(s.resources,choice.costs,k=>isKnown(c,k));if(!pay.ok)return deny(pay.error);
     return ok(updateHero({...s,resources:pay.resources,development:{...s.development,encountered:[...(s.development.encountered??[]),npc.id]}},u.id,withItem({...p,xp:Math.min(1e6,p.xp+choice.xp)},choice.equipment)));
   }
   const loot=c.development.loot?.find(x=>x.id===cmd.type);
   if(!loot||s.development.claimed.includes(loot.id)||dist(u,loot)>1||!canSee(c,s,actor,loot))return deny('unavailable');
   return ok(updateHero({...s,development:{...s.development,claimed:[...s.development.claimed,loot.id]}},u.id,withItem({...p,xp:Math.min(1e6,p.xp+loot.xp),loot:[...p.loot,loot.id]},loot.equipment)));
 }
 return null;
}
export function isAdvancedCommand(m:unknown,large=false):boolean{
 if(!object(m)||m['side']!==undefined&&!validSide(m['side']))return false;
 switch(m['kind']){
  case 'research_cancel':case 'research_pause':return ident(m['type']);
  case 'modernize':return ident(m['entity'])&&ident(m['type']);
  case 'diplomacy':return relation(m['relation']);
  case 'ability':return ident(m['troop'])&&ident(m['type'])&&ident(m['target']);
  case 'ability_area':return ident(m['troop'])&&ident(m['type'])&&int(m['x'],0,large?127:19)&&int(m['y'],0,large?127:19);
  case 'encounter':return ident(m['troop'])&&ident(m['type'])&&ident(m['choice']);
  case 'hero_talent':case 'hero_loot':case 'hero_equip':case 'hero_drop':case 'hero_pickup':return ident(m['troop'])&&ident(m['type']);
  default:return false;
 }
}
/** A windup can be broken by damage, movement, destruction, transport or loss of the target.
 * Costs and cooldown start exactly once at launch, even if interrupted. */
function resolvePendingAbilities(c:StrategyConfig,s:StrategyState):StrategyState{
 if(!s.development?.casts?.length)return s;
 let next=s;
 const pending:PendingAbility[]=[];
 for(const cast of s.development.casts){
  const u=next.troops.find(e=>e.id===cast.caster),a=c.development?.abilities?.find(e=>e.id===cast.ability);
  const target=[...next.structures,...next.troops].find(e=>e.id===cast.target);
  if(!u||!a||!a.windup_ticks||u.type!==a.unit||u.hp<=0||embarked(u)||stunned(next,u)||u.x!==cast.x||u.y!==cast.y||
    u.x!==u.targetX||u.y!==u.targetY||(u.level??0)!==(u.targetLevel??0)||(a.interrupt_on_damage!==false&&u.hp<cast.hp)||
    !target||target.hp<=0||embarked(target)||a.target==='self'&&target.id!==u.id||a.target==='ally'&&target.side!==u.side||
    a.target==='enemy'&&(!hostile(next,u.side,target.side)||!mobaTargetAllowed(c,next,u,target))||!canSee(c,next,u.side,target)||dist(u,target)>a.range)continue;
  if(cast.due>next.tick){pending.push(cast);continue;}
  next=applyAbilityEffect(c,next,u,a,target);
 }
 return {...next,development:{...next.development!,casts:pending}};
}
export function advanceDevelopment(c:StrategyConfig,s:StrategyState):StrategyState{
 if(!s.development)return s;
 let next=updateResearch(c,s,'player');for(const side of c.factions?c.factions.parties.filter(p=>p.side!=='player').map(p=>p.side):['enemy'] as const)next=updateResearch(c,next,side);
 for(const e of [...next.structures,...next.troops]){
   const m=c.development?.modernizations?.find(m=>m.mode==='automatic'&&m.from===e.type&&m.kind===('ready' in e?'building':'unit')&&modernReady(c,next,e.side,m));
   if(m)next=transform(c,next,e,m)??next;
 }
 const living=new Set([...next.structures,...next.troops].map(e=>e.id));
 const d=next.development!;next={...next,development:{...d,effects:d.effects.filter(e=>activeUntil(next.tick,e.until)&&living.has(e.target)),
   heroes:Object.fromEntries(Object.entries(d.heroes).filter(([id])=>living.has(id)||mobaHero(c,id)||c.development?.campaign?.members.some(m=>m.spawn===id))),
   cooldowns:Object.fromEntries(Object.entries(d.cooldowns).filter(([id])=>living.has(id)))}};
 next=resolvePendingAbilities(c,next);
 // Bots learn one authored talent per unlocked tier automatically, while the
 // player deliberately chooses a build. No hidden XP or inventory grant.
 if(c.moba)for(const u of next.troops){if(u.id===c.moba.player_hero||!mobaHero(c,u.id))continue;const p=heroProgress(next,u.id),d=heroDef(c,u);const talent=d?.talents.find(t=>t.level<=heroLevel(c,next,u)&&!d.talents.some(x=>x.level===t.level&&p.talents.includes(x.id)));if(talent)next=updateHero(next,u.id,{...p,talents:[...p.talents,talent.id]});}
 // Optional authored automatic support/offense abilities; stable target order.
 if(!c.moba&&!c.development?.abilities?.some(a=>a.auto))return next;
 for(const id of next.troops.map(u=>u.id)){
   const u=next.troops.find(x=>x.id===id);if(!u||embarked(u)||c.moba&&(u.id===c.moba.player_hero||!mobaHero(c,u.id)))continue;
   for(const a of abilitiesFor(c,u).filter(a=>c.moba?a.auto!==false:a.auto)){
     const candidates=[...next.troops,...next.structures].sort((x,y)=>dist(u,x)-dist(u,y)||x.id.localeCompare(y.id));
     if(c.moba&&a.effect==='dash'){const foes=candidates.filter(e=>hostile(next,u.side,e.side)&&canSee(c,next,u.side,e));const enemy=foes[0];if(enemy&&dist(u,enemy)>1){const destinations=[{x:enemy.x+1,y:enemy.y},{x:enemy.x-1,y:enemy.y},{x:enemy.x,y:enemy.y+1},{x:enemy.x,y:enemy.y-1}].sort((a,b)=>dist(u,a)-dist(u,b));const dest=destinations.find(p=>!abilityAreaReason(c,next,u,a,p));if(dest){const changed=castArea(c,next,u,a,dest);if(changed)next=changed;break;}}continue;}
     if(c.moba&&a.area_radius!==undefined){const target=candidates.find(e=>(a.target==='enemy'?hostile(next,u.side,e.side)&&mobaTargetAllowed(c,next,u,e):e.side===u.side)&&canSee(c,next,u.side,e)&&!abilityAreaReason(c,next,u,a,e)&&(a.effect!=='heal'||e.hp<('ready' in e?c.buildings:c.units).find(t=>t.id===e.type)!.health));if(target){const changed=castArea(c,next,u,a,target);if(changed)next=changed;break;}continue;}
     const target=candidates.find(e=>!castReason(c,next,u,a,e)&&(a.effect!=='heal'||e.hp<('ready' in e?c.buildings:c.units).find(t=>t.id===e.type)!.health));
     if(target){const changed=cast(c,next,u,a,target);if(changed)next=changed;break;}
   }
 }
 return next;
}
export function readDevelopment(v:unknown,c?:StrategyConfig,large=false):boolean{
 large=large||!!c&&isLarge(c);
 if(!object(v)||!object(v['eras'])||!SIDES.every(side=>v['eras']&&((v['eras'] as Record<string,unknown>)[side]===null||ident((v['eras'] as Record<string,unknown>)[side])))||!relation(v['relation'])||!object(v['enemyResearch']))return false;
 const r=v['enemyResearch'];
 if(!Array.isArray(r['completed'])||r['completed'].length>12||!r['completed'].every(ident)||!array<ResearchJob>(r['queue'],4,j=>ident(j.id)&&int(j.remaining,1,1200)&&(j.paused===undefined||typeof j.paused==='boolean')))return false;
 const keys=[...r['completed'],...r['queue'].map(j=>j.id)];if(new Set(keys).size!==keys.length||keys.length>12)return false;
 if(!object(v['heroes'])||Object.keys(v['heroes']).length>(large?200:40)||!Object.entries(v['heroes']).every(([id,h])=>ident(id)&&object(h)&&int(h['xp'],0,1e6)&&Array.isArray(h['talents'])&&list(h['talents'],16,ident)&&Array.isArray(h['loot'])&&list(h['loot'],24,ident)&&(h['inventory']===undefined||Array.isArray(h['inventory'])&&list(h['inventory'],24,ident))&&(h['equipped']===undefined||h['equipped']===null||ident(h['equipped'])&&Array.isArray(h['inventory'])&&h['inventory'].includes(h['equipped']))))return false;
 if(!Array.isArray(v['claimed'])||!list(v['claimed'],24,ident)||!object(v['cooldowns'])||Object.keys(v['cooldowns']).length>(large?200:40)||!Object.entries(v['cooldowns']).every(([id,row])=>ident(id)&&object(row)&&Object.keys(row).length<=24&&Object.entries(row).every(([k,n])=>ident(k)&&int(n,0,large?13200:7200))))return false;
 if(!array<UnitEffect>(v['effects'],large?400:80,e=>ident(e.target)&&ident(e.source)&&['shield','slow','stun'].includes(e.type)&&int(e.amount,1,e.type==='stun'?1:1000)&&int(e.until,1,large?13200:7200)))return false;
 if(v['fog']!==undefined){const fog=v['fog'];if(!object(fog)||!SIDES.every(side=>{const f=fog[side];return object(f)&&validSeen(f,large,c)&&array<LastSeen>(f['memory'],40,e=>ident(e.id)&&ident(e.type)&&int(e.x,0,large?127:19)&&int(e.y,0,large?127:19)&&int(e.tick,0,large?12000:6000));}))return false;}
 if(v['dropped']!==undefined&&(!array<DroppedEquipment>(v['dropped'],40,e=>ident(e.id)&&ident(e.item)&&int(e.x,0,large?127:19)&&int(e.y,0,large?127:19))||!unique(v['dropped'])))return false;
 if(v['casts']!==undefined&&(!array<PendingAbility>(v['casts'],large?200:40,e=>ident(e.caster)&&ident(e.ability)&&ident(e.target)&&int(e.due,1,large?13200:7200)&&int(e.x,0,c?c.columns-1:127)&&int(e.y,0,c?c.rows-1:127)&&int(e.hp,1,10000)&&(!c||!!c.development?.abilities?.some(a=>a.id===e.ability&&a.windup_ticks)))||new Set((v['casts'] as PendingAbility[]).map(e=>e.caster)).size!==(v['casts'] as PendingAbility[]).length))return false;
 if(v['encountered']!==undefined&&(!Array.isArray(v['encountered'])||!list(v['encountered'],24,ident)))return false;
 if(c&&(!c.development||!!c.development.fog!==!!v['fog']||!keys.every(k=>technologies(c).some(t=>t.id===k))))return false;
 return true;
}
