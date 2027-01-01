import {readSearchCheckpoint} from '../features/events/image-search/search-scene';
import { readNumberMemorySave } from '../features/events/memory/memory.types';
import { decodePhysicsReplay } from './physics/physics-validation';
import {isAttemptHelp,isAttemptHearing,readLearningAttempts} from './learning-attempt';
import { readGridReplay } from '../features/events/grid-puzzle/grid-puzzle.rules';
import { validAdaptation, validGameProfile } from './learning-adapt';
import { validTaskSets } from './personal-task-sets';
import {isCampaign} from './strategy-core/campaign';
import { isHillGarage, readHillReplay } from '../features/events/hill-climb/hill.rules';
import { HILL_DIRECT_DISTANCE_MAX, HILL_DIRECT_TRACK_MAX, hillTrackId } from '../features/single-game/hill-single.types';
import { readStrategySnapshot } from './strategy-core/simulation';
import { readTroopCombat } from '../features/events/runner/runner.rules';
import { readRallySave } from '../features/events/micro-rally/rally.rules';
import type { SingleGameProgress } from '../features/single-game/single-game.types';
import { isTowerState } from '../features/events/lane-tower/lane-tower.rules';
import {
  INITIAL_GENERATION,
  SavegameRun,
  SavegameState,
  SavegameSync,
} from '../models/savegame.types';
import type { DataObject, DataValue } from '../models/dynamic-data.types';
import type { CityArea } from '../models/economy.types';
import type {
  AssemblyProject,
  BuildingInstance,
  CityMembership,
  CityShare,
  OrderState,
  ProductionState,
  WorldProgress,
} from '../models/world-progress.types';
import { isRoster, readSession, validId } from '../features/events/squad-battle/squad.rules';
import { isDuelReplay } from '../features/events/card-duel/card-duel.rules';
import { assemblyProjectBytes, isProjectSlot, MAX_ASSEMBLY_PROJECT_BYTES, MAX_ASSEMBLY_PROJECTS, projectDefinition } from '../features/events/assembly/assembly.rules';
import { MAX_PARCELS } from './city-land.rules';
import { MAX_ORDERS, MAX_ROADS, MAX_STORED, parseCell } from './city.rules';
import { readValues } from './data-context';
import { readTraceStorySave } from '../features/events/trace-path/trace-story.rules';
import { decodePlatformerReplay } from '../features/events/platformer/dynamic-replay';

const MAX_BYTES = 262144;
const MAX_STRATEGY_BYTES = 220000;
const MAX_LARGE_STRATEGY_BYTES = 180000;
/** Rechtecke je Liste in der Zusammenfassung für andere Welten, auch in `SavegameValidator.php`. */
const MAX_AREAS = 4096;
/** Ungefährer Platz eines Belegs. Zu wenig gekürzt heißt nur eine weitere Runde. */
const PACKAGE_BYTES = 45;

export class SaveSizeError extends Error {}

function check(valid: boolean): asserts valid {
  if (!valid) throw new Error('Unbekanntes oder beschädigtes Spielstandformat.');
}

function record(value: unknown, fields?: string[]): Record<string, unknown> {
  check(value !== null && typeof value === 'object' && !Array.isArray(value));
  if (fields) check(Object.keys(value).every((key) => fields.includes(key)));
  return value as Record<string, unknown>;
}

function dictionary<T>(value: unknown, read: (entry: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(record(value)).map(([id, entry]) => [id, read(entry)]));
}

function id(value: unknown): string {
  check(typeof value === 'string' && value.trim().length > 0);
  return value;
}

function count(value: unknown): number {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
  return value;
}

function ids(value: unknown = []): string[] {
  check(Array.isArray(value));
  return [...new Set(value.map(id))];
}

function cell(value: unknown): string {
  const key = id(value);
  check(parseCell(key) !== null);
  return key;
}

function readData(value: unknown) {
  const { context, draws, picked, pendingObjectives } = record(value, ['context', 'draws', 'picked', 'pendingObjectives']);
  const { mission, round } = record(context, ['mission', 'round']);
  return {
    context: { mission: readValues(mission), round: readValues(round) },
    ...(pendingObjectives === undefined ? {} : { pendingObjectives: ids(pendingObjectives) }),
    ...(picked === undefined ? {} : { picked: dictionary(picked, list => {
      check(Array.isArray(list));
      return list.map(id);
    }) }),
    draws: dictionary(draws, (entry) => {
      const { cursor, remaining, previous } = record(entry, ['cursor', 'remaining', 'previous']);
      return { cursor: count(cursor), remaining: ids(remaining), previous: id(previous) };
    }),
  };
}

