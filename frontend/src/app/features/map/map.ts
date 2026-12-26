import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldContext } from '../../models/content.types';
import type { ProgressState } from '../../models/game-state.types';
import { nextWorldStep } from '../../services/next-step.rules';
import { ContentService } from '../../services/content.service';
import {
  derivedUnlockedTileIds,
  isOptionalMission,
  missionsOf,
  nodeStates,
  stageStates,
} from '../../services/progress.rules';
import { areaBlocker, areaStates, missingText, missionBlocker, missionStates } from '../../services/progression.rules';
import { ProgressService } from '../../services/progress.service';
import { MAX_STARS } from '../../services/star.rules';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { Icon } from '../../ui/icon/icon';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { MainButton } from '../../ui/main-button/main-button';
import { MapCanvas } from '../../ui/map-canvas/map-canvas';
import type { MapCanvasPoint } from '../../ui/map-canvas/map-canvas.types';
import { MapPoint } from '../../ui/map-canvas/map-point/map-point';
import { StarRow } from '../../ui/star-row/star-row';
import { StockBar } from '../../ui/stock-bar/stock-bar';
import { Toast } from '../../ui/toast/toast';
import { DiscoveryDialog, type DiscoveryScene } from './discovery-dialog/discovery-dialog';

interface Marker extends MapCanvasPoint {
  readonly name: string;
  readonly imageUrl: string | null;
  readonly target: string | null;
  readonly hint?: string;
  /** Freiwilliger Ort, ohne Folgen für den Weg durch die Geschichte. */
  readonly isOptional: boolean;
  /** `null` ohne Wertung oder solange der Ort verschlossen ist. */
  readonly stars: number | null;
}

interface DiscoveryMark extends MapCanvasPoint {
  readonly scene: DiscoveryScene;
  readonly imageUrl: string;
}

/** Zwischenstand einer Gruppe von Missionen, Hauptweg und freiwillige getrennt. */
interface MissionTally {
  readonly done: number;
  readonly total: number;
  readonly stars: number;
  readonly maxStars: number;
}

function tallyText(label: string, { done, total, stars, maxStars }: MissionTally): string {
  const missions = `${label}: ${done} von ${total} geschafft`;

  return maxStars === 0 ? `${missions}.` : `${missions}, ${stars} von ${maxStars} Sternen.`;
}

const MARKER_ICONS = { done: 'check', current: 'next', locked: 'lock' } as const;
/** Zwei Sätze mit Zahlen brauchen länger als ein Ortsname. */
const TALLY_MILLISECONDS = 6000;

