import type { StepResult } from '../models/game-state.types';
import type { ClimbRule, MissionRule } from '../models/world-actions.types';

/** Was die Kletterlevel eines Laufs ins Lager bringen. */
export interface ClimbYield {
  readonly resources: Readonly<Record<string, number>>;
  /** Rohstoff je Knopf oder Fundstück, das dieser Lauf zum ersten Mal bringt. */
  readonly newFinds: ReadonlyMap<string, string>;
}

function climbAt(mission: MissionRule | undefined, step: number): ClimbRule | undefined {
  const climbs = mission?.climbs ?? {};

  return Object.hasOwn(climbs, step) ? climbs[step] : undefined;
}

/** Nur was der Content an diesem Schritt hergibt, höchstens so viel, wie das Level enthält. */
export function withinLevel(
  results: readonly StepResult[],
  mission: MissionRule | undefined,
): readonly StepResult[] {
  return results.map((result: StepResult): StepResult => {
    const climb = climbAt(mission, result.step);
    const collected: Record<string, number> = {};

    for (const [id, amount] of Object.entries(result.collected)) {
      if (climb !== undefined && Object.hasOwn(climb.loot, id)) {
        collected[id] = Math.min(amount, climb.loot[id]);
      }
    }

    return { ...result, collected };
  });
}

/** Knöpfe und Fundstücke zählen je Mission einmal, Fäden bei jedem Lauf. */
export function climbYield(
  results: readonly StepResult[],
  mission: MissionRule | undefined,
  alreadyFound: readonly string[],
): ClimbYield {
  const resources: Record<string, number> = {};
  const newFinds = new Map<string, string>();

  for (const result of withinLevel(results, mission)) {
    const gained: Record<string, number> = { ...result.collected };
    const finds = climbAt(mission, result.step)?.finds ?? {};

    for (const cell of result.found ?? []) {
      if (!Object.hasOwn(finds, cell)) {
        continue;
      }

      const id = finds[cell];

      if (!alreadyFound.includes(cell) && !newFinds.has(cell)) {
        newFinds.set(cell, id);
      } else if (Object.hasOwn(gained, id)) {
        gained[id] = Math.max(0, gained[id] - 1);
      }
    }

    for (const [id, amount] of Object.entries(gained)) {
      resources[id] = (resources[id] ?? 0) + amount;
    }
  }

  return { resources, newFinds };
}

/**
 * Verbuchte Fundstellen nach dem Lauf. Was nicht ins Lager passte, bleibt im Level und lässt sich
 * später noch einmal holen, sonst wäre ein einmaliges Stück für immer weg.
 */
export function bookedFinds(
  alreadyFound: readonly string[],
  newFinds: ReadonlyMap<string, string>,
  lost: ReadonlyMap<string, number>,
): readonly string[] {
  const missing = new Map(lost);
  const booked = [...alreadyFound];

  for (const [cell, id] of newFinds) {
    const amount = missing.get(id) ?? 0;

    if (amount > 0) {
      missing.set(id, amount - 1);
    } else {
      booked.push(cell);
    }
  }

  return booked;
}
