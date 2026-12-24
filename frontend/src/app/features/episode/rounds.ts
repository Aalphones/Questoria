import type { Episode, RoundSection } from '../../models/content.types';
import type { StepState, StoredRun } from '../../models/game-state.types';
import type { MissionRule } from '../../models/world-actions.types';
import { isScored } from './event-type-map';

export function checkSection(episode: Episode): Episode {
  const section = episode.rounds;
  if (section !== undefined) {
    const { start, end, count } = section;
    if (Object.keys(section).length !== 3 || !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) || start < 0 || start > end || end >= episode.events.length ||
      (count !== 'free' && (!Number.isSafeInteger(count) || count < 1))) {
      throw new Error('Ungültiger Rundenabschnitt');
    }
    const steps = episode.events.slice(start, end + 1);
    if (steps.some(event => event.outputs?.some(output => output.scope === 'mission')) ||
        steps.every(event => event.type === 'compose' ||
          (event.type === 'generate' && !(event.config as { presentation?: unknown }).presentation))) {
      throw new Error('Runden benötigen eine Interaktion und lokale Ausgaben');
    }
  }
  return episode;
}

export function scoredTotal(
  episode: Episode,
  roundsPlayed: number,
  climbs: MissionRule['climbs'] = {},
): number {
  const section = episode.rounds;
  return episode.events.reduce((sum, event, index) => {
    if (!isScored(event, climbs[index])) return sum;
    if (!section || index < section.start || index > section.end) return sum + 1;
    return sum + (section.count === 'free' ? roundsPlayed : section.count);
  }, 0);
}

export function playing(section?: RoundSection, round = 0): StepState {
  return { version: 1, phase: 'playing', round, ...(section ? { section } : {}) };
}

export function repeat(run: StoredRun, section: RoundSection): StoredRun {
  const data = run.data;
  return {
    ...run,
    eventIndex: section.start,
    cursor: playing(section, (run.cursor?.round ?? 0) + 1),
    ...(data ? { data: { ...data, context: { ...data.context, round: {} } } } : {}),
  };
}
