import type { PendingReward, StepResult } from '../models/game-state.types';
import type { SavegameRun } from '../models/savegame.types';
import type { WorldRules } from '../models/world-actions.types';
import { DataError, resolveBindings } from './data-context';

/** Die Karte einer Vergabestelle, `null` ohne Vergabe und `undefined` ohne gültiges Ziel. */
function cardAt(run: SavegameRun, rules: WorldRules): string | null | undefined {
  const awards = rules.missions?.[run.episodeId]?.awards ?? {};
  const step = String(run.eventIndex);
  if (!Object.hasOwn(awards, step)) return null;
  let card: unknown = awards[step];
  if (typeof card !== 'string') {
    try {
      const value = resolveBindings(card, run.data?.context ?? { round: {}, mission: {} });
      const target = (value as { $content?: { kind?: unknown; id?: unknown } } | null)?.$content;
      card = target?.kind === 'card' ? target.id : undefined;
    } catch (error) {
      if (!(error instanceof DataError)) throw error;
      return undefined;
    }
  }
  return typeof card === 'string' && rules.cards?.has(card) ? card : undefined;
}

const sameResult = (a: StepResult, b?: StepResult): boolean =>
  a.step === b?.step && a.round === b.round && a.correct === b.correct && a.retries === b.retries;
const sameReward = (a: PendingReward, b?: PendingReward): boolean =>
  a.step === b?.step && a.round === b.round && a.kind === b.kind && a.id === b.id;

/**
 * Ein Zug hält höchstens das Ergebnis des laufenden Schritts fest und merkt dazu genau die Karte vor, die der
 * Content an dieser Stelle nennt. Frühere Einträge bleiben stehen (ADR-039).
 */
export function followsContent(
  previous: SavegameRun,
  next: Omit<SavegameRun, 'step'>,
  rules: WorldRules,
): boolean {
  const { results: done = [], pendingRewards: kept = [], eventIndex } = previous;
  const { results = [], pendingRewards = [] } = next;
  if (!done.every((entry, i) => sameResult(entry, results[i]))) return false;
  if (!kept.every((entry, i) => sameReward(entry, pendingRewards[i]))) return false;

  const added = pendingRewards.slice(kept.length);
  if (results.length === done.length) return !added.length;
  const round = previous.cursor?.round ?? 0;
  const { step, round: current } = results[results.length - 1];
  if (results.length !== done.length + 1 || step !== eventIndex || current !== round) return false;
  if (done.some((entry) => entry.step === step && entry.round === round)) return false;

  const card = cardAt(previous, rules);
  if (card === null) return !added.length;
  return (
    card !== undefined &&
    added.length === 1 &&
    sameReward({ step, round, kind: 'card', id: card }, added[0])
  );
}

/** Beim Abschluss ist der Rundenkontext schon geleert, deshalb zählt hier nur noch das Ziel. */
export function isKnownAward({ step, id }: PendingReward, episode: string, rules: WorldRules): boolean {
  const awards = rules.missions?.[episode]?.awards ?? {};
  if (!Object.hasOwn(awards, step)) return false;
  const card = awards[step];
  return (typeof card !== 'string' || card === id) && !!rules.cards?.has(id);
}
