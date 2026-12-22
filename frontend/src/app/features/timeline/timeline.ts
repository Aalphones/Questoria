import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { MapEntry, WorldContext } from '../../models/content.types';
import { ProgressState } from '../../models/game-state.types';
import type { WorldRules } from '../../models/world-actions.types';
import { ContentService } from '../../services/content.service';
import { GameStateService } from '../../services/game-state.service';
import {
  derivedUnlockedTileIds,
  nodeRevealStates,
  offersLevelChoice,
  RevealState,
  stageStars,
  stageStates,
  worldProgress,
} from '../../services/progress.rules';
import { areaBlocker, areaStates, missingText } from '../../services/progression.rules';
import { ProgressService } from '../../services/progress.service';
import { ResetOutcome } from '../../services/save-sync.service';
import { ContentError } from '../../ui/content-error/content-error';
import { Hud } from '../../ui/hud/hud';
import { InfoHint } from '../../ui/info-hint/info-hint';
import { MapCanvas, TILE_SIZE, resolveTileOrigin } from '../../ui/map-canvas/map-canvas';
import { MapCanvasPoint, MapCanvasTile } from '../../ui/map-canvas/map-canvas.types';
import { MapPoint } from '../../ui/map-canvas/map-point/map-point';
import { MapPanel } from '../../ui/map-panel/map-panel';

/** Geltungsbereich der Kachel-Freischaltung im Spielstand (ADR-020). */
const REVEAL_SCOPE = 'arc_overview';

const RESET_PROBLEMS: Readonly<Record<Exclude<ResetOutcome, 'done'>, string>> = {
  offline: 'Der Server ist nicht erreichbar. Zurücksetzen geht nur online. Es wurde nichts geändert.',
  unclear:
    'Der Server hat nicht geantwortet. Ob zurückgesetzt wurde, zeigt sich, sobald die Verbindung wieder steht.',
  failed: 'Das Zurücksetzen hat nicht geklappt. Dein Stand bleibt. Bitte versuche es noch einmal.',
};

/**
 * Seekarte der Story-Etappen unter `theme/:themeId/timeline` — welche Etappe
 * ist geschafft, welche ist dran, welche noch verschlossen. Zustände kommen
 * aus `progress.rules.ts`, kein Screen rechnet selbst (Konvention).
 */
