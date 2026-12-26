import type { ArcStage, MapEntry, WorldConfig } from '../../models/content.types';
import type { ProgressState } from '../../models/game-state.types';
import type { WorldRules } from '../../models/world-actions.types';
import type { WorldProgress } from '../../models/world-progress.types';
import { missionsOf, stageStates } from '../../services/progress.rules';
import { Missing, areaBlocker, areaStates, missingText } from '../../services/progression.rules';
import { TrophyTally, trophyTally } from '../../services/trophy.rules';

export interface Chapter {
  readonly mapId: string;
  readonly stage: ArcStage;
  /** Zweistellig in Etappenreihenfolge. */
  readonly number: string;
  readonly state: ProgressState;
  readonly trophies: TrophyTally;
  /** Offen und noch keine Mission darin geschafft. */
  readonly isNew: boolean;
  /** Kurze Zeile auf der gesperrten Karte. */
  readonly condition: string | null;
  /** Was beim Antippen der gesperrten Karte erklärt wird. */
  readonly explanation: string | null;
}

export interface ChapterInput {
  readonly world: WorldConfig;
  readonly rules: WorldRules | undefined;
  readonly progress: WorldProgress;
  readonly isCompleted: (episodeId: string) => boolean;
  readonly starsOf: (episodeId: string) => number;
}

function chapterNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

export function chaptersOf({ world, rules, progress, isCompleted, starsOf }: ChapterInput): readonly Chapter[] {
  const states = rules?.progression
    ? areaStates(world, progress, rules, isCompleted)
    : stageStates(world, isCompleted);
  const entries = world.arc_overview.stages.flatMap((stage: ArcStage) => {
    const map = world.maps.find(({ id }: MapEntry) => id === stage.map_id);

    return map === undefined ? [] : [{ stage, map }];
  });
  const maps = entries.map((entry) => entry.map);

  return entries.map(({ stage, map }, index: number): Chapter => {
    const state = states.get(map.id) ?? 'locked';
    let condition: string | null = null;
    let explanation: string | null = null;

    if (state === 'locked') {
      const missing = rules?.progression ? areaBlocker(progress, rules, map.id) : null;
      const needed = neededChapter(missing, maps, index);
      condition = needed === null ? 'Noch verschlossen' : `Erst Kapitel ${chapterNumber(needed)} schaffen`;
      explanation = missing === null ? condition : missingText(missing, world);
    }

    return {
      mapId: map.id,
      stage,
      number: chapterNumber(index),
      state,
      trophies: trophyTally([map], rules, starsOf),
      isNew: state !== 'locked' && !missionsOf(map).some(isCompleted),
      condition,
      explanation,
    };
  });
}

/** Das Kapitel, das zuerst geschafft sein muss; `null`, wenn etwas anderes fehlt. */
function neededChapter(missing: Missing | null, maps: readonly MapEntry[], index: number): number | null {
  if (missing === null) {
    return index > 0 ? index - 1 : null;
  }
  if (missing.type !== 'mission_completed') {
    return null;
  }
  const needed = maps.findIndex((map: MapEntry) => missionsOf(map).includes(missing.episode_id));

  return needed === -1 || needed === index ? null : needed;
}
