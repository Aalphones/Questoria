import {isUnitFrames,type UnitFrames} from './unit-art';
import {isControlArt,type ControlArt} from '../control-art';
import {advanceMoba, initialMoba, isMobaConfig, isMobaCommand, mobaClearDirection, mobaCommand, mobaCommandAllowed, mobaDestination, mobaResult, mobaTargetAllowed, mobaCampReward, mobaDamage, mobaAttack, mobaNormalHit, mobaMoveTicks, reconcileMobaDeaths, readMoba, MOBA_COMMANDS, type MobaConfig, type MobaState, type MobaCommand} from './moba';
import {applyPaintBatch,previewPaintBatch} from './grid-paint';
import {validPaintRecord,type StrategyPaintCommand} from './strategy-paint';
import { collectAmount, remainingCapacity } from './economic-primitives';
import {fireHits,weatherMoveTicks} from './scenario-hazards';
import {collectDue} from './combat-primitives';
import {validFactionSide,factionActorConfig,factionDefeat,isFactionConfig,initialFactions,readFactions,validPact,pact,advanceFactions,advanceFactionLocals,updateFactionSight,factionVisibleMap,partyResource,putPartyResource,type FactionConfig,type FactionState,type PactCommand} from './factions';
import {clearLargeVision} from './large-vision';
import {invalidateComplex,complexFriendlyPass,complexDistance,complexYieldPoint,navStagger,complexTrafficStep} from './complex-navigation';
import {advanceTacticalOrder, clearTacticsOnCommand, initialTactics, isTacticalCommand, isTacticsConfig, pruneTactics, readTactics, tacticsCommand, type TacticalCommand, type TacticsConfig, type TacticsState} from './tactics';
import {validProjectileVisual,shotVisual,validShotVisual,type ProjectileVisual} from './projectile-visuals';
import {civilianOccupied,constructionCommand,isConstructionConfig,rallyReachable,validConstructionRecord,validStructureConstruction,type ConstructionCommand} from './construction';
import {structureFootprint,buildingDimensions,rotationAllowed,constructionInvestment,type BuildingRotation,type BuildingConstruction} from './structure-geometry';
import {isLarge,largeCompatible,largeSnapshotCompatible,largeTurnOffset,buildingLimit,troopLimit,LargeNavigation,LARGE_MAP,LARGE_BUILDINGS,LARGE_TROOPS,LARGE_ENTITIES,LARGE_BLOCKED,LARGE_COMMANDS,LARGE_BOLTS,LARGE_RAW,LARGE_ZOOM} from './large-battlefield';
import type {StrategyCampaign} from './campaign';
import {advanceOpponentLocal, applyOpponentLocal, initialOpponentLocal, readOpponentLocal, type OpponentLocalState} from './opponent-local';
import {advanceOpponent, initialOpponent, isOpponentConfig, opponentTrade, readOpponent, type OpponentConfig, type OpponentState, type OpponentTradeCommand} from './opponent';
import {managementAdapter} from './management-adapter';
import {advanceOperations,initialOperations,isOperationsConfig,isOperationsGoal,operationsGoalReached,isOperationsCommand,operationsCommand,readOperations,type OperationsConfig,type OperationsState,type OperationsCommand} from './operations';
import {advanceManagement,initialManagement,isManagementConfig,managementCommand,managementGoal,readManagement,readManagementCommand,type ManagementConfig,type ManagementState,type ManagementMetric,type ManagementCommand} from './management';
import {advanceScenario, initialScenario, isScenarioConfig, readScenario, scenarioResult, type ScenarioDefinition, type ScenarioState} from './scenario';
import {advanceEconomy, assignWorkforce, canWork, initialEconomy, isEconomyConfig, readEconomy, reconcileEconomy, type EconomyConfig, type EconomyState, type WorkforceCommand} from './economy';
import {advancedCommand, factionUnlocked, factionTypeAllowed, resolvedModernType, isDevelopmentConfig, initialDevelopment, updateFog, advanceDevelopment, advancedResearchAvailability, researchForSide, heroDamage, heroHit, dropDefeated, shieldDamage, effectiveMoveTicks, stunned, hostile, canSee, isAdvancedCommand, readDevelopment, type AdvancedCommand, type DevelopmentConfig, type DevelopmentState, type StrategySide} from './development';
import { initialCombatUnit, magazineReady, shotAmmo, splashTargets, terrainCanAttack, allowedCombatTarget } from './terrain-combat';
import { advanceTerrain, profileFor, buildGround, canOccupy, initialTerrainStructure, isTerrainConfig, isTerrainArt, movementRoute, terrainApproachTargets, terrainCommand, terrainDamage, terrainDestination, terrainMove, needsTerrainMove, terrainDistance, terrainTroopOccupies, troopFootprint, isEmbarked, syncPassengers, nextWaypoint, resolveCollapse, resolveCarrierCollapse, scenarioCellBlocked, towerFire, initialTerrainRuntime, readTerrainRuntime, validTerrainRecord, validTerrainSpawn, type StrategyTerrain, type TerrainArt, type TerrainCommand, type Level, type WaypointOrder, type TerrainRuntime } from './terrain';
import {actionsLeft, atPlanningTick, isStrategyFlow, type StrategyFlow} from './session';
import {advanceCivic, initialCivic, isCivicConfig, population, readCivic, tradeCommand, type CivicConfig, type CivicState, type TradeCommand} from './civic';
import { advanceAutomaticTrade, advanceLogistics, initialLogistics, isLogisticsConfig, logisticsCommand, readLogistics, recordProduction, validRouteOptions, type LogisticsConfig, type LogisticsState, type LogisticsCommand, type LocalRecipe, type LocalStorage } from './logistics';
import type { Material } from '../../models/economy.types';
import type { DataObject } from '../../models/dynamic-data.types';
import { aggregate } from '../material.rules';
import { contains, footprintAt, placementProblem, pathTo, type Cell } from './grid';
import { debit, type Balances } from './ledger';

/** First isolated realtime scenario. All unit types, resources and goals come from the release. */
export interface StrategyResource { id: string; label: string; initial: number; capacity: number; icon_asset_id?:string }
export interface StrategyBuilding {
  id: string; label: string; width: number; height: number; health: number; build_ticks: number;
  construction?:BuildingConstruction; costs: Material[]; produces?: Material; interval_ticks?: number; trains?: string[]; sprite_asset_id?: string; requires_research?: string[]; requires_era?:string; storage?:LocalStorage[]; recipe?:LocalRecipe;
}
export interface StrategyUnit {
  id: string; label: string; health: number; move_ticks: number; damage: number; range: number;
  attack_ticks: number; projectile_ticks: number; projectile_visual?:ProjectileVisual; costs: Material[]; train_ticks: number; sprite_asset_id?: string; sprite_animation?:UnitFrames; requires_research?: string[]; requires_era?:string;
}
export interface StrategyResearch {
  id:string; label:string; description?:string; sprite_asset_id?:string;
  facility:string; costs:Material[]; duration_ticks:number; requires?:string[]; requires_any?:string[]; excludes?:string[]; requires_era?:string; grants_era?:string; cancel_refund_percent?:number;
  unit_damage_bonus?:{unit:string;amount:number};
}
export type ResearchJob=DataObject & {id:string;remaining:number;paused?:boolean}
export interface ResearchState extends DataObject {completed:string[];queue:ResearchJob[]}
export interface StrategySpawn { id: string; type: string; side: StrategySide; x: number; y: number; stock?:Material[];rotation?:BuildingRotation }
export interface StrategyConfig {
  factions?:FactionConfig;flow?:StrategyFlow; sandbox?:boolean; scale?:'large'; moba?:MobaConfig; control_art?:ControlArt; terrain_art?:TerrainArt;
  id: string; title: string; instruction: string; columns: number; rows: number; duration_ticks: number;
  blocked: Cell[]; resources: StrategyResource[]; buildings: StrategyBuilding[]; units: StrategyUnit[];
  starting_buildings: StrategySpawn[]; starting_units: StrategySpawn[]; research?:StrategyResearch[]; logistics?:LogisticsConfig; civic?:CivicConfig; scenario?:ScenarioDefinition; economy?:EconomyConfig; development?:DevelopmentConfig; terrain?:StrategyTerrain;opponent?:OpponentConfig; tactics?:TacticsConfig;management?:ManagementConfig;operations?:OperationsConfig;
  protect: string; goal: { kind: 'defeat' | 'stockpile' | 'delivery' | 'population' | 'management' | 'operations'; metric?:ManagementMetric;task?:string;event?:string;product?:string;resource?: string; amount?: number; destination?:string };
}
export interface Structure {
  id: string; type: string; side: StrategySide; x: number; y: number; hp: number; ready: number;
  rotation?:BuildingRotation; invested?:Material[]; rally?:Cell&{level?:Level}; nextProduction: number; training: string | null; trainReady: number; open?:boolean; fortReady?:number;
}
export interface Troop {
  id: string; type: string; side: StrategySide; x: number; y: number; hp: number;
  moveReady: number; attackReady: number; targetX: number; targetY: number; level?:Level; targetLevel?:Level; embarkedOn?:string; waypointOrder?:WaypointOrder; ammo?:number; reloadReady?:number; navWait?:number; navAside?:{x:number;y:number;level:Level;until:number};
}
export type Bolt=DataObject & {
  id: number; fromX: number; fromY: number; toX: number; toY: number;
  target: string; damage: number; launched: number; arrives: number; source?:string; visualType?:string; visualActor?:string; side: StrategySide; splashRadius?:number; splashDamage?:number; friendlyFire?:boolean;
}
export type RecordedCommand = Command & { tick: number };
export interface StrategyState {
  version: 1; definition: string; scale?:'large'; tick: number; sequence: number; nextId: number;
  phase: 'active' | 'won' | 'lost' | 'draw'; view: { zoom:number; x:number; y:number; selected:string|null; build:string|null; research_open?:boolean;routes_open?:boolean;selected_tech?:string|null; selection?:string[];groups?:Record<string,string[]> } | null; resources: Balances; structures: Structure[]; troops: Troop[]; bolts: Bolt[]; history: RecordedCommand[]; research?:ResearchState; logistics?:LogisticsState; civic?:CivicState; scenario?:ScenarioState; economy?:EconomyState; development?:DevelopmentState; opponent?:OpponentState; enemyResources?:Balances; terrainRuntime?:TerrainRuntime;management?:ManagementState;operations?:OperationsState;opponentLocal?:OpponentLocalState; tactics?:TacticsState;factions?:FactionState;moba?:MobaState;
}
export type Command =
  | { kind: 'build'; seq: number; type: string; x: number; y: number;rotation?:BuildingRotation }
  | { kind: 'train'; seq: number; structure: string; type: string }
  | { kind: 'research'; seq:number; type:string; side?:StrategySide }
  | { kind: 'move'; seq: number; troop: string; x: number; y: number; level?:Level }
  | PactCommand | LogisticsCommand | TradeCommand | WorkforceCommand | AdvancedCommand | TerrainCommand | OpponentTradeCommand | TacticalCommand | ManagementCommand | OperationsCommand | ConstructionCommand | StrategyPaintCommand | MobaCommand;