@Component({
  selector: 'qst-timeline',
  imports: [RouterLink, Hud, ContentError, InfoHint, MapCanvas, MapPoint, MapPanel],
  templateUrl: './timeline.html',
  styleUrl: './timeline.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Timeline {
  private readonly content = inject(ContentService);
  private readonly gameState = inject(GameStateService);
  private readonly progressService = inject(ProgressService);

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  protected readonly tiles = computed<readonly MapCanvasTile[]>(() => {
    const world = this.world();

    if (world === null) {
      return [];
    }

    return world.arc_overview.tiles.map((tile) => ({
      id: tile.id,
      row: tile.row,
      col: tile.col,
      url: this.content.assetUrl(world, tile.background),
    }));
  });

  protected pointX(tileId: string, percentX: number): number {
    const origin = resolveTileOrigin(this.tiles(), tileId);

    return origin === null ? 0 : origin.x + (percentX / 100) * TILE_SIZE;
  }

  protected pointY(tileId: string, percentY: number): number {
    const origin = resolveTileOrigin(this.tiles(), tileId);

    return origin === null ? 0 : origin.y + (percentY / 100) * TILE_SIZE;
  }

  protected readonly starIndexes = [0, 1, 2] as const;

  private readonly isEpisodeCompleted = (episodeId: string): boolean =>
    this.progressService.isEpisodeCompleted(this.themeId(), episodeId);

  private readonly starsFor = (episodeId: string): number | null =>
    this.progressService.starsFor(this.themeId(), episodeId);

  /** Regeln einer Basiswelt. Ohne sie gelten die bisherigen Etappen- und Kachelregeln. */
  private readonly progressionRules = computed<WorldRules | null>(() => {
    const world = this.world();
    const rules = world === null ? undefined : this.content.rulesFor(world.world_id, world.release_id);

    return rules?.progression === undefined ? null : rules;
  });

  protected readonly stageStateMap = computed<Map<string, ProgressState>>(() => {
    const world = this.world();
    const rules = this.progressionRules();

    if (world === null) {
      return new Map();
    }
    if (rules !== null) {
      const progress = this.progressService.worldProgressOf(this.themeId());
      return areaStates(world, progress, rules, this.isEpisodeCompleted);
    }
    return stageStates(world, this.isEpisodeCompleted);
  });

  /** In Basiswelten nennt eine gesperrte Etappe genau die fehlende Mission oder Gebäudestufe. */
  protected lockLabel(mapId: string): string {
    const world = this.world();
    const rules = this.progressionRules();
    if (world === null || rules === null) {
      return 'noch verschlossen';
    }
    const missing = areaBlocker(this.progressService.worldProgressOf(this.themeId()), rules, mapId);

    return missing === null ? 'noch verschlossen' : missingText(missing, world);
  }

  /** Reihenfolge aus dem Content — dieselbe, auf der `stageStates` schon läuft. */
  private readonly orderedStageIds = computed<readonly string[]>(
    () => this.world()?.arc_overview.stages.map((stage) => stage.map_id) ?? [],
  );

  protected readonly revealStateMap = computed<Map<string, RevealState>>(() =>
    nodeRevealStates(this.orderedStageIds(), this.stageStateMap()),
  );

  protected readonly points = computed<readonly MapCanvasPoint[]>(() =>
    (this.world()?.arc_overview.stages ?? []).map((stage) => ({
      id: stage.map_id,
      tileId: stage.tile_id,
      x: stage.x,
      y: stage.y,
    })),
  );

  /** Station, auf die `MapCanvas` beim Öffnen zentriert — die aktuelle, sonst die letzte. */
  protected readonly focusStageId = computed<string | null>(() => {
    const states = this.stageStateMap();
    const stages = this.world()?.arc_overview.stages ?? [];
    const current = stages.find((stage) => states.get(stage.map_id) === 'current');

    return current?.map_id ?? stages.at(-1)?.map_id ?? null;
  });

  protected readonly lockedStageIds = computed<readonly string[]>(() =>
    [...this.stageStateMap().entries()]
      .filter(([, state]: [string, ProgressState]) => state === 'locked')
      .map(([mapId]: [string, ProgressState]) => mapId),
  );

  private readonly orderedTileIds = computed<readonly string[]>(
    () => this.world()?.arc_overview.tiles.map((tile) => tile.id) ?? [],
  );

  /** Die Etappen-Zustände nach Kachel gruppiert — Eingabe der Freischalt-Regel. */
  private readonly stateStatesByTile = computed<ReadonlyMap<string, readonly ProgressState[]>>(
    () => {
      const stages = this.world()?.arc_overview.stages ?? [];
      const states = this.stageStateMap();
      const byTile = new Map<string, ProgressState[]>();

      for (const stage of stages) {
        const list = byTile.get(stage.tile_id) ?? [];
        list.push(states.get(stage.map_id) ?? 'locked');
        byTile.set(stage.tile_id, list);
      }

      return byTile;
    },
  );

  /** Abgeleiteter Stand vereinigt mit der gespeicherten Hochwassermarke (ADR-020). */
  protected readonly unlockedTileIds = computed<readonly string[]>(() => {
    const derived = derivedUnlockedTileIds(this.orderedTileIds(), this.stateStatesByTile());
    const persisted = this.progressService.revealedTileIds(this.themeId(), REVEAL_SCOPE);

    return [...new Set([...derived, ...persisted])];
  });

  private readonly persistUnlockedTiles = effect(() => {
    this.progressService.syncRevealedTiles(this.themeId(), REVEAL_SCOPE, this.unlockedTileIds());
  });

  protected readonly progress = computed<{ done: number; total: number } | null>(() => {
    const world = this.world();

    return world === null ? null : worldProgress(world, this.isEpisodeCompleted);
  });

  /** Ohne Stufenwahl führte der Weg zur Stufe sofort wieder hierher. */
  protected readonly backLink = computed<readonly string[]>(() => {
    const world = this.world();

    return world !== null && !offersLevelChoice(world) ? ['/'] : ['/theme', this.themeId(), 'level'];
  });

  protected readonly levelLabel = computed<string | null>(() => {
    const world = this.world();
    const levelId = this.gameState.activeDifficultyLevel();

    return world?.difficulty_levels.find((level) => level.id === levelId)?.label ?? null;
  });

  protected stateOf(mapId: string): ProgressState {
    return this.stageStateMap().get(mapId) ?? 'locked';
  }

  protected revealOf(mapId: string): RevealState {
    return this.revealStateMap().get(mapId) ?? 'unknown';
  }

  protected starsOf(mapId: string): number {
    const map = this.mapFor(mapId);

    return map === undefined ? 0 : stageStars(map, this.starsFor);
  }

  protected starsLabel(mapId: string): string {
    return `${this.starsOf(mapId)} von 3 Sternen`;
  }

  protected readonly resetInfo =
    'Zurücksetzen löscht deinen Fortschritt in dieser Welt: Missionen, Sterne, Vorräte, Gebäude und Sammlung. Du wirst vorher noch einmal gefragt. Andere Welten bleiben unberührt.';
  protected readonly isResetting = signal(false);
  protected readonly resetProblem = signal<string | null>(null);

  protected openReset(dialog: HTMLDialogElement): void {
    this.resetProblem.set(null);
    dialog.showModal();
  }

  /** Das Fenster schließt erst, wenn der Server das Zurücksetzen belegt hat. */
  protected async confirmReset(dialog: HTMLDialogElement): Promise<void> {
    this.isResetting.set(true);
    this.resetProblem.set(null);
    const outcome = await this.progressService.resetTheme(this.themeId());
    this.isResetting.set(false);

    if (outcome === 'done') {
      dialog.close();
    } else {
      this.resetProblem.set(RESET_PROBLEMS[outcome]);
    }
  }

  private mapFor(mapId: string): MapEntry | undefined {
    return this.world()?.maps.find((entry: MapEntry) => entry.id === mapId);
  }
}
