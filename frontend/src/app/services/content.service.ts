import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Observable,
  defer,
  firstValueFrom,
  forkJoin,
  map,
  of,
  shareReplay,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs';

import type {
  CatalogPage,
  Episode,
  EventFile,
  InstalledTheme,
  MainHub,
  ReleaseManifest,
  WorldConfig,
  WorldContext,
  WorldRelease,
} from '../models/content.types';
import type { DataPool } from '../models/dynamic-data.types';
import type { WorldRules } from '../models/world-actions.types';
import { AuthService } from './auth.service';
import { catalogRules } from './catalog.rules';
import { CONTENT_API, WORLD_MEDIA } from './content-endpoints';
import { DraftPreviewService } from './draft-preview.service';

/** Obergrenze der Katalogseiten zu je 50 Welten — schützt vor einem Cursor, der nie endet. */
const MAX_CATALOG_PAGES = 10;

@Service()
export class ContentService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly preview = inject(DraftPreviewService);
  private readonly bindings = new Map<string, WorldContext>();
  private readonly rules = new Map<string, WorldRules>();
  private readonly pools = new Map<string, Observable<DataPool>>();
  private session = Symbol();

  constructor() {
    this.auth.sessionChanged$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.session = Symbol();
      this.bindings.clear();
      this.rules.clear();
      this.pools.clear();
    });
  }

  /** Der ganze Katalog — Filter und Suche der Galaxie laufen auf dieser Liste, damit Plätze fest bleiben. */
  getInstalledThemes(): Observable<MainHub> {
    if (this.preview.active()) {
      // Eine Entwurfsvorschau zeigt nur ihre eine Welt, nie die Galaxie.
      return of({ installed_themes: [] });
    }

    return this.inSession(
      this.catalogFrom(null, 1).pipe(
        map((themes: InstalledTheme[]): MainHub => ({ installed_themes: themes })),
      ),
    );
  }

  private catalogFrom(cursor: string | null, page: number): Observable<InstalledTheme[]> {
    const params: Record<string, string> = cursor === null ? {} : { cursor };

    return this.http.get<CatalogPage>(CONTENT_API, { params }).pipe(
      switchMap((result: CatalogPage): Observable<InstalledTheme[]> => {
        const next = result.next_cursor ?? null;

        if (next === null || page >= MAX_CATALOG_PAGES) {
          return of(result.installed_themes);
        }

        return this.catalogFrom(next, page + 1).pipe(
          map((rest: InstalledTheme[]) => [...result.installed_themes, ...rest]),
        );
      }),
    );
  }

  getWorldConfig(release: WorldRelease): Observable<WorldContext> {
    const { world_id, release_id } = release;

    return forkJoin({
      config: this.get<WorldConfig>(release),
      manifest: this.get<ReleaseManifest>(release, '/manifest'),
    }).pipe(
      map(({ config, manifest }): WorldContext => {
        if (
          manifest.world_id !== world_id ||
          manifest.release_id !== release_id ||
          manifest.minimum_engine_version !== manifest.schema_version ||
          !(
            (manifest.schema_version === 1 &&
              config.schema_version === undefined &&
              config.economy === undefined) ||
            (manifest.schema_version === 2 && config.schema_version === 2 && config.economy)
          )
        ) {
          throw new Error('Diese Welt benötigt eine andere Spielversion.');
        }

        this.rules.set(JSON.stringify([world_id, release_id]), catalogRules(config));
        return { ...config, world_id, release_id };
      }),
    );
  }

  rulesFor(world: string, release: string): WorldRules | undefined {
    return this.rules.get(JSON.stringify([world, release]));
  }

  async loadRules(world: string, release: string): Promise<WorldRules | null> {
    const cached = this.rulesFor(world, release);
    if (cached) return cached;
    try {
      await firstValueFrom(this.getWorldConfig({ world_id: world, release_id: release }));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) return null;
      throw error;
    }
    const rules = this.rulesFor(world, release);
    if (!rules) throw new Error('Sitzung beendet.');
    return rules;
  }

  openWorld(
    worldId: string,
    profileId: number | null,
    atMap: boolean,
    hasUnfinishedRun: boolean,
    savedRelease: string | null,
  ): Observable<WorldContext | null> {
    const session = this.preview.session();
    if (session !== null) {
      return worldId === session.world_id
        ? this.getWorldConfig({ world_id: worldId, release_id: session.release_id })
        : of(null);
    }

    const key = JSON.stringify([profileId, worldId]);
    const bound = this.bindings.get(key);
    // Nach einem Abgleich kann der Spielstand an ein anderes Release gebunden sein als dieser Tab.
    if (savedRelease && bound?.release_id !== savedRelease) {
      return this.getWorldConfig({ world_id: worldId, release_id: savedRelease }).pipe(
        tap((world) => this.bindings.set(key, world)),
        switchMap(() => this.openWorld(worldId, profileId, atMap, hasUnfinishedRun, null)),
      );
    }

    if (bound !== undefined && !atMap) {
      return this.getWorldConfig(bound);
    }

    return this.getInstalledThemes().pipe(
      switchMap((catalog) => {
        const entry = catalog.installed_themes.find((item) => item.world_id === worldId);

        return entry === undefined ? of(null) : this.getWorldConfig(entry);
      }),
      switchMap((candidate) => {
        if (
          candidate === null ||
          bound === undefined ||
          bound.release_id === candidate.release_id ||
          (!hasUnfinishedRun && keepsProgressIds(bound, candidate))
        ) {
          return of(candidate);
        }

        return this.getWorldConfig(bound).pipe(
          map((world): WorldContext => ({
            ...world,
            releaseNotice: hasUnfinishedRun
              ? 'Auf der bisherigen Karte kannst du deine angefangene Mission fortsetzen.'
              : 'Die neue Weltversion passt nicht zu deinem bisherigen Stand. Du spielst auf der bisherigen Karte weiter.',
          })),
        );
      }),
      tap((world) => {
        if (world !== null) {
          this.bindings.set(key, world);
        }
      }),
    );
  }

  getEpisode(release: WorldRelease, episodeId: string): Observable<Episode> {
    return this.get<Episode>(release, `/episodes/${encodeURIComponent(episodeId)}`);
  }

  getEvent(release: WorldRelease, eventId: string): Observable<EventFile> {
    return this.get<EventFile>(release, `/events/${encodeURIComponent(eventId)}`);
  }

  /** Ein Release ist unveränderlich, deshalb genügt je Pool und Sitzung ein Abruf für alle Missionen. */
  getDataPool(release: WorldRelease, poolId: string): Observable<DataPool> {
    const key = JSON.stringify([release.world_id, release.release_id, poolId]);
    const known = this.pools.get(key);
    if (known !== undefined) {
      return known;
    }

    const pool = this.get<DataPool>(release, `/data-pools/${encodeURIComponent(poolId)}`).pipe(
      // Ein Fehlschlag bleibt nicht liegen, der nächste Aufruf fragt neu.
      tap({ error: () => this.pools.delete(key) }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.pools.set(key, pool);

    return pool;
  }

  assetUrl(release: WorldRelease, assetId: string): string {
    if (this.preview.active()) {
      return this.preview.mediaUrl(assetId);
    }

    const segments = [release.world_id, release.release_id, assetId].map(encodeURIComponent);

    return `${WORLD_MEDIA}/${segments.join('/')}`;
  }

  engineAudioUrl(file: string): string {
    return `/content/audio/engine/${file}`;
  }

  avatarUrl(file: string): string {
    return `/content/avatars/${file}`;
  }

  private get<T>(release: WorldRelease, suffix = ''): Observable<T> {
    const api = this.preview.active() ? this.preview.contentApi() : CONTENT_API;
    const url = `${api}/${encodeURIComponent(release.world_id)}${suffix}`;

    return this.inSession(this.http.get<T>(url, { params: { release_id: release.release_id } }));
  }

  private inSession<T>(request: Observable<T>): Observable<T> {
    const session = this.session;

    return defer(() =>
      session === this.session ? request.pipe(takeUntil(this.auth.sessionChanged$)) : EMPTY,
    );
  }
}

/** Bestehende Spielstands-IDs behalten ihre Bedeutung, neue dürfen hinzukommen. */
function keepsProgressIds(previous: WorldConfig, next: WorldConfig): boolean {
  return (
    previous.difficulty_levels.every(({ id }) =>
      next.difficulty_levels.some((level) => level.id === id),
    ) &&
    previous.arc_overview.stages.every(({ map_id }) =>
      next.arc_overview.stages.some((stage) => stage.map_id === map_id),
    ) &&
    previous.arc_overview.tiles.every(({ id }) =>
      next.arc_overview.tiles.some((tile) => tile.id === id),
    ) &&
    (previous.achievements ?? []).every(({ key }) =>
      next.achievements?.some((achievement) => achievement.key === key),
    ) &&
    previous.maps.every((mapEntry) => {
      const replacement = next.maps.find(({ id }) => id === mapEntry.id);

      return (
        replacement !== undefined &&
        mapEntry.tiles.every(({ id }) => replacement.tiles.some((tile) => tile.id === id)) &&
        mapEntry.nodes.every((node) =>
          replacement.nodes.some(
            ({ id, episode_ref }) => id === node.id && episode_ref === node.episode_ref,
          ),
        )
      );
    })
  );
}