/** Zwischenstand eines Kletterlevels, Stellen als „spalte,zeile“. */
function readClimb(value: unknown): DataObject {
  const climb = record(value, [
    'checkpoint',
    'openGates',
    'firstAnswers',
    'mistakes',
    'gateMistakes',
    'threads',
    'buttons',
    'treasures',
    'boxes',
    'platformerPhysics',
  ]);
  // Seit dem Lernprotokoll hält der Lauf die Fehlversuche je Tor. Alte Stände
  // kennen die Liste noch nicht; ihre Gesamtzahl der Fehler bleibt erhalten.
  const { checkpoint, openGates, firstAnswers, mistakes, gateMistakes = [] } = climb;
  check(Array.isArray(openGates) && Array.isArray(firstAnswers));
  check(Array.isArray(gateMistakes) && gateMistakes.length <= 5);
  return {
    checkpoint: checkpoint === null ? null : id(checkpoint),
    openGates: openGates.map(count),
    firstAnswers: firstAnswers.map(count),
    mistakes: count(mistakes),
    gateMistakes: gateMistakes.map(count),
    threads: ids(climb['threads']),
    buttons: ids(climb['buttons']),
    treasures: ids(climb['treasures']),
    boxes: ids(climb['boxes']),
    ...(climb['platformerPhysics']===undefined?{}:{platformerPhysics:JSON.stringify(decodePlatformerReplay(climb['platformerPhysics']))}),
  };
}

/** Assembly results are bounded, finite logical coordinates; no arbitrary nested state. */
function readAssemblyPlacements(value: unknown): readonly DataObject[] {
  check(Array.isArray(value) && value.length <= 96);
  const known = new Set<string>();
  const number = (entry: unknown, min: number, max: number): number => {
    check(typeof entry === 'number' && Number.isFinite(entry) && entry >= min && entry <= max);
    return entry;
  };
  return value.map(entry => {
    const row = record(entry, ['id','part','slot','x','y','angle','scale','mirror']);
    const instance = id(row['id']);
    check(!known.has(instance));
    known.add(instance);
    const slot = row['slot'];
    check(typeof slot === 'string' && slot.length <= 255);
    const mirror = row['mirror'];
    check(typeof mirror === 'boolean');
    return { id:instance, part:id(row['part']), slot, x:number(row['x'],0,1), y:number(row['y'],0,1),
      angle:number(row['angle'],-360,360),scale:number(row['scale'],.25,2),mirror };
  });
}

/** Semantic paths keep a small logical checkpoint; the mechanic revalidates the actual
 * accepted chains against the release's topology on restore, never trusting `done`. */
function readSemanticChain(value: unknown): DataValue {
  if (value === null) return null;
  const state = record(value, ['path', 'found', 'attempts', 'done']);
  const chainId = (entry: unknown): string => {
    check(typeof entry === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(entry) &&
      !['__proto__', 'constructor', 'prototype'].includes(entry));
    return entry;
  };
  const path = listOf(state['path'], 12, chainId);
  const found = listOf(state['found'], 24, (entry) => {
    const item = record(entry, ['id', 'path']);
    const accepted = listOf(item['path'], 12, chainId);
    check(accepted.length >= 2);
    return { id: chainId(item['id']), path: accepted };
  });
  check(new Set(found.map(item => item.id)).size === found.length);
  const attempts = count(state['attempts']);
  const done = state['done'];
  check(attempts <= 1_000_000 && typeof done === 'boolean');
  return { path, found, attempts, done };
}

