import { SavegameService, resumePath } from '../../services/savegame.service';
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
import { arrivalNotice } from '../../routing/world-config.resolver';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { GalaxyCanvas } from '../../ui/galaxy-canvas/galaxy-canvas';
import { GalaxyWorld } from '../../ui/galaxy-canvas/galaxy-canvas.types';
import { formatLightYears } from '../../ui/galaxy-canvas/galaxy-world';
import { Hud } from '../../ui/hud/hud';
import { MapPanel } from '../../ui/map-panel/map-panel';
import { GalaxyFilter } from './galaxy-filter/galaxy-filter';
import { ReportWorld } from './report-world/report-world';
import { GalaxyFilterId } from './galaxy-filter/galaxy-filter.types';

const PANEL_HINT = 'Zieh in eine Richtung – hinter jeder Welt liegt die nächste.';

/**
 * Planetenkarte unter `` — alle installierten Welten auf der endlosen
 * Galaxiekarte (ADR-025). Die Wahl einer Welt führt auf ihre Lernstufen-Auswahl;
 * die Lernstufe selbst wird hier nicht mehr gewählt (eigener Screen seit Phase 5).
 *
 * Die Kopfleiste öffnet das Profilmenü auch bei leerem oder nicht geladenem Katalog.
 */
@Component({
  selector: 'qst-main-hub',
  imports: [RouterLink, GalaxyCanvas, Hud, MapPanel, ImageSlot, GalaxyFilter, ReportWorld],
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

  protected readonly installedThemes = computed<readonly InstalledTheme[]>(() => {
    const hub = this.hubState();

    return hub.status === 'loaded' ? hub.data.installed_themes : [];
  });

  private readonly allWorlds = toSignal(
    toObservable(this.installedThemes).pipe(switchMap((themes) => this.loadWorlds(themes))),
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

      const unlockedKeys =
        this.achievementService.unlockedByTheme()[theme.world_id] ?? new Set<string>();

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

  protected readonly filter = signal<GalaxyFilterId>('all');
  protected readonly isAdmin = computed(() => this.auth.currentUser()?.is_admin === true);
  protected readonly search = signal<string>('');

  /**
   * Jede Welt mit ihrem festen Platz. Eine Welt ohne Platz (nie aktiviert, sollte
   * im Katalog nicht vorkommen) kommt hinter den höchsten vergebenen.
   */
  private readonly placedThemes = computed<readonly PlacedTheme[]>(() => {
    const themes = this.installedThemes();
    let nextFreeSlot = Math.max(-1, ...themes.map((theme: InstalledTheme) => theme.galaxy_slot ?? -1)) + 1;

    return themes.map((theme: InstalledTheme): PlacedTheme => {
      if (theme.galaxy_slot !== null) {
        return { theme, slot: theme.galaxy_slot };
      }

      return { theme, slot: nextFreeSlot++ };
    });
  });

  private readonly visibleThemes = computed<readonly PlacedTheme[]>(() => {
    const filter = this.filter();
    const search = this.search().trim().toLocaleLowerCase('de');

    return this.placedThemes().filter(({ theme }: PlacedTheme) => matchesFilter(theme, filter, search));
  });

  /** Plätze ausgeblendeter Welten bleiben leer, statt sich mit erzeugten Welten zu füllen. */
  protected readonly reservedSlots = computed<readonly number[]>(() => {
    const visible = new Set(this.visibleThemes());

    return this.placedThemes()
      .filter((placed: PlacedTheme) => !visible.has(placed))
      .map((placed: PlacedTheme) => placed.slot);
  });

  /**
   * Die Planetenkarte kennt keine Freischaltung: eine installierte Welt ist
   * sofort sichtbar, ohne dass man sich vorher irgendwo durchspielen muss
   * (Plan AK 9). Ihre Lage ist der feste Platz vom Server (ADR-025) — die
   * Felder `tile_id`/`x`/`y`/`size` im Content werden hier nicht gelesen.
   */
  protected readonly galaxyWorlds = computed<readonly GalaxyWorld[]>(() =>
    this.visibleThemes().map(({ theme, slot }: PlacedTheme): GalaxyWorld => ({
      id: theme.world_id,
      slot,
      name: theme.title,
      coverUrl: theme.cover === undefined ? null : this.content.assetUrl(theme, theme.cover),
      statusLabel: this.worldLabel(theme),
      active: theme.world_id === this.continueThemeId(),
    })),
  );

  protected readonly hasNoWorlds = computed<boolean>(() => this.installedThemes().length === 0);

  /** Entfernung der Bildmitte zur Heimatwelt in Weltpixeln — `null`, solange die Heimat nah ist. */
  protected readonly homeDistance = signal<number | null>(null);

  /** Warum eine Welt hierher zurückgeführt hat, etwa weil ihre gespeicherte Fassung fehlt. */
  private readonly arrivalNotice = arrivalNotice(this.router);

  protected readonly panelHint = computed<string>(() => {
    if (this.arrivalNotice !== null) {
      return this.arrivalNotice;
    }

    if (this.hasNoWorlds()) {
      return 'Für dieses Konto ist noch keine Welt freigegeben.';
    }

    if (this.galaxyWorlds().length === 0) {
      return emptyFilterHint(this.filter(), this.search().trim());
    }

    const distance = this.homeDistance();

    if (distance === null) {
      return PANEL_HINT;
    }

    return `${PANEL_HINT} Entfernung zur Heimat: ${formatLightYears(distance)}.`;
  });

  /**
   * Welt des jüngsten Spielstands — Ziel von „Weiterspielen" und der Knoten,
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

  private readonly saves = inject(SavegameService);
  private readonly lastPlayedThemeId = this.saves.latest;

  protected continuePath(themeId: string): string {
    return resumePath(themeId, this.saves.positionFor(themeId));
  }

  chooseTheme(themeId: string): void {
    if (this.saves.stateFor(themeId).settings.difficultyLevel) {
      void this.router.navigateByUrl(this.continuePath(themeId));
      return;
    }
    void this.router.navigate(['theme', themeId, 'level']);
  }

  /** Fremde Welten nennen ihren Eigentümer. Betreiber sehen zusätzlich Sichtbarkeit und Sperre. */
  private worldLabel(theme: InstalledTheme): string {
    const status = this.statusLabel(theme.world_id);
    const labels: string[] = [];
    if (this.isAdmin()) {
      if (theme.blocked) labels.push('Gesperrt');
      if (theme.visibility === 'private' && theme.relation !== 'own') labels.push('Privat');
    }
    if (theme.relation !== 'own') labels.push(`von ${theme.owner_name}`);
    labels.push(status);
    return labels.join(' · ');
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

interface PlacedTheme {
  readonly theme: InstalledTheme;
  readonly slot: number;
}

/** `search` kommt bereits getrimmt und kleingeschrieben an. */
function matchesFilter(theme: InstalledTheme, filter: GalaxyFilterId, search: string): boolean {
  const isInFilter =
    filter === 'all' ||
    (filter === 'community' && theme.visibility === 'community' && !theme.blocked) ||
    (filter !== 'community' && theme.relation === filter);

  return isInFilter && theme.title.toLocaleLowerCase('de').includes(search);
}

function emptyFilterHint(filter: GalaxyFilterId, search: string): string {
  if (search !== '') {
    return `Keine Welt in dieser Auswahl heißt wie „${search}“.`;
  }

  switch (filter) {
    case 'own':
      return 'Du hast noch keine eigene Welt veröffentlicht.';
    case 'shared':
      return 'Mit dir ist noch keine Welt geteilt.';
    case 'community':
      return 'Noch hat niemand eine Welt für die Community freigegeben.';
    case 'operator':
      return 'Es gibt keine Welten, die nur für Betreiber zusätzlich sichtbar sind.';
    case 'all':
      return 'Für dieses Konto ist noch keine Welt freigegeben.';
  }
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
