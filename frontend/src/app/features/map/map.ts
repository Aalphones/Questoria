import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldContext } from '../../models/content.types';
import type { ProgressState } from '../../models/game-state.types';
import { nextWorldStep } from '../../services/next-step.rules';
import { ContentService } from '../../services/content.service';
import { derivedUnlockedTileIds, nodeStates, stageStates } from '../../services/progress.rules';
import { areaBlocker, areaStates, missingText, missionBlocker, missionStates } from '../../services/progression.rules';
import { ProgressService } from '../../services/progress.service';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { Icon } from '../../ui/icon/icon';
import { MainButton } from '../../ui/main-button/main-button';
import { MapCanvas } from '../../ui/map-canvas/map-canvas';
import type { MapCanvasPoint } from '../../ui/map-canvas/map-canvas.types';
import { MapPoint } from '../../ui/map-canvas/map-point/map-point';
import { StockBar } from '../../ui/stock-bar/stock-bar';
import { Toast } from '../../ui/toast/toast';

interface Marker extends MapCanvasPoint {
  readonly name: string;
  readonly target: string | null;
  readonly hint?: string;
}

const MARKER_ICONS = { done: 'check', current: 'next', locked: 'lock' } as const;

@Component({
  selector: 'qst-map',
  imports: [RouterLink, ContentError, GameMenu, Icon, MainButton, MapCanvas, MapPoint, StockBar, Toast],
  templateUrl: './map.html',
  styleUrl: './map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapScreen {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly actions = inject(WorldActions);
  private readonly toast = viewChild(Toast);

  readonly themeId = input.required<string>();
  readonly mapId = input<string>();
  readonly world = input<WorldContext | null>(null);

  private readonly isCompleted = (episodeId: string): boolean =>
    this.progress.isEpisodeCompleted(this.themeId(), episodeId);

  private readonly rules = computed(() => {
    const world = this.world();
    return world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;
  });
  private readonly worldProgress = computed(() => this.progress.worldProgressOf(this.themeId()));
  protected readonly hasBase = computed(() => this.rules()?.base !== undefined);
  protected readonly stock = computed(() => {
    const world = this.world();
    const resources = this.worldProgress().resources;
    if (!world) return [];
    return Object.entries(world.economy?.resource ?? {}).map(([id, resource]) => ({
      id,
      name: resource.name,
      amount: resources[id] ?? 0,
      imageUrl: resource.icon_asset_id ? this.content.assetUrl(world, resource.icon_asset_id) : null,
    }));
  });

  protected readonly map = computed(() => this.world()?.maps.find(({ id }) => id === this.mapId()));
  private readonly overview = computed(() => this.world()?.arc_overview);
  protected readonly tiles = computed(() => {
    const world = this.world();
    const tiles = this.map()?.tiles ?? this.overview()?.tiles ?? [];
    return world ? tiles.map(({ id, row, col, background }) => ({
      id, row, col, url: this.content.assetUrl(world, background),
    })) : [];
  });
  private readonly areaStates = computed(() => {
    const world = this.world();
    const rules = this.rules();
    if (!world) return new Map<string, ProgressState>();
    return rules?.progression
      ? areaStates(world, this.worldProgress(), rules, this.isCompleted)
      : stageStates(world, this.isCompleted);
  });
  private readonly states = computed(() => {
    const map = this.map();
    const rules = this.rules();
    if (!map) return this.areaStates();
    return rules?.progression
      ? missionStates(map, this.worldProgress(), rules, this.isCompleted)
      : nodeStates(map, this.isCompleted, this.areaStates().get(map.id) ?? 'locked');
  });

  protected readonly markers = computed<readonly Marker[]>(() => {
    const map = this.map();
    const nodes = map
      ? map.nodes.map(({ id, tile_id, x, y, name, episode_ref, hint_text }) =>
        ({ id, tile_id, x, y, name, target: episode_ref ?? null, hint: hint_text ?? '' }))
      : (this.overview()?.stages ?? []).map(({ map_id, tile_id, x, y, name }) =>
        ({ id: map_id, tile_id, x, y, name, target: map_id, hint: '' }));

    return nodes.map(({ id, tile_id, x, y, name, target, hint }) => ({
      id, tileId: tile_id, x, y, name, target,
      state: this.states().get(id) ?? 'locked',
      hint,
    }));
  });

  private readonly syncRevealedTiles = effect(() => {
    const world = this.world();
    const markers = this.markers();
    const tiles = this.tiles();
    if (!world || !tiles.length || (this.mapId() !== undefined && !this.map())) return;
    const byTile = new Map<string, ProgressState[]>();
    for (const marker of markers) {
      const states = byTile.get(marker.tileId) ?? [];
      states.push(marker.state);
      byTile.set(marker.tileId, states);
    }
    const derived = derivedUnlockedTileIds(tiles.map(({ id }) => id), byTile);
    untracked(() => this.progress.syncRevealedTiles(this.themeId(), this.mapId() ?? 'arc_overview', derived));
  });

  protected readonly focusId = computed(() => this.markers().find(({ state }) => state === 'current')?.id ?? null);
  protected readonly next = computed(() => {
    const world = this.world();
    return world ? nextWorldStep(world, this.rules(), this.worldProgress(), this.actions.nowMs(), this.isCompleted) : null;
  });
  /** Führt der Weiter-Knopf in die Stadt, merkt sie sich wie der Stadt-Knopf das Gebiet. */
  protected readonly nextParams = computed<Readonly<Record<string, string>> | null>(() => {
    const step = this.next();
    const mapId = this.mapId();
    if (step === null || step.link.at(-1) !== 'base') return null;

    return mapId === undefined ? (step.params ?? null) : { ...step.params, from: mapId };
  });
  protected readonly icons = MARKER_ICONS;
  protected readonly notice = effect(() => {
    const message = this.world()?.releaseNotice;
    const toast = this.toast();
    if (message && toast) untracked(() => toast.show(message));
  });

  protected markerLink(marker: Marker): string[] | null {
    if (marker.state === 'locked' || marker.target === null) return null;
    return ['/theme', this.themeId(), this.map() ? 'episode' : 'map', marker.target];
  }

  protected explain(marker: Marker, toast: Toast): void {
    const world = this.world();
    const rules = this.rules();
    if (!world) return;
    if (marker.state !== 'locked') {
      toast.show(marker.hint ? `${marker.name}. ${marker.hint}` : marker.name);
      return;
    }
    if (rules?.progression && marker.target !== null) {
      const progress = this.worldProgress();
      const missing = this.map()
        ? missionBlocker(progress, rules, marker.target)
        : areaBlocker(progress, rules, marker.target);
      if (missing) {
        toast.show(`${marker.name}. ${missingText(missing, world)}`);
        return;
      }
    }
    const previous = this.markers().find(({ state }) => state === 'current');
    toast.show(previous
      ? `${marker.name} ist noch verschlossen. Spiele zuerst „${previous.name}“.`
      : `${marker.name} ist noch verschlossen.`);
  }
}
