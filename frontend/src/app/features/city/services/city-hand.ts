import { Injectable, computed, inject, signal } from '@angular/core';

import type { DispatchError } from '../../../models/world-actions.types';
import type { BuildingInstance } from '../../../models/world-progress.types';
import {
  buildingImage,
  buildingName,
  buildingSpriteBase,
  placementError,
  placementProblem,
  type BuildOption,
  type PlacedView,
} from '../../../services/base-view.rules';
import { CitySceneService } from '../../../services/city-scene.service';
import type { CityGround } from '../../../services/city-view.rules';
import { nearestPlace, type Cell } from '../../../services/city.rules';
import type { CityGhost } from '../canvas/city-canvas.types';
import { clamp } from '../canvas/city-projection';
import { NOTHING, type CitySelection } from '../city.types';
import { CityFeedback } from './city-feedback';
import { CityRebuild } from './city-rebuild';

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

type HeldSelection = Extract<CitySelection, { kind: 'place' | 'move' | 'unstore' }>;

/** Ob ein Gebäude am Finger hängt. */
export function isHeld(selection: CitySelection): selection is HeldSelection {
  return selection.kind === 'place' || selection.kind === 'move' || selection.kind === 'unstore';
}

/** Was gewählt ist und was am Finger hängt: Setzen, Versetzen und das Errichten selbst. */
@Injectable()
export class CityHand {
  private readonly scene = inject(CitySceneService);
  private readonly feedback = inject(CityFeedback);
  private readonly rebuild = inject(CityRebuild);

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
    if (loaded === null || !isHeld(selection)) return null;
    const { rules, snapshot } = loaded;
    const placed = selection.kind === 'move' ? this.placedOf(selection.id) : null;
    const entry = selection.kind === 'unstore' ? this.storedOf(selection.id) : null;
    const buildingId =
      selection.kind === 'place' ? selection.buildingId : (entry?.buildingId ?? placed?.instance.buildingId);
    if (buildingId === undefined) return null;
    const level = entry?.level ?? placed?.instance.level ?? 1;
    const rule = rules.buildings[buildingId];
    const look =
      placed ??
      (entry === null
        ? this.scene.options().find((option: BuildOption) => option.buildingId === buildingId)
        : {
            width: rule?.width ?? 1,
            height: rule?.height ?? 1,
            name: buildingName(loaded.world, buildingId),
            image: buildingImage(loaded.world, buildingId, level),
          });
    if (look === undefined) return null;
    const { x, y } = selection;
    const { width, height, name, image } = look;
    const candidate = { buildingId, x, y };
    const movingId = placed?.instance.id ?? null;
    // Was aufgestellt wird, verlässt das Inventar und darf dort nicht gegen die Höchstzahl zählen.
    const world =
      entry === null
        ? snapshot.world
        : { ...snapshot.world, stored: snapshot.world.stored?.filter(({ id }) => id !== entry.id) };
    const error = placementError(rules, world, candidate, movingId);

    return {
      x,
      y,
      width,
      height,
      name,
      image,
      spriteBase: buildingSpriteBase(loaded.world, buildingId, level),
      problem: error === null ? null : placementProblem(loaded.world, rules, world, candidate, movingId),
      reason: error === null ? null : shortReason(error, coversRoad(this.scene.ground(), x, y, width, height)),
    };
  });

  placedOf(id: string): PlacedView | null {
    return this.scene.loaded()?.snapshot.placed.find(({ instance }: PlacedView) => instance.id === id) ?? null;
  }

  storedOf(id: string): BuildingInstance | null {
    return this.scene.loaded()?.snapshot.world.stored?.find((entry) => entry.id === id) ?? null;
  }

  /** Nimmt ein Gebäude aus dem Inventar in die Hand. */
  takeStored(id: string, near: Cell): void {
    const loaded = this.scene.loaded();
    const entry = this.storedOf(id);
    if (loaded === null || entry === null) return;
    const cell = nearestPlace(loaded.snapshot.world, loaded.rules, entry, near);
    this.feedback.clear();
    if (cell === null) {
      this.put();
      this.feedback.fail('Dafür ist gerade kein Platz frei.');

      return;
    }
    this.put({ kind: 'unstore', id, ...cell });
    const { width = 1, height = 1 } = loaded.rules.buildings[entry.buildingId] ?? {};
    this.feedback.canvas()?.reveal({ ...cell, columns: width, rows: height });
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
    if (!isHeld(selection)) return;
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
    if (this.rebuild.mode() === 'rebuild' && (selection.kind === 'move' || selection.kind === 'unstore')) {
      this.rebuild.put(selection.id, selection);
      this.put();
    } else if (selection.kind === 'unstore') {
      const { id, x, y } = selection;
      if ((await this.feedback.run({ type: 'place_stored', id, x, y })) !== null) this.put();
    } else if (selection.kind === 'move') {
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
