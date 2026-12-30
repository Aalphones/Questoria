import type { StepResult } from '../models/game-state.types';
import type { ClimbRule, MissionRule } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';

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

/** Alle Knöpfe einer Mission laut Leveldaten. Zahnräder und andere Fundstücke gehören nicht dazu. */
export function buttonsOf(mission: MissionRule | undefined): readonly string[] {
  const cells = Object.values(mission?.climbs ?? {}).flatMap(
    ({ buttons }: ClimbRule) => buttons ?? [],
  );

  return [...new Set(cells)];
}

/**
 * Berührte Knöpfe einer Mission aus früheren Läufen und diesen Ergebnissen. Ältere Stände kennen nur
 * die eingelagerten Funde, sie zählen mit.
 */
export function touchedButtons(
  world: WorldProgress,
  episodeId: string,
  mission: MissionRule | undefined,
  results: readonly StepResult[] = [],
): readonly string[] {
  const touched = new Set([
    ...(world.touchedButtons?.[episodeId] ?? []),
    ...(world.foundButtons[episodeId] ?? []),
    ...results.flatMap(({ found }: StepResult) => found ?? []),
  ]);

  return buttonsOf(mission).filter((cell: string) => touched.has(cell));
}

/** Hat dieser Lauf jedes Level mit Fäden mindestens einmal leer gesammelt? */
export function hasAllThreads(results: readonly StepResult[]): boolean {
  const steps = new Map<number, boolean>();

  for (const { step, allThreads } of results) {
    if (allThreads !== undefined) {
      steps.set(step, allThreads || steps.get(step) === true);
    }
  }

  return steps.size > 0 && [...steps.values()].every(Boolean);
}

/** Nur was der Content an diesem Schritt hergibt, höchstens so viel, wie das Level enthält. */
export function withinLevel(
  results: readonly StepResult[],
  mission: MissionRule | undefined,
): readonly StepResult[] {
  return results.map((result: StepResult): StepResult => {
    const climb = climbAt(mission, result.step);
    const runners = mission?.runnerLoot ?? {};
    const runner = Object.hasOwn(runners, result.step) ? runners[result.step] : undefined;
    let remaining = runner?.total ?? 0;
    const collected: Record<string, number> = {};

    for (const [id, amount] of Object.entries(result.collected)) {
      if (climb !== undefined && Object.hasOwn(climb.loot, id)) {
        collected[id] = Math.min(amount, climb.loot[id]);
      } else if (runner && Object.hasOwn(runner.loot, id)) {
        const capped = Math.min(amount, runner.loot[id], remaining);
        collected[id] = capped;
        remaining -= capped;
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
