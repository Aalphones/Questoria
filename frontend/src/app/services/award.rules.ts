import type { PendingReward, StepResult } from '../models/game-state.types';
import type { SavegameRun } from '../models/savegame.types';
import type {
  AwardChoice,
  AwardKind,
  AwardSource,
  WorldRules,
} from '../models/world-actions.types';
import type { WorldProgressV2 } from '../models/world-progress.types';
import { DataError, resolveBindings } from './data-context';
import { seededRandom } from './variation';

/** Eine Vergabe so, wie die Vormerkung sie speichert. */
export type Award = Pick<PendingReward, 'kind' | 'id'>;

/** `null` ohne Vergabe, `undefined` ohne gültiges Ziel. */
type Slot = { readonly award: Award } | { readonly choice: AwardChoice } | null | undefined;

const PENDING_KIND: Readonly<Record<AwardKind, Award['kind']>> = { card: 'card', reward: 'package' };
const EMPTY_CONTEXT = { round: {}, mission: {} };

const sameAward = (a: Award, b: Award): boolean => a.kind === b.kind && a.id === b.id;
const sameResult = (a: StepResult, b?: StepResult): boolean =>
  a.step === b?.step && a.round === b.round && a.correct === b.correct && a.retries === b.retries;
const sameReward = (a: PendingReward, b?: PendingReward): boolean =>
  a.step === b?.step && a.round === b.round && sameAward(a, b);

function isKnown({ kind, id }: Award, rules: WorldRules): boolean {
  return kind === 'card' ? !!rules.cards?.has(id) : !!rules.rewards && Object.hasOwn(rules.rewards, id);
}

/** Alle Kandidaten einer Auswahl in Reihenfolge, `undefined`, sobald einer dem Release fehlt. */
function candidatesOf(choice: AwardChoice, rules: WorldRules): Award[] | undefined {
  const all: Award[] = [
    ...(choice.card_ids ?? []).map((id: string): Award => ({ kind: 'card', id })),
    ...(choice.reward_ids ?? []).map((id: string): Award => ({ kind: 'package', id })),
  ];
  return all.length && all.every((award: Award) => isKnown(award, rules)) ? all : undefined;
}

/**
 * Als erworben gilt, was in dieser Mission schon vorgemerkt ist. Eine Karte zählt außerdem mit dem Bestand der
 * Welt. Ein Paket ohne Ressourcen und Gegenstände zählt, sobald alles darin schon besessen wird. Pakete mit
 * Ressourcen oder Gegenständen lassen sich dagegen jederzeit wiederholen.
 */
function isOwned(
  award: Award,
  rules: WorldRules,
  world: WorldProgressV2,
  pending: readonly PendingReward[],
): boolean {
  if (pending.some((entry: PendingReward) => sameAward(entry, award))) return true;
  if (award.kind === 'card') return world.cards.includes(award.id);
  const grant = rules.rewards?.[award.id];
  if (!grant) return false;
  const stock = [...Object.values(grant.resources ?? {}), ...Object.values(grant.items ?? {})];
  if (stock.some((amount: number) => amount > 0)) return false;
  const cards = new Set([
    ...world.cards,
    ...pending.filter((entry: PendingReward) => entry.kind === 'card').map(({ id }) => id),
  ]);
  const pieces = [
    ...(grant.cards ?? []).map((id: string) => cards.has(id)),
    ...(grant.blueprints ?? []).map((id: string) => world.blueprints.includes(id)),
    ...(grant.medals ?? []).map((id: string) => world.medals.includes(id)),
  ];
  return pieces.length > 0 && pieces.every(Boolean);
}

/** Was eine Auswahl im Moment vergeben dürfte. `undefined` bei ungültiger Auswahl. */
export function eligibleAwards(
  choice: AwardChoice,
  rules: WorldRules,
  world: WorldProgressV2,
  pending: readonly PendingReward[],
): Award[] | undefined {
  const all = candidatesOf(choice, rules);
  if (!all || !choice.exclude_owned) return all;
  return all.filter((award: Award) => !isOwned(award, rules, world, pending));
}

/** Gleicher Startwert und gleicher Bestand ergeben dieselbe Vergabe. `null` bei erschöpfter Menge. */
export function pickAward(choice: AwardChoice, available: readonly Award[], seed: number): Award | null {
  if (!available.length) return null;
  if (choice.pick === 'listed') return available[0];
  return available[Math.floor(seededRandom(seed)() * available.length)];
}

