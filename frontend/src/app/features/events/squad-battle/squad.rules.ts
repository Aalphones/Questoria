export type Role = 'tank'|'attacker'|'healer'|'support'|'controller';
export type Effect = 'damage'|'heal'|'shield'|'poison'|'weakness';
export interface Ability {
  id:string; label:string; effect:Effect; target:'enemy'|'ally'|'self'|'all_enemies'|'all_allies';
  power:number; cooldown:number; duration?:number; requires_tag?:string; bonus_below_half?:number;
}
export interface Hero {
  id:string; name:string; role:Role; tags?:string[]; sprite?:string;
  hp:number; attack:number; speed:number; abilities:Ability[];
  starter?:boolean; fragment_item_id?:string; recruit_cost?:number;
  train_resource_id?:string; train_cost?:number; max_level?:number;
}
export interface SquadConfig {
  title:string; roster_id:string; team_size:number; heroes:Hero[]; waves:Hero[][];
  reinforcements?:number; synergy?:{tag:string; count:number; shield:number};
}
export interface Roster { levels:Record<string,number>; team:string[]; revision:number; }
export interface RosterWrite { expectedRevision:number; team:string[]; purchases:Purchase[]; session:string }
export interface Purchase { hero:string; kind:'recruit'|'train' }
export interface Preparation { roster:Roster; resources:Record<string,number>; items:Record<string,number> }
export interface Unit { key:string; hero:Hero; hp:number; max:number; shield:number; poison:number; weakness:number; cooldowns:Record<string,number>; front:boolean; side:'hero'|'enemy'; }
export interface Battle { units:Unit[]; wave:number; round:number; cursor:number; order:string[]; status:'playing'|'won'|'lost'; log:string; }
export interface Move { ability:string; target:string }
export const validId=(x:unknown):x is string=>typeof x==='string' && /^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(x) && !['__proto__','constructor','prototype'].includes(x);
const int=(x:unknown,min:number,max:number):x is number=>Number.isSafeInteger(x)&&Number(x)>=min&&Number(x)<=max;
const label=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=160;
const unique=(ids:string[])=>new Set(ids).size===ids.length;
const list=(x:unknown,min:number,max:number):x is unknown[]=>Array.isArray(x)&&x.length>=min&&x.length<=max;
export function isRoster(x:unknown):x is Roster {
 const r=x as Roster;
 return !!r&&typeof r==='object'&&int(r.revision,1,1e9)&&!!r.levels&&typeof r.levels==='object'&&!Array.isArray(r.levels)&&Object.keys(r.levels).length<=64&&Object.entries(r.levels).every(([k,v])=>validId(k)&&int(v,1,60))&&list(r.team,1,5)&&r.team.every(k=>validId(k)&&Object.hasOwn(r.levels,k))&&unique(r.team);
}
export function isSquadConfig(x:unknown):x is SquadConfig {
 const c=x as SquadConfig;
 const ability=(a:Ability)=>!!a&&validId(a.id)&&label(a.label)&&['damage','heal','shield','poison','weakness'].includes(a.effect)&&['enemy','ally','self','all_enemies','all_allies'].includes(a.target)&&int(a.power,1,100)&&int(a.cooldown,0,9)&&(a.duration===undefined||int(a.duration,1,6))&&(a.requires_tag===undefined||validId(a.requires_tag))&&(a.bonus_below_half===undefined||int(a.bonus_below_half,1,100));
 const hero=(h:Hero)=>!!h&&validId(h.id)&&label(h.name)&&['tank','attacker','healer','support','controller'].includes(h.role)&&int(h.hp,1,2000)&&int(h.attack,1,200)&&int(h.speed,1,100)&&Array.isArray(h.abilities)&&h.abilities.length>=1&&h.abilities.length<=4&&h.abilities.every(ability)&&unique(h.abilities.map(a=>a.id))&&h.abilities.some(a=>a.cooldown===0&&!a.requires_tag&&a.effect==='damage'&&a.target==='enemy')&&(!h.tags||(Array.isArray(h.tags)&&h.tags.length<=10&&h.tags.every(validId)))&&(h.max_level===undefined||int(h.max_level,1,60))&&(h.recruit_cost===undefined||(int(h.recruit_cost,1,10000)&&validId(h.fragment_item_id)))&&(h.train_cost===undefined||(int(h.train_cost,1,10000)&&validId(h.train_resource_id)));
 return !!c&&label(c.title)&&validId(c.roster_id)&&int(c.team_size,1,5)&&Array.isArray(c.heroes)&&c.heroes.length>=1&&c.heroes.length<=64&&c.heroes.every(hero)&&unique(c.heroes.map(h=>h.id))&&c.heroes.some(h=>h.starter)&&Array.isArray(c.waves)&&c.waves.length>=1&&c.waves.length<=5&&c.waves.every(w=>Array.isArray(w)&&w.length>=1&&w.length<=5&&w.every(hero)&&unique(w.map(h=>h.id)))&&(c.reinforcements===undefined||int(c.reinforcements,0,200))&&(!c.synergy||(validId(c.synergy.tag)&&int(c.synergy.count,2,5)&&int(c.synergy.shield,1,100)));
}
export function prepare(c:SquadConfig, stored:Roster|undefined, resources:Readonly<Record<string,number>>,items:Readonly<Record<string,number>>, purchases:Purchase[], team?:string[]):Preparation|null {
 if(purchases.length>100)return null;
 const levels={...(stored?.levels??{})}, res={...resources}, inv={...items};
 for(const h of c.heroes) if(h.starter&&!Object.hasOwn(levels,h.id)) levels[h.id]=1;
 for(const p of purchases){
  const h=c.heroes.find(v=>v.id===p.hero); if(!h)return null;
  const level=levels[h.id]??0;
  if(p.kind==='recruit'){const id=h.fragment_item_id,cost=h.recruit_cost;if(level||!id||!cost||(inv[id]??0)<cost)return null;inv[id]-=cost;levels[h.id]=1;}
  else if(p.kind==='train'){const id=h.train_resource_id,cost=h.train_cost;if(!level||level>=(h.max_level??1)||!id||!cost||(res[id]??0)<cost)return null;res[id]-=cost;levels[h.id]=level+1;}
  else return null;
 }
 const current=c.heroes.filter(h=>Object.hasOwn(levels,h.id)).map(h=>h.id);
 const prior = stored?.team.filter(id=>current.includes(id)).slice(0,c.team_size)??[];
 const chosen=team??(prior.length?prior:current.slice(0,c.team_size));
 if(!chosen.length||chosen.length>c.team_size||!unique(chosen)||chosen.some(id=>!current.includes(id)))return null;
 return {roster:{revision:stored?.revision??0,levels,team:chosen},resources:res,items:inv};
}
const enemyUnits=(c:SquadConfig,wave:number)=>c.waves[wave].map((h,i):Unit=>unit(h,1,'enemy',i));
function unit(h:Hero,level:number,side:Unit['side'],i:number):Unit {
 const max=h.hp+(level-1)*Math.ceil(h.hp*.08);
 return {key:side+'_'+h.id,hero:{...h,attack:h.attack+(level-1)*Math.ceil(h.attack*.08)},hp:max,max,shield:0,poison:0,weakness:0,cooldowns:{},front:i<2,side};
}
function order(units:Unit[]){return units.filter(u=>u.hp>0).sort((a,b)=>b.hero.speed-a.hero.speed||(a.key<b.key?-1:a.key>b.key?1:0)).map(u=>u.key);}
export function startBattle(c:SquadConfig,r:Roster):Battle {
 const allies=r.team.map((id,i)=>unit(c.heroes.find(h=>h.id===id)!,r.levels[id],'hero',i));
 const synergy=c.synergy;
 const shield=(synergy&&allies.filter(u=>u.hero.tags?.includes(synergy.tag)).length>=synergy.count?synergy.shield:0)+Math.min(20,c.reinforcements??0);
 allies.forEach(u=>u.shield=shield);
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
 return a.target==='all_enemies'?enemies:enemies.some(v=>v.front)?enemies.filter(v=>v.front):enemies;
}
export function autoMove(b:Battle):Move|null {
 const u=actor(b);if(!u)return null;
 const abilities=u.hero.abilities.filter(a=>available(b,u,a));
 const heal=abilities.find(a=>a.effect==='heal'&&targets(b,u,a).some(v=>v.hp<v.max/2));
 const a=heal??abilities.find(a=>a.cooldown>0&&a.effect!=='heal')??abilities.find(a=>a.effect==='damage')??abilities[0];
 if(!a)return null;const t=targets(b,u,a).sort((x,y)=>x.hp/x.max-y.hp/y.max)[0];return t?{ability:a.id,target:t.key}:null;
}
export function play(c:SquadConfig,b:Battle,m:Move):Battle|null{
 const active=actor(b),a=active?.hero.abilities.find(v=>v.id===m.ability);
 if(!active||!a||!available(b,active,a)||!targets(b,active,a).some(v=>v.key===m.target)||b.status!=='playing')return null;
 const units=b.units.map(u=>({...u,cooldowns:{...u.cooldowns}}));const u=units.find(v=>v.key===active.key)!;
 const selected=targets(b,active,a);
 const keys=a.target.startsWith('all_')?selected.map(v=>v.key):[m.target];
 for(const v of units.filter(v=>keys.includes(v.key))){
  const power=Math.round(a.power*(v.hp<v.max/2?1+(a.bonus_below_half??0)/100:1));
  if(a.effect==='damage'){let damage=Math.max(1,Math.round(u.hero.attack*power/100*(u.weakness ? .7 : 1)));const block=Math.min(v.shield,damage);v.shield-=block;damage-=block;v.hp=Math.max(0,v.hp-damage);}
  if(a.effect==='heal')v.hp=Math.min(v.max,v.hp+Math.max(1,Math.round(u.hero.attack*power/100)));
  if(a.effect==='shield')v.shield=Math.min(v.max,v.shield+power);
  if(a.effect==='poison')v.poison=Math.max(v.poison,a.duration??2);
  if(a.effect==='weakness')v.weakness=Math.max(v.weakness,a.duration??2);
 }
 for(const id of Object.keys(u.cooldowns))u.cooldowns[id]=Math.max(0,u.cooldowns[id]-1);
 u.cooldowns[a.id]=a.cooldown;
 if(u.poison){u.hp=Math.max(0,u.hp-Math.max(1,Math.ceil(u.max*.08)));u.poison--;}
 u.weakness=Math.max(0,u.weakness-1);
 const next:Battle={...b,units,log:u.hero.name+': '+a.label+' → '+keys.map(k=>units.find(v=>v.key===k)!.hero.name).join(', ')};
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
export interface Session { purchases:Purchase[]; team:string[]; moves:Move[]; started:boolean; auto:boolean; revision:number }
export function readSession(s:unknown):Session|null {
 if(typeof s!=='string'||s.length>96000)return null;
 try{
 const v=JSON.parse(s) as Session;
 return !!v&&Array.isArray(v.purchases)&&v.purchases.length<=100&&v.purchases.every(p=>!!p&&validId(p.hero)&&['recruit','train'].includes(p.kind))&&Array.isArray(v.team)&&v.team.length<=5&&v.team.every(validId)&&unique(v.team)&&Array.isArray(v.moves)&&v.moves.length<=1000&&v.moves.every(m=>!!m&&validId(m.ability)&&validId(m.target))&&typeof v.started==='boolean'&&typeof v.auto==='boolean'&&int(v.revision,0,1e9)?v:null;
 }catch{return null;}
}
export function replay(c:SquadConfig,r:Roster,moves:Move[]):Battle|null{
 let b=startBattle(c,r);
 for(const m of moves){const next=play(c,b,m);if(!next)return null;b=next;}
 return b;
}
