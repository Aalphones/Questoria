import { Injectable, computed, inject, signal } from '@angular/core';

import type { DispatchError } from '../../../models/world-actions.types';
import type { BuildingInstance } from '../../../models/world-progress.types';
import {
  buildingImage,
  buildingName,
  buildingSpriteBase,
  placementError,
  placementProblem,
} from '../../../services/base-view.rules';
import { cityOwner, localCityId } from '../../../services/city-catalog.rules';
import { translate } from '../../../services/city-land.rules';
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
    case 'rock':
      return 'Felsen';
    case 'needs_water':
      return 'Wasser fehlt';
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

  readonly again = computed(() => {
    const id = this.lastBuilt();

    return (
      this.scene
        .options()
        .find((entry) => entry.id === id && entry.blocker === null) ?? null
    );
  });

  readonly ghost = computed<CityGhost | null>(() => {
    const selection = this.selection();
    if (!isHeld(selection)) return null;
    const ref = selection.kind === 'place' ? selection.buildingId : selection.id;
    const loaded = this.scene.worldOf(cityOwner(ref));
    if (loaded === null) return null;
    const { rules, snapshot } = loaded;
    const placed = selection.kind === 'move' ? this.placedOf(selection.id) : null;
    const entry = selection.kind === 'unstore' ? this.storedOf(selection.id) : null;
    const buildingId =
      selection.kind === 'place' ? localCityId(selection.buildingId) : (entry?.buildingId ?? placed?.instance.buildingId);
    if (buildingId === undefined) return null;
    const level = entry?.level ?? placed?.instance.level ?? 1;
    const rule = rules.buildings[buildingId];
    const look =
      placed ??
      (entry === null
        ? this.scene.options().find((option) => option.id === ref)
        : {
            width: rule?.width ?? 1,
            height: rule?.height ?? 1,
            name: buildingName(loaded.world, buildingId),
            image: buildingImage(loaded.world, buildingId, level),
          });
    if (look === undefined) return null;
    const { x, y } = selection;
    const { width, height, name, image } = look;
    const candidate = { buildingId, ...this.scene.local(loaded, selection) };
    const movingId = placed?.instance.id ?? null;
    // Was aufgestellt wird, verlässt das Inventar und darf dort nicht gegen die Höchstzahl zählen.
    const world =
      entry === null
        ? snapshot.world
        : { ...snapshot.world, stored: snapshot.world.stored?.filter(({ id }) => id !== entry.id) };
    const error = placementError(rules, world, candidate, movingId);
    const area = rule?.levels[level - 1]?.area;

    return {
      x,
      y,
      width,
      height,
      name,
      image: this.scene.asset(loaded.world, image),
      spriteBase: buildingSpriteBase(loaded.world, buildingId, level),
      area: area === undefined ? null : { radius: area.radius, percent: area.production_percent },
      problem: error === null ? null : placementProblem(loaded.world, rules, world, candidate, movingId),
      reason: error === null ? null : shortReason(error, coversRoad(this.scene.ground(), x, y, width, height)),
    };
  });

  placedOf = (id: string) => this.scene.placedOf(id);
  storedOf = (id: string): BuildingInstance | null => this.scene.storedOf(id);

  /** Nimmt ein Gebäude aus dem Inventar in die Hand. */
  takeStored(id: string, near: Cell): void {
    const loaded = this.scene.worldOf(cityOwner(id));
    const entry = this.storedOf(id);
    if (loaded === null || entry === null) return;
    const local = nearestPlace(loaded.snapshot.world, loaded.rules, entry, this.scene.local(loaded, near));
    this.feedback.clear();
    if (local === null) {
      this.put();
      this.feedback.fail('Dafür ist gerade kein Platz frei.');

      return;
    }
    const cell = translate(local, loaded.origin);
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
  take(id: string, near: Cell): void {
    const loaded = this.scene.worldOf(cityOwner(id));
    if (loaded === null) return;
    const { rules, snapshot } = loaded;
    const buildingId = localCityId(id);
    const probe = { id: '', buildingId, level: 1, x: 0, y: 0 };
    const local = nearestPlace(snapshot.world, rules, probe, this.scene.local(loaded, near));
    this.lastBuilt.set(null);
    this.feedback.clear();
    if (local === null) {
      this.put();
      this.feedback.fail(
        this.scene.hasRoads()
          ? 'Dafür ist gerade kein Platz frei. Ziehe einen neuen Weg oder reiße etwas ab.'
          : 'Dafür ist gerade kein Platz frei. Reiße etwas ab.',
      );

      return;
    }
    const cell = translate(local, loaded.origin);
    this.put({ kind: 'place', buildingId: id, ...cell });
    const { width = 1, height = 1 } = rules.buildings[buildingId] ?? {};
    this.feedback.canvas()?.reveal({ ...cell, columns: width, rows: height });
  }

  startMove(): void {
    const selection = this.selection();
    const thing = selection.kind === 'building' ? this.scene.things().find(({ id }) => id === selection.id) : undefined;
    if (thing === undefined) return;
    const { id, x, y } = thing;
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
      x: clamp(x, ground.minX ?? 0, ground.columns - ghost.width),
      y: clamp(y, ground.minY ?? 0, ground.rows - ghost.height),
    };
    if (next.x === selection.x && next.y === selection.y) return;
    this.feedback.clear();
    this.put({ ...selection, ...next });
  }

  /** Erst die Bestätigung bucht ab. */
  async confirm(): Promise<void> {
    const selection = this.selection();
    const ghost = this.ghost();
    if (this.feedback.isSaving() || ghost === null || ghost.problem !== null || !isHeld(selection)) return;
    const ref = selection.kind === 'place' ? selection.buildingId : selection.id;
    const worldId = cityOwner(ref);
    const loaded = this.scene.worldOf(worldId);
    if (loaded === null) return;
    const { x, y } = this.scene.local(loaded, selection);
    if (this.rebuild.mode() === 'rebuild' && (selection.kind === 'move' || selection.kind === 'unstore')) {
      this.rebuild.put(selection.id, { x, y });
      this.put();
    } else if (selection.kind === 'unstore') {
      if ((await this.feedback.runFor(worldId, { type: 'place_stored', id: localCityId(ref), x, y })) !== null) this.put();
    } else if (selection.kind === 'move') {
      if ((await this.feedback.runFor(worldId, { type: 'move_building', id: localCityId(ref), x, y })) !== null) {
        this.put({ kind: 'building', id: ref });
      }
    } else if (selection.kind === 'place') {
      if ((await this.feedback.runFor(worldId, { type: 'build', buildingId: localCityId(ref), x, y })) === null) return;
      this.put();
      this.lastBuilt.set(ref);
    }
  }
}
