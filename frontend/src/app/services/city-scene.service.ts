import { DOCUMENT } from '@angular/common';
import { Injectable, type Signal, computed, effect, inject, signal } from '@angular/core';

import type { WorldContext } from '../models/content.types';
import type { WorldRules } from '../models/world-actions.types';
import { baseSnapshot, buildOptions, type BaseSnapshot, type BuildOption } from './base-view.rules';
import {
  cityGround,
  cityThings,
  peopleOf,
  type CityGround,
  type CityThing,
  type PeopleView,
} from './city-view.rules';
import { draftedWorld, type CityDraft } from './city-draft.rules';
import { ContentService } from './content.service';
import { hasIdeas } from './idea.rules';
import { ProgressService } from './progress.service';
import { SaveJournal } from './save-journal';
import { WorldActions } from './world-actions';

/** Wie oft die Anzeige die Produktion nachrechnet. Gespeichert wird dabei nichts. */
const CLOCK_INTERVAL_MS = 5000;

export interface LoadedCity {
  readonly world: WorldContext;
  readonly rules: WorldRules;
  readonly snapshot: BaseSnapshot;
}

interface CitySource {
  readonly themeId: Signal<string>;
  readonly world: Signal<WorldContext | null>;
}

/** Die Uhr rechnet alle paar Sekunden nach. Kommt dasselbe heraus, zeichnet die Stadt nicht neu. */
function hasSameContent(one: unknown, other: unknown): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** Setzt aus Welt, Regeln und Spielstand zusammen, was die Stadt zeigt. */
@Injectable()
export class CitySceneService {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly journal = inject(SaveJournal);
  private readonly actions = inject(WorldActions);
  private readonly window = inject(DOCUMENT).defaultView;

  private readonly source = signal<CitySource | null>(null);
  private readonly now = signal(this.actions.nowMs());
  /** Ein laufender Umbau liegt über dem Stand. */
  readonly draft = signal<CityDraft>(new Map());

  private readonly clock = effect((onCleanup: (cleanup: () => void) => void) => {
    const timer = this.window?.setInterval(() => this.refresh(), CLOCK_INTERVAL_MS);
    onCleanup(() => this.window?.clearInterval(timer));
  });

  readonly loaded = computed<LoadedCity | null>(() => {
    const source = this.source();
    const world = source?.world() ?? null;
    if (source === null || world === null) return null;
    const scope = this.journal.scope();
    const own = this.content.rulesFor(world.world_id, world.release_id);
    const rules = own === undefined || scope === null ? own : this.journal.inCity(scope, world.world_id, own);
    if (rules?.base === undefined) return null;
    const progress = draftedWorld(this.progress.worldProgressOf(source.themeId()), this.draft());
    const snapshot = baseSnapshot(world, rules, progress, this.now());

    return snapshot === null ? null : { world, rules, snapshot };
  });

  readonly ground = computed<CityGround | null>(
    () => {
      const loaded = this.loaded();

      return loaded === null ? null : cityGround(loaded.world, loaded.rules, loaded.snapshot.world);
    },
    { equal: hasSameContent },
  );
  readonly things = computed<readonly CityThing[]>(
    () => {
      const loaded = this.loaded();

      return loaded === null ? [] : cityThings(loaded.world, loaded.rules, loaded.snapshot);
    },
    { equal: hasSameContent },
  );
  readonly people = computed<PeopleView | null>(() => {
    const loaded = this.loaded();

    return loaded === null ? null : peopleOf(loaded.rules, loaded.snapshot.world);
  });
  readonly options = computed<readonly BuildOption[]>(() => {
    const loaded = this.loaded();

    return loaded === null ? [] : buildOptions(loaded.world, loaded.rules, loaded.snapshot);
  });
  readonly hasRoads = computed<boolean>(() => this.loaded()?.rules.base?.city !== undefined);
  readonly offersIdeas = computed<boolean>(() => {
    const loaded = this.loaded();

    return loaded !== null && hasIdeas(loaded.rules);
  });

  bind(themeId: Signal<string>, world: Signal<WorldContext | null>): void {
    this.source.set({ themeId, world });
  }

  refresh(): void {
    this.now.set(this.actions.nowMs());
  }

  /**
   * Gibt der Welt beim Öffnen ihren Platz in der Stadt, rechnet ab und räumt auf. Rückgabe: wie
   * viele Gebäude dabei ins Lager gewandert sind. Eine Absage lässt die Stadt, wie sie ist.
   */
  async enter(themeId: string): Promise<number> {
    let stored = 0;
    for (const type of ['join_city', 'settle', 'tidy_city'] as const) {
      const result = await this.actions.dispatch(themeId, { type });
      if (!result.ok) continue;
      for (const effect of result.effects) {
        if (effect.type === 'buildings_stored') stored += effect.instanceIds.length;
      }
    }
    this.refresh();

    return stored;
  }
}
