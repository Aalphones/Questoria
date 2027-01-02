import type { PendingReward } from '../models/game-state.types';
import type { SavegameRun, WorldSave } from '../models/savegame.types';
import type {
  EarnedReward,
  Labels,
  Loot,
  Reduction,
  ResourceAmount,
  RewardPackage,
  TrophyWin,
  WorldAction,
  WorldRules,
} from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import { eligibleAwards, isKnownAward, pickAward } from './award.rules';
import { deriveEventSeed, deriveRunSeed } from './variation';
import { bookedFinds, climbYield, hasAllThreads, touchedButtons, withinLevel } from './climb.rules';
import { missedGoal, missionResult } from './mission-result';
import { starsForFinds, starsForRun } from './star.rules';
import { trophyReceipt, trophyRewardIds } from './trophy.rules';
import { natural } from './material.rules';
import { cityPerks, type BonusHelp } from './perks.rules';
import { settle } from './production.rules';
import { cutOffBuildings } from './city.rules';
import { legendaryId, worldBonus } from './world-bonus.rules';

const LABELS = {
  resources: 'Ressource',
  items: 'Gegenstand',
  blueprints: 'Bauplan',
  medals: 'Medaille',
  cards: 'Sammelkarte',
  unlockedAreas: 'Gebiet',
  unlockedMissions: 'Mission',
};

/** Beginn jeder Zeile, die einen Verlust am vollen Lager meldet. Die Ergebnisansicht trennt danach. */
export const STORAGE_FULL_PREFIX = 'Lager voll';

/** Der Katalog nennt einen Namen, sonst bleibt die ID sichtbar. */
function nameOf(labels: Labels | undefined, group: string, id: string): string {
  const label = labels && Object.hasOwn(labels, group) && Object.hasOwn(labels[group], id)
    ? labels[group][id]
    : undefined;
  return label?.name ?? id;
}

/** Nur lokale Kopien ändern. Auch ein Fehler im letzten Paket verwirft die ganze Buchung. */
export function credit(
  world: WorldProgress,
  packages: readonly RewardPackage[],
  free?: ReadonlyMap<string, number>,
  labels?: Labels,
): {
  world: WorldProgress;
  gains: string[];
  /** Ins Lager gebuchte Rohstoffe. */
  booked: ReadonlyMap<string, number>;
  /** Rohstoffe, die nicht ins Lager passten. */
  lost: ReadonlyMap<string, number>;
  /** Die Zeilen aus `gains`, die keinen Rohstoff nennen. */
  extras: string[];
  earned: EarnedReward[];
} | null {
  const next = { ...world };
  const gains: string[] = [];
  const booked = new Map<string, number>();
  const lost = new Map<string, number>();
  const extras: string[] = [];
  const earned: EarnedReward[] = [];
  const tile = (kind: EarnedReward['kind'], id: string, amount: number | null): EarnedReward => ({
    kind, id, amount, name: nameOf(labels, kind, id), image: labels?.[kind]?.[id]?.image ?? null,
  });
  for (const kind of ['resources', 'items'] as const) {
    const balances = { ...world[kind] };
    const totals = new Map<string, number>();
    for (const grant of packages) {
      for (const [id, amount] of Object.entries(grant[kind] ?? {})) {
        const total = (totals.get(id) ?? 0) + amount;
        if (!natural(amount) || !natural(total)) return null;
        totals.set(id, total);
      }
    }
    for (const [id, total] of totals) {
      const room = kind === 'resources' && free ? free.get(id) : total;
      if (room === undefined) return null;
      const added = Math.min(total, room);
      const balance = (balances[id] ?? 0) + added;
      if (!natural(balance)) return null;
      balances[id] = balance;
      const name = nameOf(labels, kind, id);
      if (added) {
        const line = `${LABELS[kind]} ${name} +${added}`;
        gains.push(line);
        if (kind === 'resources') booked.set(id, added);
        else { extras.push(line); earned.push(tile(kind, id, added)); }
      }
      if (total > added) {
        lost.set(id, total - added);
        gains.push(`${STORAGE_FULL_PREFIX} · ${name}: ${total - added} nicht eingelagert`);
      }
    }
    next[kind] = balances;
  }
  for (const kind of [
    'blueprints',
    'medals',
    'cards',
    'unlockedAreas',
    'unlockedMissions',
  ] as const) {
    const owned = new Set(world[kind]);
    for (const grant of packages) {
      for (const id of grant[kind] ?? []) {
        if (owned.has(id)) continue;
        owned.add(id);
        const line = `${LABELS[kind]} · ${nameOf(labels, kind, id)}`;
        gains.push(line);
        extras.push(line);
        earned.push(tile(kind, id, null));
      }
    }
    next[kind] = [...owned];
  }
  return { world: next, gains, booked, lost, extras, earned };
}