@Component({
  selector: 'qst-map',
  imports: [
    RouterLink,
    ContentError,
    DiscoveryDialog,
    GameMenu,
    Icon,
    ImageSlot,
    MainButton,
    MapCanvas,
    MapPoint,
    NgTemplateOutlet,
    StarRow,
    StockBar,
    Toast,
  ],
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
    const world = this.world();
    const map = this.map();
    const rules = this.rules();
    if (!world || !map) return this.areaStates();
    return rules?.progression
      ? missionStates(map, this.worldProgress(), rules, this.isCompleted)
      : nodeStates(world, map, this.isCompleted, this.areaStates().get(map.id) ?? 'locked');
  });

  /** Auf einer Gebietskarte zählt das Gebiet, in der Übersicht die ganze Welt. */
  protected readonly tallies = computed<{ main: MissionTally; optional: MissionTally } | null>(() => {
    const world = this.world();
    if (!world) return null;
    const map = this.map();
    const missions = (map ? [map] : world.maps).flatMap(missionsOf);
    const tally = (ids: readonly string[]): MissionTally => {
      const rated = ids.filter((id: string) => this.isRated(id));

      return {
        done: ids.filter(this.isCompleted).length,
        total: ids.length,
        stars: rated.reduce((sum: number, id: string) => sum + this.starsOf(id), 0),
        maxStars: rated.length * MAX_STARS,
      };
    };
    const main = tally(missions.filter((id: string) => !isOptionalMission(world, id)));
    const optional = tally(missions.filter((id: string) => isOptionalMission(world, id)));

    return main.maxStars + optional.maxStars === 0 ? null : { main, optional };
  });
  protected readonly tallyText = computed<string>(() => {
    const tallies = this.tallies();
    if (tallies === null) return '';

    return [
      tallyText('Hauptmissionen', tallies.main),
      ...(tallies.optional.total === 0 ? [] : [tallyText('Freiwillig', tallies.optional)]),
    ].join(' ');
  });

  /** Offene Szenen dieser Karte. Eine Szene ohne ihre Folge bleibt weg. */
  protected readonly discoveries = computed<readonly DiscoveryMark[]>(() => {
    const world = this.world();
    const map = this.map();
    if (!world || !map) return [];

    return missionsOf(map).flatMap((episodeId: string): DiscoveryMark[] => {
      const discovery = this.rules()?.missions?.[episodeId]?.discovery;
      const sequence = discovery && world.economy?.animation?.[discovery.animation_id];
      if (discovery === undefined || !sequence || !this.isCompleted(episodeId)) return [];
      const { tile_id, x, y, name, illustration } = discovery;

      return [{
        id: `discovery:${episodeId}`, tileId: tile_id, x, y,
        // Nur geschaffte Orte geben der Karte ihre Farbe zurück.
        state: 'current',
        scene: { name, sequence },
        imageUrl: this.content.assetUrl(world, illustration),
      }];
    });
  });
  /** Die Orte stehen vorn, damit im Gedränge das Motiv ausweicht und nicht die Marke. */
  protected readonly points = computed<readonly MapCanvasPoint[]>(() => [
    ...this.markers(),
    ...this.discoveries(),
  ]);

  protected readonly markers = computed<readonly Marker[]>(() => {
    const map = this.map();
    const world = this.world();
    const nodes = map
      ? map.nodes.map(({ id, tile_id, x, y, name, illustration, episode_ref, hint_text }) =>
        ({ id, tile_id, x, y, name, illustration, target: episode_ref ?? null, hint: hint_text ?? '' }))
      : (this.overview()?.stages ?? []).map(({ map_id, tile_id, x, y, name, illustration }) =>
        ({ id: map_id, tile_id, x, y, name, illustration, target: map_id, hint: '' }));

    return nodes.map(({ id, tile_id, x, y, name, illustration, target, hint }) => {
      const state = this.states().get(id) ?? 'locked';
      const episodeId = map ? target : null;
      const hasStars = episodeId !== null && state !== 'locked' && this.isRated(episodeId);

      return {
        id, tileId: tile_id, x, y, name, target, state, hint,
        imageUrl: world && illustration ? this.content.assetUrl(world, illustration) : null,
        isOptional: world !== null && episodeId !== null && isOptionalMission(world, episodeId),
        stars: hasStars ? this.starsOf(episodeId) : null,
      };
    });
  });

  private readonly syncRevealedTiles = effect(() => {
    const world = this.world();
    const markers = this.markers();
    const tiles = this.tiles();
    if (!world || !tiles.length || (this.mapId() !== undefined && !this.map())) return;
    const byTile = new Map<string, ProgressState[]>();
    // Ein ausgelassener freiwilliger Ort hält die nächste Kachel nicht auf.
    for (const marker of markers.filter(({ isOptional }: Marker) => !isOptional)) {
      const states = byTile.get(marker.tileId) ?? [];
      states.push(marker.state);
      byTile.set(marker.tileId, states);
    }
    const derived = derivedUnlockedTileIds(tiles.map(({ id }) => id), byTile);
    untracked(() => this.progress.syncRevealedTiles(this.themeId(), this.mapId() ?? 'arc_overview', derived));
  });

  private readonly currentMain = computed<Marker | undefined>(() =>
    this.markers().find(({ state, isOptional }: Marker) => state === 'current' && !isOptional),
  );
  protected readonly focusId = computed<string | null>(() => this.currentMain()?.id ?? null);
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
  protected readonly tallyMilliseconds = TALLY_MILLISECONDS;
  protected readonly notice = effect(() => {
    const message = this.world()?.releaseNotice;
    const toast = this.toast();
    if (message && toast) untracked(() => toast.show(message));
  });

  private isRated(episodeId: string): boolean {
    return this.rules()?.missions?.[episodeId]?.isRated === true;
  }

  private starsOf(episodeId: string): number {
    return this.progress.starsFor(this.themeId(), episodeId) ?? 0;
  }

  protected markerLabel({ name, state, isOptional, stars }: Marker): string {
    return [
      name,
      ...(isOptional ? ['freiwillig'] : []),
      ...(state === 'locked' ? ['verschlossen'] : []),
      ...(state === 'done' ? ['geschafft'] : []),
      ...(stars === null ? [] : [`${stars} von ${MAX_STARS} Sternen`]),
    ].join(', ');
  }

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
    const previous = this.currentMain();
    toast.show(previous
      ? `${marker.name} ist noch verschlossen. Spiele zuerst „${previous.name}“.`
      : `${marker.name} ist noch verschlossen.`);
  }
}