/** Sortier-IDs sind Content-IDs und dürfen etwa Bindestriche enthalten. */
function readInteraction(value: unknown) {
  const interaction = record(value);
  // The theatre checkpoint belongs only to a story page/segment cursor.
  if (Object.hasOwn(interaction, 'stageResume')) {
    check(Object.hasOwn(interaction, 'pageIndex') && Object.hasOwn(interaction, 'segmentIndex') &&
      Object.keys(interaction).every(key => ['pageIndex', 'segmentIndex', 'stageResume'].includes(key)));
  }
  return Object.fromEntries<DataValue>(
    Object.entries(interaction).map(([key, field]) => {
    switch (key) {
      case 'cardDuelReplay':
        check(isDuelReplay(field));
        return [key, field] as const;
      case 'strategyState':
        check(typeof field === 'string' && readStrategySnapshot(field) !== null);
        return [key, field] as const;
      case 'towerState':
        check(field === null || isTowerState(field));
        return [key, field] as const;
      case 'hillState':
        check(typeof field === 'string' && (field === '' || readHillReplay(field) !== null));
        return [key, field] as const;
      case 'physicsReplay':
        check(typeof field==='string' && decodePhysicsReplay(field)!==null);
        return [key,field] as const;
      case 'semanticChain':
        return [key, readSemanticChain(field)] as const;
      case 'phonemeAssisted':
      case 'phonemeAudioFailed':
      case 'phonemeResultHeard':
        check(Object.hasOwn(interaction, 'semanticChain') && typeof field === 'boolean');
        return [key, field] as const;
      case 'gridAssessmentRetries':
        check(typeof field==='number' && Number.isInteger(field) && field>=0 && field<=1000);
        return [key,field] as const;
      case 'gridReplay':
        check(typeof field==='string' && readGridReplay(field)!==null);
        return [key,field] as const;
      case 'rallyState':
        check(typeof field==='string' && (field==='' || readRallySave(field)!==null));
        return [key,field] as const;
      case 'runnerState': {
        if (field === null) return [key, null] as const;
        const limits = { ticks: 24000, distance: 240000, lane: 2, altitude: 2, health: 10, troop: 200,
          score: 23000, pickups: 20000, hits: 200, gates: 200, enemies: 600, row: 200, jump: 16,
          slide: 16, boost: 15, shot: 14, protection: 20 };
        const state = record(field, [...Object.keys(limits), 'collected', 'result', 'troopCombat']);
        const values = Object.fromEntries(Object.entries(limits).map(([name, max]) => {
          const value = count(state[name]);
          check(value <= max);
          return [name, value];
        }));
        check(values['troop'] > 0);
        const result = state['result'];
        check(result === 'running' || result === 'success' || result === 'failed');
        const collected = dictionary(state['collected'], count);
        check(Object.keys(collected).length <= 200 && Object.keys(collected).every(id => /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(id) && !['__proto__','constructor','prototype'].includes(id)) &&
          Object.values(collected).every(n => n <= 20000) && Object.values(collected).reduce((a,b) => a+b,0) <= values['pickups']);
        const troopCombat=state['troopCombat'];
        check(troopCombat===undefined||readTroopCombat(troopCombat)!==null);
        return [key, { ...values, result, collected, ...(typeof troopCombat==='string'?{troopCombat}:{}) }] as const;
      }
      case 'interactionScene': {
        const state = record(field, ['scene', 'values', 'completed', 'progress']);
        check(Array.isArray(state['values']) && state['values'].length <= 20);
        const completed = ids(state['completed']);
        check(completed.length <= 24);
        const progress = dictionary(state['progress'], entry => {
          check(Array.isArray(entry) && entry.length <= 36);
          const cells = entry.map(count);
          check(cells.every(cell => cell < 36));
          return cells;
        });
        check(Object.keys(progress).length <= 24);
        return [key, { scene: id(state['scene']), values: state['values'].map(count), completed, progress }] as const;
      }
      case 'squadSession':
        check(typeof field==='string' && !!readSession(field));
        return [key,field as string] as const;
      case 'dressUpItems': {
        if(field===null)return [key,null] as const;
        const items=listOf(field,16,id);
        check(new Set(items).size===items.length && items.every(item=>/^[a-zA-Z_][a-zA-Z0-9_-]{0,47}$/.test(item)&&!['__proto__','constructor','prototype'].includes(item)));
        return [key,items] as const;
      }
      case 'assemblyPlaced':
        return [key, readAssemblyPlacements(field)] as const;
      case 'assemblyCuts':
        check(Array.isArray(field) && field.length <= 23);
        return [key, field.map(entry => {
          const index = count(entry);
          check(index > 0 && index < 24);
          return index;
        })] as const;
      case 'assemblyAttempts':
        return [key, count(field)] as const;
      case 'assemblyAssisted':
      case 'assemblyDone':
      case 'assemblyStarted':
        check(typeof field === 'boolean');
        return [key, field] as const;
      case 'commands':
        return [key, listOf(field, 40, entry => {
          const command = id(entry);
          check(['forward', 'back', 'left', 'right', 'north', 'east', 'south', 'west', 'act', 'twice', 'if_blocked'].includes(command));
          return command;
        })] as const;
      case 'rotations':
        return [key, listOf(field, 64, entry => {
          const turns = count(entry);
          check(turns <= 3);
          return turns;
        })] as const;
      case 'selected':
        return [key, listOf(field, 20, id)] as const;
      case 'roundIndex': {
        const index = count(field);
        check(index <= 20);
        return [key, index] as const;
      }
      case 'memoryGroups':
        return [key,JSON.stringify(readNumberMemorySave(field))] as const;
      case 'traceStory':
        return [key,JSON.stringify(readTraceStorySave(field))] as const;
      case 'climb':
        return [key, readClimb(field)] as const;
      case 'placements':
        return [key, dictionary(field, id)] as const;
      case 'firstMultiPick':
        check(Array.isArray(field) && field.length<=12 &&
          field.every(index=>typeof index==='number'&&Number.isInteger(index)&&index>=0&&index<12) &&
          new Set(field).size===field.length);
        return [key,field.map(count)] as const;
      case 'matchedPairs':
      case 'pickedIndexes':
      case 'searchSceneState':
        return [key,JSON.stringify(readSearchCheckpoint(field))] as const;
      case 'foundIndexes':
      case 'exploredTargets':
      case 'hiddenTargets':
      case 'motionCompletedTargets':
      case 'matched':
      case 'seen':
        check(Array.isArray(field));
        return [key, field.map(count)] as const;
      case 'magic':
      case 'answers':
        check(Array.isArray(field));
        return [key, field.map(id)] as const;
      case 'firstAnswer':
      case 'value':
        check(typeof field === 'string');
        return [key, field] as const;
      case 'magicCast':
      case 'solved':
      case 'multiSolved':
      case 'firstTryCorrect':
        check(typeof field === 'boolean' || (key === 'firstTryCorrect' && field === null));
        return [key, field] as const;
      case 'mathValues':
      case 'mathFirst':
        return [key, field === null ? null : readMathVector(field)] as const;
      case 'mathUndo':
        return [key, listOf(field, 10, readMathVector)] as const;
      case 'mathPartitions':
        return [key, listOf(field, 21, readMathVector)] as const;
      case 'mathFlashSeen':
      case 'mathSolved':
        check(typeof field === 'boolean');
        return [key, field] as const;
      case 'mathMistakes':
        return [key, count(field)] as const;
      case 'learningAttempts': {
        const attempts=readLearningAttempts(field);check(attempts!==null);
        return [key,attempts!] as const;
      }
      case 'learningHearing':
        check(isAttemptHearing(field));
        return [key,{mode:field.mode,audioFailed:field.audioFailed}] as const;
      case 'learningHelp':
        check(isAttemptHelp(field));
        return [key,field] as const;
      case 'foundValue':
        check(field === null || (typeof field === 'number' && Number.isFinite(field)));
        return [key, field] as const;
      case 'selectedImage':
      case 'selectedWord':
      case 'firstPick':
        return [key, field === null ? null : count(field)] as const;
      case 'rhythmTapCount':
        check(typeof field === 'number' && field <= 64);
        return [key,count(field)] as const;
      case 'pageIndex':
        check(typeof field === 'number' && field <= 59);
        return [key,count(field)] as const;
      case 'segmentIndex':
        check(typeof field === 'number' && field <= 31);
        return [key,count(field)] as const;
      case 'stageResume':
        check(typeof field === 'number' && field <= 120000);
        return [key,count(field)] as const;
      case 'multiAttempts':
        return [key,count(field)] as const;
      default:
        check(['lineIndex', 'retries', 'mistakeCount', 'missCount', 'mistakes', 'reached', 'spellAttempts'].includes(key));
        return [key, count(field)] as const;
    }
  }));
}