/** Der Aufschlag des legendären Gebäudes auf die wiederholbaren Rohstoffe, abgerundet. */
function legendaryBonus(
  before: WorldProgress,
  rules: WorldRules,
  repeatable: readonly RewardPackage[],
): readonly BonusHelp[] {
  const cutOff = cutOffBuildings(before, rules);
  const percent = worldBonus(rules, before.base.buildings, (id: string) => cutOff.has(id)).mission_percent;
  const buildingId = legendaryId(rules);
  if (percent === 0 || buildingId === undefined) return [];

  const totals = new Map<string, number>();
  for (const { resources } of repeatable) {
    for (const [id, amount] of Object.entries(resources ?? {})) addTo(totals, id, amount);
  }

  return [...totals]
    .map(([resourceId, total]: [string, number]): BonusHelp => ({
      resourceId,
      amount: Math.floor((total * percent) / 100),
      buildingId,
    }))
    .filter(({ amount }: BonusHelp) => amount > 0);
}

/**
 * Die Zugabe der Stadt zum Missionsertrag. Es zählt die Stadt vor dem Abschluss, und das
 * Lager gilt für sie genauso wie für den Ertrag selbst.
 */
function cityBonus(
  before: WorldProgress,
  paid: WorldProgress,
  rules: WorldRules,
  free: ReadonlyMap<string, number>,
  repeatable: readonly RewardPackage[],
): {
  world: WorldProgress;
  gains: string[];
  helpers: Loot['helpers'][number][];
  lost: ReadonlyMap<string, number>;
} | null {
  let world = paid;
  const gains: string[] = [];
  const helpers: Loot['helpers'][number][] = [];
  const lost = new Map<string, number>();

  const bonuses = [...cityPerks(before, rules).bonuses, ...legendaryBonus(before, rules, repeatable)];
  for (const { resourceId, amount, buildingId } of bonuses) {
    const used = (world.resources[resourceId] ?? 0) - (before.resources[resourceId] ?? 0);
    const room = new Map([[resourceId, Math.max(0, (free.get(resourceId) ?? 0) - used)]]);
    const help = credit(world, [{ resources: { [resourceId]: amount } }], room, rules.labels);
    if (!help) return null;

    world = help.world;
    const building = nameOf(rules.labels, 'buildings', buildingId);
    gains.push(...help.gains.map((line: string) => line.startsWith(STORAGE_FULL_PREFIX)
      ? line
      : `„${building}“ hilft: ${line.replace(`${LABELS.resources} `, '')}`));
    const added = help.booked.get(resourceId);
    if (added) helpers.push({ buildingId, id: resourceId, amount: added });
    const missed = help.lost.get(resourceId);
    if (missed) lost.set(resourceId, missed);
  }

  return { world, gains, helpers, lost };
}

function addTo(totals: Map<string, number>, id: string, amount: number): void {
  totals.set(id, (totals.get(id) ?? 0) + amount);
}

function amountsOf(totals: ReadonlyMap<string, number>): ResourceAmount[] {
  return [...totals].map(([id, amount]: [string, number]) => ({ id, amount }));
}

