import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, type Signal, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { InstalledTheme, WorldContext } from '../models/content.types';
import type { BaseCommand, CityCommand } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import { baseSnapshot, type BaseSnapshot } from './base-view.rules';
import { catalogEntries, cityId, cityOwner, localCityId } from './city-catalog.rules';
import { draftedWorld, type CityDraft } from './city-draft.rules';
import { cellKey, contains, parseCell, translate, type Cell } from './city-land.rules';
import { withShare } from './city-share.rules';
import { surfaceOrder } from './city-surface.rules';
import { cityGround, cityThings, peopleOf, type CityGround, type DistrictView } from './city-view.rules';
import { ContentService } from './content.service';
import { hasIdeas } from './idea.rules';
import { ProgressService } from './progress.service';
import { SavegameService } from './savegame.service';
import { SaveJournal } from './save-journal';
import { WorldActions } from './world-actions';

const CLOCK_INTERVAL_MS = 5000;
const LOAD_BATCH_SIZE = 8;

export interface LoadedCity {
  readonly world: WorldContext;
  readonly rules: WorldRules;
  readonly snapshot: BaseSnapshot;
  readonly origin: Cell;
}

interface CitySource {
  readonly themeId: Signal<string>;
  readonly world: Signal<WorldContext | null>;
}

function sameContent(one: unknown, other: unknown): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

@Injectable()
export class CitySceneService {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly saves = inject(SavegameService);
  private readonly journal = inject(SaveJournal);
  private readonly actions = inject(WorldActions);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly destroy = inject(DestroyRef);

  private readonly source = signal<CitySource | null>(null);
  private readonly contexts = signal<readonly WorldContext[]>([]);
  private readonly unavailable = signal<readonly InstalledTheme[]>([]);
  private readonly galaxySlots = signal<ReadonlyMap<string, number>>(new Map());
  private readonly now = signal(this.actions.nowMs());
  private readonly pending = signal(true);
  readonly missed = signal(false);
  readonly loading = this.pending.asReadonly();
  readonly draft = signal<CityDraft>(new Map());

  private readonly clock = effect((onCleanup) => {
    const timer = this.window?.setInterval(() => this.refresh(), CLOCK_INTERVAL_MS);
    onCleanup(() => this.window?.clearInterval(timer));
  });

  private readonly views = computed(() => {
    const scope = this.journal.scope();
    const anchor = this.source()?.world() ?? null;
    const contexts = anchor === null ? this.contexts() : [anchor, ...this.contexts().filter(
      ({ world_id }) => world_id !== anchor.world_id,
    )];
    const draft = this.draft();
    return contexts.flatMap((world): LoadedCity[] => {
      const own = this.content.rulesFor(world.world_id, world.release_id);
      if (own?.base === undefined) return [];
      const saved = this.progress.worldProgressOf(world.world_id);
      if (saved.releaseId !== null && saved.releaseId !== world.release_id) return [];
      const neighbourhood = scope === null ? own : this.journal.inCity(scope, world.world_id, own);
      const rules = {
        ...neighbourhood,
        neighbourhood: (neighbourhood.neighbourhood ?? []).map((neighbour) => {
          const other = contexts.find(({ world_id }) => world_id === neighbour.worldId);
          if (other === undefined || this.progress.worldProgressOf(other.world_id).releaseId !== other.release_id) {
            const { share } = neighbour;
            return { ...neighbour, share: { ...share, land: [], closed: [...share.land, ...share.closed] } };
          }
          const otherRules = this.content.rulesFor(other.world_id, other.release_id);
          if (draft.size === 0 || otherRules === undefined) return neighbour;
          const projected = draftedWorld(this.progress.worldProgressOf(other.world_id), this.draftFor(other.world_id, draft));
          // Ob dort ein Bereich wirkt, hängt an den Bewohnern der ganzen Stadt.
          const cityRules = scope === null ? otherRules : this.journal.inCity(scope, other.world_id, otherRules);
          return { ...neighbour, share: withShare(projected, cityRules).city?.share ?? neighbour.share };
        }),
      };
      const progress = draftedWorld(saved, this.draftFor(world.world_id, draft));
      const snapshot = baseSnapshot(world, rules, progress, this.now());
      const origin = parseCell(saved.city?.origin ?? '') ?? { x: 0, y: 0 };
      return snapshot === null ? [] : [{ world, rules, snapshot, origin }];
    });
  });

