import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';

import { InstalledTheme, MainHub as MainHubContent, WorldConfig } from '../../models/content.types';
import { LoadState } from '../../models/game-state.types';
import { conditionHint } from '../../services/achievement.rules';
import { AchievementService } from '../../services/achievement.service';
import { AuthService } from '../../services/auth.service';
import { ContentService } from '../../services/content.service';
import { stageStates } from '../../services/progress.rules';
import { ProgressService } from '../../services/progress.service';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { GalaxyCanvas } from '../../ui/galaxy-canvas/galaxy-canvas';
import { GalaxyWorld } from '../../ui/galaxy-canvas/galaxy-canvas.types';
import { formatLightYears } from '../../ui/galaxy-canvas/galaxy-world';
import { MapPanel } from '../../ui/map-panel/map-panel';

const PANEL_HINT = 'Zieh in eine Richtung – hinter jeder Welt liegt die nächste.';

/**
 * Planetenkarte unter `` — alle installierten Welten auf der endlosen
 * Galaxiekarte (ADR-025). Die Wahl einer Welt führt auf ihre Lernstufen-Auswahl;
 * die Lernstufe selbst wird hier nicht mehr gewählt (eigener Screen seit Phase 5).
 *
 * Keine Kopfleiste: von hier führt kein Weg zurück, die Kopfleiste beginnt eine
 * Ebene tiefer (Design-Handoff, Abschnitt 0).
 */