function readMathVector(value: unknown): readonly number[] {
  return listOf(value, 100, (entry) => {
    const number = integer(entry);
    check(Math.abs(number) <= 1000000);
    return number;
  });
}

function readOffer(value: unknown): { kind: 'card' | 'package'; id: string } | null {
  if (value === null) return null;
  const { kind, id: key } = record(value, ['kind', 'id']);
  check(kind === 'card' || kind === 'package');
  return { kind, id: id(key) };
}

function readCursor(value: unknown): NonNullable<SavegameRun['cursor']> {
  const { version, section, round, phase, due, interaction, award } = record(value, [
    'version', 'section', 'round', 'phase', 'due', 'interaction', 'award',
  ]);
  check(version === 1);
  check(phase === 'playing' || phase === 'between' || phase === 'covered' ||
    phase === 'visible' || phase === 'blocked');
  const cursor = {
    version, phase, round: count(round),
    ...(due === undefined ? {} : { due: count(due) }),
    ...(interaction === undefined ? {} : { interaction: readInteraction(interaction) }),
    ...(award === undefined ? {} : { award: readOffer(award) }),
  } as const;
  if (section === undefined) {
    check(cursor.round === 0 && phase !== 'between');
    return cursor;
  }
  const { start, end, count: length } = record(section, ['start', 'end', 'count']);
  check(count(start) <= count(end) && (length === 'free' || count(length) > cursor.round));
  return { ...cursor, section: { start: count(start), end: count(end),
    count: length === 'free' ? length : count(length) } };
}

function readRun(value: unknown): SavegameRun | null {
  if (value === null) return null;
  const run = record(value, [
    'runId',
    'step',
    'episodeId',
    'eventIndex',
    'scoredCount',
    'correctFirstTryCount',
    'seed',
    'stepRevision',
    'releaseId',
    'eventCount',
    'elapsedMs',
    'playtimeMs',
    'results',
    'pendingRewards',
    'cursor',
    'data',
    'taskSets',
    'gameProfile',
    'stages',
    'due',
  ]);
  const taskSets = run['taskSets'];
  const gameProfile=run['gameProfile'];
  check(gameProfile===undefined||validGameProfile(gameProfile));
  const stages = run['stages'];
  const due = ids(run['due']);
  if (stages === undefined) check(run['due'] === undefined);
  else check(validAdaptation(stages, due));
  check(taskSets === undefined || validTaskSets(taskSets));
  const { runId, step, seed } = run;
  const {
    stepRevision,
    releaseId,
    eventCount,
    elapsedMs,
    playtimeMs,
    results = [],
    pendingRewards = [],
  } = run;
  check(Array.isArray(results) && Array.isArray(pendingRewards));
  return {
    ...(taskSets === undefined ? {} : { taskSets }),
    ...(gameProfile===undefined?{}:{gameProfile}),
    ...(stages === undefined ? {} : { stages, due }),
    ...(run['cursor'] === undefined ? {} : { cursor: readCursor(run['cursor']) }),
    ...(run['data'] === undefined ? {} : { data: readData(run['data']) }),
    ...(stepRevision === undefined ? {} : { stepRevision: id(stepRevision) }),
    ...(releaseId === undefined ? {} : { releaseId: id(releaseId) }),
    ...(eventCount === undefined ? {} : { eventCount: count(eventCount) }),
    ...(elapsedMs === undefined ? {} : { elapsedMs: count(elapsedMs) }),
    ...(playtimeMs === undefined ? {} : { playtimeMs: count(playtimeMs) }),
    results: results.map((entry: unknown) => {
      const { step, round, retries, correct, collected, found, allThreads } = record(entry, [
        'step',
        'round',
        'retries',
        'correct',
        'collected',
        'found',
        'allThreads',
      ]);
      check(correct === null || typeof correct === 'boolean');
      check(allThreads === undefined || typeof allThreads === 'boolean');
      return {
        step: count(step),
        round: count(round),
        retries: count(retries),
        correct,
        collected: dictionary(collected, count),
        ...(found === undefined ? {} : { found: ids(found) }),
        ...(allThreads === undefined ? {} : { allThreads }),
      };
    }),
    pendingRewards: pendingRewards.map((entry: unknown) => {
      const { step, round, kind, id: key } = record(entry, ['step', 'round', 'kind', 'id']);
      check(kind === 'card' || kind === 'package');
      return { step: count(step), round: count(round), kind, id: id(key) };
    }),
    // Läufe ohne Kennung bekommen auf jedem Gerät dieselbe.
    runId: runId === undefined ? JSON.stringify([run['episodeId'], seed ?? null]) : id(runId),
    step: count(step ?? run['eventIndex']),
    episodeId: id(run['episodeId']),
    eventIndex: count(run['eventIndex']),
    scoredCount: count(run['scoredCount']),
    correctFirstTryCount: count(run['correctFirstTryCount']),
    ...(seed === undefined ? {} : { seed: count(seed) }),
  };
}

