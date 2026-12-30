import {campaignFor,campaignCommit} from './strategy-core/campaign';
import {continueStrategy, startStrategy, strategyCursor, verifiedStrategyResult} from './strategy-core/session';
import type { WorldSave } from '../models/savegame.types';
import type { WorldAction, WorldRules, Reduction } from '../models/world-actions.types';
import { type SingleGameProgress, EMPTY_SINGLE_GAME, ownedDeck, appendMove, resultFor, stepCount, rallyStart, rallyAdvance, rallyTime } from '../features/single-game/single-game.types';
import { hillGarage, readHillReplay, replayHill, upgradeCost, hillUpgradesAllowed } from '../features/events/hill-climb/hill.rules';
import { hillTracks, hillTrackUnlocked, hillCursor, isHillContinuation, HILL_DIRECT_DISTANCE_MAX } from '../features/single-game/hill-single.types';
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
  if(g.kind==='strategy_simulation'){
    const invalid=(path:string):Reduction=>({error:'invalid',path:'singleGame.strategy.'+path});
    const prior=campaignFor(g.config,world.strategyCampaigns);
    if(input.type==='single_game_strategy_start'){
      if(input.expected!==current.serial||current.serial>=Number.MAX_SAFE_INTEGER-1||current.match?.phase==='active')return invalid('start');
      return update({...current,serial:current.serial+1,match:{kind:'strategy_simulation',releaseId:world.releaseId,phase:'active',replay:startStrategy(g.config,prior)}});
    }
    const match=current.match;
    if(input.type!=='single_game_strategy_checkpoint'&&input.type!=='single_game_abandon')return invalid('kind');
    if(!match||match.kind!=='strategy_simulation'||match.phase!=='active'||match.releaseId!==world.releaseId||input.serial!==current.serial||
      input.expected!==strategyCursor(match.replay))return {error:'run',path:'singleGame.strategy.match'};
    if(input.type==='single_game_abandon')return update({...current,match:{...match,phase:'abandoned'}});
    const snapshot=continueStrategy(g.config,match.replay,input.replay);
    if(!snapshot)return invalid('checkpoint');
    const replay=JSON.stringify(snapshot);
    if(snapshot.phase==='active')return update({...current,match:{...match,replay}});
    // A terminal result is paid only once, after replaying the complete scenario from release content.
    const result=verifiedStrategyResult(g.config,replay,prior);
    if(!result)return invalid('result');
    if(g.config.sandbox)return update({...current,match:{...match,phase:'finished',result:'draw',replay,gains:[]}});
    const packages=(g.rewards[result]??g.rewards.loss).map(id=>rules.rewards?.[id]);
    if(packages.some(p=>!p)||(rules.base&&!free))return invalid('rewards');
    const payout=credit(world,packages.map(p=>p!),free,rules.labels);
    if(!payout)return invalid('rewards');
    let updated=payout.world;
    const slot=g.config.development?.campaign?.slot;
    if(result==='win'&&slot){
      const all=world.strategyCampaigns??{},next=campaignCommit(g.config,snapshot,prior);
      if(!next||(!prior&&Object.keys(all).length>=12))return invalid('campaign');
      updated={...updated,strategyCampaigns:{...all,[slot]:next}};
    }
    return update({...current,wins:current.wins+Number(result==='win'),losses:current.losses+Number(result==='loss'),
      draws:current.draws+Number(result==='draw'),match:{...match,phase:'finished',result,replay,gains:payout.gains.slice(0,128).map(line=>line.slice(0,512))}},updated);
  }
  if(g.kind==='hill_climb'){
    const invalid=(path:string):Reduction=>({error:'invalid',path:'singleGame.'+path});
    if(input.type==='single_game_hill_upgrade'){
      if(input.expected!==current.serial||current.match?.phase==='active'||!hillUpgradesAllowed(g.config)||!['engine','tires','nitro'].includes(input.part))return invalid('upgrade');
      const garage=hillGarage(g.config,current.hillGarage),cost=upgradeCost(garage,input.part);
      if(garage[input.part]!==input.expectedLevel||cost===null||garage.coins<cost)return {error:'requirement',path:'singleGame.upgrade'};
      return update({...current,hillGarage:{...garage,coins:garage.coins-cost,[input.part]:garage[input.part]+1}});
    }
    if(input.type==='single_game_hill_start'){
      if(input.expected!==current.serial||current.serial>=Number.MAX_SAFE_INTEGER-1||current.match?.phase==='active')return invalid('start');
      const track=hillTracks(g).find(t=>t.id===input.track);
      if(!track||!hillTrackUnlocked(track,current.bestDistanceByTrack??{}))return {error:'requirement',path:'singleGame.track'};
      // Initial authoring defaults apply once, from the base track, never again when switching tracks.
      const garage=hillGarage(g.config,current.hillGarage);
      return update({...current,hillGarage:garage,serial:current.serial+1,match:{kind:'hill_climb',track:track.id,releaseId:world.releaseId,phase:'active',replay:'[]'}});
    }
    const match=current.match;
    if(input.type!=='single_game_hill_checkpoint'&&input.type!=='single_game_hill_finish'&&input.type!=='single_game_abandon')return invalid('kind');
    if(!match||match.kind!=='hill_climb'||match.phase!=='active'||match.releaseId!==world.releaseId||input.serial!==current.serial||
      input.expected!==hillCursor(match.replay)||!current.hillGarage)return {error:'run',path:'singleGame.match'};
    if(input.type==='single_game_abandon')return update({...current,match:{...match,phase:'abandoned'}});
    const track=hillTracks(g).find(t=>t.id===match.track);
    if(!track)return invalid('track');
    const before=readHillReplay(match.replay),after=readHillReplay(input.replay);
    if(!before||!after||!isHillContinuation(before,after))return invalid('replay');
    const replay=JSON.stringify(after),result=replayHill(track.config,current.hillGarage,replay);
    if(!result)return invalid('replay');
    if(input.type==='single_game_hill_checkpoint')return update({...current,match:{...match,replay}});
    if(result.state.phase!=='crashed')return invalid('finish');
    const distance=Math.max(0,Math.min(HILL_DIRECT_DISTANCE_MAX,Math.floor(result.state.distance)));
    const outcome=distance>=track.config.goal?'win':'loss';
    const packages=(g.rewards[outcome]??g.rewards.loss).map(id=>rules.rewards?.[id]);
    if(packages.some(p=>!p)||(rules.base&&!free))return invalid('rewards');
    const payout=credit(world,packages.map(p=>p!),free,rules.labels);
    if(!payout)return invalid('rewards');
    const best={...current.bestDistanceByTrack,[track.id]:Math.max(distance,current.bestDistanceByTrack?.[track.id]??0)};
    return update({...current,hillGarage:result.garage,bestDistanceByTrack:best,
      wins:current.wins+Number(outcome==='win'),losses:current.losses+Number(outcome==='loss'),
      match:{...match,phase:'finished',replay,distance,result:outcome,gains:payout.gains.slice(0,128).map(line=>line.slice(0,512))}},payout.world);
  }
  let progress:SingleGameProgress;
  if(input.type==='single_game_start'||input.type==='single_game_rally_start'){
    if(current.serial!==input.expected||current.match?.phase==='active'||current.serial>=Number.MAX_SAFE_INTEGER-1)return {error:'invalid',path:'singleGame.start'};
    if(input.type==='single_game_start'){
      if(g.kind!=='card_duel'||!ownedDeck(g,input.deck,world.items))return {error:'invalid',path:'singleGame.deck'};
      progress={...current,serial:current.serial+1,match:{releaseId:world.releaseId,phase:'active',replay:JSON.stringify({deck:input.deck,actions:[]})}};
    }else{
      if(g.kind!=='micro_rally')return {error:'invalid',path:'singleGame.kind'};
      const replay=rallyStart(g,input.vehicle,input.assisted);
      if(!replay)return {error:'invalid',path:'singleGame.vehicle'};
      progress={...current,serial:current.serial+1,match:{kind:'micro_rally',releaseId:world.releaseId,phase:'active',replay}};
    }
  }else if(input.type==='single_game_move'||input.type==='single_game_rally_advance'||input.type==='single_game_abandon'){
    const match=current.match;
    if(!match||match.phase!=='active'||match.releaseId!==world.releaseId||input.serial!==current.serial||input.expected!==stepCount(match.replay,match.kind)||g.kind!==(match.kind??'card_duel'))return {error:'run',path:'singleGame.match'};
    if(input.type==='single_game_abandon')return update({...current,match:{...match,phase:'abandoned'}});
    const replay=input.type==='single_game_rally_advance'&&g.kind==='micro_rally'?rallyAdvance(g,match.replay,input.batch)
      :input.type==='single_game_move'&&g.kind==='card_duel'?appendMove(g,input.serial,match.replay,input.move):null;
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
  const time=g.kind==='micro_rally'?rallyTime(g,match.replay):undefined;
  const best=time===undefined?progress.bestTimeMs:Math.min(time,progress.bestTimeMs??time);
  const assistedTime=g.kind==='micro_rally'?rallyTime(g,match.replay,true):undefined;
  const bestAssist=assistedTime===undefined?progress.bestAssistTimeMs:Math.min(assistedTime,progress.bestAssistTimeMs??assistedTime);
  return update({...progress,...(best===undefined?{}:{bestTimeMs:best}),...(bestAssist===undefined?{}:{bestAssistTimeMs:bestAssist}),wins:progress.wins+(result==='win'?1:0),losses:progress.losses+(result==='loss'?1:0),
    draws:progress.draws+(result==='draw'?1:0),match:{...match,phase:'finished',result,gains:payout.gains.slice(0,128).map(line=>line.slice(0,512))}},payout.world);
}