export type Decision = { ok: true; state: StrategyState } | { ok: false; reason: string };
export const TICK_MS = 50;
export const MAX_ENTITIES = 40;
export const MAX_COMMANDS = 128;
export const MAX_RESEARCH = 12;
export const MAX_RESEARCH_QUEUE = 4;
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v) && !['constructor','prototype'].includes(v);
const authoredId = (v: unknown): v is string => id(v) && !v.startsWith('spawn-');
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 160;
const integer = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const unique = (rows: {id:string}[]) => new Set(rows.map(r => r.id)).size === rows.length;
const side = validFactionSide;
const distance = (a: Cell, b: Cell) => Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const areaOf=structureFootprint;
const onMap = (c: StrategyConfig, point: Cell) => integer(point.x,0,c.columns-1) && integer(point.y,0,c.rows-1);
const terrain = (c: StrategyConfig, point: Cell) => onMap(c,point) && !c.blocked.some(b=>b.x===point.x&&b.y===point.y);
const asset = (v: unknown) => v === undefined || typeof v === 'string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|svg|jpe?g|avif)$/i.test(v);
const rows = <T>(v: unknown, min: number, max: number, guard: (x: T)=>boolean): v is T[] =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(x=>obj(x)&&guard(x as T));
export function isStrategyConfig(value: unknown): value is StrategyConfig {
  if (!obj(value)) return false;
  const c=value as unknown as StrategyConfig;
  const large=isLarge(c);if(c.scale!==undefined&&c.scale!=='large'||large&&!largeCompatible(c))return false;
  const mapMax=large?LARGE_MAP:20;
  if(!isControlArt(c.control_art)||!isTerrainArt(c.terrain_art))return false;
  if(c.flow!==undefined&&!isStrategyFlow(c.flow)||c.sandbox!==undefined&&typeof c.sandbox!=='boolean')return false;
  if (!authoredId(c.id)||!text(c.title)||!text(c.instruction)||!integer(c.columns,4,mapMax)||!integer(c.rows,4,mapMax)||!integer(c.duration_ticks,100,large?12000:6000)) return false;
  if (!rows<Cell>(c.blocked,0,large?LARGE_BLOCKED:200,p=>onMap(c,p))||new Set(c.blocked.map(p=>p.x+':'+p.y)).size!==c.blocked.length) return false;
  if (!rows<StrategyResource>(c.resources,1,6,r=>authoredId(r.id)&&text(r.label)&&asset(r.icon_asset_id)&&integer(r.capacity,1,100000)&&integer(r.initial,0,r.capacity))||!unique(c.resources)) return false;
  const material=(m:Material)=>id(m.resource_id)&&c.resources.some(r=>r.id===m.resource_id)&&integer(m.amount,1,100000);
  const costs=(v:unknown)=>rows<Material>(v,0,6,material)&&aggregate(v)!==null;
  if (!rows<StrategyUnit>(c.units,c.management||c.operations?0:1,c.moba?36:12,u=>authoredId(u.id)&&text(u.label)&&asset(u.sprite_asset_id)&&isUnitFrames(u.sprite_animation)&&integer(u.health,1,10000)&&integer(u.move_ticks,1,200)&&integer(u.damage,1,1000)&&integer(u.range,1,8)&&integer(u.attack_ticks,1,200)&&integer(u.projectile_ticks,1,100)&&validProjectileVisual(u.projectile_visual)&&costs(u.costs)&&integer(u.train_ticks,1,1200))||!unique(c.units)) return false;
  if (!rows<StrategyBuilding>(c.buildings,1,12,b=>authoredId(b.id)&&text(b.label)&&asset(b.sprite_asset_id)&&integer(b.width,1,5)&&integer(b.height,1,5)&&integer(b.health,1,10000)&&integer(b.build_ticks,1,1200)&&costs(b.costs)&&(b.produces===undefined?b.interval_ticks===undefined:obj(b.produces)&&material(b.produces)&&integer(b.interval_ticks,1,1200))&&(b.trains===undefined||Array.isArray(b.trains)&&b.trains.length<=12&&new Set(b.trains).size===b.trains.length&&b.trains.every(t=>c.units.some(u=>u.id===t))))||!unique(c.buildings)) return false;
  if(!isTerrainConfig(c))return false;
  const spawn=(s:StrategySpawn)=>authoredId(s.id)&&side(s.side)&&(!c.factions?['player','enemy'].includes(s.side):Array.isArray(c.factions.parties)&&c.factions.parties.some(p=>p.side===s.side))&&onMap(c,s);
  if (!rows<StrategySpawn>(c.starting_buildings,1,large?LARGE_BUILDINGS:20,b=>spawn(b)&&c.buildings.some(d=>d.id===b.type))||
      !rows<StrategySpawn>(c.starting_units,0,large?LARGE_TROOPS:20,u=>spawn(u)&&c.units.some(d=>d.id===u.type))||
      c.starting_units.some(u=>u.stock!==undefined)||!unique([...c.starting_buildings,...c.starting_units])||!c.starting_buildings.some(b=>b.id===c.protect&&b.side==='player')) return false;
  if(!isConstructionConfig(c))return false;
  const occupied: Cell[]=[];
  for(const building of c.starting_buildings){
    const area=areaOf(c,building);
    if(placementProblem(area,p=>buildGround(c,building.type,p,undefined,building.side)?null:'terrain',p=>occupied.some(q=>distance(p,q)===0)))return false;
    for(let y=area.y;y<area.y+area.rows;y++)for(let x=area.x;x<area.x+area.columns;x++)occupied.push({x,y});
  }
  for(const troop of c.starting_units){
    const cells=troopFootprint(c,troop.type,troop);
    if(!validTerrainSpawn(c,troop.type,troop)||cells.some(cell=>occupied.some(p=>distance(p,cell)===0)))return false;
    occupied.push(...cells);
  }
  if(c.research!==undefined&&(!rows<StrategyResearch>(c.research,1,MAX_RESEARCH,t=>
    authoredId(t.id)&&text(t.label)&&(t.description===undefined||text(t.description))&&asset(t.sprite_asset_id)&&
    c.buildings.some(b=>b.id===t.facility)&&costs(t.costs)&&integer(t.duration_ticks,1,1200)&&
    (t.unit_damage_bonus===undefined||(obj(t.unit_damage_bonus)&&c.units.some(u=>u.id===t.unit_damage_bonus!.unit)&&integer(t.unit_damage_bonus.amount,1,100))))||!unique(c.research)))return false;
  const technologies=c.research??[];
  const validRequires=(v:unknown):boolean=>v===undefined||Array.isArray(v)&&v.length<=MAX_RESEARCH&&new Set(v).size===v.length&&v.every(r=>technologies.some(t=>t.id===r));
  if(![...c.buildings,...c.units].every(d=>validRequires(d.requires_research))||!technologies.every(t=>validRequires(t.requires)))return false;
  // Include facility unlock dependencies (unless a ready owned start facility
  // is already supplied by this scenario). Cycles cannot be progressed.
  const visiting=new Set<string>(),finished=new Set<string>();
  const acyclic=(tech:StrategyResearch):boolean=>{
    if(visiting.has(tech.id))return false;
    if(finished.has(tech.id))return true;
    visiting.add(tech.id);
    const facility=c.buildings.find(b=>b.id===tech.facility)!;
    const startsReady=c.starting_buildings.some(b=>b.side==='player'&&b.type===facility.id);
    const prerequisites=[...(tech.requires??[]),...(startsReady?[]:facility.requires_research??[])];
    if(!prerequisites.every(key=>acyclic(technologies.find(t=>t.id===key)!)))return false;
    visiting.delete(tech.id);finished.add(tech.id);return true;
  };
  if(!technologies.every(acyclic))return false;
  if(c.units.some(u=>u.damage+technologies.reduce((n,t)=>n+(t.unit_damage_bonus?.unit===u.id?t.unit_damage_bonus.amount:0),0)>1000))return false;
  if (!obj(c.goal)||!isLogisticsConfig(c)||!isCivicConfig(c)||!isScenarioConfig(c)||!isEconomyConfig(c)||!isDevelopmentConfig(c)||!isOpponentConfig(c)||!isOperationsConfig(c)||!isOperationsGoal(c)||!isManagementConfig(c)||!isTacticsConfig(c)||!isFactionConfig(c)||!isMobaConfig(c)) return false;
  if(c.scenario||c.goal.kind==='delivery'||c.goal.kind==='population'||c.goal.kind==='operations'||c.goal.kind==='management')return true;
  if(c.goal.kind==='defeat')return c.goal.resource===undefined&&c.goal.amount===undefined&&[...c.starting_units,...c.starting_buildings].some(s=>s.side!=='player')&&(c.starting_units.some(s=>s.side==='player')||c.buildings.some(b=>b.trains?.length));
  return c.goal.kind==='stockpile'&&c.resources.some(r=>r.id===c.goal.resource&&integer(c.goal.amount,1,r.capacity)&&(r.initial>=c.goal.amount!||c.buildings.some(b=>b.produces?.resource_id===r.id)||c.civic?.currency===r.id&&c.civic.offers.some(o=>o.direction==='export')||c.management?.currency===r.id));
}
function withoutStock(spawn:StrategySpawn):Omit<StrategySpawn,'stock'>{const {stock,...rest}=spawn;void stock;return rest;}
export function initialStrategy(c:StrategyConfig,prior?:StrategyCampaign):StrategyState {
  const s:StrategyState={version:1,definition:c.id,...(isLarge(c)?{scale:'large' as const}:{}),tick:0,sequence:0,nextId:1,phase:'active',view:null,
    resources:Object.fromEntries(c.resources.map(r=>[r.id,r.initial])),
    ...(c.research?.length?{research:{completed:[],queue:[]}}:{}),
    ...(c.development?{development:initialDevelopment(c,prior)!}:{}),
    ...(c.logistics?{logistics:initialLogistics(c)}:{}),
    ...(c.civic?{civic:initialCivic(c)}:{}),
    ...(c.scenario?{scenario:initialScenario(c)}:{}),
    ...(c.terrain?.operations?.length?{terrainRuntime:initialTerrainRuntime()}:{}),
    structures:c.starting_buildings.map(b=>({...withoutStock(b),hp:c.buildings.find(d=>d.id===b.type)!.health,ready:0,nextProduction:c.buildings.find(d=>d.id===b.type)!.interval_ticks??0,training:null,trainReady:0,...initialTerrainStructure(c,b.type)})),
    troops:c.starting_units.map(u=>({...withoutStock(u),hp:c.units.find(d=>d.id===u.type)!.health,moveReady:0,attackReady:0,targetX:u.x,targetY:u.y,...(c.terrain?{level:0 as const,targetLevel:0 as const}:{}) ,...initialCombatUnit(c,u.type)})),bolts:[],history:[]};
  if(c.moba)s.moba=initialMoba(c);if(c.tactics)s.tactics=initialTactics();if(c.economy)s.economy=initialEconomy(c,s);if(c.factions)s.factions=initialFactions(c,s);if(c.operations)s.operations=initialOperations(c,s);if(c.management)s.management=initialManagement(c);if(c.opponent){Object.assign(s,initialOpponent(c));if(c.opponent.local)s.opponentLocal=initialOpponentLocal(c,s);}return c.development?updateFog(c,s):s;
}
const known=(c:StrategyConfig,id:string)=>c.resources.some(r=>r.id===id);
const busy=(c:StrategyConfig,s:StrategyState,p:Cell,except?:string)=>s.structures.some(b=>b.hp>0&&contains(areaOf(c,b),p))||s.troops.some(u=>u.id!==except&&u.hp>0&&(c.terrain?terrainTroopOccupies(c,u,p):distance(u,p)===0));
const free=(c:StrategyConfig,s:StrategyState,p:Cell,except?:string)=>terrain(c,p)&&!scenarioCellBlocked(s,p)&&!busy(c,s,p,except);
const generatedId=(s:StrategyState)=>'spawn-'+s.nextId;
/** Shared UI and command lock predicate: queued work is NOT an unlock. */
export function researchUnlocked(s:StrategyState,requires?:readonly string[]):boolean {
  return (requires??[]).every(key=>s.research?.completed.includes(key)===true);
}
export function readyResearchFacility(s:StrategyState,technology:StrategyResearch):boolean {
  return s.structures.some(b=>b.type===technology.facility&&b.side==='player'&&b.hp>0&&b.ready<=s.tick);
}
export function researchAvailability(c:StrategyConfig,s:StrategyState,tech:StrategyResearch):string|null {
  if(c.development)return advancedResearchAvailability(c,s,'player',tech);
  const research=s.research;
  if(s.phase!=='active'||!research||!c.research?.some(t=>t.id===tech.id))return 'unavailable';
  if(research.completed.includes(tech.id)||research.queue.some(job=>job.id===tech.id))return 'already';
  if(research.queue.length>=MAX_RESEARCH_QUEUE)return 'queue';
  const preceding=new Set([...research.completed,...research.queue.map(job=>job.id)]);
  if(!(tech.requires??[]).every(key=>preceding.has(key)))return 'research_locked';
  if(!readyResearchFacility(s,tech))return 'facility';
  const paid=debit(s.resources,tech.costs,key=>known(c,key));
  return paid.ok?null:paid.error;
}
export function unitDamage(c:StrategyConfig,s:StrategyState,troop:Troop):number {
  const base=c.units.find(u=>u.id===troop.type)!.damage;
  if(c.development){const completed=researchForSide(s,troop.side)?.completed??[];return mobaDamage(s,troop,heroDamage(c,s,troop,base+(c.research??[]).reduce((n,t)=>n+(completed.includes(t.id)&&t.unit_damage_bonus?.unit===troop.type?t.unit_damage_bonus.amount:0),0)));}
  return troop.side==='player'?base+(c.research??[]).reduce((n,t)=>
    n+(s.research?.completed.includes(t.id)&&t.unit_damage_bonus?.unit===troop.type?t.unit_damage_bonus.amount:0),0):base;
}
/** Same placement reducer for a tap, paint preview and atomic brush commit. */
function placeBuilding(c:StrategyConfig,s:StrategyState,cmd:Extract<Command,{kind:'build'}>,actor:StrategySide):Decision{
  const deny=(reason:string):Decision=>({ok:false,reason});
  const balances=s.factions&&actor!=='player'?s.enemyResources??partyResource(s,actor):actor==='player'?s.resources:s.enemyResources??{};
  const account=(resources:Balances)=>actor==='player'?{resources}:{enemyResources:resources};
    const requested=c.buildings.find(b=>b.id===cmd.type);
    if(!requested||!factionTypeAllowed(c,actor,'building',requested.id))return deny('unknown');
    if(!factionUnlocked(c,s,actor,requested.requires_research,requested.requires_era))return deny('research_locked');
    const d=c.buildings.find(b=>b.id===resolvedModernType(c,s,actor,'building',requested.id));if(!d)return deny('unknown');
    if(!buildingLimit(c,s)||[...s.structures,...s.troops].some(e=>e.id===generatedId(s)))return deny('limit');
    if(!rotationAllowed(d,cmd.rotation))return deny('rotation');
    const dimensions=buildingDimensions(d,cmd.rotation??0);
    const problem=placementProblem(footprintAt(cmd,dimensions.width,dimensions.height),p=>buildGround(c,d.id,p,s,actor)?null:'terrain',p=>busy(c,s,p)||!!d.construction&&civilianOccupied(s,p));
    if(problem)return deny(problem);
    const paid=debit(balances,d.costs,i=>known(c,i));if(!paid.ok)return deny(paid.error);
    return {ok:true,state:{...s,nextId:s.nextId+1,...account(paid.resources),structures:[...s.structures,{id:generatedId(s),type:d.id,side:actor,x:cmd.x,y:cmd.y,hp:d.health,ready:s.tick+d.build_ticks,nextProduction:s.tick+d.build_ticks+(d.interval_ticks??0),training:null,trainReady:0,...(cmd.rotation!==undefined?{rotation:cmd.rotation}:{}),...constructionInvestment(d,d.costs),...initialTerrainStructure(c,d.id)}]}};

}
export function previewStrategyBuild(c:StrategyConfig,s:StrategyState,type:string,points:readonly Cell[],rotation?:BuildingRotation){
  const budget=actionsLeft(c,s);let accepted=0;
  return previewPaintBatch(s,points,(state,p)=>{if(accepted>=budget||!atPlanningTick(c,s)||s.phase!=='active')return {ok:false,reason:'turn_budget'};const r=placeBuilding(c,state,{kind:'build',seq:s.sequence+1,type,x:p.x,y:p.y,...rotation!==undefined?{rotation}:{}},'player');if(r.ok)accepted++;return r;});
}
export function previewStrategyDemolish(c:StrategyConfig,s:StrategyState,ids:readonly string[]){
  const budget=actionsLeft(c,s);let accepted=0;
  return previewPaintBatch(s,ids,(state,id)=>{if(accepted>=budget||!atPlanningTick(c,s)||s.phase!=='active')return {ok:false,reason:'turn_budget'};const r=constructionCommand(c,state,{kind:'building_demolish',seq:s.sequence+1,structure:id});if(r.ok)accepted++;return r;});
}
export function command(c:StrategyConfig,s:StrategyState,cmd:Command):Decision {
  return applyCommand(c,s,cmd,'player');
}
/** Only the local deterministic opponent invokes this reducer with an enemy actor.
 * Restored journals always run through the public player-only entry point. */
