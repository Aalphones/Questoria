import {isStrategyConfig, type StrategyConfig} from '../../services/strategy-core/simulation';
import {strategyCursor, verifiedStrategyResult} from '../../services/strategy-core/session';
import { type HillDirectAction, type HillTrackConfig, type HillTrackRecords, isHillTrackConfig, hillCursor } from './hill-single.types';
import type { HillGarage } from '../events/hill-climb/hill.rules';
import { type DuelConfig, type Move, isDuelConfig, isDuelReplay, restoreReplay, validDeck, legalMoves } from '../events/card-duel/card-duel.rules';

import { type RallyConfig, type RallyInputBatch, isRallyConfig, isRallyLane, readRallySave, restoreRace, makeTrack, startRace, stepRace, rank } from '../events/micro-rally/rally.rules';

interface SingleGameCommon {
  readonly rewards: { readonly win: readonly string[]; readonly loss: readonly string[]; readonly draw?: readonly string[] };
  readonly cosmetics?: readonly { readonly id: string; readonly label: string; readonly unlock_item_id?: string; readonly sprite?: string }[];
}
export type CardSingleGame = SingleGameCommon & {readonly kind:'card_duel';readonly config:DuelConfig};
export type RallySingleGame = SingleGameCommon & {readonly kind:'micro_rally';readonly config:RallyConfig};
export type HillSingleGame = SingleGameCommon & HillTrackConfig;
export type StrategySingleGame = SingleGameCommon & {readonly kind:'strategy_simulation';readonly config:StrategyConfig};
export type SingleGameConfig = CardSingleGame | RallySingleGame | HillSingleGame | StrategySingleGame;
export type { RallyInputBatch } from '../events/micro-rally/rally.rules';
export type MatchResult = 'win' | 'loss' | 'draw';
export interface SingleGameProgress {
  readonly serial: number;
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
  readonly equipped?: string;
  readonly bestTimeMs?: number;
  readonly bestAssistTimeMs?: number;
  readonly hillGarage?:HillGarage;
  readonly bestDistanceByTrack?:HillTrackRecords;
  readonly match?: {
    readonly kind?: 'micro_rally'|'hill_climb'|'strategy_simulation';
    readonly track?:string;
    readonly distance?:number;
    readonly releaseId: string;
    readonly phase: 'active' | 'finished' | 'abandoned';
    readonly replay: string;
    readonly result?: MatchResult;
    readonly gains?: readonly string[];
  };
}
export type SingleGameAction =
  | HillDirectAction
  | {readonly type:'single_game_strategy_start';readonly expected:number}
  | {readonly type:'single_game_strategy_checkpoint';readonly serial:number;readonly expected:number;readonly replay:string}
  | { readonly type: 'single_game_start'; readonly expected: number; readonly deck: readonly string[] }
  | { readonly type: 'single_game_rally_start'; readonly expected:number; readonly vehicle:number; readonly assisted?:boolean }
  | { readonly type: 'single_game_rally_advance'; readonly serial:number; readonly expected:number; readonly batch:readonly RallyInputBatch[] }
  | { readonly type: 'single_game_move'; readonly serial: number; readonly expected: number; readonly move: Move }
  | { readonly type: 'single_game_abandon'; readonly serial: number; readonly expected: number }
  | { readonly type: 'single_game_equip'; readonly cosmetic: string };