function readSync(value: unknown): SavegameSync {
  if (value === undefined) return { generation: INITIAL_GENERATION, packages: [] };
  const { generation, packages } = record(value, ['generation', 'packages']);
  check(Array.isArray(packages));
  return {
    generation: id(generation),
    packages: packages.map((entry: unknown) => {
      check(Array.isArray(entry) && entry.length === 2);
      return [count(entry[0]), id(entry[1])] as const;
    }),
  };
}

function readOrder(value: unknown): OrderState {
  const order = record(value, ['recipeId', 'resourceId', 'units', 'readyAtMs']);
  return {
    recipeId: id(order['recipeId']),
    resourceId: id(order['resourceId']),
    units: count(order['units']),
    readyAtMs: count(order['readyAtMs']),
  };
}

function readProduction(value: unknown): ProductionState {
  const keys = ['lastSettledAtMs', 'remainderMs', 'ready', 'resourceId', 'recipeId'];
  const { lastSettledAtMs, remainderMs, ready, resourceId, recipeId } = record(value, keys);
  return {
    lastSettledAtMs: count(lastSettledAtMs),
    remainderMs: count(remainderMs),
    ready: count(ready),
    ...(resourceId === undefined ? {} : { resourceId: id(resourceId) }),
    ...(recipeId === undefined ? {} : { recipeId: id(recipeId) }),
  };
}

function integer(value: unknown): number {
  check(typeof value === 'number' && Number.isSafeInteger(value));
  return value;
}

function listOf<T>(value: unknown, limit: number, read: (entry: unknown) => T): T[] {
  check(Array.isArray(value) && value.length <= limit);
  return value.map(read);
}

/** Vor der gemeinsamen Stadt gab es keine Felder links oder über dem Ursprung. */
function readBuilding(value: unknown, coordinate: (entry: unknown) => number): BuildingInstance {
  const building = record(value, ['id', 'buildingId', 'level', 'x', 'y']);
  return {
    id: id(building['id']),
    buildingId: id(building['buildingId']),
    level: count(building['level']),
    x: coordinate(building['x']),
    y: coordinate(building['y']),
  };
}

function readArea(value: unknown): CityArea {
  const { x, y, columns, rows } = record(value, ['x', 'y', 'columns', 'rows']);
  return { x: integer(x), y: integer(y), columns: count(columns), rows: count(rows) };
}

function readShare(value: unknown): CityShare {
  const { land, closed, water, rocks, roads, occupied, areas, ...sums } = record(value, [
    'land', 'closed', 'water', 'rocks', 'roads', 'occupied', 'residents', 'jobs', 'joy', 'areas',
  ]);
  return {
    land: listOf(land, MAX_AREAS, readArea),
    closed: listOf(closed, MAX_AREAS, readArea),
    water: listOf(water, MAX_AREAS, readArea),
    ...(rocks === undefined ? {} : { rocks: listOf(rocks, MAX_AREAS, readArea) }),
    roads: listOf(roads, MAX_ROADS, cell),
    occupied: listOf(occupied, MAX_AREAS, readArea),
    residents: count(sums['residents']),
    jobs: count(sums['jobs']),
    joy: count(sums['joy']),
    areas: listOf(areas, MAX_AREAS, (entry: unknown) => {
      const { rect, radius, percent } = record(entry, ['rect', 'radius', 'percent']);
      return { rect: readArea(rect), radius: count(radius), percent: count(percent) };
    }),
  };
}