function applyCommand(c:StrategyConfig,s:StrategyState,cmd:Command,actor:StrategySide):Decision {
  const deny=(reason:string):Decision=>({ok:false,reason});
  if(s.phase!=='active'||!integer(cmd.seq,s.sequence+1,s.sequence+1)||'side' in cmd&&cmd.side!==undefined&&cmd.side!==actor)return deny('sequence');
  if(actor==='player'&&(!atPlanningTick(c,s)||actionsLeft(c,s)<1))return deny('turn_budget');
  if(actor!=='player'&&!s.opponent&&!s.factions?.bots[actor])return deny('unavailable');
  if(actor==='player'&&s.history.length>=(c.moba?MOBA_COMMANDS:isLarge(c)?LARGE_COMMANDS:MAX_COMMANDS))return deny('limit');
  if(c.moba&&(actor!=='player'||!mobaCommandAllowed(c,cmd)))return deny('unavailable');
  if(c.moba?.selection&&s.moba?.selection===null&&cmd.kind!=='moba_pick')return deny('selection');
  const finish=(state:StrategyState):Decision=>{const resolved=reconcileMobaDeaths(c,clearTacticsOnCommand(cmd.kind==='move'?mobaClearDirection(state):state,cmd));return {ok:true,state:actor==='player'?{...resolved,sequence:cmd.seq,history:[...s.history,{...cmd,tick:s.tick}]}:{...resolved,sequence:s.sequence,history:s.history}};};
  const balances=s.factions&&actor!=='player'?s.enemyResources??partyResource(s,actor):actor==='player'?s.resources:s.enemyResources??{};
  const account=(resources:Balances)=>actor==='player'?{resources}:{enemyResources:resources};
  if(isMobaCommand(cmd)){if(cmd.kind==='moba_attack'&&cmd.target!==null&&!([...s.troops,...s.structures].some(e=>e.id===cmd.target&&canSee(c,s,'player',e))))return deny('target');const result=mobaCommand(c,s,cmd);return result.ok?finish(result.state):result;}
  if(validPact(cmd)){if(actor!=='player')return deny('unavailable');const result=pact(c,s,cmd);return result.ok?finish(result.state):result;}
  if(isTacticalCommand(cmd)){const result=tacticsCommand(c,s,cmd,actor);return result.ok?finish(result.state):result;}
  if(cmd.kind==='opponent_trade'){if(actor!=='enemy')return deny('unavailable');const result=opponentTrade(c,s,cmd);return result.ok?finish(result.state):result;}
  const advanced=advancedCommand(c,s,cmd,actor);if(advanced)return advanced.ok?finish(advanced.state):advanced;
  if(cmd.kind==='route'||cmd.kind==='cancel_route'||cmd.kind==='itinerary'){if(actor!=='player'){const local=applyOpponentLocal(c,s,cmd,actor);return local.ok?finish(local.state):local;}const result=logisticsCommand(c,s,cmd);return result.ok?finish({...s,logistics:result.logistics}):result;}
  if(cmd.kind==='workforce'){if(actor!=='player'){const local=applyOpponentLocal(c,s,cmd,actor);return local.ok?finish(local.state):local;}const result=assignWorkforce(c,s,cmd);return result.ok?finish({...s,economy:result.economy}):result;}
  if(cmd.kind==='trade'){if(actor!=='player'){const local=applyOpponentLocal(c,s,cmd,actor);return local.ok?finish(local.state):local;}const result=tradeCommand(c,s,cmd);return result.ok?finish(result.state):result;}
  if(cmd.kind==='gate'||cmd.kind==='repair'||cmd.kind==='fortify'||cmd.kind==='formation'||cmd.kind==='terrain_action'||cmd.kind==='embark'||cmd.kind==='disembark'||cmd.kind==='waypoints'){const result=terrainCommand(c,actor!=='player'?{...s,resources:balances}:s,cmd,actor);return result.ok?finish(actor!=='player'?{...result.state,resources:s.resources,enemyResources:result.state.resources}:result.state):result;}
  if(cmd.kind==='operations'){if(actor!=='player')return deny('unavailable');const result=operationsCommand(c,s,cmd);return result.ok?finish(result.state):result;}
  if(cmd.kind==='management_offer'||cmd.kind==='management_cancel'||cmd.kind==='management_contract'||cmd.kind==='management_campaign'){if(actor!=='player')return deny('unavailable');const result=managementCommand(c,s,cmd,managementAdapter);return result.ok?finish(result.state):result;}
  if(validConstructionRecord(cmd)){if(actor!=='player')return deny('unavailable');const result=constructionCommand(c,s,cmd);return result.ok?finish(result.state):result;}
  if(cmd.kind==='build_batch'||cmd.kind==='building_demolish_batch'){
    if(actor!=='player'||!validPaintRecord(cmd,isLarge(c)))return deny('limit');
    const count=cmd.kind==='build_batch'?cmd.points.length:cmd.structures.length;if(count>actionsLeft(c,s))return deny('turn_budget');
    const result=cmd.kind==='build_batch'?applyPaintBatch(s,cmd.points,(state,p)=>placeBuilding(c,state,{kind:'build',seq:cmd.seq,type:cmd.type,x:p.x,y:p.y,...cmd.rotation!==undefined?{rotation:cmd.rotation}:{}},actor)):
      applyPaintBatch(s,cmd.structures,(state,structure)=>constructionCommand(c,state,{kind:'building_demolish',seq:cmd.seq,structure}));
    return result.ok?finish(result.state):result;
  }
  if(cmd.kind==='build'){const result=placeBuilding(c,s,cmd,actor);return result.ok?finish(result.state):result;}
  if(cmd.kind==='train'){
    const b=s.structures.find(b=>b.id===cmd.structure),requested=c.units.find(u=>u.id===cmd.type);
    if(!b||!requested||b.side!==actor||b.ready>s.tick||b.training||!c.buildings.find(d=>d.id===b.type)?.trains?.includes(cmd.type)||!factionTypeAllowed(c,actor,'unit',requested.id))return deny('unavailable');
    if(!factionUnlocked(c,s,actor,requested.requires_research,requested.requires_era))return deny('research_locked');
    const d=c.units.find(u=>u.id===resolvedModernType(c,s,actor,'unit',requested.id));if(!d)return deny('unknown');
    const paid=debit(balances,d.costs,i=>known(c,i));if(!paid.ok)return deny(paid.error);
    return finish({...s,...account(paid.resources),structures:s.structures.map(x=>x===b?{...x,training:d.id,trainReady:s.tick+d.train_ticks}:x)});
  }
  if(cmd.kind==='research'){
    if(actor!=='player')return deny('unavailable');const tech=c.research?.find(t=>t.id===cmd.type);if(!tech||!s.research)return deny('unknown');
    const reason=researchAvailability(c,s,tech);if(reason)return deny(reason);
    const paid=debit(balances,tech.costs,key=>known(c,key));if(!paid.ok)return deny(paid.error);
    return finish({...s,resources:paid.resources,research:{completed:[...s.research.completed],queue:[...s.research.queue,{id:tech.id,remaining:tech.duration_ticks}]}});
  }
  if(cmd.kind!=='move')return deny('unknown');
  const u=s.troops.find(u=>u.id===cmd.troop&&u.side===actor&&!isEmbarked(u));if(!u)return deny('route');
  if(c.terrain){
    if((cmd.level!==undefined&&cmd.level!==0&&cmd.level!==1)||!movementRoute(c,s,u,cmd))return deny('route');
    return finish({...s,troops:s.troops.map(t=>t===u?terrainDestination(t,cmd):t)});
  }
  if(cmd.level!==undefined||!terrain(c,cmd))return deny('route');
  if(isLarge(c)){if(!new LargeNavigation(c,s).path(u,[cmd]))return deny('route');}
  else if(!pathTo(u,cmd,p=>free(c,s,p,u.id),c.columns*c.rows))return deny('route');
  return finish({...s,troops:s.troops.map(t=>t===u?{...t,targetX:cmd.x,targetY:cmd.y}:t)});
}
function borders(c:StrategyConfig,b:Structure):Cell[]{
  const a=areaOf(c,b),points:Cell[]=[];
  for(let x=a.x;x<a.x+a.columns;x++)points.push({x,y:a.y-1},{x,y:a.y+a.rows});
  for(let y=a.y;y<a.y+a.rows;y++)points.push({x:a.x-1,y},{x:a.x+a.columns,y});
  return points;
}
function targetDistance(c:StrategyConfig,u:Troop,target:Troop|Structure):number {
  if('ready' in target){const a=areaOf(c,target as Structure);return Math.max(0,a.x-u.x,u.x-(a.x+a.columns-1))+Math.max(0,a.y-u.y,u.y-(a.y+a.rows-1));}
  return distance(u,target);
}
export function advanceStrategy(c:StrategyConfig,previous:StrategyState):StrategyState {
  if(previous.phase!=='active'||c.moba?.selection&&previous.moba?.selection===null)return previous;
  let s:StrategyState={...previous,tick:previous.tick+1,resources:{...previous.resources},structures:previous.structures.map(b=>({...b})),troops:previous.troops.map(u=>({...u})),bolts:[...previous.bolts]};
  if(c.terrain)advanceTerrain(s);
  // Effects due on the same tick are simultaneous.
  const health=fireHits(c,s);
  const impacts=collectDue(s.bolts,s.tick,p=>p.arrives);
  for(const p of impacts.due){
    const hit=(id:string,damage:number)=>{
      const target=[...s.structures,...s.troops].find(e=>e.id===id);
      if(!target||!('ready' in target)&&isEmbarked(target))return;
      const shield=shieldDamage(s,id,damage);s=shield.state;const previousDamage=health.get(id)??0;
      health.set(id,previousDamage+shield.damage);
      if(shield.damage>0&&previousDamage<target.hp&&hostile(s,p.side,target.side)){const lethal=previousDamage+shield.damage>=target.hp;s=heroHit(c,s,p.source,lethal);s=mobaNormalHit(c,s,p.source);if(lethal)s=mobaCampReward(c,s,p.source,id);}
    };
    hit(p.target,p.damage);
    if(c.terrain?.combat)for(const splash of splashTargets(c,s,p)){
      const target=[...s.structures,...s.troops].find(e=>e.id===splash.id);
      if(target&&(p.friendlyFire||hostile(s,p.side,target.side)))hit(splash.id,splash.damage);
    }
  }
  s.bolts=impacts.pending;
  for(const e of [...s.structures,...s.troops])if('ready' in e||!isEmbarked(e))e.hp-=health.get(e.id)??0;
  for(const u of s.troops.filter(u=>u.hp<=0))s=dropDefeated(s,u,c);
  s.structures=s.structures.filter(b=>b.hp>0);s.troops=s.troops.filter(u=>u.hp>0);
  if(c.terrain){const beforeCollapse=[...s.troops];syncPassengers(c,s,previous.troops);resolveCollapse(c,s);syncPassengers(c,s,previous.troops);resolveCarrierCollapse(c,s);for(const lost of beforeCollapse.filter(u=>!s.troops.some(t=>t.id===u.id)))s=dropDefeated(s,lost,c);}
  if(s.economy){const next=advanceEconomy(c,s);s.economy=next.economy;s.resources=next.resources;}
  if(s.economy||s.opponentLocal?.economy||s.scenario){
    for(const b of s.structures){if(b.ready>previous.tick&&!canWork(c,s,b,'construction')){b.ready++;b.nextProduction++;}if(b.training&&!canWork(c,s,b,'training'))b.trainReady++;}
  }
  if(isLarge(c)&&c.terrain)invalidateComplex(c,s);
  if(s.operations)s=advanceOperations(c,s).state;
  if(s.logistics)s.logistics=advanceLogistics(c,s)!;
  if(s.logistics&&s.civic)s=advanceAutomaticTrade(c,s);
  if(s.civic){const next=advanceCivic(c,s);s.civic=next.civic;s.logistics=next.logistics;if(s.economy){s.economy=next.economy;s.resources=next.resources;s.economy=reconcileEconomy(c,s);}}
  if(s.management)s=advanceManagement(c,s,managementAdapter);
  if(s.economy)s.economy=reconcileEconomy(c,s);
  if(s.opponentLocal)s=advanceOpponentLocal(c,s);if(s.factions)s=advanceFactionLocals(c,s);
  if(s.development)s=advanceDevelopment(c,reconcileMobaDeaths(c,s));
  else if(s.research?.queue.length){
    const [job,...rest]=s.research.queue;
    const tech=c.research?.find(t=>t.id===job.id);
    if(tech&&researchUnlocked(s,tech.requires)&&readyResearchFacility(s,tech)&&s.structures.some(b=>b.type===tech.facility&&b.side==='player'&&b.ready<=s.tick&&canWork(c,s,b,'research'))){
      s.research=job.remaining<=1?{completed:[...s.research.completed,job.id],queue:rest}:
        {completed:s.research.completed,queue:[{...job,remaining:job.remaining-1},...rest]};
    }
  }
  for(const b of s.structures){
    const d=c.buildings.find(d=>d.id===b.type)!;
    if(b.ready>s.tick)continue;
    if((b.side==='player'||!!s.opponent||!!s.factions)&&d.produces&&d.interval_ticks&&b.nextProduction<=s.tick&&canWork(c,s,b,'production')){
      const resource=c.resources.find(r=>r.id===d.produces!.resource_id)!;
      const balance=partyResource(s,b.side),old=balance[resource.id]??0,next=old+collectAmount(d.produces.amount,remainingCapacity(resource.capacity,old));if(b.side==='player'){s.resources={...balance,[resource.id]:next};if(s.logistics)s.logistics=recordProduction(s.logistics,b.id,resource.id,next-old);}else{ putPartyResource(s,b.side,{...balance,[resource.id]:next});if(s.opponentLocal)s.opponentLocal={...s.opponentLocal,logistics:recordProduction(s.opponentLocal.logistics,b.id,resource.id,next-old)};const runtime=s.factions?.bots[b.side];if(runtime?.local)s.factions={...s.factions!,bots:{...s.factions!.bots,[b.side]:{...runtime,local:{...runtime.local,logistics:recordProduction(runtime.local.logistics,b.id,resource.id,next-old)}}}};}
      b.nextProduction=s.tick+d.interval_ticks;
    }
    if(b.training&&b.trainReady<=s.tick&&canWork(c,s,b,'training')&&troopLimit(c,s)){
      const type=c.units.find(u=>u.id===b.training)!;
      const dummy:Troop={id:generatedId(s),type:type.id,side:b.side,x:b.x,y:b.y,hp:type.health,moveReady:s.tick,attackReady:s.tick,targetX:b.x,targetY:b.y};
      const available=borders(c,b).filter(p=>(c.terrain?canOccupy(c,s,dummy,p):free(c,s,p))&&(!d.construction||!civilianOccupied(s,p)));
      const rally=b.rally;const reachable=rally&&available.find(p=>rallyReachable(c,s,dummy,p,rally));
      const point=reachable||available[0];
      if(point){
        if(![...s.structures,...s.troops].some(e=>e.id===generatedId(s))){
          s.troops.push({id:generatedId(s),type:type.id,side:b.side,...point,hp:type.health,moveReady:s.tick,attackReady:s.tick,targetX:reachable&&rally?rally.x:point.x,targetY:reachable&&rally?rally.y:point.y,...(c.terrain?{level:0 as const,targetLevel:reachable&&rally?rally.level??0:0 as const}:{}) ,...initialCombatUnit(c,type.id)});
          s.nextId++;b.training=null;b.trainReady=0;
        }
      }
    }
  }
  const mobaOccupy=(state:StrategyState,p:Cell,type:string,side:'player'|'enemy'|'ai2',except?:string)=>{
    if(!c.terrain)return free(c,state,p,except);
    const existing=except&&state.troops.find(u=>u.id===except);const u:Troop=existing||{id:'moba-candidate',type,side,x:p.x,y:p.y,hp:1,moveReady:0,attackReady:0,targetX:p.x,targetY:p.y,level:0,targetLevel:0};
    return canOccupy(c,state,u,p);
  };
  if(c.moba)s=advanceMoba(c,s,mobaOccupy);
  if(isLarge(c)&&c.terrain)invalidateComplex(c,s);
  clearLargeVision(c,s);
  if(c.terrain)towerFire(c,s);
  const large=isLarge(c),nav=large&&!c.terrain?new LargeNavigation(c,s):null;
  // Deterministic rotating order prevents the first troops exhausting every tick's path budget.
  const offset=large?largeTurnOffset(s.tick,s.troops.length):0;
  const troopOrder=offset?[...s.troops.slice(offset),...s.troops.slice(0,offset)]:s.troops;
  const entities=large&&!c.terrain&&!c.development?[...s.troops,...s.structures]:null;
  const partyVisibility=large&&c.factions?.vision?factionVisibleMap(c,s):null;
  const factionEnemies=large&&c.factions?new Map(c.factions.parties.map(p=>[p.side,new Set(c.factions!.parties.filter(q=>hostile(s,p.side,q.side)).map(q=>q.side))])):null;
  const factionCombatants=factionEnemies?[...s.troops,...s.structures]:[];
  for(const u of troopOrder){
    if(isEmbarked(u)||stunned(s,u)||s.development?.casts?.some(c=>c.caster===u.id))continue;
    const conduct=advanceTacticalOrder(c,s,u);if(c.terrain&&!conduct.controlled)nextWaypoint(u);
    const d=c.units.find(d=>d.id===u.type)!;
    const armed=magazineReady(c,s,u);
    if(c.moba){const inRange=[...s.troops,...s.structures].some(e=>hostile(s,u.side,e.side)&&canSee(c,s,u.side,e)&&allowedCombatTarget(c,u,e)&&mobaTargetAllowed(c,s,u,e)&&(c.terrain?terrainDistance(c,u,e):targetDistance(c,u,e))<=d.range&&(!c.terrain?.combat||terrainCanAttack(c,s,u,e)));mobaDestination(c,s,u,mobaOccupy,inRange);}
    // Explicit movement orders take precedence over auto-fire until the target is reached.
    if((u.side==='player'||!!s.opponent||!!s.factions||!!c.moba||conduct.controlled)&&(c.terrain?needsTerrainMove(u):u.x!==u.targetX||u.y!==u.targetY)){
      if(u.moveReady<=s.tick){
        if(c.terrain){
          const desired={x:u.targetX,y:u.targetY,level:u.targetLevel??0};
          if(large){
            const profile=profileFor(c,u.type);
            const traffic=complexTrafficStep(c,s,u,profile,desired);
            if(traffic){delete u.navAside;delete u.navWait;if(traffic.step)terrainMove(u,traffic.step,c,s);u.moveReady=s.tick+mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks));continue;}
            if(u.navAside&&s.tick>=u.navAside.until){delete u.navAside;delete u.navWait;}
            if(u.navAside){
              const aside=u.navAside,route=movementRoute(c,s,u,aside,true);
              if(route?.[0])terrainMove(u,route[0],c,s);
              u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));continue;
            }
            const before=complexDistance(c,s,u,profile,desired);
            const other=complexFriendlyPass(c,s,u,profile,desired);
            if(other){delete u.navWait;delete other.navWait;u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));other.moveReady=s.tick+weatherMoveTicks(c,s,other,mobaMoveTicks(c,other,effectiveMoveTicks(s,other,c.units.find(v=>v.id===other.type)!.move_ticks)));continue;}
            const route=movementRoute(c,s,u,desired,true);
            if(route?.[0]){
              terrainMove(u,route[0],c,s);
              if(complexDistance(c,s,u,profile,desired)<before)delete u.navWait;else u.navWait??=s.tick;
            }else u.navWait??=s.tick;
            if(u.navWait!==undefined&&s.tick-u.navWait>=40+navStagger(u.id)){
              const aside=complexYieldPoint(c,s,u,profile,desired);
              if(aside){u.navAside={x:aside.x,y:aside.y,level:aside.level??0,until:s.tick+150+navStagger(u.id)};delete u.navWait;}
              else u.navWait=s.tick;
            }
          }else{
            const route=movementRoute(c,s,u,desired);
            if(route?.[0])terrainMove(u,route[0]);else if(u.side!=='player'&&(s.opponent||s.factions)){u.targetX=u.x;u.targetY=u.y;u.targetLevel=u.level??0;}
          }
        }else if(nav){
          const route=nav.path(u,[{x:u.targetX,y:u.targetY}]);
          if(route==='defer')continue;
          if(route?.first)nav.move(u,route.first);else{const latest=[...s.history].reverse().find(m=>m.kind==='formation'?m.troops.includes(u.id):m.kind==='move'&&m.troop===u.id);if(latest?.kind!=='formation'){u.targetX=u.x;u.targetY=u.y;}}
        }else{
          const route=pathTo(u,{x:u.targetX,y:u.targetY},p=>free(c,s,p,u.id),c.columns*c.rows);
          if(route?.[0]){u.x=route[0].x;u.y=route[0].y;}
          else{const latest=[...s.history].reverse().find(m=>m.kind==='formation'?m.troops.includes(u.id):m.kind==='move'&&m.troop===u.id);if(latest?.kind!=='formation'){u.targetX=u.x;u.targetY=u.y;}}
        }
        u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));
      }
      continue;
    }
    if(large){delete u.navWait;delete u.navAside;}
    if(conduct.retreating)continue;
    const rangeTo=(e:Troop|Structure)=>c.terrain?terrainDistance(c,u,e):targetDistance(c,u,e);
    // Autonomous factions receive explicit movement orders; only an actually in-range
    // hostile can trigger a shot. Avoid O(n log n) sorting of all visible remote entities.
    // The binary legacy chase path still receives its full sorted target list.
    const targets=entities||factionEnemies?[]:[...s.troops,...s.structures].filter(e=>hostile(s,u.side,e.side)&&canSee(c,s,u.side,e)&&('ready' in e||!isEmbarked(e))&&allowedCombatTarget(c,u,e)&&mobaTargetAllowed(c,s,u,e)).sort((a,b)=>rangeTo(a)-rangeTo(b)||(a.id<b.id?-1:a.id>b.id?1:0));
    let target:Troop|Structure|undefined;
    if(factionEnemies){
      const enemies=factionEnemies.get(u.side)!;let closest=Infinity;
      for(const e of factionCombatants){
        // Max structure extent five cells, max mover width three. This broad bound
        // cannot exclude any reachable firing footprint, even with rotated buildings.
        if(!enemies.has(e.side)||Math.abs(e.x-u.x)>d.range+6||Math.abs(e.y-u.y)>d.range+6||(!('ready' in e)&&isEmbarked(e))||!allowedCombatTarget(c,u,e))continue;
        if(partyVisibility?!partyVisibility.get(u.side)?.has(e.y*c.columns+e.x):!canSee(c,s,u.side,e))continue;
        const distance=rangeTo(e);if(distance>d.range||distance>closest||distance===closest&&target&&e.id>=target.id)continue;
        if(c.terrain?.combat&&!terrainCanAttack(c,s,u,e))continue;
        closest=distance;target=e;
      }
    }else{
      const lock=c.moba&&u.id===c.moba.player_hero?s.moba?.lockedTarget:null;const locked=lock&&targets.find(e=>e.id===lock&&rangeTo(e)<=d.range&&(!c.terrain?.combat||terrainCanAttack(c,s,u,e)));
      target=locked|| (c.terrain?.combat?targets.find(e=>rangeTo(e)<=d.range&&terrainCanAttack(c,s,u,e)):targets[0]);
      if(entities){let closest=Infinity;for(const e of entities){if(!hostile(s,u.side,e.side)||!canSee(c,s,u.side,e))continue;const distance=rangeTo(e);if(distance<closest||distance===closest&&(!target||e.id<target.id)){closest=distance;target=e;}}}
    }
    if(target&&rangeTo(target)<=d.range){
      if(armed&&u.attackReady<=s.tick&&s.bolts.length<(large?LARGE_BOLTS:100)){
        const strike=mobaAttack(c,s,u,unitDamage(c,s,u));s=strike.state;
        const bolt:Bolt={id:s.nextId++,side:u.side,...(s.development?{source:u.id}:{}),...shotVisual(d.projectile_visual,'unit',u.type,u.id),fromX:u.x,fromY:u.y,toX:target.x,toY:target.y,target:target.id,damage:c.terrain?terrainDamage(c,u,target,strike.damage,s):strike.damage,launched:s.tick,arrives:s.tick+d.projectile_ticks};
        shotAmmo(c,u,bolt);s.bolts.push(bolt);
        u.attackReady=s.tick+d.attack_ticks;
      }
    }else if(u.moveReady<=s.tick){
      if(conduct.controlled)continue;
      if(c.terrain){
        if(u.side==='player'||s.opponent||s.factions||c.moba){u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));continue;}
        const route=terrainApproachTargets(c,s,u,targets,d.range);
        if(route?.[0])terrainMove(u,route[0],c,s);
        u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));continue;
      }
      if(nav){
        if(u.side==='enemy'&&!s.factions&&!c.moba&&target){
          const candidates='ready' in target?borders(c,target as Structure):[{x:target.x+1,y:target.y},{x:target.x-1,y:target.y},{x:target.x,y:target.y+1},{x:target.x,y:target.y-1}];
          const route=nav.path(u,candidates);if(route==='defer')continue;if(route?.first)nav.move(u,route.first);
        }
        u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));continue;
      }
      let point:Cell={x:u.targetX,y:u.targetY};
      if(u.side==='enemy'&&!s.opponent&&!c.moba&&target){
        const candidates='ready' in target?borders(c,target as Structure):[{x:target.x+1,y:target.y},{x:target.x-1,y:target.y},{x:target.x,y:target.y+1},{x:target.x,y:target.y-1}];
        const routes=candidates.map(p=>pathTo(u,p,q=>free(c,s,q,u.id),c.columns*c.rows)).filter((p):p is Cell[]=>p!==null).sort((a,b)=>a.length-b.length);
        if(routes[0]?.[0])point=routes[0][0];
      }
      const route=pathTo(u,point,p=>free(c,s,p,u.id),c.columns*c.rows);
      if(route?.[0]){u.x=route[0].x;u.y=route[0].y;}
      u.moveReady=s.tick+weatherMoveTicks(c,s,u,mobaMoveTicks(c,u,effectiveMoveTicks(s,u,d.move_ticks)));
    }
  }
  if(c.terrain)syncPassengers(c,s,previous.troops);
  if(s.development)s=updateFog(c,s);
  pruneTactics(s);if(s.factions)s=updateFactionSight(c,s,partyVisibility??undefined);if(s.factions)s=advanceFactions(c,s,(state,cmd,actor)=>applyCommand(factionActorConfig(c,actor),state,cmd,actor));if(s.opponent)s=advanceOpponent(c,s,(state,cmd)=>applyCommand(c,state,cmd,'enemy'));
  if(c.moba){s=reconcileMobaDeaths(c,s);const result=mobaResult(c,s);if(result)s.phase=result;return s;}
  if(s.scenario){
    s=advanceScenario(c,s,(state,p,type,side)=>{
      if(!c.terrain)return free(c,state,p);
      const d=c.units.find(u=>u.id===type);if(!d)return false;
      const unit:Troop={id:'spawn-'+state.nextId,type,side,x:p.x,y:p.y,hp:d.health,moveReady:state.tick,attackReady:state.tick,targetX:p.x,targetY:p.y,level:0,targetLevel:0};
      return canOccupy(c,state,unit,p);
    },large?LARGE_ENTITIES:MAX_ENTITIES);
    const result=c.sandbox?null:scenarioResult(c,s);
    if(result)s.phase=result;else if(s.tick>=c.duration_ticks)s.phase='lost';
    return s;
  }
  if(c.sandbox){if(s.tick>=c.duration_ticks)s.phase='lost';return s;}
  if(!s.structures.some(b=>b.id===c.protect)||c.goal.kind==='delivery'&&!s.structures.some(b=>b.id===c.goal.destination))s.phase='lost';
  else if(c.goal.kind==='delivery'?(s.logistics?.delivered[c.goal.destination!]?.[c.goal.resource!]??0)>=c.goal.amount!:c.goal.kind==='stockpile'?(s.resources[c.goal.resource!]??0)>=c.goal.amount!:c.goal.kind==='population'?population(s)>=c.goal.amount!:c.goal.kind==='management'?managementGoal(c,s):c.goal.kind==='operations'?operationsGoalReached(c,s):
    (s.factions?factionDefeat(c,s):![...s.structures,...s.troops].some(e=>e.side==='enemy')))s.phase='won';
  else if(s.tick>=c.duration_ticks)s.phase='lost';
  return s;
}
export function strategyBatch(c:StrategyConfig,s:StrategyState,steps=5,observe?:(state:StrategyState)=>void):StrategyState {
  for(let i=0;i<steps&&s.phase==='active';i++){s=advanceStrategy(c,s);observe?.(s);}
  return s;
}
/** Full state is versioned; only a verified exact definition may be resumed. */
export function readStrategySnapshot(value:unknown,c?:StrategyConfig):StrategyState|null{
  if(typeof value!=='string'||value.length>220000)return null;
  try{
    const s:unknown=JSON.parse(value);
    if(!obj(s))return null;
    const v=s as unknown as StrategyState;
    const large=isLarge(v),coord=large?LARGE_MAP-1:19,entityMax=large?LARGE_ENTITIES:MAX_ENTITIES,maxId=large?2000000:1000000;
    if(v.scale!==undefined&&!large||c&&isLarge(c)!==large||large&&!largeSnapshotCompatible(v)||large&&value.length>LARGE_RAW)return null;
    if(!large&&v.operations===undefined&&v.management===undefined&&v.terrainRuntime===undefined&&v.logistics===undefined&&v.scenario===undefined&&v.development===undefined&&v.opponent===undefined&&v.tactics===undefined&&!c?.terrain&&!(Array.isArray(v.troops)&&v.troops.some(u=>obj(u)&&u.level!==undefined))&&!(Array.isArray(v.history)&&v.history.some(m=>obj(m)&&['fortify','formation','embark','disembark','waypoints','terrain_action','build_batch','building_demolish_batch'].includes(String(m.kind))))&&value.length>24000)return null;
    if(v.version!==1||!id(v.definition)||!integer(v.tick,0,large?12000:6000)||!integer(v.sequence,0,100000)||!integer(v.nextId,1,maxId)||!['active','won','lost','draw'].includes(v.phase)||!obj(v.resources)||Object.keys(v.resources).length>6||!Object.entries(v.resources).every(([k,n])=>id(k)&&integer(n,0,100000)))return null;
    if(v.view!==null&&(!obj(v.view)||typeof v.view.zoom!=='number'||!Number.isFinite(v.view.zoom)||v.view.zoom<1||v.view.zoom>(large?LARGE_ZOOM:3)||!integer(v.view.x,large?-100000:-10000,large?100000:10000)||!integer(v.view.y,large?-100000:-10000,large?100000:10000)||(v.view.selected!==null&&!id(v.view.selected))||(v.view.build!==null&&!id(v.view.build))||(v.view.research_open!==undefined&&typeof v.view.research_open!=='boolean')||(v.view.routes_open!==undefined&&typeof v.view.routes_open!=='boolean')||(v.view.selected_tech!==undefined&&v.view.selected_tech!==null&&!id(v.view.selected_tech))))return null;
    const selection=(x:unknown):x is string[]=>Array.isArray(x)&&x.length<=12&&x.every(id)&&new Set(x).size===x.length;
    if(v.view&&(v.view.selection!==undefined&&!selection(v.view.selection)||v.view.groups!==undefined&&(!obj(v.view.groups)||Object.keys(v.view.groups).length>9||!Object.entries(v.view.groups).every(([slot,ids])=>/^[1-9]$/.test(slot)&&selection(ids)))))return null;
    if(!Array.isArray(v.history)||v.history.length>(v.moba?MOBA_COMMANDS:large?LARGE_COMMANDS:MAX_COMMANDS)||v.history.length!==v.sequence||
      !v.history.every((m,i)=>obj(m as unknown)&&integer(m.tick,0,v.tick)&&m.seq===i+1&&(!('side' in m)||m.side===undefined||m.side==='player')&&(i===0||m.tick>=v.history[i-1].tick)&&
        (m.kind==='build'?id(m.type)&&integer(m.x,0,coord)&&integer(m.y,0,coord)&&(m.rotation===undefined||[0,90,180,270].includes(m.rotation)):
        m.kind==='train'?id(m.structure)&&id(m.type):
        m.kind==='research'?id(m.type):
        m.kind==='route'?id(m.source)&&id(m.target)&&id(m.resource_id)&&integer(m.amount,1,100000)&&validRouteOptions(m):
        m.kind==='cancel_route'?id(m.route):
        m.kind==='itinerary'?id(m.plan):
        m.kind==='trade'?id(m.site)&&id(m.offer):
        m.kind==='workforce'?id(m.site)&&integer(m.workers,0,100):
        isMobaCommand(m)||isTacticalCommand(m)||validPact(m)||validConstructionRecord(m,large)||validPaintRecord(m,large)||isOperationsCommand(m)||readManagementCommand(m)||isAdvancedCommand(m,large)||(['gate','repair','fortify','formation','embark','disembark','waypoints','terrain_action'].includes(m.kind)?validTerrainRecord(m as TerrainCommand,large):m.kind==='move'&&id(m.troop)&&integer(m.x,0,coord)&&integer(m.y,0,coord)&&(m.level===undefined||m.level===0||m.level===1)))))return null;
    if(v.research!==undefined){
      if(!obj(v.research)||!Array.isArray(v.research.completed)||v.research.completed.length>MAX_RESEARCH||!v.research.completed.every(id)||
         !rows<ResearchJob>(v.research.queue,0,MAX_RESEARCH_QUEUE,j=>id(j.id)&&integer(j.remaining,1,1200)&&(j.paused===undefined||typeof j.paused==='boolean')))return null;
      const keys=[...v.research.completed,...v.research.queue.map(j=>j.id)];
      if(keys.length>MAX_RESEARCH||new Set(keys).size!==keys.length)return null;
      if(c&&(!c.research||!keys.every(key=>c.research!.some(t=>t.id===key))||v.research.queue.some(j=>j.remaining>c.research!.find(t=>t.id===j.id)!.duration_ticks)))return null;
    }else if(v.history.some(m=>m.kind==='research')||c?.research?.length)return null;
    if(v.moba!==undefined?!v.development||!readMoba(v.moba,c)||v.moba.selection===null&&(v.tick!==0||v.sequence!==0)||c!==undefined&&!c.moba:!!c?.moba||v.history.some(isMobaCommand))return null;
    if(v.development!==undefined?!readDevelopment(v.development,c,large):!!c?.development||v.history.some(m=>isAdvancedCommand(m,large)))return null;
    if(v.logistics!==undefined?!readLogistics(v.logistics,c,large):!!c?.logistics||v.history.some(m=>m.kind==='route'||m.kind==='cancel_route'||m.kind==='itinerary'))return null;
    if(v.civic!==undefined?!v.logistics||!readCivic(v.civic,c,large):!!c?.civic||v.history.some(m=>m.kind==='trade'))return null;
    if(v.operations!==undefined?!readOperations(v.operations,c):!!c?.operations||v.history.some(isOperationsCommand))return null;
    if(v.management!==undefined?!readManagement(v.management,c):!!c?.management||v.history.some(readManagementCommand))return null;
    if(v.scenario!==undefined?!readScenario(v.scenario,c,large):!!c?.scenario)return null;
    if(v.terrainRuntime!==undefined?!readTerrainRuntime(v.terrainRuntime,v.tick,c,large):!!c?.terrain?.operations?.length||v.history.some(m=>m.kind==='terrain_action'))return null;
    if(v.economy!==undefined?!v.civic||!readEconomy(v.economy,c,large):!!c?.economy||v.history.some(m=>m.kind==='workforce'))return null;
    if(v.opponent!==undefined?!readOpponent(v.opponent,v.enemyResources,c,large):!!c?.opponent||v.enemyResources!==undefined)return null;
    if(v.opponentLocal!==undefined?!v.opponent||!readOpponentLocal(v.opponentLocal,c,'enemy',large):!!c?.opponent?.local)return null;
    if(v.factions!==undefined?!readFactions(v.factions,c,large):!!c?.factions)return null;
    if(v.tactics!==undefined?!readTactics(v.tactics,c,large):!!c?.tactics||v.history.some(isTacticalCommand))return null;
    const entity=(e:Structure|Troop)=>id(e.id)&&id(e.type)&&side(e.side)&&(v.factions?e.side==='player'||!!v.factions.bots[e.side]:e.side==='player'||e.side==='enemy'||!!v.moba&&e.side==='ai2')&&integer(e.x,0,coord)&&integer(e.y,0,coord)&&integer(e.hp,1,10000);
    if(!rows<Structure>(v.structures,0,large?LARGE_BUILDINGS:MAX_ENTITIES,b=>entity(b)&&validStructureConstruction(b,c,large)&&integer(b.ready,0,large?13200:7200)&&integer(b.nextProduction,0,large?13200:7200)&&integer(b.trainReady,0,large?13200:7200)&&(b.training===null||id(b.training))&&(b.open===undefined||typeof b.open==='boolean')&&(b.fortReady===undefined||integer(b.fortReady,0,large?13200:7200)))||
       !rows<Troop>(v.troops,0,large?LARGE_TROOPS:MAX_ENTITIES,u=>entity(u)&&integer(u.moveReady,0,large?13200:7200)&&integer(u.attackReady,0,large?13200:7200)&&integer(u.targetX,0,coord)&&integer(u.targetY,0,coord)&&(u.level===undefined||u.level===0||u.level===1)&&(u.targetLevel===undefined||u.targetLevel===0||u.targetLevel===1)&&
       (u.navWait===undefined||large&&integer(u.navWait,0,v.tick))&&(u.navAside===undefined||large&&obj(u.navAside)&&Object.keys(u.navAside).every(k=>['x','y','level','until'].includes(k))&&integer(u.navAside.x,0,coord)&&integer(u.navAside.y,0,coord)&&(u.navAside.level===0||u.navAside.level===1)&&integer(u.navAside.until,1,12220))&&(u.ammo===undefined||integer(u.ammo,0,100))&&(u.reloadReady===undefined||integer(u.reloadReady,0,large?13200:7200))&&(u.embarkedOn===undefined||id(u.embarkedOn))&&(u.waypointOrder===undefined||
         (obj(u.waypointOrder)&&typeof u.waypointOrder.loop==='boolean'&&Array.isArray(u.waypointOrder.points)&&
          u.waypointOrder.points.length>=1&&u.waypointOrder.points.length<=8&&integer(u.waypointOrder.next,0,u.waypointOrder.points.length-1)&&
          u.waypointOrder.points.every(p=>obj(p)&&integer(p.x,0,coord)&&integer(p.y,0,coord)&&(p.level===undefined||p.level===0||p.level===1)))))||
       v.structures.length+v.troops.length>entityMax||!unique([...v.structures,...v.troops])||
       !rows<Bolt>(v.bolts,0,large?LARGE_BOLTS:100,b=>validShotVisual(c,b)&&integer(b.id,1,maxId)&&side(b.side)&&(v.factions?b.side==='player'||!!v.factions.bots[b.side]:b.side==='player'||b.side==='enemy'||!!v.moba&&b.side==='ai2')&&id(b.target)&&(b.source===undefined||id(b.source))&&integer(b.damage,1,1000)&&[b.fromX,b.fromY,b.toX,b.toY].every(n=>integer(n,0,coord))&&integer(b.launched,0,v.tick)&&integer(b.arrives,v.tick+1,large?12100:6100)&&(b.splashRadius===undefined?b.splashDamage===undefined&&b.friendlyFire===undefined:integer(b.splashRadius,1,3)&&integer(b.splashDamage,1,1000)&&typeof b.friendlyFire==='boolean')))return null;
    if(v.factions&&Object.entries(v.factions.bots).some(([side,bot])=>!!bot.local&&Object.keys(bot.local.logistics.sites).some(key=>!v.structures.some(b=>b.id===key&&b.side===side))))return null;
    if(v.tactics&&Object.keys(v.tactics.orders).some(key=>!v.troops.some(u=>u.id===key&&!u.embarkedOn)))return null;
    if(v.troops.some(u=>u.embarkedOn!==undefined&&(!v.troops.some(a=>a.id===u.embarkedOn&&a.id!==u.id&&a.side===u.side&&!a.embarkedOn&&a.x===u.x&&a.y===u.y)||u.waypointOrder!==undefined)))return null;
    if(c&&(v.definition!==c.id||v.tick>c.duration_ticks||Object.keys(v.resources).length!==c.resources.length||!c.resources.every(r=>Object.hasOwn(v.resources,r.id)&&v.resources[r.id]<=r.capacity)||!v.structures.every(b=>c.buildings.some(d=>d.id===b.type)&&onMap(c,b)&&(!b.training||c.units.some(d=>d.id===b.training)))||!v.troops.every(u=>c.units.some(d=>d.id===u.type)&&onMap(c,u))))return null;
    return v;
  }catch{return null;}
}

