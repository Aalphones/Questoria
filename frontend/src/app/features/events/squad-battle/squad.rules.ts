import { ControlArt, isControlArt } from '../../../services/control-art';

export type Role = 'tank'|'attacker'|'healer'|'support'|'controller';
export type Effect = 'damage'|'heal'|'shield'|'poison'|'weakness'|'cleanse'|'drain'|'taunt'|'expose'|'regenerate';
export interface Ability {
  id:string; label:string; effect:Effect; target:'enemy'|'ally'|'self'|'all_enemies'|'all_allies';
  power:number; cooldown:number; duration?:number; requires_tag?:string; bonus_below_half?:number; ignore_front?:boolean; sprite_asset_id?:string;
}
export function abilityDescription(a:Ability):string {
 const duration=a.duration??2;
 const effect:Record<Effect,string>={
  damage:a.power+' % Angriffskraft',heal:a.power+' % Angriffskraft als Heilung',shield:a.power+' Schildpunkte',
  poison:duration+' Züge Gift (8 % maximale LP je eigenem Zug)',
  weakness:duration+' Züge 30 % weniger Angriffsschaden',cleanse:'Entfernt Gift, Schwäche und Entblößung',
  drain:a.power+' % Angriffskraft; heilt um die Hälfte des LP-Schadens',
  taunt:duration+' Züge erzwingt gegnerische Einzelangriffe auf dieses Ziel',
  expose:duration+' Züge 30 % mehr erlittener Angriffsschaden',
  regenerate:duration+' Züge 8 % maximale LP Heilung je eigenem Zug',
 };
 return effect[a.effect]+(a.ignore_front?' · umgeht Vorderreihe':'')+(a.requires_tag?' · benötigt Team-Tag '+a.requires_tag:'')+(a.bonus_below_half?' · unter halben LP +'+a.bonus_below_half+' % Stärke':'');
}
export interface Gear { slot:string; item_id:string; label:string; hp?:number; attack?:number; speed?:number; shield?:number; }
export interface Hero {
  id:string; name:string; role:Role; tags?:string[]; sprite?:string;
  hp:number; attack:number; speed:number; abilities:Ability[];
  starter?:boolean; fragment_item_id?:string; recruit_cost?:number;
  train_resource_id?:string; train_cost?:number; max_level?:number;
  max_rank?:number; rank_cost?:number; rank_item_id?:string; rank_resource_id?:string; equipment?:Gear[];
}
export interface SquadConfig {
  title:string; roster_id:string; team_size:number; heroes:Hero[]; waves:Hero[][];
  background?:string; control_art?:ControlArt; reinforcements?:number; synergy?:{tag:string; count:number; shield:number};
}
export interface Roster { levels:Record<string,number>; team:string[]; revision:number; ranks?:Record<string,number>; equipment?:Record<string,Record<string,string>>; }
export interface RosterWrite { expectedRevision:number; team:string[]; purchases:Purchase[]; session:string }
export type Purchase = { hero:string; kind:'recruit'|'train'|'rank' } | { hero:string; kind:'equip'; slot:string; item:string } | { hero:string; kind:'unequip'; slot:string };
export interface Preparation { roster:Roster; resources:Record<string,number>; items:Record<string,number> }
export interface Unit { charge?:number; rank:number; gear:string[]; key:string; hero:Hero; hp:number; max:number; shield:number; poison:number; weakness:number; taunt:number; expose:number; regeneration:number; cooldowns:Record<string,number>; front:boolean; side:'hero'|'enemy'; }
export interface CombatImpact {
 key:string; health:number; shield:number; status?:string;
}
export interface CombatAction { actor:string; ability:string; name:string; effect:Effect; impacts:CombatImpact[]; }
export interface Battle { units:Unit[]; wave:number; round:number; cursor:number; order:string[]; status:'playing'|'won'|'lost'; log:string; action?:CombatAction; }
export interface Move { ability:string; target:string }
export const validId=(x:unknown):x is string=>typeof x==='string' && /^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(x) && !['__proto__','constructor','prototype'].includes(x);
// Vom Server erzeugte Katalog-IDs können mit einer Ziffer beginnen.
const catalogId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
const int=(x:unknown,min:number,max:number):x is number=>Number.isSafeInteger(x)&&Number(x)>=min&&Number(x)<=max;
const label=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=160;
const unique=(ids:string[])=>new Set(ids).size===ids.length;
const list=(x:unknown,min:number,max:number):x is unknown[]=>Array.isArray(x)&&x.length>=min&&x.length<=max;
const isRecord=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function isRoster(x:unknown):x is Roster {
 const r=x as Roster;
 return !!r&&typeof r==='object'&&int(r.revision,1,1e9)&&!!r.levels&&typeof r.levels==='object'&&!Array.isArray(r.levels)&&Object.keys(r.levels).length<=64&&Object.entries(r.levels).every(([k,v])=>validId(k)&&int(v,1,60))&&list(r.team,1,5)&&r.team.every(k=>validId(k)&&Object.hasOwn(r.levels,k))&&unique(r.team)
 &&(r.ranks===undefined||isRecord(r.ranks)&&Object.keys(r.ranks).length<=64&&Object.entries(r.ranks).every(([k,v])=>validId(k)&&Object.hasOwn(r.levels,k)&&int(v,1,5)))
 &&(r.equipment===undefined||isRecord(r.equipment)&&Object.keys(r.equipment).length<=64&&Object.entries(r.equipment).every(([k,v])=>validId(k)&&Object.hasOwn(r.levels,k)&&isRecord(v)&&Object.keys(v).length<=4&&Object.entries(v).every(([slot,item])=>validId(slot)&&catalogId(item))));
}
export function isSquadConfig(x:unknown):x is SquadConfig {
 const c=x as SquadConfig;
 const ability=(a:Ability)=>!!a&&validId(a.id)&&label(a.label)&&['damage','heal','shield','poison','weakness','cleanse','drain','taunt','expose','regenerate'].includes(a.effect)&&['enemy','ally','self','all_enemies','all_allies'].includes(a.target)&&int(a.power,1,100)&&int(a.cooldown,0,9)&&(a.duration===undefined||int(a.duration,1,6))&&(a.requires_tag===undefined||validId(a.requires_tag))&&(a.bonus_below_half===undefined||int(a.bonus_below_half,1,100))&&(a.ignore_front===undefined||typeof a.ignore_front==='boolean')&&(a.sprite_asset_id===undefined||typeof a.sprite_asset_id==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|webp|jpe?g|avif|gif)$/i.test(a.sprite_asset_id));
 const gear=(g:Gear)=>!!g&&validId(g.slot)&&catalogId(g.item_id)&&label(g.label)&&(g.hp===undefined||int(g.hp,0,500))&&(g.attack===undefined||int(g.attack,0,100))&&(g.speed===undefined||int(g.speed,0,25))&&(g.shield===undefined||int(g.shield,0,100))&&!!((g.hp??0)+(g.attack??0)+(g.speed??0)+(g.shield??0));
 const hero=(h:Hero)=>!!h&&validId(h.id)&&label(h.name)&&['tank','attacker','healer','support','controller'].includes(h.role)&&int(h.hp,1,2000)&&int(h.attack,1,200)&&int(h.speed,1,100)&&Array.isArray(h.abilities)&&h.abilities.length>=1&&h.abilities.length<=4&&h.abilities.every(ability)&&unique(h.abilities.map(a=>a.id))&&h.abilities.some(a=>a.cooldown===0&&!a.requires_tag&&a.effect==='damage'&&a.target==='enemy')&&(!h.tags||(Array.isArray(h.tags)&&h.tags.length<=10&&h.tags.every(validId)))&&(h.max_level===undefined||int(h.max_level,1,60))&&(h.recruit_cost===undefined||(int(h.recruit_cost,1,10000)&&catalogId(h.fragment_item_id)))&&(h.train_cost===undefined||(int(h.train_cost,1,10000)&&catalogId(h.train_resource_id)))
 &&(h.max_rank===undefined?h.rank_cost===undefined&&h.rank_item_id===undefined&&h.rank_resource_id===undefined:int(h.max_rank,2,5)&&int(h.rank_cost,1,10000)&&((catalogId(h.rank_item_id)&&h.rank_resource_id===undefined)||(catalogId(h.rank_resource_id)&&h.rank_item_id===undefined)))
 &&(h.equipment===undefined||Array.isArray(h.equipment)&&h.equipment.length<=12&&h.equipment.every(gear)&&new Set(h.equipment.map(g=>g.slot)).size<=4&&unique(h.equipment.map(g=>g.slot+':'+g.item_id)));
 return !!c&&(c.control_art===undefined||isControlArt(c.control_art))&&label(c.title)&&validId(c.roster_id)&&int(c.team_size,1,5)&&Array.isArray(c.heroes)&&c.heroes.length>=1&&c.heroes.length<=64&&c.heroes.every(hero)&&unique(c.heroes.map(h=>h.id))&&c.heroes.some(h=>h.starter)&&Array.isArray(c.waves)&&c.waves.length>=1&&c.waves.length<=5&&c.waves.every(w=>Array.isArray(w)&&w.length>=1&&w.length<=5&&w.every(hero)&&unique(w.map(h=>h.id)))&&(c.reinforcements===undefined||int(c.reinforcements,0,200))&&(!c.synergy||(validId(c.synergy.tag)&&int(c.synergy.count,2,5)&&int(c.synergy.shield,1,100)));
}
export function prepare(c:Pick<SquadConfig,'heroes'|'team_size'>, stored:Roster|undefined, resources:Readonly<Record<string,number>>,items:Readonly<Record<string,number>>, purchases:Purchase[], team?:string[]):Preparation|null {
 if(purchases.length>100)return null;
 const levels={...(stored?.levels??{})}, ranks={...(stored?.ranks??{})}, equipment=Object.fromEntries(Object.entries(stored?.equipment??{}).map(([id,slots])=>[id,{...slots}])), res={...resources}, inv={...items};
 for(const h of c.heroes) if(h.starter&&!Object.hasOwn(levels,h.id)) levels[h.id]=1;
 for(const p of purchases){
  const h=c.heroes.find(v=>v.id===p.hero); if(!h)return null;
  const level=levels[h.id]??0;
  if(p.kind==='recruit'){const id=h.fragment_item_id,cost=h.recruit_cost;if(level||!id||!cost||(inv[id]??0)<cost)return null;inv[id]-=cost;levels[h.id]=1;}
  else if(p.kind==='train'){const id=h.train_resource_id,cost=h.train_cost;if(!level||level>=(h.max_level??1)||!id||!cost||(res[id]??0)<cost)return null;res[id]-=cost;levels[h.id]=level+1;}
  else if(p.kind==='rank'){
   const rank=ranks[h.id]??1, cost=h.rank_cost;
   const box=h.rank_item_id?inv:res,id=h.rank_item_id??h.rank_resource_id;
   if(!level||rank>=(h.max_rank??1)||!cost||!id||(box[id]??0)<cost)return null;
   box[id]-=cost;ranks[h.id]=rank+1;
  }
  else if(p.kind==='equip'){
   const option=h.equipment?.find(g=>g.slot===p.slot&&g.item_id===p.item);
   const slots=equipment[h.id]??{},old=slots[p.slot];
   if(!level||!option||old===p.item||(!old&&Object.keys(slots).length>=4)||(inv[p.item]??0)<1)return null;
   inv[p.item]-=1;
   if(old){if(!Number.isSafeInteger((inv[old]??0)+1))return null;inv[old]=(inv[old]??0)+1;}
   equipment[h.id]={...slots,[p.slot]:p.item};
  }
  else if(p.kind==='unequip'){
   const slots=equipment[h.id]??{},old=slots[p.slot];
   if(!level||!old||!Number.isSafeInteger((inv[old]??0)+1))return null;
   inv[old]=(inv[old]??0)+1;delete slots[p.slot];if(!Object.keys(slots).length)delete equipment[h.id];
  }
  else return null;
 }
 const current=c.heroes.filter(h=>Object.hasOwn(levels,h.id)).map(h=>h.id);
 const prior = stored?.team.filter(id=>current.includes(id)).slice(0,c.team_size)??[];
 const chosen=team??(prior.length?prior:current.slice(0,c.team_size));
 if(!chosen.length||chosen.length>c.team_size||!unique(chosen)||chosen.some(id=>!current.includes(id)))return null;
 return {roster:{revision:stored?.revision??0,levels,team:chosen,...(Object.keys(ranks).length?{ranks}:{}),...(Object.keys(equipment).length?{equipment}:{})},resources:res,items:inv};
}
const enemyUnits=(c:SquadConfig,wave:number)=>c.waves[wave].map((h,i):Unit=>unit(h,1,'enemy',i));
export function heroStats(h:Hero,level:number,rank:number,slots:Record<string,string>={}){
 const gear=h.equipment?.filter(g=>slots[g.slot]===g.item_id)??[];
 const bonus=(key:'hp'|'attack'|'speed'|'shield')=>gear.reduce((sum,g)=>sum+(g[key]??0),0);
 return {hp:h.hp+(level-1)*Math.ceil(h.hp*.08)+(rank-1)*Math.ceil(h.hp*.15)+bonus('hp'),
   attack:h.attack+(level-1)*Math.ceil(h.attack*.08)+(rank-1)*Math.ceil(h.attack*.15)+bonus('attack'),
   speed:h.speed+bonus('speed'),shield:bonus('shield'),gear:gear.map(g=>g.label)};
}
function unit(h:Hero,level:number,side:Unit['side'],i:number,rank=1,slots:Record<string,string>={}):Unit {
 const stats=heroStats(h,level,rank,slots), max=stats.hp;
 return {rank,gear:stats.gear,key:side+'_'+h.id,hero:{...h,attack:stats.attack,speed:stats.speed},hp:max,max,shield:stats.shield,poison:0,weakness:0,taunt:0,expose:0,regeneration:0,cooldowns:{},front:i<2,side};
}
function order(units:Unit[]){return units.filter(u=>u.hp>0).sort((a,b)=>b.hero.speed-a.hero.speed||(a.key<b.key?-1:a.key>b.key?1:0)).map(u=>u.key);}
export function startBattle(c:SquadConfig,r:Roster):Battle {
 const allies=r.team.map((id,i)=>unit(c.heroes.find(h=>h.id===id)!,r.levels[id],'hero',i,r.ranks?.[id]??1,r.equipment?.[id]));
 const synergy=c.synergy;
 const shield=(synergy&&allies.filter(u=>u.hero.tags?.includes(synergy.tag)).length>=synergy.count?synergy.shield:0)+Math.min(20,c.reinforcements??0);
 allies.forEach(u=>u.shield+=shield);
 const units=[...allies,...enemyUnits(c,0)];
 return {units,wave:0,round:1,cursor:0,order:order(units),status:'playing',log:shield?'Team-Bonus: '+shield+' Schild.':'Die Begegnung beginnt.'};
}
export function actor(b:Battle){return b.units.find(u=>u.key===b.order[b.cursor]);}
export function available(b:Battle,u:Unit,a:Ability){return !(u.cooldowns[a.id]>0)&&(!a.requires_tag||b.units.some(v=>v.key!==u.key&&v.hp>0&&v.side===u.side&&v.hero.tags?.includes(a.requires_tag!)));}
export function targets(b:Battle,u:Unit,a:Ability):Unit[]{
 const alive=b.units.filter(v=>v.hp>0);
 if(a.target==='self')return [u];
 if(a.target==='ally'||a.target==='all_allies')return alive.filter(v=>v.side===u.side);
 const enemies=alive.filter(v=>v.side!==u.side);
 if(a.target==='all_enemies')return enemies;
 const provokers=enemies.filter(v=>v.taunt>0);
 if(provokers.length)return provokers;
 return !a.ignore_front&&enemies.some(v=>v.front)?enemies.filter(v=>v.front):enemies;
}
/** Actual target-specific preview, used by the ability UI and deterministic AI.
 * Legacy actions retain their exact prior calculations; new effects are explicit authored options. */
