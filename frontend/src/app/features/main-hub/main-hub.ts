import { entryStep } from '../../services/world-type.rules';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';

import { InstalledTheme, MainHub as MainHubContent, WorldConfig } from '../../models/content.types';
import { LoadState } from '../../models/game-state.types';
import { arrivalNotice } from '../../routing/world-config.resolver';
import { AuthService } from '../../services/auth.service';
import { ContentService } from '../../services/content.service';
import { missionsOf } from '../../services/progress.rules';
import { ProgressService } from '../../services/progress.service';
import { SavegameService } from '../../services/savegame.service';
import { TrophyTally, trophyTally } from '../../services/trophy.rules';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { NightBar } from '../../ui/night-bar/night-bar';
import { SpaceSky } from '../../ui/space-sky/space-sky';
import { WorldField } from '../../ui/world-field/world-field';
import type { FieldWorld, IslandBadge } from '../../ui/world-field/world-field.types';
import { GalaxyFilter } from './galaxy-filter/galaxy-filter';
import { GALAXY_FILTERS, GalaxyFilterId, GalaxyFilterOption } from './galaxy-filter/galaxy-filter.types';
import { PlacedTheme, emptyFilterHint, firstBySlot, matchesFilter, placeThemes } from './main-hub.rules';
import { WorldPanel } from './world-panel/world-panel';
import { attachGalaxyViewport } from './galaxy-viewport';

/**
 * Die Galaxie unter `/`: alle zugänglichen Welten als Inseln auf ihren festen Plätzen (ADR-025,
 * ADR-057). Eine Welt ist gewählt; „Los geht's!“ oder ein zweiter Tipp öffnet ihre Kapitel.
 */
@Component({
  selector: 'qst-main-hub',
  imports: [GalaxyFilter, GameMenu, NightBar, SpaceSky, WorldField, WorldPanel],
  templateUrl: './main-hub.html',
  styleUrl: './main-hub.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '', '(keydown.escape)': 'closeSearch()' },
})
export class MainHub {
  private readonly content = inject(ContentService);
  private readonly auth = inject(AuthService);
  private readonly progressService = inject(ProgressService);
  private readonly saves = inject(SavegameService);
  private readonly router = inject(Router);
  private readonly field = viewChild(WorldField);
  constructor() {
    const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy=inject(DestroyRef);
    afterNextRender(()=>destroy.onDestroy(attachGalaxyViewport(host)));
  }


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
  protected readonly cityLink = computed(() => this.installedThemes().some(({ has_base }) => has_base !== false)
    ? ['/stadt'] : null);

  private readonly allWorlds = toSignal(
    toObservable(this.installedThemes).pipe(switchMap((themes) => this.loadWorlds(themes))),
    { initialValue: new Map<string, WorldConfig>() },
  );

  protected readonly filter = signal<GalaxyFilterId>('all');
  protected readonly search = signal<string>('');
  protected readonly isAdmin = computed(() => this.auth.currentUser()?.is_admin === true);
  protected readonly isPlayer = computed(() => this.auth.currentUser()?.role === 'spieler');
  protected readonly isSearching = signal(false);
  protected readonly isMenuOpen = signal(false);

  private readonly filterOptions = computed(() =>
    GALAXY_FILTERS.filter((option: GalaxyFilterOption) => option.id !== 'operator' || this.isAdmin()),
  );
  protected readonly filterLabel = computed<string>(
    () => this.filterOptions().find(({ id }: GalaxyFilterOption) => id === this.filter())?.label ?? '',
  );

  private readonly placedThemes = computed(() => placeThemes(this.installedThemes()));

  private readonly visibleThemes = computed<readonly PlacedTheme[]>(() => {
    const filter = this.filter();
    const search = this.search().trim().toLocaleLowerCase('de');

    return this.placedThemes().filter(({ theme }: PlacedTheme) => matchesFilter(theme, filter, search));
  });

  private readonly chosenId = signal<string | null>(null);

  /** Die gewählte Welt, anfangs die zuletzt gespielte; blendet der Filter sie aus, rückt die heimatnächste nach. */
  protected readonly selected = computed<PlacedTheme | null>(() => {
    const visible = this.visibleThemes();
    const wanted = this.chosenId() ?? this.saves.latest();

    return visible.find(({ theme }: PlacedTheme) => theme.world_id === wanted) ?? firstBySlot(visible);
  });

  /**
   * Die Galaxie kennt keine Freischaltung: eine zugängliche Welt ist sofort sichtbar. Ihre Lage ist
   * der feste Platz vom Server (ADR-025).
   */
  protected readonly fieldWorlds = computed<readonly FieldWorld[]>(() =>
    this.visibleThemes().map(({ theme, slot }: PlacedTheme): FieldWorld => {
      const badge = this.badge(theme);

      return {
        id: theme.world_id,
        slot,
        label: [theme.title, this.note(theme), badgeLabel(badge)].filter(Boolean).join(', '),
        imageUrl: theme.cover === undefined ? null : this.content.assetUrl(theme, theme.cover),
        badge,
      };
    }),
  );

  protected readonly selectedNote = computed(() => {
    const current = this.selected();

    return current === null ? '' : this.note(current.theme);
  });

