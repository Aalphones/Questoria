import { adaptation } from './learning-adapt';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Observable,
  catchError,
  defer,
  firstValueFrom,
  forkJoin,
  from,
  map,
  of,
  shareReplay,
  switchMap,
  takeUntil,
  tap,
  throwError,
  timeout,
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
import { boundTaskPool, selectTaskSets, taskSetId, type TaskSetBindings } from './personal-task-sets';
import type { DataPool } from '../models/dynamic-data.types';
import type { WorldRules } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import { AuthService } from './auth.service';
import { catalogRules, keepsEconomy } from './catalog.rules';
import { preparePhysicsRules } from './physics/profile-preload';
import { CONTENT_API, WORLD_MEDIA } from './content-endpoints';
import { DraftPreviewService } from './draft-preview.service';

/** Obergrenze der Katalogseiten zu je 50 Welten — schützt vor einem Cursor, der nie endet. */
const MAX_CATALOG_PAGES = 10;

/** Was beim Öffnen einer Welt über einen möglichen Releasewechsel entscheidet. */
export interface WorldOpening {
  /** Karten prüfen das aktive Release, Missionen bleiben beim gebundenen. */
  readonly atMap: boolean;
  readonly inCity?: boolean;
  readonly hasPendingActions: boolean;
  readonly savedRelease: string | null;
  /** Was das Profil besitzt und gebaut hat. Daran misst sich, ob ein Katalog verträglich ist. */
  readonly savedProgress: WorldProgress;
}

/** Das Release, an dem der Spielstand hängt, ist für dieses Konto nicht mehr abrufbar. */
export class ReleaseUnavailable extends Error {
  constructor() {
    super('Die gespeicherte Weltversion ist nicht mehr erreichbar.');
  }
}