/** On resume verify that the persisted simulation is reconstructible from the same
 * release, fixed ticks and commands. View state is cosmetic and deliberately excluded. */
export function restoreStrategy(c:StrategyConfig, value:unknown,prior?:StrategyCampaign):StrategyState|null{
  const snapshot=readStrategySnapshot(value,c);
  if(!snapshot)return null;
  // Old snapshots contain no automation marker and must replay the old rules exactly.
  const replayConfig:StrategyConfig=snapshot.logistics&&!snapshot.logistics.automation&&c.logistics?{...c,logistics:{...c.logistics,automation:'manual'}}:c;
  let state=initialStrategy(replayConfig,prior);
  for(const entry of snapshot.history){
    while(state.tick<entry.tick&&state.phase==='active'){const next=advanceStrategy(replayConfig,state);if(next===state)return null;state=next;}
    if(state.tick!==entry.tick)return null;
    const {tick: _tick,...move}=entry;
    void _tick;
    const applied=command(replayConfig,state,move);
    if(!applied.ok)return null;
    state=applied.state;
  }
  while(state.tick<snapshot.tick&&state.phase==='active'){const next=advanceStrategy(replayConfig,state);if(next===state)return null;state=next;}
  if(snapshot.phase==='active'&&!atPlanningTick(c,snapshot))return null;
  // Compare fields by canonical key order: JSON storage may reorder object keys.
  const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  return JSON.stringify(canonical({...state,view:null}))===JSON.stringify(canonical({...snapshot,view:null}))?snapshot:null;
}