export const EMPTY_SINGLE_GAME: SingleGameProgress = { serial: 0, wins: 0, losses: 0, draws: 0 };
const identifier = (v:unknown):v is string => typeof v==='string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
export function isSingleGameConfig(raw:unknown):raw is SingleGameConfig {
  if(!raw||typeof raw!=='object')return false;
  const g=raw as SingleGameConfig;
  if(g.kind!=='hill_climb'&&'tracks' in g)return false;
  const ids=(v:unknown):boolean=>Array.isArray(v)&&v.length>=1&&v.length<=8&&v.every(identifier)&&new Set(v).size===v.length;
  return ((g.kind==='card_duel'&&isDuelConfig(g.config)&&g.config.cards.every(c=>c.unlock_item_id===undefined))||(g.kind==='micro_rally'&&isRallyConfig(g.config)&&g.config.mode!=='training')||isHillTrackConfig(g)||(g.kind==='strategy_simulation'&&isStrategyConfig(g.config)))&&!!g.rewards&&
    (g.kind==='strategy_simulation'&&g.config.sandbox?Array.isArray(g.rewards.win)&&!g.rewards.win.length&&Array.isArray(g.rewards.loss)&&!g.rewards.loss.length&&g.rewards.draw===undefined:ids(g.rewards.win)&&ids(g.rewards.loss))&&
    (g.rewards.draw===undefined||ids(g.rewards.draw))&&(g.cosmetics===undefined||
    (Array.isArray(g.cosmetics)&&g.cosmetics.length<=24&&g.cosmetics.every(c=>c&&identifier(c.id)&&typeof c.label==='string'&&c.label.trim().length>0&&c.label.length<=120&&
    (c.unlock_item_id===undefined||identifier(c.unlock_item_id))&&(c.sprite===undefined||typeof c.sprite==='string'))&&new Set(g.cosmetics.map(c=>c.id)).size===g.cosmetics.length));
}
export function duelFor(g:CardSingleGame,serial:number):DuelConfig {
  return {...g.config,seed:(Math.imul(serial,1103515245)+g.config.seed)>>>1};
}
export function ownedDeck(g:CardSingleGame,deck:readonly string[],items:Readonly<Record<string,number>>):boolean {
  return validDeck(g.config,[...deck])&&deck.every(id=>{const key=g.config.cards.find(c=>c.id===id)?.unlock_item_id;return !key||(items[key]??0)>0})&&
    (g.config.deckbuilding===true||JSON.stringify(deck)===JSON.stringify(g.config.player_deck));
}
export function stepCount(raw:string,kind?:'micro_rally'|'hill_climb'|'strategy_simulation'):number {
  return kind==='strategy_simulation'?strategyCursor(raw):kind==='hill_climb'?hillCursor(raw):kind==='micro_rally'?(readRallySave(raw)?.ticks??0):isDuelReplay(raw)&&raw!==''?(JSON.parse(raw) as {actions:Move[]}).actions.length:0;
}
export function rallyStart(g:RallySingleGame,vehicle:number,assisted=false):string|null {
  if(!Number.isInteger(vehicle)||vehicle<0||vehicle>=g.config.vehicles.length||typeof assisted!=='boolean')return null;
  return JSON.stringify(startRace(makeTrack(g.config),vehicle,assisted));
}
export function rallyAdvance(g:RallySingleGame,raw:string,batch:readonly RallyInputBatch[]):string|null {
  const track=makeTrack(g.config);let state=restoreRace(track,raw);
  if(!state||state.result!=='running'||!Array.isArray(batch)||batch.length<1||batch.length>300)return null;
  let total=0;
  for(const segment of batch){
    const i=segment?.input,n=segment?.count;
    if(!i||!Number.isInteger(n)||n<1||n>120||!Number.isFinite(i.steer)||i.steer< -1||i.steer>1||
      !Number.isFinite(i.throttle)||i.throttle<0||i.throttle>1||!Number.isFinite(i.brake)||i.brake<0||i.brake>1||
      typeof i.drift!=='boolean'||(total+=n)>300||
      (state.assistLane===undefined?i.assistLane!==undefined:
        !isRallyLane(i.assistLane)||i.steer!==0||i.throttle!==0||i.brake!==0||i.drift))return null;
    for(let k=0;k<n;k++){if(state.result!=='running')return null;state=stepRace(track,state,i);}
  }
  const next=JSON.stringify(state);
  return restoreRace(track,next)?next:null;
}
export function rallyTime(g:RallySingleGame,raw:string,assisted=false):number|undefined {
  const state=restoreRace(makeTrack(g.config),raw);return state?.result==='finished'&&(state.assistLane!==undefined)===assisted?Math.round(state.cars[0].finish*1000/60):undefined;
}
export function appendMove(g:CardSingleGame,serial:number,raw:string,move:Move):string|null {
  if(!isDuelReplay(raw)||raw==='')return null;
  const c=duelFor(g,serial),s=restoreReplay(c,raw);
  if(s.phase!=='main'||s.turn!==0||!legalMoves(c,s).some(v=>JSON.stringify(v)===JSON.stringify(move)))return null;
  const r=JSON.parse(raw) as {deck:string[];actions:Move[]};
  const next=JSON.stringify({...r,actions:[...r.actions,move]});
  return isDuelReplay(next)?next:null;
}
export function resultFor(g:SingleGameConfig,serial:number,replay:string):MatchResult|null {
  if(g.kind==='strategy_simulation')return verifiedStrategyResult(g.config,replay);
  if(g.kind==='hill_climb')return null; // Terminal hill payout requires canonical garage and track in reducer.
  if(g.kind==='micro_rally'){
    const track=makeTrack(g.config),state=restoreRace(track,replay);
    if(!state||state.result==='running')return null;
    if(state.result==='timeout')return 'loss';
    if(g.config.mode==='race')return rank(track,state)===1&&(g.config.target_ms===undefined||Math.round(state.cars[0].finish*1000/60)<=g.config.target_ms)?'win':'loss';
    return g.config.target_ms===undefined||Math.round(state.cars[0].finish*1000/60)<=g.config.target_ms?'win':'loss';
  }
  const s=restoreReplay(duelFor(g,serial),replay);
  return s.phase==='over'?(s.winner===0?'win':s.winner===1?'loss':'draw'):null;
}