export function impactPower(u:Unit,v:Unit,a:Ability):number {
 const power=Math.round(a.power*(v.hp<v.max/2?1+(a.bonus_below_half??0)/100:1));
 if(a.effect==='damage'||a.effect==='drain')return Math.max(1,Math.round(u.hero.attack*power/100*(u.weakness ? .7 : 1)*(v.expose?1.3:1)));
 if(a.effect==='heal')return Math.min(v.max-v.hp,Math.max(1,Math.round(u.hero.attack*power/100)));
 if(a.effect==='shield')return Math.min(Math.max(0,v.max-v.shield),power);
 return a.duration??2;
}
export function autoMove(b:Battle, filter:(a:Ability)=>boolean=()=>true):Move|null {
 const u=actor(b);if(!u)return null;
 const score=(a:Ability,v:Unit)=>{
   const power=impactPower(u,v,a);
   switch(a.effect){
    case 'damage':case 'drain':return Math.min(power,v.hp+v.shield)+(power>=v.hp+v.shield?40:0)+(a.effect==='drain'&&u.hp<u.max?8:0);
    case 'heal':return power*(v.hp<v.max*.35?3:v.hp<v.max*.7?1.7:.6);
    case 'shield':return power*(v.hp<v.max*.5?1.8:1);
    case 'cleanse':return (v.poison+v.weakness+v.expose)*14;
    case 'poison':return v.poison>0?1:Math.ceil(v.max*.08)*power*.8;
    case 'weakness':return v.weakness>0?1:v.hero.attack*.3*power;
    case 'expose':return v.expose>0?1:Math.ceil(v.max*.15);
    case 'regenerate':return v.regeneration>0?1:Math.min(v.max-v.hp,Math.ceil(v.max*.08)*power)*1.3;
    case 'taunt':return v.taunt>0||v.hp<v.max*.5?0:Math.ceil(v.shield*.6+v.hp*.12);
   }
 };
 const candidates=u.hero.abilities.filter(a=>available(b,u,a)&&filter(a)).flatMap(a=>{
   const ts=targets(b,u,a);
   return ts.map(t=>({ability:a.id,target:t.key,value:a.target.startsWith('all_')?ts.reduce((n,v)=>n+score(a,v),0):score(a,t)}));
 });
 candidates.sort((a,b)=>b.value-a.value||(a.ability<b.ability?-1:a.ability>b.ability?1:0)||(a.target<b.target?-1:a.target>b.target?1:0));
 return candidates[0]?{ability:candidates[0].ability,target:candidates[0].target}:null;
}
export function basicAbility(u:Unit){return u.hero.abilities.find(a=>a.cooldown===0&&!a.requires_tag&&a.effect==='damage'&&a.target==='enemy')!;}
export function readySpecial(b:Battle,u:Unit){return (u.charge??0)>=100&&u.hero.abilities.some(a=>a.id!==basicAbility(u).id&&available(b,u,a)&&targets(b,u,a).length>0);}
export function autoBattleMove(b:Battle,auto:boolean,queued:string[]):Move|null {
 const u=actor(b);if(!u)return null;
 if(u.side==='enemy')return autoMove(b);
 const basic=basicAbility(u);
 return ((auto||queued.includes(u.key))&&readySpecial(b,u)?autoMove(b,a=>a.id!==basic.id):null)??autoMove(b,a=>a.id===basic.id);
}
export function play(c:SquadConfig,b:Battle,m:Move):Battle|null{
 const active=actor(b),a=active?.hero.abilities.find(v=>v.id===m.ability);
 if(!active||!a||!available(b,active,a)||!targets(b,active,a).some(v=>v.key===m.target)||b.status!=='playing')return null;
 const units=b.units.map(u=>({...u,cooldowns:{...u.cooldowns}}));const u=units.find(v=>v.key===active.key)!;
 const selected=targets(b,active,a);
 const keys=a.target.startsWith('all_')?selected.map(v=>v.key):[m.target];
 for(const v of units.filter(v=>keys.includes(v.key))){
  const power=Math.round(a.power*(v.hp<v.max/2?1+(a.bonus_below_half??0)/100:1));
  if(a.effect==='damage'||a.effect==='drain'){const before=v.hp;let damage=impactPower(u,v,a);const block=Math.min(v.shield,damage);v.shield-=block;damage-=block;v.hp=Math.max(0,v.hp-damage);if(a.effect==='drain')u.hp=Math.min(u.max,u.hp+Math.floor((before-v.hp)/2));}
  if(a.effect==='heal')v.hp=Math.min(v.max,v.hp+Math.max(1,Math.round(u.hero.attack*power/100)));
  if(a.effect==='shield')v.shield=Math.min(v.max,v.shield+power);
  if(a.effect==='poison')v.poison=Math.max(v.poison,a.duration??2);
  if(a.effect==='weakness')v.weakness=Math.max(v.weakness,a.duration??2);
  if(a.effect==='cleanse'){v.poison=0;v.weakness=0;v.expose=0;}
  if(a.effect==='taunt')v.taunt=Math.max(v.taunt,(a.duration??2)+(v.key===u.key?1:0));
  if(a.effect==='expose')v.expose=Math.max(v.expose,a.duration??2);
  if(a.effect==='regenerate')v.regeneration=Math.max(v.regeneration,a.duration??2);
 }
 for(const id of Object.keys(u.cooldowns))u.cooldowns[id]=Math.max(0,u.cooldowns[id]-1);
 u.cooldowns[a.id]=a.cooldown;
 u.charge=a.id===basicAbility(u).id?Math.min(100,(u.charge??0)+50):0;
 if(u.poison){u.hp=Math.max(0,u.hp-Math.max(1,Math.ceil(u.max*.08)));u.poison--;}
 u.weakness=Math.max(0,u.weakness-1);
 if(u.regeneration&&u.hp>0){u.hp=Math.min(u.max,u.hp+Math.ceil(u.max*.08));u.regeneration--;}
 u.taunt=Math.max(0,u.taunt-1);u.expose=Math.max(0,u.expose-1);
 const impacts:CombatImpact[]=units.flatMap(v=>{
   const previous=b.units.find(x=>x.key===v.key)!;
   const status=v.poison>previous.poison?'Gift':v.weakness>previous.weakness?'Schwäche':v.expose>previous.expose?'Entblößt':v.taunt>previous.taunt?'Schutzruf':v.regeneration>previous.regeneration?'Regeneration':a.effect==='cleanse'&&keys.includes(v.key)?'Gereinigt':undefined;
   const health=v.hp-previous.hp,shield=v.shield-previous.shield;
   return health||shield||status?[{key:v.key,health,shield,...(status?{status}:{})}]:[];
 });
 const next:Battle={...b,units,action:{actor:u.key,ability:a.id,name:a.label,effect:a.effect,impacts},log:u.hero.name+': '+a.label+' → '+keys.map(k=>units.find(v=>v.key===k)!.hero.name).join(', ')};
 if(!units.some(v=>v.hp>0&&v.side==='hero'))return {...next,status:'lost'};
 if(!units.some(v=>v.hp>0&&v.side==='enemy')){
  if(b.wave===c.waves.length-1)return {...next,status:'won'};
  const upcoming=[...units.filter(v=>v.side==='hero'),...enemyUnits(c,b.wave+1)];
  return {...next,units:upcoming,wave:b.wave+1,order:order(upcoming),cursor:0,round:b.round+1,log:'Neue Gegnerwelle!'};
 }
 let cursor=b.cursor+1;while(cursor<b.order.length&&!units.some(v=>v.key===b.order[cursor]&&v.hp>0))cursor++;
 if(cursor<b.order.length)return {...next,cursor};
 if(b.round>=50)return {...next,status:'lost',log:'Die Begegnung endet unentschieden. Stelle dein Team neu auf.'};
 return {...next,order:order(units),cursor:0,round:b.round+1};
}
export function isPurchase(p:unknown):p is Purchase {
 const v=p as Purchase;
 return !!v&&validId(v.hero)&&(['recruit','train','rank'].includes(v.kind)||(v.kind==='equip'&&validId(v.slot)&&catalogId(v.item))||(v.kind==='unequip'&&validId(v.slot)));
}
export interface Session { purchases:Purchase[]; team:string[]; moves:Move[]; started:boolean; auto:boolean; revision:number; queued?:string[] }
export function readSession(s:unknown):Session|null {
 if(typeof s!=='string'||s.length>96000)return null;
 try{
 const v=JSON.parse(s) as Session;
 return !!v&&Array.isArray(v.purchases)&&v.purchases.length<=100&&v.purchases.every(isPurchase)&&Array.isArray(v.team)&&v.team.length<=5&&v.team.every(validId)&&unique(v.team)&&Array.isArray(v.moves)&&v.moves.length<=1000&&v.moves.every(m=>!!m&&validId(m.ability)&&validId(m.target))&&typeof v.started==='boolean'&&typeof v.auto==='boolean'&&int(v.revision,0,1e9)&&(v.queued===undefined||Array.isArray(v.queued)&&v.queued.length<=5&&v.queued.every(validId)&&unique(v.queued))?v:null;
 }catch{return null;}
}
export function replay(c:SquadConfig,r:Roster,moves:Move[]):Battle|null{
 let b=startBattle(c,r);
 for(const m of moves){const next=play(c,b,m);if(!next)return null;b=next;}
 return b;
}
