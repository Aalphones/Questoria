import type { WorldSave } from '../models/savegame.types';
import type { WorldAction, WorldRules, Reduction } from '../models/world-actions.types';
import { type SingleGameProgress, EMPTY_SINGLE_GAME, ownedDeck, appendMove, resultFor, stepCount } from '../features/single-game/single-game.types';
import { credit } from './reward.rules';

export function reduceSingleGame(save:WorldSave,action:WorldAction,rules:WorldRules|null,free?:ReadonlyMap<string,number>):Reduction {
  const {input}=action, {state}=save, world=state.worldProgress, g=rules?.singleGame;
  if(!rules||!g||!world.releaseId||action.releaseId!==world.releaseId)return {error:'release',path:'worldProgress.singleGame'};
  const current=world.singleGame??EMPTY_SINGLE_GAME;
  const update=(progress:SingleGameProgress,updated=world):Reduction=>({state:{...save,state:{...state,worldProgress:{...updated,singleGame:progress}}},effects:[]});
  if(input.type==='single_game_equip'){
    const c=g.cosmetics?.find(c=>c.id===input.cosmetic);
    if(!c||(c.unlock_item_id&&(world.items[c.unlock_item_id]??0)<=0))return {error:'requirement',path:'singleGame.cosmetic'};
    return update({...current,equipped:c.id});
  }
  let progress:SingleGameProgress;
  if(input.type==='single_game_start'){
    if(current.serial!==input.expected||current.match?.phase==='active'||current.serial>=Number.MAX_SAFE_INTEGER-1||!ownedDeck(g,input.deck,world.items))return {error:'invalid',path:'singleGame.start'};
    progress={...current,serial:current.serial+1,match:{releaseId:world.releaseId,phase:'active',replay:JSON.stringify({deck:input.deck,actions:[]})}};
  }else if(input.type==='single_game_move'||input.type==='single_game_abandon'){
    const match=current.match;
    if(!match||match.phase!=='active'||match.releaseId!==world.releaseId||input.serial!==current.serial||input.expected!==stepCount(match.replay))return {error:'run',path:'singleGame.match'};
    if(input.type==='single_game_abandon')return update({...current,match:{...match,phase:'abandoned'}});
    const replay=appendMove(g,input.serial,match.replay,input.move);
    if(!replay)return {error:'invalid',path:'singleGame.move'};
    progress={...current,match:{...match,replay}};
  }else return {error:'invalid',path:'singleGame'};
  const match=progress.match!;
  const result=resultFor(g,progress.serial,match.replay);
  if(!result)return update(progress);
  const ids=g.rewards[result]??g.rewards.loss;
  const packages=ids.map(id=>rules.rewards?.[id]);
  if(packages.some(p=>!p)||(rules.base&&!free))return {error:'invalid',path:'singleGame.rewards'};
  const payout=credit(world,packages.map(p=>p!),free,rules.labels);
  if(!payout)return {error:'invalid',path:'singleGame.rewards'};
  // Mit demselben Journalzug werden Ende, Ertrag und Zähler gespeichert. Kein
  // zweiter Abschlussweg; jede weitere Aktion mit diesem Match-Token scheitert.
  return update({...progress,wins:progress.wins+(result==='win'?1:0),losses:progress.losses+(result==='loss'?1:0),
    draws:progress.draws+(result==='draw'?1:0),match:{...match,phase:'finished',result,gains:payout.gains.slice(0,128).map(line=>line.slice(0,512))}},payout.world);
}
