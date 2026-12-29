import { Injectable, inject, signal } from '@angular/core';

import { leaveText } from '../../../services/city-view.rules';
import { CitySceneService } from '../../../services/city-scene.service';
import { draftMoves, type CityDraft } from '../../../services/city-draft.rules';
import { isNeeded, type Cell } from '../../../services/city.rules';
import { ProgressService } from '../../../services/progress.service';
import { CityFeedback } from './city-feedback';

/** Wobei die Stadt gerade ist: ansehen und bauen, umbauen oder abreißen. */
export type CityMode = 'look' | 'rebuild' | 'demolish';

/** Umbau mit Rückgängig und Speichern. Bis zum Speichern lebt er nur als Entwurf über dem Stand. */
@Injectable()
export class CityRebuild {
  private readonly scene = inject(CitySceneService);
  private readonly feedback = inject(CityFeedback);
  private readonly progress = inject(ProgressService);

  readonly mode = signal<CityMode>('look');

  start(mode: CityMode): void {
    this.scene.draft.set(new Map());
    this.mode.set(mode);
  }

  /** Verwirft den Entwurf, der Stand bleibt wie vor dem Umbau. */
  leave(): void {
    this.start('look');
  }

  put(id: string, spot: Cell): void {
    this.change(id, { x: spot.x, y: spot.y });
  }

  /** Legt im Entwurf ins Inventar, was die Karte verlassen darf. Alles Weitere prüft das Speichern. */
  store(id: string): boolean {
    const loaded = this.scene.loaded();
    const building = loaded?.snapshot.world.base.buildings.find((entry) => entry.id === id);
    if (loaded === null || building === undefined) return false;
    const { world } = loaded.snapshot;
    const count = world.base.buildings.filter(({ buildingId }) => buildingId === building.buildingId).length;
    if (isNeeded(loaded.rules, building.buildingId, count - 1)) {
      this.feedback.fail('Das bleibt stehen. Du brauchst es auf deinem Weg durch die Welt.');

      return false;
    }
    const order = Object.hasOwn(world.orders, id) ? world.orders[id] : undefined;
    if (order !== undefined && order.readyAtMs > loaded.snapshot.nowMs) {
      this.feedback.fail(leaveText('occupied'));

      return false;
    }
    this.change(id, null);

    return true;
  }

  async save(themeId: string): Promise<void> {
    if (this.feedback.isSaving()) return;
    const actual = this.progress.worldProgressOf(themeId);
    const { moves, store, place } = draftMoves(actual, this.scene.draft());
    if (moves.length + store.length + place.length === 0) {
      this.leave();

      return;
    }
    // Der Zug wird auf dem Stand ohne Entwurf geprüft, sonst rechneten Anzeige und Meldung doppelt.
    const draft = this.scene.draft();
    this.scene.draft.set(new Map());
    if ((await this.feedback.run({ type: 'rearrange', moves, store, place })) === null) this.scene.draft.set(draft);
    else this.mode.set('look');
  }

  private change(id: string, spot: Cell | null): void {
    this.scene.draft.update((draft: CityDraft) => new Map([...draft, [id, spot]]));
  }
}