  protected readonly selectedConfig = computed<WorldConfig | null>(
    () => this.allWorlds().get(this.selected()?.theme.world_id ?? '') ?? null,
  );

  protected readonly selectedTrophies = computed<TrophyTally | null>(() => {
    const current = this.selected();
    const world = this.selectedConfig();

    return current === null || world === null ? null : this.trophies(current.theme, world);
  });

  /** Warum eine Welt hierher zurückgeführt hat, etwa weil ihre gespeicherte Fassung fehlt. */
  protected readonly notice = signal(arrivalNotice(this.router));

  protected readonly emptyHint = computed(() =>
    this.visibleThemes().length === 0 ? emptyFilterHint(this.filter(), this.search().trim()) : null,
  );

  /** Der erste Tipp wählt eine Welt, der zweite öffnet sie. */
  protected chooseWorld(worldId: string): void {
    this.closeSearch();

    if (this.selected()?.theme.world_id === worldId) {
      this.openWorld(worldId);
      return;
    }

    this.selectWorld(worldId);
  }

  protected selectWorld(worldId: string): void {
    this.notice.set(null);
    this.chosenId.set(worldId);
  }

  /** Nur Abenteuer mit noch offener Stufenauswahl beginnen bei der Lernstufe. */
  protected openWorld(worldId: string): void {
    const type = this.installedThemes().find(theme => theme.world_id === worldId)?.world_type ?? this.allWorlds().get(worldId)?.world_type;
    const step = entryStep(type, this.saves.stateFor(worldId).settings.difficultyLevel !== null);
    void this.router.navigate(['theme', worldId, step]);
  }

  protected stepFilter(step: number): void {
    const options = this.filterOptions();
    const index = options.findIndex(({ id }: GalaxyFilterOption) => id === this.filter());
    this.filter.set(options[(index + step + options.length) % options.length].id);
  }

  protected changeFilter(filter: GalaxyFilterId): void {
    this.filter.set(filter);
  }

  protected changeSearch(search: string): void {
    this.search.set(search);
  }

  protected toggleSearch(): void {
    this.isSearching.update((isOpen: boolean) => !isOpen);
  }

  protected closeSearch(): void {
    this.isSearching.set(false);
  }

  protected showHome(): void {
    const home = firstBySlot(this.visibleThemes())?.theme.world_id;

    if (home !== undefined) {
      this.selectWorld(home);
      this.field()?.reveal(home);
    }
  }

  protected openConnectedApps(): void {
    void this.router.navigate(['/profile'], { fragment: 'connected-apps' });
  }

  /** Fremde Welten nennen ihren Eigentümer. Betreiber sehen zusätzlich die Sichtbarkeit. */
  private note(theme: InstalledTheme): string {
    const notes: string[] = [];
    if (theme.blocked) notes.push('Gesperrt');
    if (this.isAdmin() && theme.visibility === 'private' && theme.relation !== 'own') notes.push('Privat');
    if (theme.relation !== 'own') notes.push(`von ${theme.owner_name}`);
    return notes.join(' · ');
  }

  private badge(theme: InstalledTheme): IslandBadge {
    if (theme.blocked) {
      return { kind: 'locked' };
    }

    const { progress, run } = this.saves.stateFor(theme.world_id);
    if (Object.keys(progress).length === 0 && run === null) {
      return { kind: 'new' };
    }

    const world = this.allWorlds().get(theme.world_id);

    return world === undefined ? { kind: 'none' } : { kind: 'progress', percent: this.percent(theme, world) };
  }

  /** Anteil der Trophäen; eine Welt ohne bewertete Mission zählt die geschafften Missionen. */
  private percent(theme: InstalledTheme, world: WorldConfig): number {
    const { earned, total } = this.trophies(theme, world);
    if (total > 0) {
      return Math.floor((earned / total) * 100);
    }

    const missions = world.maps.flatMap(missionsOf);
    const done = missions.filter((id: string) => this.progressService.isEpisodeCompleted(theme.world_id, id));

    return missions.length === 0 ? 0 : Math.floor((done.length / missions.length) * 100);
  }

  private trophies(theme: InstalledTheme, world: WorldConfig): TrophyTally {
    return trophyTally(
      world.maps,
      this.content.rulesFor(theme.world_id, theme.release_id),
      (episodeId: string) => this.progressService.starsFor(theme.world_id, episodeId) ?? 0,
    );
  }

  private loadWorlds(themes: readonly InstalledTheme[]): Observable<Map<string, WorldConfig>> {
    if (themes.length === 0) {
      return of(new Map<string, WorldConfig>());
    }

    const requests = themes.map((theme) =>
      this.content.getWorldConfig(theme).pipe(
        map((world: WorldConfig): readonly [string, WorldConfig] | null => [theme.world_id, world]),
        // Eine Welt, deren Konfiguration fehlt, zeigt keinen Stand, statt die
        // ganze Galaxie scheitern zu lassen.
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

function badgeLabel(badge: IslandBadge): string {
  switch (badge.kind) {
    case 'new':
      return 'neu';
    case 'progress':
      return `${badge.percent} Prozent geschafft`;
    case 'locked':
    case 'none':
      return '';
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
