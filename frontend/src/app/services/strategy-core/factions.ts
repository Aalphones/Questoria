import {effectiveTerrain,fortFor} from './terrain';
import {initialOpponentLocal,advanceOpponentLocal,readOpponentLocal,type OpponentLocalState} from './opponent-local';
import type {Balances} from './ledger';
import type {StrategyConfig,StrategyState,Command,Decision,ResearchState} from './simulation';
import type {OpponentConfig,OpponentState} from './opponent';
import {initialOpponent,isOpponentConfig,readOpponent,advanceOpponent} from './opponent';
import type {Relation} from './development';
export type FactionSide='player'|'enemy'|'ai2'|'ai3'|'ai4'|'ai5'|'ai6'|'ai7';
export interface Party {side:FactionSide; label:string;team:string;color:string;profile?:OpponentConfig;accepts?:Relation[]}
export interface FactionConfig {parties:Party[];vision?:{unit_range:number;building_range:number;share_team:boolean;line_of_sight?:boolean};relations?:{a:FactionSide;b:FactionSide;relation:Relation}[]}
export interface FactionRuntime {resources:Balances;brain:OpponentState;research?:ResearchState;era?:string|null;local?:OpponentLocalState}
export interface FactionState {bots:Partial<Record<FactionSide,FactionRuntime>>;relations:Record<string,Relation>;explored?:Partial<Record<FactionSide,string>>}
export interface PactCommand {kind:'faction_pact';seq:number;target:FactionSide;relation:Relation}
const ids=['player','enemy','ai2','ai3','ai4','ai5','ai6','ai7'];
export const validFactionSide=(v:unknown):v is FactionSide=>typeof v==='string'&&ids.includes(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const relation=(v:unknown):v is Relation=>v==='neutral'||v==='hostile'||v==='allied';
const pair=(a:FactionSide,b:FactionSide)=>a<b?a+':'+b:b+':'+a;
const initialRelation=(f:FactionConfig,a:Party,b:Party):Relation=>f.relations?.find(r=>pair(r.a,r.b)===pair(a.side,b.side))?.relation??(a.team===b.team?'allied':'hostile');
const int=(v:unknown,a:number,b:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=a&&v<=b;
export function isFactionConfig(c:StrategyConfig):boolean{
 const f=c.factions;if(!f)return true;
 // The multi-party basic combat/economy profile deliberately excludes binary-specific extensions.
 if(c.opponent||c.research?.length&&!c.development||c.development&&(c.development.diplomacy||c.development.fog||c.development.stealth||c.development.campaign)||c.management||c.operations)return false;
 if(!object(f)||!Array.isArray(f.parties)||f.parties.length<2||f.parties.length>8||new Set(f.parties.map(p=>p.side)).size!==f.parties.length||!f.parties.some(p=>p.side==='player'))return false;
 if(!f.parties.every(p=>object(p)&&validFactionSide(p.side)&&typeof p.label==='string'&&p.label.length>0&&p.label.length<=48&&typeof p.team==='string'&&/^[a-zA-Z0-9_-]{1,24}$/.test(p.team)&&typeof p.color==='string'&&/^#[a-fA-F0-9]{6}$/.test(p.color)&&
  (p.side==='player'?p.profile===undefined&&p.accepts===undefined:!!p.profile&&!!p.profile.local===!!c.logistics&&(!p.profile.trade_offers?.length||!!p.profile.local)&&c.starting_buildings.some(b=>b.side===p.side)&&isOpponentConfig({...c,opponent:p.profile,development:c.development?{...c.development,factions:{enemy:c.development.factions?.[p.side]}}:undefined,starting_buildings:c.starting_buildings.map(b=>({...b,side:b.side===p.side?'enemy':'player'}))}))&&
  (p.accepts===undefined||Array.isArray(p.accepts)&&p.accepts.length<=3&&new Set(p.accepts).size===p.accepts.length&&p.accepts.every(relation))))return false;
 if(c.development?.factions&&Object.keys(c.development.factions).some(side=>!f.parties.some(p=>p.side===side)))return false;
 if(![...c.starting_buildings,...c.starting_units].every(e=>f.parties.some(p=>p.side===e.side)))return false;
 if(f.vision!==undefined&&(!object(f.vision)||!int(f.vision.unit_range,1,16)||!int(f.vision.building_range,1,16)||typeof f.vision.share_team!=='boolean'||f.vision.line_of_sight!==undefined&&typeof f.vision.line_of_sight!=='boolean'))return false;
 if(f.relations!==undefined&&(!Array.isArray(f.relations)||f.relations.length>28||!f.relations.every(r=>object(r)&&r.a!==r.b&&relation(r.relation)&&f.parties.some(p=>p.side===r.a)&&f.parties.some(p=>p.side===r.b))||new Set(f.relations.map(r=>pair(r.a,r.b))).size!==f.relations.length))return false;
 return c.sandbox===true||!!c.scenario||c.goal.kind!=='defeat'||f.parties.some(p=>p.side!=='player'&&(f.relations?.find(r=>pair(r.a,r.b)===pair(p.side,'player'))?.relation??(p.team===f.parties.find(q=>q.side==='player')!.team?'allied':'hostile'))==='hostile');
}
export function initialFactions(c:StrategyConfig,s:StrategyState):FactionState{
 const f=c.factions!,bots:FactionState['bots']={},relations:Record<string,Relation>={};
 for(const [i,p] of f.parties.entries()){if(p.profile){const init=initialOpponent({...c,opponent:p.profile});bots[p.side]={resources:init.enemyResources,brain:{...init.opponent,nextThink:init.opponent.nextThink+i},...(p.profile.local?{local:initialOpponentLocal({...c,opponent:p.profile},s,p.side)}:{}),...(c.development?{research:{completed:[],queue:[]},era:c.development.factions?.[p.side]?.start_era??c.development.eras?.[0]?.id??null}:{})};}for(const q of f.parties.slice(i+1)){relations[pair(p.side,q.side)]=initialRelation(f,p,q);}}
 const state={bots,relations};return f.vision?updateFactionSight(c,{...s,factions:state}).factions!:state;
}
export function factionGoalHostile(c:StrategyConfig,side:FactionSide):boolean{const f=c.factions,p=f?.parties.find(p=>p.side===side),player=f?.parties.find(p=>p.side==='player');return !!f&&!!p&&!!player&&side!=='player'&&initialRelation(f,player,p)==='hostile';}
export function factionDefeat(c:StrategyConfig,s:StrategyState):boolean{return ![...s.structures,...s.troops].some(e=>factionGoalHostile(c,e.side));}
export function partyRelation(s:StrategyState,a:FactionSide,b:FactionSide):Relation{return a===b?'allied':s.factions?.relations[pair(a,b)]??'hostile';}
function visibleLine(c:StrategyConfig,s:StrategyState,a:{x:number;y:number},b:{x:number;y:number}):boolean{
 if(!c.factions?.vision?.line_of_sight)return true;
 const n=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 for(let i=1;i<n;i++){const p={x:Math.round(a.x+(b.x-a.x)*i/n),y:Math.round(a.y+(b.y-a.y)*i/n)};if(c.blocked.some(q=>q.x===p.x&&q.y===p.y)||effectiveTerrain(c,s,p).blocks_sight||s.structures.some(e=>e.x===p.x&&e.y===p.y&&fortFor(c,e.type)?.blocks_sight))return false;}
 return true;
}
export function factionVision(c:StrategyConfig,s:StrategyState,side:FactionSide,e:{x:number;y:number;side?:FactionSide}):boolean{
 const v=c.factions?.vision;if(!v||e.side===side)return true;
 return [...s.structures,...s.troops].some(a=>!('embarkedOn' in a&&a.embarkedOn)&&(a.side===side||v.share_team&&partyRelation(s,side,a.side)==='allied')&&Math.abs(a.x-e.x)+Math.abs(a.y-e.y)<=('ready' in a?v.building_range:v.unit_range)&&visibleLine(c,s,a,e));
}
export function factionVisibleMap(c:StrategyConfig,s:StrategyState):Map<FactionSide,Set<number>>{
 const v=c.factions?.vision,parties=c.factions!.parties,own=new Map<FactionSide,Set<number>>(parties.map(p=>[p.side,new Set<number>()]));
 if(!v){const all=new Set(Array.from({length:c.columns*c.rows},(_,i)=>i));return new Map(parties.map(p=>[p.side,all]));}
 for(const a of [...s.structures,...s.troops]){const cells=own.get(a.side);if(!cells||'embarkedOn' in a&&a.embarkedOn)continue;const r='ready' in a?v.building_range:v.unit_range;
 for(let y=Math.max(0,a.y-r);y<=Math.min(c.rows-1,a.y+r);y++){const dx=r-Math.abs(a.y-y);for(let x=Math.max(0,a.x-dx);x<=Math.min(c.columns-1,a.x+dx);x++)if(visibleLine(c,s,a,{x,y}))cells.add(y*c.columns+x);}}
 if(!v.share_team)return own;const result=new Map<FactionSide,Set<number>>();for(const p of parties){const cells=new Set(own.get(p.side));for(const q of parties)if(p.side!==q.side&&partyRelation(s,p.side,q.side)==='allied')for(const i of own.get(q.side)!)cells.add(i);result.set(p.side,cells);}return result;
}
export function factionCells(c:StrategyConfig,s:StrategyState,side:FactionSide):Set<number>{return factionVisibleMap(c,s).get(side)??new Set<number>();}
// Bitset as stable hexadecimal bytes keeps eight independent 128² fog histories bounded.
const byteCount=(c:StrategyConfig)=>Math.ceil(c.columns*c.rows/8);
export function factionExplored(c:StrategyConfig,s:StrategyState,side:FactionSide,x:number,y:number):boolean{
 if(!c.factions?.vision)return true;const k=y*c.columns+x,b=s.factions?.explored?.[side];if(!b||x<0||x>=c.columns||y<0||y>=c.rows)return false;
 return (Number.parseInt(b.slice((k>>3)*2,(k>>3)*2+2),16)&(1<<(k&7)))!==0;
}
export function factionExploredCount(s:StrategyState,side:FactionSide):number{
 const b=s.factions?.explored?.[side]??'';let count=0;for(const digit of b){const x=Number.parseInt(digit,16);count+=(x&1)+((x>>1)&1)+((x>>2)&1)+((x>>3)&1);}return count;
}
export function updateFactionSight(c:StrategyConfig,s:StrategyState,observed?:Map<FactionSide,Set<number>>):StrategyState{
 if(!c.factions?.vision||!s.factions)return s;
 const explored:NonNullable<FactionState['explored']>={},visible=observed??factionVisibleMap(c,s);
 for(const p of c.factions.parties){const old=s.factions.explored?.[p.side],bytes=new Uint8Array(byteCount(c));if(old)for(let i=0;i<bytes.length;i++)bytes[i]=Number.parseInt(old.slice(i*2,i*2+2),16)||0;
 for(const n of visible.get(p.side)!)bytes[n>>3]|=1<<(n&7);
 explored[p.side]=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
 return {...s,factions:{...s.factions,explored}};
}
function validResearch(v:unknown,era:unknown,c?:StrategyConfig):boolean{
 if(v===undefined)return era===undefined;
 if(!object(v)||Object.keys(v).some(k=>!['completed','queue'].includes(k))||!Array.isArray(v['completed'])||!Array.isArray(v['queue'])||v['completed'].length+v['queue'].length>12||v['queue'].length>4)return false;
 const valid=(id:unknown)=>typeof id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(id)&&(!c||!!c.research?.some(t=>t.id===id));const ids=[...v['completed'],...v['queue'].map(j=>object(j)?j['id']:null)];
 return (era===null||typeof era==='string'&&(!c||!!c.development?.eras?.some(e=>e.id===era)))&&new Set(ids).size===ids.length&&ids.every(valid)&&v['queue'].every(j=>object(j)&&Object.keys(j).every(k=>['id','remaining','paused'].includes(k))&&int(j['remaining'],1,1200)&&(j['paused']===undefined||typeof j['paused']==='boolean'));
}
export function readFactions(v:unknown,c?:StrategyConfig,large=false):v is FactionState{
 if(!object(v)||Object.keys(v).some(k=>!['bots','relations','explored'].includes(k))||!object(v['bots'])||!object(v['relations']))return false;
 const sides=['player',...Object.keys(v['bots'])];
 if(c&&!!c.factions?.vision!==!!v['explored'])return false;
 if(v['explored']!==undefined&&(!object(v['explored'])||Object.keys(v['explored']).length!==sides.length||!sides.every(k=>{const b=(v['explored'] as Record<string,unknown>)[k];return typeof b==='string'&&b.length>0&&b.length<=4096&&b.length%2===0&&(!c||b.length===byteCount(c)*2)&&/^[0-9a-f]+$/.test(b);})))return false;

 if(sides.length<2||sides.length>8||sides.slice(1).some(k=>!validFactionSide(k)||k==='player')||c&&(!c.factions||sides.length!==c.factions.parties.length||!c.factions.parties.every(p=>sides.includes(p.side))))return false;
 if(!Object.entries(v['bots']).every(([key,b])=>object(b)&&Object.keys(b).every(k=>['brain','resources','research','era','local'].includes(k))&&(c?!!c.development===!!b['research']:true)&&validResearch(b['research'],b['era'],c)&&(b['local']===undefined?!(c?.factions?.parties.find(p=>p.side===key)?.profile?.local):readOpponentLocal(b['local'],c?{...c,opponent:c.factions!.parties.find(p=>p.side===key)!.profile}:undefined,key as FactionSide,large))&&readOpponent(b['brain'],b['resources'],c?{...c,opponent:c.factions!.parties.find(p=>p.side===key)!.profile}:undefined,large)))return false;
 return Object.keys(v['relations']).length===sides.length*(sides.length-1)/2&&sides.every((a,i)=>sides.slice(i+1).every(b=>relation((v['relations'] as Record<string,unknown>)[pair(a as FactionSide,b as FactionSide)])));
}
export function validPact(v:unknown):v is PactCommand{return object(v)&&v['kind']==='faction_pact'&&validFactionSide(v['target'])&&v['target']!=='player'&&relation(v['relation'])&&Object.keys(v).every(k=>['kind','seq','tick','target','relation'].includes(k));}
export function pact(c:StrategyConfig,s:StrategyState,cmd:PactCommand):Decision{
 const p=c.factions?.parties.find(p=>p.side===cmd.target);if(!s.factions||!p?.accepts?.includes(cmd.relation))return {ok:false,reason:'unavailable'};
 const bolts=cmd.relation==='hostile'?s.bolts:s.bolts.filter(b=>{const target=[...s.structures,...s.troops].find(e=>e.id===b.target);return !target||pair(target.side,b.side)!==pair('player',p.side);});
 return {ok:true,state:{...s,bolts,factions:{...s.factions,relations:{...s.factions.relations,[pair('player',p.side)]:cmd.relation}}}};
}
export function advanceFactionLocals(c:StrategyConfig,s:StrategyState):StrategyState{
 for(const p of c.factions!.parties){const runtime=s.factions?.bots[p.side];if(!runtime?.local||!p.profile)continue;
 const view={...s,opponent:runtime.brain,enemyResources:runtime.resources,opponentLocal:runtime.local};
 const next=advanceOpponentLocal({...c,opponent:p.profile},view,p.side),{opponent,enemyResources,opponentLocal,...base}=next;
 s={...base,factions:{...base.factions!,bots:{...base.factions!.bots,[p.side]:{...runtime,brain:opponent!,resources:enemyResources!,local:opponentLocal!}}}};
 }
 return s;
}
export function advanceFactions(c:StrategyConfig,s:StrategyState,apply:(s:StrategyState,cmd:Command,side:FactionSide)=>Decision):StrategyState{
 const parties=c.factions!.parties.filter(p=>p.profile&&s.factions!.bots[p.side]!.brain.nextThink<=s.tick);
 const scheduled=c.scale==='large'?[...parties].sort((a,b)=>s.factions!.bots[a.side]!.brain.nextThink-s.factions!.bots[b.side]!.brain.nextThink||a.side.localeCompare(b.side)).slice(0,1):parties;
 for(const p of scheduled){const runtime=s.factions?.bots[p.side];if(!runtime||!p.profile)continue;
 // Planner gets its own ledger/brain; entities retain real party IDs. Commands execute in the true shared world.
 const cfg={...c,opponent:p.profile},view={...s,opponent:runtime.brain,enemyResources:runtime.resources,...(runtime.local?{opponentLocal:runtime.local}:{})};
 const next=advanceOpponent(cfg,view,(state,cmd)=>apply(state,cmd,p.side),p.side);
 const {opponent,enemyResources,opponentLocal,...base}=next;
 s={...base,factions:{...base.factions!,bots:{...base.factions!.bots,[p.side]:{...base.factions!.bots[p.side]!,brain:opponent!,resources:enemyResources!,...(opponentLocal?{local:opponentLocal}:{})}}}};
 }
 return s;
}
export function partyResource(s:StrategyState,side:FactionSide):Balances{return side==='player'?s.resources:s.factions?.bots[side]?.resources??s.enemyResources??{};}
export function putPartyResource(s:StrategyState,side:FactionSide,resources:Balances):void{if(side==='player')s.resources=resources;else if(s.factions){const r=s.factions.bots[side];if(r)s.factions={...s.factions,bots:{...s.factions.bots,[side]:{...r,resources}}};}else s.enemyResources=resources;}