@Component({
  selector: 'qst-main-hub',
  imports: [RouterLink, GalaxyCanvas, MapPanel, ImageSlot],
  templateUrl: './main-hub.html',
  styleUrl: './main-hub.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainHub {
  private readonly content = inject(ContentService);
  private readonly auth = inject(AuthService);
  private readonly progressService = inject(ProgressService);
  private readonly achievementService = inject(AchievementService);
  private readonly router = inject(Router);

  readonly hubState = toSignal(
    toObservable(this.auth.currentUser).pipe(
      switchMap((user) =>
        user === null
          ? of<LoadState<MainHubContent>>({ status: 'loaded', data: { installed_themes: [] } })
          : asLoadState(this.content.getInstalledThemes()),
      ),
    ),
    { initialValue: { status: 'loading' } as LoadState<MainHubContent> },
  );

  private readonly installedThemes = computed<readonly InstalledTheme[]>(() => {
    const hub = this.hubState();

    return hub.status === 'loaded' ? hub.data.installed_themes : [];
  });

  private readonly allWorlds = toSignal(
    toObservable(this.installedThemes).pipe(
      switchMap((themes) => this.loadWorlds(themes)),
    ),
    { initialValue: new Map<string, WorldConfig>() },
  );

  /** Ein Eintrag je Erfolg jeder installierten Welt — erreicht oder offen mit Hinweis (Plan AK 4/5). */
  protected readonly achievementEntries = computed<readonly AchievementPanelEntry[]>(() => {
    const hub = this.hubState();

    if (hub.status !== 'loaded') {
      return [];
    }

    const worlds = this.allWorlds();
    const entries: AchievementPanelEntry[] = [];

    for (const theme of hub.data.installed_themes) {
      const world = worlds.get(theme.world_id);

      if (world === undefined) {
        continue;
      }

      const unlockedKeys = this.achievementService.unlockedByTheme()[theme.world_id] ?? new Set<string>();

      for (const achievement of world.achievements ?? []) {
        entries.push({
          key: `${theme.world_id}:${achievement.key}`,
          title: achievement.title,
          iconUrl: this.content.assetUrl(theme, achievement.icon),
          unlocked: unlockedKeys.has(achievement.key),
          hint: conditionHint(achievement.condition, world),
        });
      }
    }

    return entries;
  });

  /**
   * Die Planetenkarte kennt keine Freischaltung: eine installierte Welt ist
   * sofort sichtbar, ohne dass man sich vorher irgendwo durchspielen muss
   * (Plan AK 9). Ihre Lage bestimmt die Galaxiekarte selbst (ADR-025) — die
   * Felder `tile_id`/`x`/`y`/`size` im Content werden hier nicht gelesen.
   */
  protected readonly galaxyWorlds = computed<readonly GalaxyWorld[]>(() => {
    const hub = this.hubState();

    if (hub.status !== 'loaded') {
      return [];
    }

    return hub.data.installed_themes.map((theme: InstalledTheme): GalaxyWorld => ({
      id: theme.world_id,
      name: theme.title,
      coverUrl: theme.cover === undefined ? null : this.content.assetUrl(theme, theme.cover),
      statusLabel: this.statusLabel(theme.world_id),
      active: theme.world_id === this.continueThemeId(),
    }));
  });

  /** Entfernung der Bildmitte zur Heimatwelt in Weltpixeln — `null`, solange die Heimat nah ist. */
  protected readonly homeDistance = signal<number | null>(null);

  protected readonly panelHint = computed<string>(() => {
    if (this.installedThemes().length === 0) {
      return 'Für dieses Konto ist noch keine Welt freigegeben.';
    }

    const distance = this.homeDistance();

    if (distance === null) {
      return PANEL_HINT;
    }

    return `${PANEL_HINT} Entfernung zur Heimat: ${formatLightYears(distance)}.`;
  });

  /**
   * Welt des zuletzt geschafften Orts — Ziel von „Weiterspielen" und der Knoten,
   * der sich bewegt. `null`, solange nichts gespielt wurde oder die Welt nicht
   * mehr installiert ist; der Knopf entfällt dann, statt ins Leere zu führen.
   */
  protected readonly continueThemeId = computed<string | null>(() => {
    const hub = this.hubState();
    const lastPlayed = this.lastPlayedThemeId();

    if (hub.status !== 'loaded' || lastPlayed === null) {
      return null;
    }

    const isInstalled = hub.data.installed_themes.some(
      (theme: InstalledTheme) => theme.world_id === lastPlayed,
    );

    return isInstalled ? lastPlayed : null;
  });

  private readonly lastPlayedThemeId = computed<string | null>(() => {
    let latestThemeId: string | null = null;
    let latestTimestamp = '';

    for (const [themeId, episodes] of Object.entries(this.progressService.store())) {
      for (const episode of Object.values(episodes)) {
        // ISO-Zeitstempel lassen sich zeichenweise vergleichen — kein Date-Parsen nötig.
        if (episode.completedAt > latestTimestamp) {
          latestTimestamp = episode.completedAt;
          latestThemeId = themeId;
        }
      }
    }

    return latestThemeId;
  });

  chooseTheme(themeId: string): void {
    void this.router.navigate(['theme', themeId, 'level']);
  }

  protected statusLabel(themeId: string): string {
    const world = this.allWorlds().get(themeId);

    if (world === undefined) {
      return 'Noch nicht gestartet';
    }

    const states = stageStates(world, (episodeId: string) =>
      this.progressService.isEpisodeCompleted(themeId, episodeId),
    );
    const stageIndex = world.arc_overview.stages.findIndex(
      (stage) => states.get(stage.map_id) === 'current',
    );

    if (stageIndex === -1) {
      return 'Alle Etappen geschafft';
    }

    return `Offen · Etappe ${stageIndex + 1}`;
  }

  private loadWorlds(themes: readonly InstalledTheme[]): Observable<Map<string, WorldConfig>> {
    if (themes.length === 0) {
      return of(new Map<string, WorldConfig>());
    }

    const requests = themes.map((theme) =>
      this.content.getWorldConfig(theme).pipe(
        map((world: WorldConfig): readonly [string, WorldConfig] | null => [theme.world_id, world]),
        // Eine Welt, deren Konfiguration fehlt, zeigt „Noch nicht gestartet",
        // statt die ganze Planetenkarte scheitern zu lassen.
        catchError(() => of(null)),
      ),
    );

    return forkJoin(requests).pipe(
      map(
        (entries: readonly (readonly [string, WorldConfig] | null)[]) =>
          new Map<string, WorldConfig>(
            entries.filter((entry): entry is readonly [string, WorldConfig] => entry !== null),
          ),
      ),
    );
  }
}

/** Ein Eintrag im Erfolge-Panel — bereits auf Anzeigedaten reduziert. */
interface AchievementPanelEntry {
  readonly key: string;
  readonly title: string;
  readonly iconUrl: string;
  readonly unlocked: boolean;
  /** Nur für offene Erfolge gedacht — ein Kind soll wissen, was zu tun ist. */
  readonly hint: string;
}

/** Verpackt einen HTTP-Aufruf in den Ladezustand, den die Templates lesen. */
function asLoadState<T>(source: Observable<T>): Observable<LoadState<T>> {
  return source.pipe(
    map((data: T): LoadState<T> => ({ status: 'loaded', data })),
    startWith({ status: 'loading' } as LoadState<T>),
    catchError((error: unknown): Observable<LoadState<T>> => {
      const message = error instanceof Error ? error.message : 'Unbekannter Fehler';

      return of({ status: 'error', message });
    }),
  );
}
