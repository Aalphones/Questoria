import { type DuelConfig, type Move, isDuelConfig, isDuelReplay, restoreReplay, validDeck, legalMoves } from '../events/card-duel/card-duel.rules';

export interface SingleGameConfig {
  readonly kind: 'card_duel';
  readonly config: DuelConfig;
  readonly rewards: { readonly win: readonly string[]; readonly loss: readonly string[]; readonly draw?: readonly string[] };
  readonly cosmetics?: readonly { readonly id: string; readonly label: string; readonly unlock_item_id?: string; readonly sprite?: string }[];
}
export type MatchResult = 'win' | 'loss' | 'draw';
export interface SingleGameProgress {
  readonly serial: number;
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
  readonly equipped?: string;
  readonly match?: {
    readonly releaseId: string;
    readonly phase: 'active' | 'finished' | 'abandoned';
    readonly replay: string;
    readonly result?: MatchResult;
    readonly gains?: readonly string[];
  };
}
export type SingleGameAction =
  | { readonly type: 'single_game_start'; readonly expected: number; readonly deck: readonly string[] }
  | { readonly type: 'single_game_move'; readonly serial: number; readonly expected: number; readonly move: Move }
  | { readonly type: 'single_game_abandon'; readonly serial: number; readonly expected: number }
  | { readonly type: 'single_game_equip'; readonly cosmetic: string };
export const EMPTY_SINGLE_GAME: SingleGameProgress = { serial: 0, wins: 0, losses: 0, draws: 0 };
const identifier = (v:unknown):v is string => typeof v==='string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
export function isSingleGameConfig(raw:unknown):raw is SingleGameConfig {
  if(!raw||typeof raw!=='object')return false;
  const g=raw as SingleGameConfig;
  const ids=(v:unknown):boolean=>Array.isArray(v)&&v.length>=1&&v.length<=8&&v.every(identifier)&&new Set(v).size===v.length;
  return g.kind==='card_duel'&&isDuelConfig(g.config)&&g.config.cards.every(c=>c.unlock_item_id===undefined)&&!!g.rewards&&ids(g.rewards.win)&&ids(g.rewards.loss)&&
    (g.rewards.draw===undefined||ids(g.rewards.draw))&&(g.cosmetics===undefined||
    (Array.isArray(g.cosmetics)&&g.cosmetics.length<=24&&g.cosmetics.every(c=>c&&identifier(c.id)&&typeof c.label==='string'&&c.label.trim().length>0&&c.label.length<=120&&
    (c.unlock_item_id===undefined||identifier(c.unlock_item_id))&&(c.sprite===undefined||typeof c.sprite==='string'))&&new Set(g.cosmetics.map(c=>c.id)).size===g.cosmetics.length));
}
export function duelFor(g:SingleGameConfig,serial:number):DuelConfig {
  return {...g.config,seed:(Math.imul(serial,1103515245)+g.config.seed)>>>1};
}
export function ownedDeck(g:SingleGameConfig,deck:readonly string[],items:Readonly<Record<string,number>>):boolean {
  return validDeck(g.config,[...deck])&&deck.every(id=>{const key=g.config.cards.find(c=>c.id===id)?.unlock_item_id;return !key||(items[key]??0)>0})&&
    (g.config.deckbuilding===true||JSON.stringify(deck)===JSON.stringify(g.config.player_deck));
}
export function stepCount(raw:string):number { return isDuelReplay(raw)&&raw!==''?(JSON.parse(raw) as {actions:Move[]}).actions.length:0 }
export function appendMove(g:SingleGameConfig,serial:number,raw:string,move:Move):string|null {
  if(!isDuelReplay(raw)||raw==='')return null;
  const c=duelFor(g,serial),s=restoreReplay(c,raw);
  if(s.phase!=='main'||s.turn!==0||!legalMoves(c,s).some(v=>JSON.stringify(v)===JSON.stringify(move)))return null;
  const r=JSON.parse(raw) as {deck:string[];actions:Move[]};
  const next=JSON.stringify({...r,actions:[...r.actions,move]});
  return isDuelReplay(next)?next:null;
}
export function resultFor(g:SingleGameConfig,serial:number,replay:string):MatchResult|null {
  const s=restoreReplay(duelFor(g,serial),replay);
  return s.phase==='over'?(s.winner===0?'win':s.winner===1?'loss':'draw'):null;
}