function readCity(value: unknown): CityMembership {
  const { origin, shifts, share } = record(value, ['origin', 'shifts', 'share']);
  return {
    origin: cell(origin),
    ...(shifts === undefined ? {} : { shifts: dictionary(shifts, cell) }),
    share: readShare(share),
  };
}

function readAssemblyProjects(value: unknown): Record<string, AssemblyProject> {
  const values = record(value);
  check(Object.keys(values).length <= MAX_ASSEMBLY_PROJECTS && Object.keys(values).every(isProjectSlot));
  check(assemblyProjectBytes(value) <= MAX_ASSEMBLY_PROJECT_BYTES);
  return dictionary(values, entry => {
    const { revision, result, updatedBy } = record(entry, ['revision','result','updatedBy']);
    check(typeof result === 'string' && !!projectDefinition(result));
    const number = count(revision);
    check(number > 0);
    return { revision:number,result,updatedBy:id(updatedBy) };
  });
}

function readHeroRosters(value:unknown) {
  const values=record(value);
  check(Object.keys(values).length<=24&&Object.keys(values).every(validId)&&new TextEncoder().encode(JSON.stringify(values)).length<=98304);
  return dictionary(values,v=>{check(isRoster(v));return v;});
}
function readWorld(value: unknown, version: number): WorldProgress {
  const world = record(version === 1 && value === undefined ? { version } : value, [
    'version',
    'releaseId',
    'base',
    'resources',
    'items',
    'production',
    'blueprints',
    'medals',
    'cards',
    'completedMissions',
    'receipts',
    'unlockedAreas',
    'unlockedMissions',
    ...(version < 3
      ? []
      : ['roads', 'orders', 'foundButtons', 'touchedButtons', 'fullThreadMissions', 'parcels', 'sites']),
    ...(version < 4 ? [] : ['stored', 'removedRoads', 'city']),
    ...(version < 5 ? [] : ['assemblyProjects','heroRosters','singleGame','hillGarages','strategyCampaigns']),
  ]);
  check(world['version'] === version);
  const { releaseId, base = {}, production = {}, resources = {}, items = {} } = world;
  const { orders = {}, foundButtons = {}, touchedButtons, fullThreadMissions, parcels, sites } = world;
  const { stored, removedRoads, city, assemblyProjects, heroRosters, singleGame, hillGarages, strategyCampaigns } = world;
  const { buildings = [] } = record(base, ['buildings']);
  const instances = listOf(buildings, Infinity, (entry: unknown) =>
    readBuilding(entry, version < 4 ? count : integer),
  );
  const storage =
    stored === undefined
      ? undefined
      : listOf(stored, MAX_STORED, (entry: unknown) => readBuilding(entry, integer));
  // Eine Kennung gibt es nur einmal, auf der Karte oder im Lager.
  const instanceIds = [...instances, ...(storage ?? [])].map((building) => building.id);
  check(new Set(instanceIds).size === instanceIds.length);
  const roads = ids(world['roads']);
  check(roads.length <= MAX_ROADS && roads.every((cell) => parseCell(cell) !== null));
  check(Object.keys(record(orders)).length <= MAX_ORDERS);
  const land = parcels === undefined ? undefined : ids(parcels);
  check(land === undefined || land.length <= MAX_PARCELS);
  return {
    version: 5,
    releaseId: releaseId == null ? null : id(releaseId),
    base: { buildings: instances },
    resources: dictionary(resources, count),
    items: dictionary(items, count),
    production: dictionary(production, readProduction),
    blueprints: ids(world['blueprints']),
    medals: ids(world['medals']),
    cards: ids(world['cards']),
    completedMissions: ids(world['completedMissions']),
    receipts: ids(world['receipts']),
    unlockedAreas: ids(world['unlockedAreas']),
    unlockedMissions: ids(world['unlockedMissions']),
    roads,
    orders: dictionary(orders, readOrder),
    foundButtons: dictionary(foundButtons, (cells) => ids(cells)),
    // Fehlen, bis etwas darin steht. So lange liest auch eine ältere App den Stand weiter.
    ...(touchedButtons === undefined
      ? {}
      : { touchedButtons: dictionary(touchedButtons, (cells) => ids(cells)) }),
    ...(fullThreadMissions === undefined ? {} : { fullThreadMissions: ids(fullThreadMissions) }),
    ...(land === undefined ? {} : { parcels: land }),
    ...(sites === undefined ? {} : { sites: dictionary(sites, cell) }),
    ...(storage === undefined ? {} : { stored: storage }),
    ...(removedRoads === undefined
      ? {}
      : { removedRoads: [...new Set(listOf(removedRoads, MAX_ROADS, cell))] }),
    ...(city === undefined ? {} : { city: readCity(city) }),
    ...(singleGame === undefined ? {} : { singleGame: readSingleGame(singleGame, releaseId) }),
    ...(strategyCampaigns === undefined ? {} : { strategyCampaigns: readStrategyCampaigns(strategyCampaigns) }),
    ...(hillGarages === undefined ? {} : { hillGarages: readHillGarages(hillGarages) }),
    ...(heroRosters === undefined ? {} : { heroRosters: readHeroRosters(heroRosters) }),
    ...(assemblyProjects === undefined ? {} : { assemblyProjects: readAssemblyProjects(assemblyProjects) }),
  };
}

