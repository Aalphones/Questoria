import type { Labels, MissionRule, RewardPackage, WorldRules } from '../models/world-actions.types';
import { MAX_STARS } from './star.rules';

/** Ein Ziel je Trophäenplatz, in der Reihenfolge der Sterne (`star.rules.ts`). */
const TASK_GOALS: readonly string[] = [
  'Schaffe das Level',
  'Löse die Hälfte beim ersten Versuch',
  'Löse alles beim ersten Versuch',
];
const FIND_GOALS: readonly string[] = ['Schaffe das Level', 'Finde ein Versteck', 'Finde beide Verstecke'];

export interface LevelGoal {
  readonly text: string;
  readonly isReached: boolean;
}

/** Eine Zeile Belohnung: Menge eines Materials oder ein einzelnes Stück mit Namen. */
export interface RewardLine {
  readonly key: string;
  readonly name: string;
  readonly amount: number | null;
  /** Asset-ID aus dem Katalog. */
  readonly image: string | null;
}

export function levelGoals(starMode: MissionRule['star_mode'], stars: number): readonly LevelGoal[] {
  const texts = starMode === 'finds' ? FIND_GOALS : TASK_GOALS;

  return texts.slice(0, MAX_STARS).map((text: string, index: number) => ({ text, isReached: index < stars }));
}

export function rewardLines(rules: WorldRules | undefined, rewardIds: readonly string[] = []): readonly RewardLine[] {
  const packages = rewardIds.flatMap((id: string): RewardPackage[] => {
    const found = rules?.rewards?.[id];

    return found === undefined ? [] : [found];
  });
  const line = (labels: Labels | undefined, group: string, id: string, amount: number | null): RewardLine => {
    const label = labels?.[group]?.[id];

    return { key: `${group}:${id}`, name: label?.name ?? id, amount, image: label?.image ?? null };
  };
  const amounts = (group: 'resources' | 'items'): RewardLine[] => {
    const sums = new Map<string, number>();
    for (const grant of packages) {
      for (const [id, amount] of Object.entries(grant[group] ?? {})) {
        sums.set(id, (sums.get(id) ?? 0) + amount);
      }
    }

    return [...sums].map(([id, amount]: [string, number]) => line(rules?.labels, group, id, amount));
  };
  const pieces = (group: 'blueprints' | 'medals' | 'cards'): RewardLine[] =>
    [...new Set(packages.flatMap((grant: RewardPackage) => grant[group] ?? []))].map((id: string) =>
      line(rules?.labels, group, id, null),
    );

  return [...amounts('resources'), ...amounts('items'), ...pieces('blueprints'), ...pieces('medals'), ...pieces('cards')];
}
