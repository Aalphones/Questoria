import { Injectable, computed, inject, signal } from '@angular/core';

import type { DispatchError } from '../../../models/world-actions.types';
import {
  buildingSpriteBase,
  placementError,
  placementProblem,
  type BuildOption,
  type PlacedView,
} from '../../../services/base-view.rules';
import { CitySceneService } from '../../../services/city-scene.service';
import type { CityGround } from '../../../services/city-view.rules';
import { nearestPlace, type Cell } from '../../../services/city.rules';
import type { CityGhost } from '../../base/city/city-canvas.types';
import { clamp } from '../../base/city/city-projection';
import { NOTHING, type CitySelection } from '../city.types';
import { CityFeedback } from './city-feedback';

/** Der Grund am Rahmen, in höchstens zwei Wörtern. */
function shortReason(error: DispatchError, isOnRoad: boolean): string {
  switch (error) {
    case 'water':
      return 'Wasser';
    case 'closed_district':
      return 'Zu';
    case 'outside':
    case 'bounds':
      return 'Kein Bauland';
    case 'needs_road':
      return 'Weg fehlt';
    case 'occupied':
      return isOnRoad ? 'Weg' : 'Belegt';
    default:
      return 'Geht nicht';
  }
}

function coversRoad(ground: CityGround | null, x: number, y: number, width: number, height: number): boolean {
  return (ground?.roads ?? []).some((key: string) => {
    const [column = -1, row = -1] = key.split(',').map(Number);

    return column >= x && column < x + width && row >= y && row < y + height;
  });
}

/** Was gewählt ist und was am Finger hängt: Setzen, Versetzen und das Errichten selbst. */
@Injectable()
export class CityHand {
  private readonly scene = inject(CitySceneService);
  private readonly feedback = inject(CityFeedback);

  readonly selection = signal<CitySelection>(NOTHING);
  /** Gebäude, das nach dem Bauen gleich noch einmal angeboten wird. */
  private readonly lastBuilt = signal<string | null>(null);

  readonly again = computed<BuildOption | null>(() => {
    const id = this.lastBuilt();

    return (
      this.scene
        .options()
        .find(({ buildingId, blocker }: BuildOption) => buildingId === id && blocker === null) ?? null
    );
  });

  readonly ghost = computed<CityGhost | null>(() => {
    const selection = this.selection();
    const loaded = this.scene.loaded();
    if (loaded === null || (selection.kind !== 'place' && selection.kind !== 'move')) return null;
    const placed = selection.kind === 'move' ? this.placedOf(selection.id) : null;
    const buildingId = selection.kind === 'place' ? selection.buildingId : placed?.instance.buildingId;
    const look =
      placed ?? this.scene.options().find((option: BuildOption) => option.buildingId === buildingId);
    if (look === undefined || buildingId === undefined) return null;
    const { x, y } = selection;
    const { width, height, name, image } = look;
    const candidate = { buildingId, x, y };
    const movingId = placed?.instance.id ?? null;
    const error = placementError(loaded.rules, loaded.snapshot.world, candidate, movingId);

    return {
      x,
      y,
      width,
      height,
      name,
      image,
      spriteBase: buildingSpriteBase(loaded.world, buildingId, placed?.instance.level ?? 1),
      problem:
        error === null
          ? null
          : placementProblem(loaded.world, loaded.rules, loaded.snapshot.world, candidate, movingId),
      reason: error === null ? null : shortReason(error, coversRoad(this.scene.ground(), x, y, width, height)),
    };
  });

  placedOf(id: string): PlacedView | null {
    return this.scene.loaded()?.snapshot.placed.find(({ instance }: PlacedView) => instance.id === id) ?? null;
  }

  put(selection: CitySelection = NOTHING): void {
    this.selection.set(selection);
  }

  forgetLast(): void {
    this.lastBuilt.set(null);
  }

  /** Legt den Umriss auf den freien Platz, der `near` am nächsten ist. */
  take(buildingId: string, near: Cell): void {
    const loaded = this.scene.loaded();
    if (loaded === null) return;
    const { rules, snapshot } = loaded;
    const probe = { id: '', buildingId, level: 1, x: 0, y: 0 };
    const cell = nearestPlace(snapshot.world, rules, probe, near);
    this.lastBuilt.set(null);
    this.feedback.clear();
    if (cell === null) {
      this.put();
      this.feedback.fail(
        this.scene.hasRoads()
          ? 'Dafür ist gerade kein Platz frei. Ziehe einen neuen Weg oder reiße etwas ab.'
          : 'Dafür ist gerade kein Platz frei. Reiße etwas ab.',
      );

      return;
    }
    this.put({ kind: 'place', buildingId, ...cell });
    const { width = 1, height = 1 } = rules.buildings[buildingId] ?? {};
    this.feedback.canvas()?.reveal({ ...cell, columns: width, rows: height });
  }

  startMove(): void {
    const selection = this.selection();
    const placed = selection.kind === 'building' ? this.placedOf(selection.id) : null;
    if (placed === null) return;
    const { id, x, y } = placed.instance;
    this.feedback.clear();
    this.put({ kind: 'move', id, x, y });
  }

  moveGhost({ x, y }: Cell): void {
    const selection = this.selection();
    const ghost = this.ghost();
    const ground = this.scene.ground();
    if (ghost === null || ground === null || this.feedback.isSaving()) return;
    if (selection.kind !== 'place' && selection.kind !== 'move') return;
    const next = {
      x: clamp(x, 0, ground.columns - ghost.width),
      y: clamp(y, 0, ground.rows - ghost.height),
    };
    if (next.x === selection.x && next.y === selection.y) return;
    this.feedback.clear();
    this.put({ ...selection, ...next });
  }

  /** Erst die Bestätigung bucht ab. */
  async confirm(): Promise<void> {
    const selection = this.selection();
    const ghost = this.ghost();
    if (this.feedback.isSaving() || ghost === null || ghost.problem !== null) return;
    if (selection.kind === 'move') {
      const { id, x, y } = selection;
      if ((await this.feedback.run({ type: 'move_building', id, x, y })) !== null) {
        this.put({ kind: 'building', id });
      }
    } else if (selection.kind === 'place') {
      const { buildingId, x, y } = selection;
      if ((await this.feedback.run({ type: 'build', buildingId, x, y })) === null) return;
      this.put();
      this.lastBuilt.set(buildingId);
    }
  }
}