function readStrategyCampaigns(value:unknown):NonNullable<WorldProgress['strategyCampaigns']>{
  const data=record(value);check(Object.keys(data).length<=12);return Object.fromEntries(Object.entries(data).map(([key,v])=>{check(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(key)&&!['constructor','prototype'].includes(key)&&isCampaign(v));return [key,v];}));
}

function readHillGarages(value: unknown): NonNullable<WorldProgress['hillGarages']> {
  const data = record(value);
  check(Object.keys(data).length <= 24);
  return Object.fromEntries(Object.entries(data).map(([key, garage]) => {
    check(/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(key) && !['__proto__','constructor','prototype'].includes(key) && isHillGarage(garage));
    return [key, {coins: garage.coins, engine: garage.engine, tires: garage.tires, nitro: garage.nitro}];
  }));
}

function readSingleGame(value: unknown, releaseId: unknown): SingleGameProgress {
  const r = record(value, ['serial','wins','losses','draws','equipped','match','bestTimeMs','bestAssistTimeMs','hillGarage','bestDistanceByTrack']);
  const serial=count(r['serial']), wins=count(r['wins']), losses=count(r['losses']), draws=count(r['draws']);
  check(wins+losses+draws<=serial);
  const equipped=r['equipped']===undefined?undefined:id(r['equipped']);
  if(equipped!==undefined)check(equipped.length<=64);
  const bestTimeMs=r['bestTimeMs']===undefined?undefined:count(r['bestTimeMs']);
  if(bestTimeMs!==undefined)check(bestTimeMs>0&&bestTimeMs<=900000);
  const bestAssistTimeMs=r['bestAssistTimeMs']===undefined?undefined:count(r['bestAssistTimeMs']);
  if(bestAssistTimeMs!==undefined)check(bestAssistTimeMs>0&&bestAssistTimeMs<=900000);
  const hillGarage=r['hillGarage'];
  if(hillGarage!==undefined){check(isHillGarage(hillGarage));check(Object.keys(hillGarage).length===4);}
  const bestDistanceByTrack=r['bestDistanceByTrack']===undefined?undefined:dictionary(r['bestDistanceByTrack'],v=>{const n=count(v);check(n<=HILL_DIRECT_DISTANCE_MAX);return n;});
  if(bestDistanceByTrack){check(hillGarage!==undefined&&Object.keys(bestDistanceByTrack).length<=HILL_DIRECT_TRACK_MAX&&Object.keys(bestDistanceByTrack).every(hillTrackId));}
  const base={serial,wins,losses,draws,...(hillGarage===undefined?{}:{hillGarage}),...(bestDistanceByTrack===undefined?{}:{bestDistanceByTrack}),...(bestAssistTimeMs===undefined?{}:{bestAssistTimeMs}),...(equipped===undefined?{}:{equipped}),...(bestTimeMs===undefined?{}:{bestTimeMs})};
  if(r['match']===undefined)return base;
  const m=record(r['match'],['releaseId','phase','replay','result','gains','kind','track','distance']);
  const phase=m['phase'],result=m['result'],replay=m['replay'];
  const kind=m['kind'];check(kind===undefined||kind==='micro_rally'||kind==='hill_climb'||kind==='strategy_simulation');
  check(serial>0 && m['releaseId']===releaseId && (phase==='active'||phase==='finished'||phase==='abandoned') && typeof replay==='string' && replay!=='');
  if(kind==='hill_climb'){
    check(hillGarage!==undefined&&hillTrackId(m['track'])&&readHillReplay(replay)!==null);
    if(phase==='finished'){const n=count(m['distance']);check(n<=HILL_DIRECT_DISTANCE_MAX);}else check(m['distance']===undefined);
  }else if(kind==='strategy_simulation'){
    check(m['track']===undefined&&m['distance']===undefined);
    const strategy=readStrategySnapshot(replay);check(strategy!==null);
    check(phase==='abandoned'||(phase==='finished')===(strategy.phase!=='active'));
  }else if(kind==='micro_rally'){
    check(m['track']===undefined&&m['distance']===undefined);
    const race=readRallySave(replay as string);check(race!==null);
    check((phase==='finished')===(race.result!=='running'));
  }else {check(m['track']===undefined&&m['distance']===undefined);check(isDuelReplay(replay));}

  check(result===undefined||result==='win'||result==='loss'||result==='draw');
  check(phase==='finished' ? result!==undefined : result===undefined);
  check(phase!=='finished' ? m['gains']===undefined : Array.isArray(m['gains'])&&m['gains'].length<=128);
  const gains=m['gains']===undefined?undefined:listOf(m['gains'],128,v=>{const text=id(v);check(text.length<=512);return text});
  return {...base,match:{releaseId:id(m['releaseId']),phase,replay:replay as string,...(kind==='micro_rally'||kind==='strategy_simulation'?{kind}:kind==='hill_climb'?{kind,track:m['track'] as string,...(phase==='finished'?{distance:count(m['distance'])}:{})}:{}),...(result===undefined?{}:{result}),...(gains===undefined?{}:{gains})}};
}

