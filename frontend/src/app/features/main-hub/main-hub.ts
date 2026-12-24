import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';

import { InstalledTheme, MainHub as MainHubContent, WorldConfig } from '../../models/content.types';
import { LoadState } from '../../models/game-state.types';
import { arrivalNotice } from '../../routing/world-config.resolver';
import { AuthService } from '../../services/auth.service';
import { ContentService } from '../../services/content.service';
import { stageStates } from '../../services/progress.rules';
import { ProgressService } from '../../services/progress.service';
import { SavegameService, resumePath } from '../../services/savegame.service';
import { GalaxyCanvas } from '../../ui/galaxy-canvas/galaxy-canvas';
import { GalaxyWorld } from '../../ui/galaxy-canvas/galaxy-canvas.types';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { MainButton } from '../../ui/main-button/main-button';
import { RoundButton } from '../../ui/round-button/round-button';
import { GalaxyFilter } from './galaxy-filter/galaxy-filter';
import { GalaxyFilterId } from './galaxy-filter/galaxy-filter.types';
import { PlacedTheme, emptyFilterHint, firstBySlot, matchesFilter, placeThemes } from './main-hub.rules';
import { WorldDetails } from './world-details/world-details';

/**
 * Die Galaxie unter `/`: alle zugänglichen Welten auf der endlosen Karte (ADR-025). Eine Welt ist
 * gewählt; der Hauptknopf oder ein zweiter Tipp öffnet sie.
 */
@Component({
  selector: 'qst-main-hub',
  imports: [GalaxyCanvas, GalaxyFilter, GameMenu, MainButton, RoundButton, WorldDetails],
  templateUrl: './main-hub.html',
  styleUrl: './main-hub.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'closeSearch()' },
})
export class MainHub {
  private readonly content = inject(ContentService);
  private readonly auth = inject(AuthService);
  private readonly progressService = inject(ProgressService);
  private readonly saves = inject(SavegameService);
  private readonly router = inject(Router);
  private readonly canvas = viewChild(GalaxyCanvas);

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

  protected readonly filter = signal<GalaxyFilterId>('all');
  protected readonly search = signal<string>('');
  protected readonly isAdmin = computed(() => this.auth.currentUser()?.is_admin === true);
  protected readonly isSearching = signal(false);
  protected readonly isHomeOffscreen = signal(false);

  private readonly placedThemes = computed(() => placeThemes(this.installedThemes()));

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

  private readonly lastPlayedThemeId = this.saves.latest;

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

  /** Worauf die Kamera beim Öffnen steht. Filter und Suche verschieben sie darüber nicht. */
  protected readonly startWorldId = computed<string | null>(
    () => this.continueThemeId() ?? firstBySlot(this.placedThemes())?.theme.world_id ?? null,
  );

  private readonly chosenId = signal<string | null>(null);

  /** Die gewählte Welt; blendet der Filter sie aus, rückt die heimatnächste nach. */
  protected readonly selected = computed<PlacedTheme | null>(() => {
    const visible = this.visibleThemes();
    const wanted = this.chosenId() ?? this.continueThemeId();

    return visible.find(({ theme }: PlacedTheme) => theme.world_id === wanted) ?? firstBySlot(visible);
  });

  /**
   * Die Galaxie kennt keine Freischaltung: eine zugängliche Welt ist sofort sichtbar. Ihre Lage ist
   * der feste Platz vom Server (ADR-025).
   */
  protected readonly galaxyWorlds = computed<readonly GalaxyWorld[]>(() => {
    const selectedId = this.selected()?.theme.world_id;

    return this.visibleThemes().map(({ theme, slot }: PlacedTheme): GalaxyWorld => ({
      id: theme.world_id,
      slot,
      name: theme.title,
      coverUrl: theme.cover === undefined ? null : this.content.assetUrl(theme, theme.cover),
      statusLabel: this.worldLabel(theme),
      active: theme.world_id === selectedId,
    }));
  });

  protected readonly selectedLabel = computed(() => {
    const current = this.selected();

    return current === null ? '' : this.worldLabel(current.theme);
  });

  protected readonly selectedConfig = computed<WorldConfig | null>(
    () => this.allWorlds().get(this.selected()?.theme.world_id ?? '') ?? null,
  );

  protected readonly playText = computed(() => {
    const current = this.selected();

    return current !== null && this.saves.stateFor(current.theme.world_id).settings.difficultyLevel
      ? 'Weiterspielen'
      : 'Spielen';
  });

  /** Warum eine Welt hierher zurückgeführt hat, etwa weil ihre gespeicherte Fassung fehlt. */
  protected readonly notice = signal(arrivalNotice(this.router));

  protected readonly emptyHint = computed(() =>
    this.visibleThemes().length === 0 ? emptyFilterHint(this.filter(), this.search().trim()) : null,
  );

  /** Der erste Tipp wählt eine Welt und fliegt hin, der zweite öffnet sie. */
  protected chooseWorld(worldId: string): void {
    this.closeSearch();

    if (this.selected()?.theme.world_id === worldId) {
      this.openWorld(worldId);
      return;
    }

    this.notice.set(null);
    this.chosenId.set(worldId);
    this.flyToSelected();
  }

  protected openWorld(worldId: string): void {
    if (this.saves.stateFor(worldId).settings.difficultyLevel) {
      void this.router.navigateByUrl(resumePath(worldId, this.saves.positionFor(worldId)));
      return;
    }
    void this.router.navigate(['theme', worldId, 'level']);
  }

  protected changeFilter(filter: GalaxyFilterId): void {
    this.followSelection(() => this.filter.set(filter));
  }

  protected changeSearch(search: string): void {
    this.followSelection(() => this.search.set(search));
  }

  protected toggleSearch(): void {
    this.isSearching.update((isOpen: boolean) => !isOpen);
  }

  protected closeSearch(): void {
    this.isSearching.set(false);
  }

  protected flyHome(): void {
    this.canvas()?.flyHome();
  }

  protected openConnectedApps(): void {
    void this.router.navigate(['/profile'], { fragment: 'connected-apps' });
  }

  /** Wechselt durch eine Änderung die gewählte Welt, fliegt die Karte mit. */
  private followSelection(change: () => void): void {
    const before = this.selected()?.theme.world_id;

    change();

    if (this.selected()?.theme.world_id !== before) {
      this.flyToSelected();
    }
  }

  private flyToSelected(): void {
    const current = this.selected();

    if (current !== null) {
      this.canvas()?.flyTo(current.slot);
    }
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

  private statusLabel(themeId: string): string {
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