/**
 * Lässt sich diese Mission ohne Spielbildschirm öffnen? Nur ein einzelner Belohnungsschritt, dessen Vergabe
 * allein aus den Regeln folgt. Ein `$bind` braucht den Kontext eines Laufs und bleibt auf der Bühne.
 */
export function isDirectChest(rules: WorldRules | null | undefined, episodeId: string): boolean {
  const mission = rules?.missions && Object.hasOwn(rules.missions, episodeId) ? rules.missions[episodeId] : undefined;
  const source = mission?.awards?.['0'];

  return (
    mission?.eventTypes?.length === 1 &&
    mission.eventTypes[0] === 'reward' &&
    !(typeof source === 'object' && '$bind' in source)
  );
}

function chestAwards(
  rules: WorldRules,
  world: WorldProgress,
  episodeId: string,
  seed: number,
): PendingReward[] {
  const source = rules.missions?.[episodeId]?.awards?.['0'];
  if (source === undefined) return [];
  const at = { step: 0, round: 0 };
  if (typeof source === 'string') return [{ ...at, kind: 'card', id: source }];
  if ('id' in source) return [{ ...at, kind: source.kind === 'card' ? 'card' : 'package', id: source.id }];
  if (!('choice' in source)) return [];
  const available = eligibleAwards(source.choice, rules, world, []);
  const award = available && pickAward(source.choice, available, seed);

  return award ? [{ ...at, ...award }] : [];
}

/**
 * Öffnet eine Truhe in einem Zug und rechnet wie jeder Abschluss. Eine geöffnete bleibt zu, auch wenn ein zweites
 * Gerät denselben Zug nachreicht. Ein angefangener Lauf einer anderen Mission bleibt unberührt.
 */
export function openChest(
  save: WorldSave,
  action: WorldAction,
  rules: WorldRules | null,
  free?: ReadonlyMap<string, number>,
): Reduction {
  const { input } = action;
  const { state } = save;
  const { worldProgress: world } = state;
  if (input.type !== 'chest_opened') return { error: 'invalid', path: 'input' };
  const { episodeId, releaseId, profileId } = input;
  if (!rules || world.releaseId !== releaseId || action.releaseId !== releaseId) {
    return { error: 'release', path: 'worldProgress.releaseId' };
  }
  if (!isDirectChest(rules, episodeId)) return { error: 'unknown', path: 'missions.' + episodeId };
  if (
    state.progress[episodeId] ||
    world.completedMissions.includes(episodeId) ||
    world.receipts.includes(JSON.stringify([action.worldId, episodeId, 'completion']))
  ) {
    return { error: 'already_owned', path: 'progress.' + episodeId };
  }

  const attempt = (state.attempts[episodeId] ?? 0) + 1;
  const seed = deriveRunSeed(profileId, episodeId, attempt);
  const run: SavegameRun = {
    episodeId,
    runId: action.id,
    releaseId,
    seed,
    step: 1,
    stepRevision: action.id,
    eventIndex: 1,
    eventCount: 1,
    scoredCount: 0,
    correctFirstTryCount: 0,
    elapsedMs: 0,
    results: [{ step: 0, round: 0, retries: 0, correct: null, collected: {} }],
    pendingRewards: chestAwards(rules, world, episodeId, deriveEventSeed(seed, 0)),
  };
  const outcome = completeMission(
    { ...save, state: { ...state, run } },
    {
      ...action,
      input: {
        type: 'mission_completed',
        episodeId,
        run: { runId: run.runId, step: run.step, stepRevision: run.stepRevision },
      },
    },
    rules,
    free,
  );
  if ('error' in outcome) return outcome;
  if (outcome.effects.some(({ type }) => type === 'mission_failed')) return { error: 'invalid', path: 'objectives' };

  return {
    ...outcome,
    state: {
      ...outcome.state,
      episodeId: save.episodeId,
      state: {
        ...outcome.state.state,
        // Ein früher auf der Bühne angefangener Lauf dieser Truhe ist damit erledigt.
        run: state.run?.episodeId === episodeId ? null : state.run,
        attempts: { ...state.attempts, [episodeId]: attempt },
      },
    },
  };
}