function resolveSingle(source: Exclude<AwardSource, { choice: AwardChoice }>, run: SavegameRun): Award | undefined {
  if (typeof source === 'string') return { kind: 'card', id: source };
  if ('id' in source) return { kind: PENDING_KIND[source.kind], id: source.id };
  const expected = source.kind ?? 'card';
  try {
    const value = resolveBindings({ $bind: source.$bind }, run.data?.context ?? EMPTY_CONTEXT);
    const target = (value as { $content?: { kind?: unknown; id?: unknown } } | null)?.$content;
    return target?.kind === expected && typeof target.id === 'string'
      ? { kind: PENDING_KIND[expected], id: target.id }
      : undefined;
  } catch (error) {
    if (!(error instanceof DataError)) throw error;
    return undefined;
  }
}

function slotOf(run: SavegameRun, rules: WorldRules): Slot {
  const awards = rules.missions?.[run.episodeId]?.awards ?? {};
  const step = String(run.eventIndex);
  if (!Object.hasOwn(awards, step)) return null;
  const source = awards[step];
  if (typeof source === 'object' && 'choice' in source) {
    return candidatesOf(source.choice, rules) ? { choice: source.choice } : undefined;
  }
  const award = resolveSingle(source, run);
  return award && isKnown(award, rules) ? { award } : undefined;
}

/** Die Auswahl, die am laufenden Schritt steht. `undefined` bei fester oder fehlender Vergabe. */
export function choiceAt(run: SavegameRun, rules: WorldRules): AwardChoice | undefined {
  const slot = slotOf(run, rules);
  return slot && 'choice' in slot ? slot.choice : undefined;
}

/** Die Wahl ist nur ein Zwischenstand desselben Schritts und muss aus der Auswahl hervorgehen. */
function isValidOffer(
  previous: SavegameRun,
  next: Omit<SavegameRun, 'step'>,
  rules: WorldRules,
  world: WorldProgressV2,
): boolean {
  const offered = next.cursor?.award;
  if (offered === undefined) return true;
  const before = previous.cursor?.award;
  if (offered && before && sameAward(before, offered)) return true;
  if (offered === null && before === null) return true;
  if (next.eventIndex !== previous.eventIndex || next.cursor?.round !== (previous.cursor?.round ?? 0)) {
    return false;
  }
  const choice = choiceAt(previous, rules);
  const available = choice && eligibleAwards(choice, rules, world, previous.pendingRewards ?? []);
  if (!available) return false;
  return offered === null
    ? available.length === 0
    : available.some((award: Award) => sameAward(award, offered));
}

/**
 * Ein Zug hält höchstens das Ergebnis des laufenden Schritts fest und merkt dazu genau die Vergabe vor, die der
 * Content an dieser Stelle nennt. Bei einer Auswahl zählt die zuvor gesicherte Wahl. Frühere Einträge bleiben
 * stehen (ADR-039, ADR-040).
 */
export function followsContent(
  previous: SavegameRun,
  next: Omit<SavegameRun, 'step'>,
  rules: WorldRules,
  world: WorldProgressV2,
): boolean {
  const { results: done = [], pendingRewards: kept = [], eventIndex } = previous;
  const { results = [], pendingRewards = [] } = next;
  if (!done.every((entry: StepResult, i: number) => sameResult(entry, results[i]))) return false;
  if (!kept.every((entry: PendingReward, i: number) => sameReward(entry, pendingRewards[i]))) return false;

  const added = pendingRewards.slice(kept.length);
  if (results.length === done.length) return !added.length && isValidOffer(previous, next, rules, world);
  const round = previous.cursor?.round ?? 0;
  const { step, round: current } = results[results.length - 1];
  if (results.length !== done.length + 1 || step !== eventIndex || current !== round) return false;
  if (done.some((entry: StepResult) => entry.step === step && entry.round === round)) return false;
  if (next.cursor?.award !== undefined) return false;

  const slot = slotOf(previous, rules);
  if (slot === null) return !added.length;
  if (slot === undefined) return false;
  if ('award' in slot) {
    return added.length === 1 && sameReward({ step, round, ...slot.award }, added[0]);
  }
  const offered = previous.cursor?.award;
  if (offered === undefined) return false;
  if (offered === null) return !added.length;
  return added.length === 1 && sameReward({ step, round, ...offered }, added[0]);
}

/** Beim Abschluss ist der Rundenkontext schon geleert, deshalb zählt hier nur noch das Ziel. */
export function isKnownAward(reward: PendingReward, episode: string, rules: WorldRules): boolean {
  const awards = rules.missions?.[episode]?.awards ?? {};
  if (!Object.hasOwn(awards, reward.step)) return false;
  const source = awards[reward.step];
  if (!isKnown(reward, rules)) return false;
  if (typeof source === 'string') return reward.kind === 'card' && reward.id === source;
  if ('choice' in source) {
    return !!candidatesOf(source.choice, rules)?.some((award: Award) => sameAward(award, reward));
  }
  if ('id' in source) return sameAward(reward, { kind: PENDING_KIND[source.kind], id: source.id });
  return reward.kind === PENDING_KIND[source.kind ?? 'card'];
}