  readonly loaded = computed(() => this.worldOf(this.source()?.themeId() ?? '') ?? this.views()[0] ?? null);
  readonly worlds = computed(() => this.views().filter(({ world, snapshot }) =>
    world.world_id === this.loaded()?.world.world_id || snapshot.world.city !== undefined,
  ));
  readonly people = computed(() => {
    const loaded = this.loaded();
    return loaded === null ? null : peopleOf(loaded.rules, loaded.snapshot.world);
  });
  readonly options = computed(() => this.worlds().flatMap(({ world, rules, snapshot }) =>
    catalogEntries(world, rules, snapshot),
  ));
  readonly unlockedAt = signal<ReadonlyMap<string, number>>(new Map());
  private readonly rememberUnlocks = effect(() => {
    const scope = this.journal.scope();
    const options = this.options();
    if (scope === null || this.loading()) return;
    const key = `questoria.city-unlocks.v1.${scope.account}.${scope.profile}`;
    try {
      const storage = this.window?.localStorage;
      const value: unknown = JSON.parse(storage?.getItem(key) ?? '{}');
      const seen = new Map(Object.entries(value !== null && typeof value === 'object' ? value : {})
        .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])));
      const now = this.actions.nowMs();
      let changed = false;
      for (const { id, unlocked } of options) {
        if (!unlocked) changed = seen.delete(id) || changed;
        else if (!seen.has(id)) {
          seen.set(id, now);
          changed = true;
        }
      }
      if (changed) storage?.setItem(key, JSON.stringify(Object.fromEntries(seen)));
      this.unlockedAt.set(seen);
    } catch {
      // Das Bauen bleibt auch mit blockiertem Browserspeicher möglich.
    }
  });
  readonly hasRoads = computed(() => this.worlds().some(({ rules, snapshot }) =>
    rules.base?.city !== undefined || snapshot.world.city !== undefined,
  ));
  readonly offersIdeas = computed(() => {
    const loaded = this.loaded();
    return loaded !== null && hasIdeas(loaded.rules);
  });
  readonly ground = computed(() => this.mapGround(), { equal: sameContent });
  readonly things = computed(() => this.worlds().flatMap(({ world, rules, snapshot, origin }) =>
    cityThings(world, rules, snapshot).map((thing) => ({
      ...translate(thing, origin),
      id: cityId(world.world_id, thing.id),
      image: this.asset(world, thing.image),
      readyImage: this.asset(world, thing.readyImage),
    })),
  ), { equal: sameContent });

  bind(themeId: Signal<string>, world: Signal<WorldContext | null>): void {
    this.source.set({ themeId, world });
  }

  refresh(): void {
    this.now.set(this.actions.nowMs());
  }

  worldOf(worldId: string): LoadedCity | null {
    return this.views().find(({ world }) => world.world_id === worldId) ?? null;
  }

  placedOf(id: string) {
    return this.worldOf(cityOwner(id))?.snapshot.placed.find(({ instance }) => instance.id === localCityId(id)) ?? null;
  }

  storedOf(id: string) {
    return this.worldOf(cityOwner(id))?.snapshot.world.stored?.find((entry) => entry.id === localCityId(id)) ?? null;
  }

  draftFor(worldId: string, draft = this.draft()): CityDraft {
    return new Map([...draft].flatMap(([id, spot]): [string, Cell | null][] =>
      cityOwner(id) === worldId ? [[localCityId(id), spot]] : [],
    ));
  }

  districtAt(cell: Cell): DistrictView | null {
    const districts = this.ground()?.districts.filter((district) => contains(district, cell)) ?? [];
    return districts.find(({ isOpen }) => isOpen) ?? districts[0] ?? null;
  }

  asset(world: WorldContext, image: string | undefined): string | undefined {
    return image === undefined ? undefined : this.content.assetUrl(world, image);
  }

  local({ origin }: LoadedCity, { x, y }: Cell): Cell {
    return { x: x - origin.x, y: y - origin.y };
  }

  /** Rechnet vor einem Stadtzug die Produktion aller erreichbaren Welten ab. */
  async dispatch(worldId: string, ...commands: readonly (BaseCommand | CityCommand)[]) {
    const scope = this.journal.scope();
    const worlds = this.worlds();
    if (this.loading() || !worlds.some(({ world }) => world.world_id === worldId)) return null;
    for (const { world } of worlds) {
      if (scope === null || !this.journal.isCurrent(scope) || this.destroy.destroyed) return null;
      const settled = await this.actions.dispatch(world.world_id, { type: 'settle' });
      if (!settled.ok && world.world_id === worldId) return settled;
    }
    if (scope === null || !this.journal.isCurrent(scope) || this.destroy.destroyed) return null;
    return this.actions.dispatch(worldId, ...commands);
  }

  async enter(anchorId: string): Promise<number> {
    const scope = this.journal.scope();
    const anchor = this.source()?.world() ?? null;
    if (scope === null) return 0;
    this.pending.set(true);
    this.missed.set(false);
    const active = () => !this.destroy.destroyed && this.journal.isCurrent(scope) &&
      this.source()?.themeId() === anchorId;
    try {
      const { installed_themes } = await firstValueFrom(this.content.getCityThemes()).catch(() => {
        this.missed.set(true);
        return { installed_themes: [] };
      });
      const entries = installed_themes.filter(({ world_id, has_base }) => world_id !== anchorId && has_base !== false);
      const loaded = anchor === null ? [] : [anchor];
      const missing: InstalledTheme[] = [];
      for (let index = 0; index < entries.length && active(); index += LOAD_BATCH_SIZE) {
        await Promise.all(entries.slice(index, index + LOAD_BATCH_SIZE).map(async (entry) => {
          const saved = this.progress.worldProgressOf(entry.world_id);
          const release_id = saved.releaseId ?? entry.release_id;
          try {
            const world = await firstValueFrom(this.content.cityWorld({ world_id: entry.world_id, release_id }));
            if (this.content.rulesFor(world.world_id, world.release_id)?.base !== undefined) loaded.push(world);
          } catch {
            if (entry.has_base === true || saved.city !== undefined) missing.push(entry);
          }
        }));
      }
      if (!active()) return 0;
      this.galaxySlots.set(new Map(installed_themes.flatMap(({ world_id, galaxy_slot }): [string, number][] =>
        galaxy_slot === null ? [] : [[world_id, galaxy_slot]],
      )));
      this.contexts.set(loaded);
      this.unavailable.set([...missing]);
      this.missed.update((wasIncomplete) => wasIncomplete || missing.length > 0);

      let stored = 0;
      const ordered = loaded.sort((one, other) => Number(other.world_id === anchorId) - Number(one.world_id === anchorId)
        || one.world_id.localeCompare(other.world_id));
      for (const { world_id, release_id } of ordered) {
        if (!active()) return stored;
        const progress = this.progress.worldProgressOf(world_id);
        if (progress.releaseId === null) {
          await this.actions.dispatch(world_id, { type: 'visited', releaseId: release_id, episodeId: null, nodeId: null });
        }
        if (!active()) return stored;
        const joined = await this.actions.dispatch(world_id, { type: 'join_city' });
        if (!joined.ok) {
          this.missed.set(true);
          const entry = entries.find((candidate) => candidate.world_id === world_id);
          if (entry !== undefined && this.progress.worldProgressOf(world_id).city === undefined) missing.push(entry);
        }
      }
      this.unavailable.set([...missing]);
      // Erst wenn jeder bekannte Block liegt, können Gebäude zuverlässig als heimatlos erkannt werden.
      if (!this.missed()) {
        for (const { world_id } of ordered) {
          if (!active()) return stored;
          const result = await this.actions.dispatch(world_id, { type: 'tidy_city' });
          if (result.ok) {
            for (const effect of result.effects) {
              if (effect.type === 'buildings_stored') stored += effect.instanceIds.length;
            }
          }
        }
      }
      return stored;
    } finally {
      if (active()) {
        this.refresh();
        this.pending.set(false);
      }
    }
  }

  private mapGround(): CityGround | null {
    const worlds = this.worlds();
    const parts = worlds.flatMap(({ world, rules, snapshot, origin }) => {
      const ground = cityGround(world, rules, snapshot.world);
      return ground === null ? [] : [{ world, origin, ground }];
    });
    const ranked = surfaceOrder(parts.map((part) => {
      const { world } = part;
      const city = world.base_id === undefined ? undefined : world.economy?.base[world.base_id]?.city;
      return {
        ...part,
        worldId: world.world_id,
        hashes: world.cityTextureHashes ?? {},
        galaxySlot: this.galaxySlots().get(world.world_id) ?? Number.MAX_SAFE_INTEGER,
        hasAuthoredWater: (city?.water?.length ?? 0) > 0,
      };
    }));
    const first = ranked[0];
    if (first === undefined) return null;
    const surfaceFamilies = ranked.map(({ world, ground }) => ({
      groundImage: this.asset(world, ground.groundImage),
      roadImage: this.asset(world, ground.roadImage),
      waterImage: this.asset(world, ground.waterImage),
      shoreImage: this.asset(world, ground.shoreImage),
    }));
    const family = surfaceFamilies[0];
    const mapAreas = (key: 'water' | 'paved' | 'rocks') =>
      parts.flatMap(({ origin, ground }) => (ground[key] ?? []).map((area) => translate(area, origin)));
    const mapRoads = (key: 'roads' | 'fixedRoads') => [...new Set(parts.flatMap(({ origin, ground }) =>
      ground[key].flatMap((road) => {
        const cell = parseCell(road);
        return cell === null ? [] : [cellKey(cell.x + origin.x, cell.y + origin.y)];
      }),
    ))];
    const districts: DistrictView[] = parts.flatMap(({ world, origin, ground }) =>
      ground.districts.map((district) => ({
        ...translate(district, origin), id: cityId(world.world_id, district.id), worldId: world.world_id,
      })),
    );
    let right = Math.max(0, ...districts.map(({ x, columns }) => x + columns));
    for (const entry of [...this.unavailable()].sort((one, other) => one.world_id.localeCompare(other.world_id))) {
      const saved = this.progress.worldProgressOf(entry.world_id).city?.share;
      const areas = saved === undefined ? [{ x: right, y: 0, columns: 4, rows: 4 }] : [...saved.land, ...saved.closed];
      districts.push(...areas.map((area, index): DistrictView => ({
        ...area,
        id: cityId(entry.world_id, `unavailable:${index}`),
        worldId: entry.world_id,
        name: entry.title,
        isOpen: false,
        isForSale: false,
        isUnavailable: true,
      })));
      right = Math.max(right, ...areas.map(({ x, columns }) => x + columns));
    }
    const blocks = worlds.flatMap(({ snapshot, rules, origin }) => {
      const { share } = snapshot.world.city ?? {};
      if (share === undefined) return rules.base === undefined ? [] : [{
        ...origin, columns: rules.base.width, rows: rules.base.height,
      }];
      const land = [...share.land, ...share.closed];
      if (land.length === 0) return [];
      const x = Math.min(...land.map((area) => area.x));
      const y = Math.min(...land.map((area) => area.y));
      return [{
        x, y,
        columns: Math.max(...land.map((area) => area.x + area.columns)) - x,
        rows: Math.max(...land.map((area) => area.y + area.rows)) - y,
      }];
    });
    const water = mapAreas('water');
    const areas = [...districts, ...blocks, ...water];
    return {
      ...first.ground,
      groundImage: family?.groundImage,
      roadImage: family?.roadImage,
      waterImage: family?.waterImage,
      shoreImage: family?.shoreImage,
      surfaceFamilies,
      waterDetails: first.ground.waterDetails.map((detail) => ({
        ...detail, image: this.content.assetUrl(first.world, detail.image),
      })),
      columns: Math.max(...areas.map(({ x, columns }) => x + columns)),
      rows: Math.max(...areas.map(({ y, rows }) => y + rows)),
      minX: Math.min(0, ...areas.map(({ x }) => x)),
      minY: Math.min(0, ...areas.map(({ y }) => y)),
      water,
      rocks: mapAreas('rocks'),
      paved: mapAreas('paved'),
      roads: mapRoads('roads'),
      fixedRoads: mapRoads('fixedRoads'),
      districts,
    };
  }
}