/** Seit Version 3 hängt ein Stand an seinem Release (ADR-034). */
export function isReleaseBound(state: unknown): boolean {
  const version = (state as { readonly version?: unknown } | null | undefined)?.version;
  return version === 3 || version === 4 || version === 5 || version === 6 || version === 7;
}

/**
 * Nur im Speicher normalisieren. Unbekannte Felder dürfen beim nächsten PUT nicht verschwinden.
 * `allowUnboundRun` gilt für das Journal: Ein alter Lauf wartet dort auf die Bindung an sein Release.
 */
export function decodeState(value: unknown, allowUnboundRun = false): SavegameState {
  const state = record(value, [
    'version',
    'worldProgress',
    'sync',
    'progress',
    'run',
    'settings',
    'attempts',
    'recentVariants',
    'revealedTiles',
  ]);
  const { version, attempts = {}, recentVariants = {}, revealedTiles = {} } = state;
  check(version === 2 || version === 3 || version === 4 || version === 5 || version === 6 || version === 7);
  // Version 7 adds run bindings only; the economy still has version 5.
  const worldProgress = readWorld(state['worldProgress'], Math.min(version - 1, 5));
  const run = readRun(state['run']);
  check(version === 7 || (run?.taskSets === undefined && run?.stages === undefined && run?.gameProfile===undefined));
  check(run?.releaseId === undefined || run.releaseId === worldProgress.releaseId);
  check(version === 2 || allowUnboundRun || run === null || worldProgress.releaseId !== null);
  const { difficultyLevel } = record(state['settings'], ['difficultyLevel']);
  return {
    version: 7,
    worldProgress,
    sync: readSync(state['sync']),
    progress: dictionary(state['progress'], (entry) => {
      const episode = record(entry, ['stars', 'completedAt']);
      return { stars: count(episode['stars']), completedAt: id(episode['completedAt']) };
    }),
    run,
    settings: { difficultyLevel: difficultyLevel === null ? null : id(difficultyLevel) },
    attempts: dictionary(attempts, count),
    // Bei Wiederholungen zählt die letzte Verwendung für die Reihenfolge.
    recentVariants: dictionary(recentVariants, (list) => {
      check(Array.isArray(list));
      return ids([...list].reverse()).reverse();
    }),
    revealedTiles: dictionary(revealedTiles, ids),
  };
}

/** Prüft Form und Größe. Reicht der Platz nicht, entfallen zuerst die ältesten Paketbelege. */
export function encodeState(state: SavegameState): SavegameState {
  let normalized = decodeState(state);
  let excess = encodedBytes(normalized) - MAX_BYTES;
  while (excess > 0) {
    const { packages } = normalized.sync;
    // Der jüngste Beleg gehört zum Paket selbst und muss bleiben.
    const dropped = Math.min(Math.ceil(excess / PACKAGE_BYTES), packages.length - 1);
    if (dropped < 1) throw new SaveSizeError('Der Spielstand ist zu groß (höchstens 256 KiB ohne Strategie-Partiestände).');
    normalized = {
      ...normalized,
      sync: { ...normalized.sync, packages: packages.slice(dropped) },
    };
    excess = encodedBytes(normalized) - MAX_BYTES;
  }
  return normalized;
}

/** Der Zustand, wie er mit diesem Paket auf dem Server stehen soll. */
export function sealState(
  state: SavegameState,
  baseRevision: number,
  packageId: string,
): SavegameState {
  const { generation, packages } = state.sync;
  return encodeState({
    ...state,
    sync: { generation, packages: [...packages, [baseRevision + 1, packageId]] },
  });
}

/** The server stores each bounded strategy payload separately from the 256 KiB
 * main row. Estimate its compact JSON exactly, without changing client/wire data. */
function encodedBytes(state: SavegameState): number {
  const encoder=new TextEncoder();
  const ref=(slot:'run'|'match',raw:string)=>{
    const parsed=readStrategySnapshot(raw);
    if(!parsed||encoder.encode(raw).length>(parsed.scale==='large'?MAX_LARGE_STRATEGY_BYTES:MAX_STRATEGY_BYTES))throw new SaveSizeError('Der Strategie-Partiestand ist zu groß.');
    return {$strategy_ref:{slot,revision:4294967295,sha256:'0'.repeat(64)}};
  };
  const run=state.run, interaction=run?.cursor?.interaction;
  const match=state.worldProgress.singleGame?.match;
  const compact={...state,
    ...(run&&typeof interaction?.['strategyState']==='string'?{run:{...run,cursor:{...run.cursor,interaction:{...interaction,strategyState:ref('run',interaction['strategyState'])}}}}:{}),
    ...(match?.kind==='strategy_simulation'?{worldProgress:{...state.worldProgress,singleGame:{...state.worldProgress.singleGame,match:{...match,replay:ref('match',match.replay)}}}}:{})};
  // PHP maskiert diese beiden Zeichen auch mit JSON_UNESCAPED_UNICODE.
  const json=JSON.stringify(compact).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  return encoder.encode(json).length;
}