@Service()
export class ContentService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly preview = inject(DraftPreviewService);
  private readonly bindings = new Map<string, WorldContext>();
  private readonly rules = new Map<string, WorldRules>();
  private readonly contexts = new Map<string, WorldContext>();
  private cityCatalog: MainHub = { installed_themes: [] };
  private readonly pools = new Map<string, Observable<DataPool>>();
  private readonly taskSets = new Map<string, Observable<DataPool>>();
  private session = Symbol();

  constructor() {
    this.auth.sessionChanged$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.session = Symbol();
      this.bindings.clear();
      this.rules.clear();
      this.contexts.clear();
      this.cityCatalog = { installed_themes: [] };
      this.pools.clear();
      this.taskSets.clear();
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
        tap((catalog) => { this.cityCatalog = catalog; }),
      ),
    );
  }

  getCityThemes(): Observable<MainHub> {
    return this.getInstalledThemes().pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 0
          ? of(this.cityCatalog)
          : throwError(() => error),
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
      switchMap(({ config, manifest }): Observable<WorldContext> => {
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

        const key = JSON.stringify([world_id, release_id]);
        const city = config.base_id === undefined ? undefined : config.economy?.base[config.base_id]?.city;
        const textureIds = [city?.ground_asset_id, city?.road_asset_id, city?.water_asset_id, city?.shore_asset_id];
        const cityTextureHashes = Object.fromEntries(textureIds.flatMap((id): [string, string][] => {
          const hash = id === undefined ? undefined : manifest.asset_hashes?.[id];
          return id === undefined || typeof hash !== 'string' ? [] : [[id, hash]];
        }));
        const world = { ...config, world_id, release_id, cityTextureHashes };
        const rules=catalogRules(config),session=this.session;
        return from(preparePhysicsRules(rules)).pipe(map(()=>{
          if(session!==this.session)throw new Error('Sitzung beendet.');
          this.rules.set(key,rules);
          this.contexts.set(key,world);
          return world;
        }));
      }),
    );
  }

  rulesFor(world: string, release: string): WorldRules | undefined {
    return this.rules.get(JSON.stringify([world, release]));
  }

  /** Die Stadt öffnet Nebenschauplätze in ihrer gespielten Fassung, ohne den Besuchsort zu ändern. */
  cityWorld(release: WorldRelease): Observable<WorldContext> {
    return this.getWorldConfig(release).pipe(
      catchError((error: unknown) => {
        const cached = this.contexts.get(JSON.stringify([release.world_id, release.release_id]));
        return cached !== undefined && error instanceof HttpErrorResponse && error.status === 0
          ? of(cached)
          : throwError(() => error);
      }),
    );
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

  /**
   * Das Release, auf dem dieses Profil die Welt spielt. Ein neueres aktives Release (oder ein
   * Rückruf auf ein älteres) wird nur angeboten, wenn keine Züge auf den Versand warten und
   * Karten- wie Wirtschaftskatalog verträglich sind. Eine aktive Einzelpartie bleibt an ihr Release gebunden. Sonst bleibt das bisherige
   * Release mit einem Hinweis. Fehlt der Zugriff darauf, endet das mit `ReleaseUnavailable`.
   */
  openWorld(
    worldId: string,
    profileId: number | null,
    opening: WorldOpening,
  ): Observable<WorldContext | null> {
    const session = this.preview.session();
    if (session !== null) {
      return worldId === session.world_id
        ? this.getWorldConfig({ world_id: worldId, release_id: session.release_id })
        : of(null);
    }

    const key = JSON.stringify([profileId, worldId]);
    const bound = this.bindings.get(key);
    const open = (release: WorldRelease) => opening.inCity ? this.cityWorld(release) : this.getWorldConfig(release);
    const { savedRelease } = opening;
    // Nach einem Abgleich kann der Spielstand an ein anderes Release gebunden sein als dieser Tab.
    if (savedRelease && bound?.release_id !== savedRelease) {
      return this.boundConfig({ world_id: worldId, release_id: savedRelease }, opening.inCity).pipe(
        tap((world) => this.bindings.set(key, world)),
        switchMap(() => this.openWorld(worldId, profileId, { ...opening, savedRelease: null })),
      );
    }

    if (bound !== undefined && !opening.atMap) {
      return this.boundConfig(bound, opening.inCity);
    }

    return (opening.inCity ? this.getCityThemes() : this.getInstalledThemes()).pipe(
      switchMap((catalog) => {
        const entry = catalog.installed_themes.find((item) => item.world_id === worldId);

        return entry === undefined ? of(null) : open(entry);
      }),
      switchMap((candidate) => {
        if (candidate === null || bound === undefined || bound.release_id === candidate.release_id) {
          return of(candidate);
        }
        const notice = this.switchNotice(bound, candidate, opening);
        if (notice === null) {
          return of(candidate);
        }

        return this.boundConfig(bound, opening.inCity).pipe(
          map((world): WorldContext => ({ ...world, releaseNotice: notice })),
        );
      }),
      tap((world) => {
        if (world !== null) {
          this.bindings.set(key, world);
        }
      }),
    );
  }

  /**
   * Bleibt auf `releaseId`, wenn der Spielstand den Wechsel nicht übernommen hat. Die Bindung des
   * Tabs folgt erst dem gesicherten Stand.
   */
  keepRelease(
    worldId: string,
    profileId: number | null,
    releaseId: string,
    notice: string,
  ): Observable<WorldContext> {
    const key = JSON.stringify([profileId, worldId]);

    return this.boundConfig({ world_id: worldId, release_id: releaseId }).pipe(
      map((world): WorldContext => ({ ...world, releaseNotice: notice })),
      tap((world) => this.bindings.set(key, world)),
    );
  }

  /** `null`: Der Wechsel ist erlaubt. Sonst der Grund, warum das bisherige Release bleibt. */
  private switchNotice(
    bound: WorldContext,
    candidate: WorldContext,
    opening: WorldOpening,
  ): string | null {
    if (opening.hasPendingActions) {
      return 'Dein Stand wird noch gesichert. Die neue Weltversion übernimmst du danach.';
    }
    const before = this.rulesFor(bound.world_id, bound.release_id);
    const after = this.rulesFor(candidate.world_id, candidate.release_id);
    if (
      before !== undefined &&
      after !== undefined &&
      keepsProgressIds(bound, candidate) &&
      keepsEconomy(before, after, opening.savedProgress)
    ) {
      return null;
    }
    return 'Die neue Weltversion passt nicht zu deinem Spielstand. Du spielst mit der bisherigen Version weiter.';
  }

  /** Das gebundene Release. Ohne Zugriff darauf bleibt der Spielstand unberührt liegen. */
  private boundConfig(release: WorldRelease, inCity = false): Observable<WorldContext> {
    return (inCity ? this.cityWorld(release) : this.getWorldConfig(release)).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404)) {
          return throwError(() => new ReleaseUnavailable());
        }
        return throwError(() => error);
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

  getLearningState(release: WorldRelease, profileId: number) {
    if (this.preview.active() || profileId <= 0) return of(undefined);
    return this.inSession(this.http.get<Parameters<typeof adaptation>[0]>(
      `/api/profiles/${profileId}/learning-state`, { params: { world_id: release.world_id } },
    )).pipe(timeout({ first: 12_000 }), map(adaptation), catchError(() => of(undefined)));
  }

  /** Active assignment changes between runs; never cache this endpoint. */
  getActiveTaskSets(release: WorldRelease,profileId: number,pools: readonly string[]): Observable<TaskSetBindings | undefined> {
    if(this.preview.active() || pools.length===0 || profileId<=0)return of(undefined);
    return this.inSession(this.http.get<unknown>(`/api/profiles/${profileId}/task-sets`,{
      params:{world_id:release.world_id,release_id:release.release_id},
    })).pipe(timeout({ first: 12_000 }), map(raw => selectTaskSets(raw, pools)));
  }

  /** Versions are immutable and profile-scoped. A failed bound fetch is never
   * replaced by the standard pool, and may be retried after reconnecting. */
  getTaskSet(release: WorldRelease,profileId: number,setId: string,poolId: string): Observable<DataPool> {
    if(this.preview.active()||profileId<=0||!taskSetId(setId))return throwError(()=>new Error('Persönlicher Aufgabensatz nicht erreichbar.'));
    const key=JSON.stringify([profileId,release.world_id,release.release_id,setId,poolId]),known=this.taskSets.get(key);
    if(known!==undefined)return known;
    const pool=this.inSession(this.http.get<unknown>(`/api/profiles/${profileId}/task-sets/${encodeURIComponent(setId)}`,{params:{world_id:release.world_id,release_id:release.release_id}})).pipe(
      timeout({ first: 12_000 }),
      map(raw => boundTaskPool(raw, poolId)),
      tap({error:()=>this.taskSets.delete(key)}),
      shareReplay({bufferSize:1,refCount:false}),
    );
    this.taskSets.set(key,pool);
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
    (previous.world_type ?? 'adventure') === (next.world_type ?? 'adventure') &&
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