/** Ein Abschluss verbraucht genau eine gespeicherte Endposition (ADR-035). */
export function completeMission(
  save: WorldSave,
  action: WorldAction,
  rules: WorldRules | null,
  free?: ReadonlyMap<string, number>,
): Reduction {
  const { input } = action;
  const { state } = save;
  const { run, worldProgress: world } = state;
  if (
    input.type !== 'mission_completed' ||
    !run ||
    run.episodeId !== input.episodeId ||
    run.runId !== input.run.runId ||
    run.step !== input.run.step ||
    !run.stepRevision ||
    run.stepRevision !== input.run.stepRevision ||
    run.eventCount === undefined
  ) {
    return { error: 'run', path: 'run' };
  }
  if (
    !rules ||
    !run.releaseId ||
    run.releaseId !== world.releaseId ||
    run.releaseId !== action.releaseId
  ) {
    return { error: 'release', path: 'run.releaseId' };
  }

  const { episodeId } = run;
  if (!natural(action.atMs) || !Number.isFinite(new Date(action.atMs).getTime())) {
    return { error: 'invalid', path: 'atMs' };
  }
  const mission =
    rules.missions && Object.hasOwn(rules.missions, episodeId)
      ? rules.missions[episodeId]
      : undefined;
  if (rules.missions && !mission) return { error: 'unknown', path: 'missions.' + episodeId };
  const result = missionResult(
    { ...run, results: withinLevel(run.results ?? [], mission) },
    mission?.eventCount ?? run.eventCount,
  );
  if (!result.completed) return { error: 'run', path: 'run.eventIndex' };
  const reason = missedGoal(result, mission?.objectives ?? []);
  if (reason) {
    return {
      state: { ...save, episodeId: null, state: { ...state, run: null } },
      effects: [{ type: 'mission_failed', reason }],
    };
  }

  const previous = state.progress[episodeId];
  const receipt = JSON.stringify([action.worldId, episodeId, 'completion']);
  const isFirst =
    !previous && !world.completedMissions.includes(episodeId) && !world.receipts.includes(receipt);
  const ids = isFirst ? mission?.first_clear_reward_ids : mission?.repeat_reward_ids;
  const alreadyFound = world.foundButtons[episodeId] ?? [];
  const climbed = climbYield(run.results ?? [], mission, alreadyFound);
  const grants: RewardPackage[] = [mission?.unlocks ?? {}, { resources: climbed.resources }];
  const pending = new Map<string, string>();
  for (const id of ids ?? []) pending.set(JSON.stringify([run.runId, 'end', id]), id);
  // Für Sterne zählt die Berührung, auch wenn der Knopf nicht mehr ins Lager passt.
  const touched = touchedButtons(world, episodeId, mission, run.results);
  const stars = mission?.star_mode === 'finds'
    ? starsForFinds(touched.length)
    : starsForRun(run.scoredCount, run.correctFirstTryCount);
  const previousStars = previous?.stars ?? 0;
  const newTrophies: TrophyWin[] = [];
  for (let trophy = previousStars + 1; trophy <= stars; trophy++) {
    const isPaid = world.receipts.includes(trophyReceipt(action.worldId, episodeId, trophy));
    const rewardIds = isPaid ? [] : trophyRewardIds(mission, trophy);
    for (const id of rewardIds) pending.set(JSON.stringify([run.runId, 'trophy', trophy, id]), id);
    newTrophies.push({ trophy, rewardIds });
  }
  const trophyReceipts = Array.from({ length: Math.max(previousStars, stars) }, (_entry: unknown, index: number) =>
    trophyReceipt(action.worldId, episodeId, index + 1),
  );
  for (const reward of run.pendingRewards ?? []) {
    const { step, round, kind, id } = reward;
    if (!result.results.some((r) => r.step === step && r.round === round)) {
      return { error: 'run', path: 'run.pendingRewards' };
    }
    if (mission && !isKnownAward(reward, episodeId, rules)) {
      return { error: 'unknown', path: (kind === 'card' ? 'cards.' : 'rewards.') + id };
    }
    if (kind === 'card') grants.push({ cards: [id] });
    else pending.set(JSON.stringify([run.runId, step, round, id]), id);
  }
  for (const id of pending.values()) {
    const grant = rules.rewards && Object.hasOwn(rules.rewards, id) ? rules.rewards[id] : undefined;
    if (!grant) return { error: 'unknown', path: 'rewards.' + id };
    grants.push(grant);
  }
  if (rules.base && !free) return { error: 'invalid', path: 'base' };
  const payout = credit(world, grants, free, rules.labels);
  if (!payout) return { error: 'unknown', path: 'rewards' };
  const found = bookedFinds(alreadyFound, climbed.newFinds, payout.lost);
  const booked = new Map(payout.booked);
  const overflow = new Map(payout.lost);
  const helpers: Loot['helpers'][number][] = [];
  if (rules.base) {
    // Erstbelohnungen, Trophäen und einmalige Fundstücke bleiben einfach.
    const firstFinds = [...climbed.newFinds.values()];
    const collected = Object.fromEntries(
      Object.entries(climbed.resources).map(([id, amount]: [string, number]) => [
        id,
        amount - firstFinds.filter((found: string) => found === id).length,
      ]),
    );
    const awarded = isFirst
      ? []
      : [
          ...(mission?.repeat_reward_ids ?? []),
          ...(run.pendingRewards ?? []).filter(({ kind }: PendingReward) => kind !== 'card').map(({ id }: PendingReward) => id),
        ].flatMap((id: string) => rules.rewards?.[id] ?? []);
    const repeatable: RewardPackage[] = [{ resources: collected }, ...awarded];
    const bonus = free ? cityBonus(world, payout.world, rules, free, repeatable) : null;
    if (!bonus) return { error: 'unknown', path: 'perks' };
    payout.world = bonus.world;
    payout.gains.push(...bonus.gains);
    for (const help of bonus.helpers) addTo(booked, help.id, help.amount);
    for (const [id, amount] of bonus.lost) addTo(overflow, id, amount);
    helpers.push(...bonus.helpers);
    const after = settle(payout.world, rules, action.atMs);
    if ('error' in after) return after;
    payout.world = after.world;
  }
  const threadMissions = world.fullThreadMissions ?? [];
  const newCardIds = payout.world.cards.filter((id) => !world.cards.includes(id));
  const newMedalIds = payout.world.medals.filter((id) => !world.medals.includes(id));
  return {
    state: {
      ...save,
      episodeId: null,
      state: {
        ...state,
        run: null,
        progress: {
          ...state.progress,
          [episodeId]: {
            stars: Math.max(previousStars, stars),
            completedAt: previous?.completedAt ?? new Date(action.atMs).toISOString(),
          },
        },
        worldProgress: {
          ...payout.world,
          completedMissions: [...new Set([...world.completedMissions, episodeId])],
          receipts: [...new Set([...world.receipts, receipt, ...trophyReceipts])],
          ...(rules.heroRpg?.rosterUnlocked === episodeId ? { rosterUnlocked: true } : {}),
          ...(found.length
            ? { foundButtons: { ...world.foundButtons, [episodeId]: found } }
            : {}),
          ...(touched.length
            ? { touchedButtons: { ...world.touchedButtons, [episodeId]: touched } }
            : {}),
          ...(hasAllThreads(run.results ?? []) && !threadMissions.includes(episodeId)
            ? { fullThreadMissions: [...threadMissions, episodeId] }
            : {}),
        },
      },
    },
    effects: [{
      type: 'mission_completed',
      episodeId,
      stars,
      previousStars,
      newTrophies,
      isFirst,
      gains: payout.gains,
      loot: { resources: amountsOf(booked), overflow: amountsOf(overflow), helpers, extras: payout.extras, earned: payout.earned },
      newCardIds,
      newMedalIds,
    }],
  };
}
