import { validAdaptation, validGameProfile } from './learning-adapt';
import { validTaskSets, sameTaskSets } from './personal-task-sets';
import {campaignFor,campaignCommit} from './strategy-core/campaign';
import {projectImportsMatchCatalog} from './strategy-core/project-transfer';
import { isHillConfig, isHillGarage, replayHill } from '../features/events/hill-climb/hill.rules';
import { isStrategyConfig, restoreStrategy } from './strategy-core/simulation';
import { Service, inject, untracked } from '@angular/core';

import {
  ConfirmedSave,
  JournalEntry,
  RejectedMove,
  SaveConflict,
} from '../models/save-journal.types';
import { SavegameRun, WorldSave } from '../models/savegame.types';
import type { WorldProgress } from '../models/world-progress.types';
import {
  DispatchResult,
  Reduction,
  Rejection,
  RejectReason,
  RulesFor,
  RunToken,
  WorldAction,
  WorldActionInput,
  WorldActionType,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import { RulesUnavailable, SaveJournal } from './save-journal';
import { SaveSizeError, sealState } from './savegame-codec';
import { reduceSingleGame } from './single-game.rules';
import { followsContent } from './award.rules';
import { completeMission, openChest } from './reward.rules';
import { keepsEconomy } from './catalog.rules';
import { applyCityCommand } from './city-moves.rules';
import { applyCityPaint } from './city-paint.rules';
import { withShare } from './city-share.rules';
import { applyBaseCommand, openBase, repairItem } from './economy.rules';
import type { Settlement } from './production.rules';
import { deriveUnlocks, grantTransitions, missionBlocker } from './progression.rules';
import { deriveRunSeed } from './variation';
import { EMPTY_CONTEXT, resolveBindings } from './data-context';
import { prepare, replay as replayBattle, readSession, isSquadConfig, isPurchase, isRoster, validId, battleBinding } from '../features/events/squad-battle/squad.rules';
import { rosterReady } from '../features/hero-rpg/hero-rpg.types';
import { assemblyProjectBytes, assemblyResult, checkBoard, isProjectSlot, MAX_ASSEMBLY_PROJECT_BYTES, MAX_ASSEMBLY_PROJECTS, projectDefinition, restoredBoard } from '../features/events/assembly/assembly.rules';

/** Wie viele zuletzt benutzte Fassungs-IDs je Aufgabe gemieden werden. */
const RECENT_LIMIT = 3;

/**
 * Auch ohne Historie sicher. Eine erneute Abrechnung nutzt den gespeicherten Zeitanker, die Stadtzüge
 * rechnen jedes Mal aus dem jetzigen Stand und der jetzigen Nachbarschaft.
 */
const REPEATABLE: ReadonlySet<WorldActionType> = new Set([
  'join_city',
  'tidy_city',
  'visited',
  'level_chosen',
  'tiles_revealed',
  'settle',
]);

/** Nur ihr Verlust ist einen Hinweis wert, der Rest merkt sich Komfort wie Ort oder Fassung. */
const SUBSTANTIVE: ReadonlySet<WorldActionType> = new Set([
  'single_game_strategy_start', 'single_game_strategy_checkpoint', 'single_game_hill_upgrade', 'single_game_hill_start', 'single_game_hill_checkpoint', 'single_game_hill_finish', 'single_game_start', 'single_game_rally_start', 'single_game_rally_advance', 'single_game_move', 'single_game_abandon', 'single_game_equip',
  'run_started',
  'run_saved',
  'hero_prepared',
  'mission_completed',
  'chest_opened',
  'build',
  'building_constructed',
  'move_building',
  'upgrade',
  'collect',
  'repair_item',
  'lay_roads',
  'remove_roads',
  'remove_building',
  'restore_landmark',
  'start_order',
  'buy_idea',
  'buy_parcel',
  'store_building',
  'place_stored',
  'rearrange',
  'city_paint',
  'legacy_state',
]);

/** Abweisungen, bei denen nichts verloren geht: Das Gewünschte ist schon geschehen oder läuft. */
const ALREADY_DONE: Partial<Record<WorldActionType, RejectReason>> = {
  chest_opened: 'already_owned',
  repair_item: 'already_owned',
  buy_idea: 'already_owned',
  buy_parcel: 'already_owned',
  restore_landmark: 'already_restored',
  remove_building: 'unknown',
  store_building: 'unknown',
  place_stored: 'unknown',
};

function isAlreadyDone({ input }: WorldAction, reason: RejectReason): boolean {
  return ALREADY_DONE[input.type] === reason;
}

export function tokenOf(run: SavegameRun | null): RunToken | null {
  return run === null
    ? null
    : {
        runId: run.runId,
        step: run.step,
        ...(run.stepRevision ? { stepRevision: run.stepRevision } : {}),
      };
}

/** Rein und ohne Uhr: Zeit und Kennungen stehen in der Aktion, Beträge in den Regeln. */
export function reduce(
  save: WorldSave,
  action: WorldAction,
  rules: WorldRules | null,
  destination: WorldRules | null = rules,
): Reduction {
  const world = save.state.worldProgress;
  if (!rules && world.releaseId !== null) return reject('release', 'worldProgress.releaseId');
  if ((world.base.buildings.length || Object.keys(world.production).length) && !rules?.base) {
    return reject('release', 'base');
  }
  let settled: Settlement | undefined;
  if (rules?.base && world.releaseId !== null) {
    const result = openBase(world, rules, action.atMs);
    if ('error' in result) return result;
    settled = result;
    if (result.world !== world)
      save = { ...save, state: { ...save.state, worldProgress: result.world } };
  }
  const outcome = applyAction(save, action, rules, destination, settled);
  if ('error' in outcome) return outcome;
  const { input } = action;
  return input.type === 'visited'
    ? withDerived(outcome, destination, input.releaseId)
    : withDerived(outcome, rules, action.releaseId);
}

/**
 * Jeder erfolgreiche Zug sichert im selben Stand die Zugänge, die er neu erfüllt, und die
 * Zusammenfassung für die anderen Welten der Stadt.
 */
function withDerived(
  outcome: Exclude<Reduction, Rejection>,
  rules: WorldRules | null,
  releaseId: string | null,
): Reduction {
  const world = outcome.state.state.worldProgress;
  // Ein übernommener Altstand kann an einem anderen Release hängen als die Regeln.
  if (!rules || world.releaseId === null || world.releaseId !== releaseId) return outcome;
  // Erst die Zugänge: Ein neu geöffnetes Viertel gehört schon in die Zusammenfassung.
  const worldProgress = withShare(rules.progression ? deriveUnlocks(world, rules) : world, rules);
  if (worldProgress === world) return outcome;
  const { state } = outcome;
  return { ...outcome, state: { ...state, state: { ...state.state, worldProgress } } };
}

function applyAction(
  save: WorldSave,
  action: WorldAction,
  rules: WorldRules | null,
  destination: WorldRules | null,
  settled?: Settlement,
): Reduction {
  const { input } = action;
  const { state } = save;
  const { worldProgress } = state;

  switch (input.type) {
    case 'visited': {
      const { releaseId, episodeId, nodeId } = input;
      const bound = worldProgress.releaseId;
      const isSame = bound === releaseId;
      if (!isSame && (state.run?.taskSets || state.run?.stages || state.run?.gameProfile)) return reject('release', 'run.taskSets');
      if (!isSame && worldProgress.singleGame?.match?.phase === 'active') return reject('release', 'worldProgress.singleGame');
      if (!isSame && bound !== action.releaseId)
        return reject('release', 'worldProgress.releaseId');
      // Ein angefangener Lauf wechselt nur, wenn der Zug genau ihn mitnimmt oder verwirft.
      let run = state.run;
      if (!isSame && bound !== null && run !== null) {
        if (!input.run || !isSameStep(run, input.run.expected)) return reject('run', 'run');
        run = input.run.isKept ? { ...run, ...(run.releaseId ? { releaseId } : {}) } : null;
      }
      if (!destination || (settled && !destination.base)) return reject('release', 'base');
      // Auch ein Rückruf auf ein älteres Release wechselt nur, wenn nichts seine Bedeutung verliert.
      if (!isSame && rules && !keepsEconomy(rules, destination, worldProgress)) {
        return reject('release', 'economy');
      }
      let next: WorldProgress = { ...worldProgress, releaseId };
      if (!isSame && next.singleGame) {
        const { serial, wins, losses, draws, equipped, bestTimeMs, bestAssistTimeMs, hillGarage, bestDistanceByTrack } = next.singleGame;
        next = { ...next, singleGame: { serial, wins, losses, draws, ...(rules?.singleGame?.kind==='hill_climb'&&destination.singleGame?.kind==='hill_climb'?{...(hillGarage?{hillGarage}:{}),...(bestDistanceByTrack?{bestDistanceByTrack}:{})}:{}), ...(equipped ? {equipped} : {}), ...(bestTimeMs!==undefined&&JSON.stringify(rules?.singleGame?.config)===JSON.stringify(destination.singleGame?.config)?{bestTimeMs}:{}), ...(bestAssistTimeMs!==undefined&&JSON.stringify(rules?.singleGame?.config)===JSON.stringify(destination.singleGame?.config)?{bestAssistTimeMs}:{}) } };
      }
      const effects: WorldEffect[] = [];
      // Alte Raten sind in `settled` bis jetzt abgerechnet, die neuen gelten ab diesem Zug.
      const opened =
        !isSame && destination.base ? openBase(next, destination, action.atMs, settled) : settled;
      if (opened && 'error' in opened) return opened;
      if (opened) {
        next = { ...opened.world, releaseId };
        const granted = grantTransitions(
          { ...opened, world: next },
          state.progress,
          action.worldId,
          destination,
          action.atMs,
        );
        if (granted && 'error' in granted) return granted;
        if (granted) {
          next = granted.world;
          effects.push(granted.effect);
        }
      }
      return done(
        {
          state: { ...state, run, worldProgress: next },
          episodeId,
          nodeId,
        },
        effects,
      );
    }
    case 'level_chosen': {
      const { difficultyLevel } = input;
      if (state.settings.difficultyLevel === difficultyLevel) return done(save);
      return done({ ...save, state: { ...state, settings: { difficultyLevel } } });
    }
    case 'attempt_started': {
      // Nur für offene Journalzüge vor ADR-035. Neue Starts enthalten bereits den Versuch.
      const attempt = (state.attempts[input.episodeId] ?? 0) + 1;
      const attempts = { ...state.attempts, [input.episodeId]: attempt };
      return done({ ...save, state: { ...state, attempts } });
    }
    case 'variant_used': {
      const { eventId, poolItemId } = input;
      const existing = state.recentVariants[eventId] ?? [];
      if (existing.at(-1) === poolItemId) return done(save);
      const updated = [...existing.filter((used: string) => used !== poolItemId), poolItemId];
      const recentVariants = { ...state.recentVariants, [eventId]: updated.slice(-RECENT_LIMIT) };
      return done({ ...save, state: { ...state, recentVariants } });
    }
    case 'tiles_revealed': {
      const existing = state.revealedTiles[input.scope] ?? [];
      const merged = [...new Set([...existing, ...input.tileIds])];
      if (merged.length === existing.length) return done(save);
      const revealedTiles = { ...state.revealedTiles, [input.scope]: merged };
      return done({ ...save, state: { ...state, revealedTiles } });
    }
    case 'run_started': {
      const { episodeId, runId, releaseId, expected, eventCount, profileId, attempt } = input;
      if (worldProgress.releaseId !== releaseId || action.releaseId !== releaseId) {
        return reject('release', 'worldProgress.releaseId');
      }
      if (!isSameStep(state.run, expected)) return reject('run', 'run');
      const old = input.resume ? state.run : null;
      if (input.adaptation !== undefined && (input.resume || !validAdaptation(input.adaptation.stages, input.adaptation.due)))
        return reject('invalid', 'run.stages');
      if (input.gameProfile !== undefined && (input.resume || !validGameProfile(input.gameProfile))) return reject('invalid', 'run.gameProfile');
      if (input.taskSets !== undefined && (!validTaskSets(input.taskSets) || input.resume)) return reject('invalid', 'run.taskSets');
      if (
        input.resume &&
        (!old ||
          old.episodeId !== episodeId ||
          old.runId !== runId ||
          old.eventIndex > eventCount ||
          (old.eventCount !== undefined && old.eventCount !== eventCount) ||
          (old.releaseId && old.releaseId !== releaseId))
      )
        return reject('run', 'run');
      if (
        old?.stepRevision &&
        old.seed !== undefined &&
        old.releaseId &&
        old.eventCount !== undefined
      ) {
        return done(save);
      }
      if (!old && (state.attempts[episodeId] ?? 0) + 1 !== attempt)
        return reject('run', 'attempts');
      const run = {
        ...(old ?? { eventIndex: 0, scoredCount: 0, correctFirstTryCount: 0, elapsedMs: 0,
          ...(input.taskSets ? { taskSets: input.taskSets } : {}),
          ...(input.adaptation ? {stages:input.adaptation.stages,due:input.adaptation.due}:{}),
          ...(input.gameProfile?{gameProfile:input.gameProfile}:{}) }),
        episodeId,
        runId,
        releaseId,
        eventCount,
        seed: old?.seed ?? deriveRunSeed(profileId, episodeId, attempt),
        results: old?.results ?? [],
        pendingRewards: old?.pendingRewards ?? [],
        step: (old?.step ?? 0) + 1,
        stepRevision: action.id,
      };
      const attempts = old ? state.attempts : { ...state.attempts, [episodeId]: attempt };
      return done({ ...save, episodeId, state: { ...state, attempts, run } });
    }
    case 'hero_prepared': {
      // Dieser Zug ist ausschließlich im eigenständigen Helden-RPG durch dessen Release freigegeben.
      const c=rules?.heroRpg;
      if (!c || !worldProgress.releaseId || worldProgress.releaseId!==action.releaseId) return reject('release','heroRoster');
      if (!rosterReady(c,worldProgress)) return reject('requirement','heroRoster.unlocked');
      const rosters=worldProgress.heroRosters??{};
      const existing=Object.hasOwn(rosters,c.roster_id)?rosters[c.roster_id]:undefined;
      const {expectedRevision,team,purchases}=input;
      if (!Number.isSafeInteger(expectedRevision)||expectedRevision!==(existing?.revision??0)) return reject('run','heroRoster.revision');
      if(!Array.isArray(team)||team.length>5||!team.every(validId)||!Array.isArray(purchases)||purchases.length>100||!purchases.every(isPurchase))return reject('invalid','heroRoster');
      const p=prepare(c,existing,worldProgress.resources,worldProgress.items,[...purchases],[...team]);
      if(!p)return reject('funds','heroRoster');
      if(Object.keys(rosters).length>=24&&!existing)return reject('limit','heroRoster');
      const roster = { ...p.roster, revision: expectedRevision + 1 };
      if (!isRoster(roster)) return reject('limit', 'heroRoster');
      const heroRosters = { ...rosters, [c.roster_id]: roster };
      if(new TextEncoder().encode(JSON.stringify(heroRosters)).length>98304)return reject('limit','heroRoster.size');
      return done({...save,state:{...state,worldProgress:{...worldProgress,resources:p.resources,items:p.items,heroRosters}}});
    }
    case 'run_saved': {
      const { run, expected } = input;
      const bound = worldProgress.releaseId;
      if (bound === null || bound !== action.releaseId) {
        return reject('release', 'worldProgress.releaseId');
      }
      if (!isSameStep(state.run, expected)) return reject('run', 'run');
      if (state.run?.stepRevision && !run.releaseId) return reject('run', 'run.releaseId');
      if (state.run?.gameProfile?.stage !== run.gameProfile?.stage || state.run?.gameProfile?.difficultyLevelId !== run.gameProfile?.difficultyLevelId ||
        (run.gameProfile!==undefined&&!validGameProfile(run.gameProfile))) return reject('run','run.gameProfile');
      if (JSON.stringify([state.run?.stages, state.run?.due]) !== JSON.stringify([run.stages, run.due]))
        return reject('run', 'run.stages');
      if (!sameTaskSets(state.run?.taskSets,run.taskSets) || (run.taskSets !== undefined && !validTaskSets(run.taskSets))) return reject('run','run.taskSets');
      if (
        run.releaseId &&
        (run.releaseId !== bound ||
          run.runId !== expected?.runId ||
          run.episodeId !== state.run?.episodeId ||
          run.seed !== state.run.seed ||
          run.eventCount !== state.run.eventCount ||
          !validTransition(state.run, run) ||
          run.eventIndex > state.run.eventIndex + 1)
      )
        return reject('run', 'run');
      // Welten im Altformat kennen keine Regeln je Mission.
      if (state.run && rules?.missions && !followsContent(state.run, run, rules, worldProgress)) {
        return reject('invalid', 'run.pendingRewards');
      }
      let nextWorld = worldProgress;
      const importConfig=state.run&&rules?.missions?.[run.episodeId]?.strategies?.[state.run.eventIndex];
      if(importConfig?.operations?.products?.some(p=>!!p.project_slot)&&state.run&&run.eventIndex===state.run.eventIndex&&
        run.cursor?.interaction?.['strategyState']!==undefined&&
        !projectImportsMatchCatalog(state.run.cursor?.interaction?.['strategyState'],run.cursor.interaction['strategyState'],worldProgress.assemblyProjects??{})){
        return reject('run','run.strategyState.project');
      }
      if (state.run && run.eventIndex > state.run.eventIndex) {
        const strategy = rules?.missions?.[run.episodeId]?.strategies?.[state.run.eventIndex];
        if(strategy){
          if(!isStrategyConfig(strategy))return reject('invalid','run.strategyState');
          const prior=campaignFor(strategy,worldProgress.strategyCampaigns);
          const result=restoreStrategy(strategy,state.run.cursor?.interaction?.['strategyState'],prior);
          if(result?.phase!=='won')return reject('invalid','run.strategyState');
          const slot=strategy.development?.campaign?.slot;
          if(slot){
            const all=worldProgress.strategyCampaigns??{},next=campaignCommit(strategy,result,prior);
            if(!next||(!prior&&Object.keys(all).length>=12))return reject('limit','strategyCampaigns');
            nextWorld={...worldProgress,strategyCampaigns:{...all,[slot]:next}};
          }
        }
      }
      const hill = state.run && rules?.missions?.[run.episodeId]?.hillClimbs?.[state.run.eventIndex];
      if (hill && state.run && run.eventIndex > state.run.eventIndex) {
        const session = input.hillGarage;
        if (!isHillConfig(hill) || hill.mode === 'endless' || !session || session.garage_id !== hill.garage_id
          || session.session !== state.run.cursor?.interaction?.['hillState']) {
          return reject('invalid', 'run.hillGarage');
        }
        const garages = worldProgress.hillGarages ?? {};
        const existing = Object.hasOwn(garages, hill.garage_id) ? garages[hill.garage_id] : undefined;
        const replay = replayHill(hill, existing, session.session);
        if (!replay?.won || !isHillGarage(replay.garage) || (!existing && Object.keys(garages).length >= 24)) {
          return reject('invalid', 'run.hillGarage.replay');
        }
        nextWorld = {...worldProgress, hillGarages: {...garages, [hill.garage_id]: replay.garage}};
      } else if (input.hillGarage) {
        return reject('invalid', 'run.hillGarage');
      }
      if (input.assemblyProject) {
        const { slot, expectedRevision, result } = input.assemblyProject;
        const mission = rules?.missions?.[run.episodeId];
        const config = state.run && mission?.assemblyProjects?.[state.run.eventIndex];
        if (!config || config.store_slot !== slot || !isProjectSlot(slot) || typeof result !== 'string'
          || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !projectDefinition(result)) {
          return reject('invalid', 'worldProgress.assemblyProjects');
        }
        const instances = restoredBoard({ ...config, restore: result });
        if (!instances || (!config.allow_incomplete && !checkBoard(config, instances))) {
          return reject('invalid', 'worldProgress.assemblyProjects.' + slot);
        }
        const canonical = assemblyResult(config, instances);
        const projects = worldProgress.assemblyProjects ?? {};
        const existing = Object.hasOwn(projects, slot) ? projects[slot] : undefined;
        const oldDefinition = existing && projectDefinition(existing.result);
        if (existing && (!oldDefinition || oldDefinition.definitionId !== config.definition_id ||
          oldDefinition.definitionRevision !== config.definition_revision)) {
          return reject('invalid', 'worldProgress.assemblyProjects.' + slot);
        }
        if (existing?.result !== canonical) {
          if ((existing?.revision ?? 0) !== expectedRevision) return reject('run', 'worldProgress.assemblyProjects.' + slot);
          const updated = { ...projects, [slot]: { revision: expectedRevision+1, result: canonical, updatedBy: action.id } };
          if (Object.keys(updated).length > MAX_ASSEMBLY_PROJECTS ||
            assemblyProjectBytes(updated) > MAX_ASSEMBLY_PROJECT_BYTES) {
            return reject('invalid', 'worldProgress.assemblyProjects');
          }
          nextWorld = { ...worldProgress, assemblyProjects: updated };
        }
      }
      if (state.run && run.eventIndex>state.run.eventIndex && rules?.missions?.[run.episodeId]?.heroBattles?.[state.run.eventIndex] && !input.heroRoster) {
        return reject('invalid','heroRoster.missing');
      }
      if (input.heroRoster) {
        const c = state.run && rules?.missions?.[run.episodeId]?.heroBattles?.[state.run.eventIndex];
        // Der Kontextwert beeinflusst nur den Schild und darf nicht aus dem Auftrag frei übernommen werden.
        if (!c || !state.run || run.eventIndex !== state.run.eventIndex + 1) return reject('invalid', 'heroRoster');
        let battleConfig: unknown;
        try { battleConfig=resolveBindings(c,state.run.data?.context??EMPTY_CONTEXT); } catch { return reject('invalid','heroRoster.config'); }
        if (!isSquadConfig(battleConfig)) return reject('invalid', 'heroRoster.config');
        if (!rosterReady(rules?.heroRpg,nextWorld)) return reject('requirement','heroRoster.unlocked');
        const rosters = nextWorld.heroRosters ?? {};
        const existing = Object.hasOwn(rosters, c.roster_id) ? rosters[c.roster_id] : undefined;
        const { expectedRevision, purchases, team } = input.heroRoster;
        if ((existing?.revision ?? 0) !== expectedRevision || !Array.isArray(team) || !Array.isArray(purchases)) return reject('run', 'heroRoster.revision');
        const session = readSession(input.heroRoster.session);
        if (!session) return reject('invalid','heroRoster.battle');
        const binding = battleBinding(battleConfig);
        if ((session.binding !== undefined && session.binding !== binding) || (battleConfig.tactics && session.binding !== binding)) return reject('invalid', 'heroRoster.battle');
        const p = prepare(battleConfig, existing, nextWorld.resources, nextWorld.items, session.purchases,session.team);
        // Das gespeicherte Spiel hält den Zugverlauf; das Ende muss ein Sieg sein.
        if (!p || session.revision!==expectedRevision || JSON.stringify(session.purchases)!==JSON.stringify(purchases)
          || JSON.stringify(session.team)!==JSON.stringify(team) || !session.started
          || replayBattle(battleConfig,p.roster,session.moves,session.team)?.status!=='won') return reject('invalid','heroRoster.battle');
        if (Object.keys(rosters).length >= 24 && !existing) return reject('limit','heroRoster');
        const roster = { ...p.roster, revision: expectedRevision + 1 };
        if (!isRoster(roster)) return reject('limit', 'heroRoster');
        const heroRosters = { ...rosters, [c.roster_id]: roster };
        if (new TextEncoder().encode(JSON.stringify(heroRosters)).length>98304) return reject('limit','heroRoster.size');
        nextWorld = { ...nextWorld, resources:p.resources, items:p.items, heroRosters };
      }
      const step = expected?.runId === run.runId ? expected.step + 1 : 1;
      return done({
        ...save,
        state: {
          ...state,
          worldProgress: nextWorld,
          run: { ...run, step, ...(run.releaseId ? { stepRevision: action.id } : {}) },
        },
        episodeId: run.episodeId,
      });
    }
    case 'single_game_strategy_start':
    case 'single_game_strategy_checkpoint':
    case 'single_game_hill_upgrade':
    case 'single_game_hill_start':
    case 'single_game_start':
    case 'single_game_rally_start':
    case 'single_game_hill_checkpoint':
    case 'single_game_hill_finish':
    case 'single_game_rally_advance':
    case 'single_game_move':
    case 'single_game_abandon':
    case 'single_game_equip':
      return reduceSingleGame(save, action, rules, settled?.free);
    case 'run_cleared':
      if (!isSameStep(state.run, input.expected)) return reject('run', 'run');
      return done({ ...save, state: { ...state, run: null } });
    case 'mission_completed':
      return completeMission(save, action, rules, settled?.free);
    case 'chest_opened':
      // Ein Lauf prüft die Sperre in der Oberfläche, die Truhe zahlt ohne Lauf und prüft sie selbst.
      if (rules?.progression && missionBlocker(save.state.worldProgress, rules, input.episodeId) !== null) {
        return { error: 'requirement', path: 'missions.' + input.episodeId };
      }
      return openChest(save, action, rules, settled?.free);
    case 'settle':
      return done(save);
    case 'building_constructed':
      return reject('legacy', 'base.buildings');
    case 'build':
    case 'upgrade':
    case 'move_building':
    case 'collect':
      if (!rules || !settled || action.releaseId !== worldProgress.releaseId) {
        return reject('release', 'worldProgress.releaseId');
      }
      if (
        input.type === 'upgrade' &&
        action.expectedLevel !== undefined &&
        worldProgress.base.buildings.find((b) => b.id === input.id)?.level !== action.expectedLevel
      ) {
        return reject('level', 'base.buildings.' + input.id);
      }
      return applyBaseCommand(save, input, action.id, action.atMs, rules, settled);
    case 'repair_item':
      if (!rules || !settled || action.releaseId !== worldProgress.releaseId) {
        return reject('release', 'worldProgress.releaseId');
      }
      return repairItem(save, input.itemId, action.atMs, rules, settled);
    case 'city_paint':
      if (!rules || !settled || action.releaseId !== worldProgress.releaseId) return reject('release','worldProgress.releaseId');
      return applyCityPaint(save,input,action.worldId,action.id,action.atMs,rules);
    case 'lay_roads':
    case 'remove_roads':
    case 'remove_building':
    case 'restore_landmark':
    case 'start_order':
    case 'buy_idea':
    case 'buy_parcel':
    case 'join_city':
    case 'tidy_city':
    case 'store_building':
    case 'place_stored':
    case 'rearrange':
      if (!rules || !settled || action.releaseId !== worldProgress.releaseId) {
        return reject('release', 'worldProgress.releaseId');
      }
      return applyCityCommand(save, input, action.worldId, action.atMs, rules, settled);
    case 'legacy_state':
      if (input.save === null) return reject('unreadable', 'state');
      // Die Paketbelege gehören immer zum Serverstand, nie zum alten Puffer.
      return done({ ...input.save, state: { ...input.save.state, sync: state.sync } });
  }
}

function validTransition(previous: SavegameRun, next: Omit<SavegameRun, 'step'>): boolean {
  const cursor = previous.cursor;
  if (cursor?.phase !== 'between') return next.eventIndex >= previous.eventIndex;
  const section = cursor.section;
  if (!section || previous.eventIndex !== section.end) return false;
  if (next.eventIndex === section.end + 1) return section.count === 'free' && !next.cursor?.section;
  return next.eventIndex === section.start &&
    next.cursor?.phase === 'playing' &&
    next.cursor.round === cursor.round + 1 &&
    next.cursor.section?.start === section.start && next.cursor.section.end === section.end &&
    next.cursor.section.count === section.count &&
    (section.count === 'free' || next.cursor.round < section.count);
}

function isSameStep(run: SavegameRun | null, expected: RunToken | null): boolean {
  return (
    run?.runId === expected?.runId &&
    run?.step === expected?.step &&
    run?.stepRevision === expected?.stepRevision
  );
}

function done(state: WorldSave, effects: readonly WorldEffect[] = []): Reduction {
  return { state, effects };
}

function reject(error: RejectReason, path: string): Rejection {
  return { error, path };
}

/** Woran spätere Züge hängen. Scheitert der erste, dürfen sie nicht allein gelten. */
function subjectOf({ input, id }: WorldAction): string | null {
  switch (input.type) {
    case 'hero_prepared':
      return 'hero-roster';
    case 'single_game_hill_start':
    case 'single_game_strategy_start':
    case 'single_game_start':
    case 'single_game_rally_start':
      return 'match:' + (input.expected + 1);
    case 'single_game_move':
    case 'single_game_strategy_checkpoint':
    case 'single_game_hill_checkpoint':
    case 'single_game_hill_finish':
    case 'single_game_rally_advance':
    case 'single_game_abandon':
      return 'match:' + input.serial;
    case 'run_started':
      return `run:${input.runId}`;
    case 'run_saved':
      return `run:${input.run.runId}`;
    case 'run_cleared':
      return `run:${input.expected.runId}`;
    case 'mission_completed':
      return `run:${input.run.runId}`;
    case 'build':
      return `building:${id}`;
    case 'building_constructed':
      return `building:${input.instanceId}`;
    case 'upgrade':
    case 'move_building':
    case 'collect':
    case 'remove_building':
    case 'store_building':
    case 'place_stored':
    case 'start_order':
      return `building:${input.id}`;
    default:
      return null;
  }
}

export interface Replay {
  readonly local: WorldSave;
  readonly accepted: readonly WorldAction[];
  readonly rejected: readonly RejectedMove[];
}

/**
 * Wertet offene Züge der Reihe nach gegen einen bestätigten Stand aus. Ohne lückenlose Historie
 * (`isProven`) laufen nur Züge, die sich gefahrlos wiederholen lassen.
 */
export function replay(
  base: ConfirmedSave,
  actions: readonly WorldAction[],
  rules: RulesFor,
  isProven = true,
): Replay {
  let local: WorldSave = { state: base.state, episodeId: base.episodeId, nodeId: base.nodeId };
  const accepted: WorldAction[] = [];
  const rejected: RejectedMove[] = [];
  const failed = new Set<string>();

  for (const action of actions) {
    const { input } = action;
    const subject = subjectOf(action);
    let outcome: Reduction;

    if (action.generation !== base.state.sync.generation) {
      outcome = reject('generation', 'sync.generation');
    } else if (!isProven && !REPEATABLE.has(input.type)) {
      outcome = reject('history', 'sync.packages');
    } else if (subject !== null && failed.has(subject)) {
      outcome = reject('dependent', subject);
    } else if (input.type === 'legacy_state' && input.save && input.revision !== base.revision) {
      outcome = reject('legacy', 'revision');
    } else {
      outcome = reduce(
        local,
        action,
        rules(local.state.worldProgress.releaseId),
        input.type === 'visited' ? rules(input.releaseId) : undefined,
      );
    }

    if ('error' in outcome) {
      rejected.push({ action, reason: outcome.error, path: outcome.path });
      // Ein schon erledigter Zug darf spätere Züge am selben Gebäude nicht mitreißen.
      if (subject !== null && !isAlreadyDone(action, outcome.error)) failed.add(subject);
    } else {
      local = outcome.state;
      accepted.push(action);
    }
  }

  return { local, accepted, rejected };
}

/**
 * Fasst abgewiesene Züge zusammen. Reiner Komfort verfällt ohne Hinweis, ebenso ein zweiter gleicher
 * Zug: Das Ding ist geflickt, die Ruine steht, das Haus ist weg, und es hat nur einmal gekostet.
 */
export function conflictFrom(moves: readonly RejectedMove[]): readonly SaveConflict[] {
  return moves.some(
    ({ action, reason }: RejectedMove) =>
      !isAlreadyDone(action, reason) && SUBSTANTIVE.has(action.input.type),
  )
    ? [{ id: crypto.randomUUID(), atMs: Date.now(), moves }]
    : [];
}

export function isSubstantive(action: WorldAction): boolean {
  return SUBSTANTIVE.has(action.input.type);
}

/** Hängt alle Züge gemeinsam an oder keinen. Ein Zug ohne Wirkung hinterlässt keine Spur. */
export function append(
  entry: JournalEntry,
  inputs: readonly WorldActionInput[],
  rules: RulesFor,
  nowMs = Date.now(),
): { readonly entry: JournalEntry; readonly result: DispatchResult } {
  let local = entry.local;
  const actions: WorldAction[] = [];
  const effects: WorldEffect[] = [];

  for (const input of inputs) {
    const action = envelope(entry, local, input, nowMs);
    const outcome = reduce(
      local,
      action,
      rules(action.releaseId),
      input.type === 'visited' ? rules(input.releaseId) : undefined,
    );
    if ('error' in outcome) return { entry, result: { ok: false, ...outcome } };
    if (outcome.state === local) continue;
    local = outcome.state;
    actions.push(action);
    effects.push(...outcome.effects);
  }

  const result: DispatchResult = { ok: true, save: local, effects };
  if (actions.length === 0) return { entry, result };

  if (local.state.run === null || local.state.worldProgress.releaseId !== null) {
    // Was hier nicht passt, könnte später nie gesendet werden.
    sealState(local.state, entry.base.revision, crypto.randomUUID());
  }

  return {
    entry: {
      ...entry,
      actions: [...entry.actions, ...actions],
      local,
      touchedAt: new Date().toISOString(),
    },
    result,
  };
}

/** Was ein Besuch bewirken würde, ohne ihn abzulegen. `null`, wenn er abgewiesen würde. */
export function previewVisit(
  entry: JournalEntry,
  releaseId: string,
  rules: RulesFor,
  nowMs: number,
): WorldSave | null {
  const { local } = entry;
  const expected = tokenOf(local.state.run);
  const input: WorldActionInput = {
    type: 'visited',
    releaseId,
    episodeId: local.episodeId,
    nodeId: local.nodeId,
    // Die Vorschau fragt nur nach dem Fortschritt, der Lauf spielt dafür keine Rolle.
    ...(expected ? { run: { expected, isKept: false } } : {}),
  };
  const action = envelope(entry, local, input, nowMs);
  const outcome = reduce(local, action, rules(action.releaseId), rules(releaseId));
  return 'error' in outcome ? null : outcome.state;
}

function envelope(
  entry: JournalEntry,
  local: WorldSave,
  input: WorldActionInput,
  atMs = Date.now(),
): WorldAction {
  const expectedLevel =
    input.type === 'upgrade'
      ? local.state.worldProgress.base.buildings.find((b) => b.id === input.id)?.level
      : undefined;
  return {
    ...(expectedLevel === undefined ? {} : { expectedLevel }),
    id: crypto.randomUUID(),
    worldId: entry.world,
    releaseId: local.state.worldProgress.releaseId,
    generation: entry.base.state.sync.generation,
    baseRevision: entry.base.revision,
    atMs,
    input,
  };
}

/**
 * Übernimmt einen alten Komplettstand als ersten Zug, solange der Server noch auf derselben
 * Revision steht. Sonst bleibt er als Konflikt liegen. `id` macht den Umzug wiederholbar.
 */
export function adoptLegacy(
  entry: JournalEntry,
  id: string,
  input: Extract<WorldActionInput, { type: 'legacy_state' }>,
  rulesFor: RulesFor,
): JournalEntry {
  const isKnown =
    entry.actions.some((action: WorldAction) => action.id === id) ||
    entry.conflicts.some((conflict: SaveConflict) => conflict.id === id);
  if (isKnown) return entry;

  const action: WorldAction = { ...envelope(entry, entry.base, input), id };
  const { local, rejected } = replay(entry.base, [action], rulesFor);
  const [move] = rejected;

  if (move === undefined && entry.actions.length === 0) {
    return { ...entry, actions: [action], local, touchedAt: new Date().toISOString() };
  }

  const conflict: SaveConflict = {
    id,
    atMs: action.atMs,
    moves: [move ?? { action, reason: 'legacy', path: 'actions' }],
  };
  return { ...entry, conflicts: [...entry.conflicts, conflict] };
}

/** Der einzige Weg, einen Spielstand zu ändern. */
@Service()
export class WorldActions {
  private readonly journal = inject(SaveJournal);
  private anchor?: { serverMs: number; tick: number };

  synchronize(date: string | null): void {
    const serverMs = Date.parse(date ?? '');
    this.anchor = Number.isFinite(serverMs) ? { serverMs, tick: performance.now() } : undefined;
  }

  nowMs(): number {
    return this.anchor && navigator.onLine
      ? this.anchor.serverMs + Math.floor(performance.now() - this.anchor.tick)
      : Date.now();
  }

  /** Erfolg heißt: dauerhaft auf diesem Gerät abgelegt. Der Versand folgt getrennt. */
  dispatch(world: string, ...inputs: readonly WorldActionInput[]): Promise<DispatchResult> {
    // Aufrufer sind auch Effekte. Der Bereich darf dort keine Abhängigkeit werden.
    return untracked(() => this.write(world, inputs));
  }

  /** Häufige isolierte Simulations-Checkpoints lokal sichern, Versand in Batches. */
  dispatchLocal(world: string, ...inputs: readonly WorldActionInput[]): Promise<DispatchResult> {
    return untracked(() => this.write(world, inputs, false));
  }

  notifyPending(world: string): void {
    this.journal.queued$.next(world);
  }

  private async write(world: string, inputs: readonly WorldActionInput[], notify = true): Promise<DispatchResult> {
    const scope = this.journal.scope();
    if (scope === null || !this.journal.isOpen() || this.journal.blockOf(world) !== null) {
      return { ok: false, error: 'closed', path: world };
    }

    let result: DispatchResult = { ok: false, error: 'storage', path: world };
    let hasChanged = false;
    try {
      await this.journal.withRules(scope, world, (entry: JournalEntry, rulesFor) => {
        const appended = append(entry, inputs, rulesFor, this.nowMs());
        result = appended.result;
        hasChanged = appended.entry !== entry;
        return appended.entry;
      });
    } catch (error) {
      if (error instanceof RulesUnavailable) return { ok: false, error: 'release', path: world };
      const failure = error instanceof SaveSizeError ? 'size' : 'storage';
      this.journal.failure.set(failure);
      return { ok: false, error: failure, path: world };
    }

    if (hasChanged) {
      this.journal.failure.set(null);
      if (notify) this.journal.queued$.next(world);
    }
    return result;
  }
}
