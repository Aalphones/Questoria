import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Observable, map, of, shareReplay, tap, firstValueFrom, takeUntil } from 'rxjs';

import {
  EMPTY_SAVEGAME_STATE,
  MirroredSavegame,
  SavegamePosition,
  SavegameResponse,
  SavegameState,
} from '../models/savegame.types';
import { AuthService } from './auth.service';
import { DraftPreviewService } from './draft-preview.service';
import { GameStateService } from './game-state.service';
import { decodeState, encodeState } from './savegame-codec';

type Entries = Record<string, MirroredSavegame>;
interface Reply {
  savegame: SavegameResponse;
}

@Service()
/** Abgelöst durch Journal und `SaveSync`, ohne Aufrufer. */
export class LegacySavegameService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly game = inject(GameStateService);
  private readonly preview = inject(DraftPreviewService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly entries = signal<Record<string, Entries>>({});
  private readonly loads = new Map<string, Observable<void>>();
  private readonly sending = new Set<string>();
  private readonly protectedWorlds = new Set<string>();
  private readonly protectedBuffers = new Set<string>();
  private readonly originals = new Map<string, unknown>();

  constructor() {
    this.auth.sessionChanged$.subscribe(() => {
      this.entries.set({});
      this.loads.clear();
      this.protectedWorlds.clear();
      this.protectedBuffers.clear();
      this.originals.clear();
      this.game.reset();
    });
    this.window?.addEventListener('online', () => this.flush());
    this.window?.addEventListener('focus', () => this.flush());
  }

  private scope(): string {
    return JSON.stringify([this.auth.currentUser()?.id, this.game.playerKey()]);
  }

  private readonly current = computed<Entries>(() => this.entries()[this.scope()] ?? {});
  readonly statesByTheme = computed(() =>
    Object.fromEntries(Object.entries(this.current()).map(([id, entry]) => [id, entry.state])),
  );
  readonly latest = computed(
    () =>
      Object.entries(this.current()).sort(
        ([, a], [, b]) =>
          Number(b.pending) - Number(a.pending) || b.updatedAt.localeCompare(a.updatedAt),
      )[0]?.[0] ?? null,
  );

  ensureLoaded(profile: number): Observable<void> {
    const scope = this.scope();
    if (this.preview.active()) {
      // Die Entwurfsvorschau startet leer und fragt den Server nie nach einem Spielstand.
      this.entries.update((all) => ({ ...all, [scope]: all[scope] ?? {} }));
      return of(undefined);
    }
    const cached = this.loads.get(scope);
    if (cached) {
      this.flush();
      return cached;
    }
    const load = this.http
      .get<{ savegames: SavegameResponse[] }>(`/api/profiles/${profile}/savegames`)
      .pipe(
        takeUntil(this.auth.sessionChanged$),
        map(({ savegames }) => {
          const entries: Entries = Object.create(null);
          for (const row of savegames) {
            try {
              entries[row.theme_id] = fromServer(row);
            } catch {
              this.protect(scope, row.theme_id);
            }
          }
          const upgraded = new Set(
            savegames.filter((row) => isV3(row.state)).map((row) => row.theme_id),
          );
          this.restorePending(scope, entries, upgraded);
          this.entries.update((all) => ({ ...all, [scope]: entries }));
          if (scope === this.scope()) this.flush();
        }),
        tap({ error: () => this.loads.delete(scope) }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    this.loads.set(scope, load);
    return load;
  }

  private protect(scope: string, world: string): void {
    this.protectedWorlds.add(scopeKey(scope, world));
    this.window?.alert(
      'Spielstand für ' +
        world +
        ' nicht lesbar. Diese Welt ist schreibgeschützt. Bitte die App aktualisieren.',
    );
  }

  private restorePending(scope: string, entries: Entries, upgraded: ReadonlySet<string>): void {
    let pending: unknown;
    try {
      const raw = this.window?.sessionStorage.getItem('questoria.save.v2.' + scope);
      if (raw === null || raw === undefined) return;
      pending = JSON.parse(raw);
      if (!pending || typeof pending !== 'object' || Array.isArray(pending)) throw new Error();
    } catch {
      this.protectedBuffers.add(scope);
      this.window?.alert(
        'Lokaler Spielstand nicht lesbar. Speichern ist für dieses Profil gesperrt.',
      );
      return;
    }

    let separated = false;
    for (const [world, original] of Object.entries(pending)) {
      const key = scopeKey(scope, world);
      try {
        const { item, legacy } = readPending(original);
        // Ein alter Tab könnte die aktuelle Revision kennen, aber die neuen Konten nicht.
        const downgrade = upgraded.has(world) && legacy;
        if (
          !downgrade &&
          !this.protectedWorlds.has(key) &&
          item.revision === (entries[world]?.revision ?? 0)
        ) {
          entries[world] = item;
          this.originals.set(key, original);
          continue;
        }
      } catch {
        this.protect(scope, world);
      }
      if (!this.separate(scope, world, original)) return;
      separated = true;
    }
    if (separated) this.persist(scope, entries);
  }

  private separate(scope: string, world: string, original: unknown): boolean {
    try {
      this.window?.sessionStorage.setItem(
        'questoria.save.conflict.' + scopeKey(scope, world) + '.' + crypto.randomUUID(),
        JSON.stringify(original),
      );
    } catch {
      this.protectedBuffers.add(scope);
      this.window?.alert(
        'Konflikt konnte nicht gesichert werden. Speichern gesperrt. Tab geöffnet lassen.',
      );
      return false;
    }
    this.window?.alert(
      'Lokale Änderungen für ' +
        world +
        ' passen nicht zum Serverstand. Sie bleiben separat in diesem Tab gesichert.',
    );
    return true;
  }

  stateFor(world: string): SavegameState {
    return this.current()[world]?.state ?? EMPTY_SAVEGAME_STATE;
  }

  positionFor(world: string): SavegamePosition | null {
    const entry = this.current()[world];
    return entry ? { episodeId: entry.episodeId, nodeId: entry.nodeId } : null;
  }

  restore(world: string): void {
    this.game.setActiveTheme(world);
    this.game.activeDifficultyLevel.set(this.stateFor(world).settings.difficultyLevel);
  }

  visit(world: string, release: string, position: SavegamePosition): void {
    const state = this.stateFor(world);
    const difficultyLevel = this.game.activeDifficultyLevel();
    const previous = this.positionFor(world);
    if (
      previous?.episodeId === position.episodeId &&
      previous.nodeId === position.nodeId &&
      state.settings.difficultyLevel === difficultyLevel &&
      state.worldProgress.releaseId === release &&
      this.latest() === world
    )
      return;
    this.save(
      world,
      {
        ...state,
        settings: { difficultyLevel },
        worldProgress: { ...state.worldProgress, releaseId: release },
      },
      position,
    );
  }

  save(world: string, state: SavegameState, position: SavegamePosition): void {
    const profile = this.game.playerKey();
    if (profile === null || !this.auth.currentUser() || !this.entries()[this.scope()]) return;
    if (
      this.protectedBuffers.has(this.scope()) ||
      this.protectedWorlds.has(scopeKey(this.scope(), world))
    )
      return;
    try {
      state = encodeState(state);
    } catch (error) {
      this.window?.alert(
        (error instanceof Error ? error.message : 'Speichern fehlgeschlagen.') +
          ' Der letzte gültige Stand bleibt erhalten.',
      );
      return;
    }
    const preview = this.preview.active();
    this.write(this.scope(), world, {
      ...position,
      state,
      revision: this.current()[world]?.revision ?? 0,
      // Vorschau: nur im Speicher, nie als offener Eintrag auf dem Weg zum Server.
      pending: !preview,
      updatedAt: new Date().toISOString(),
    });
    if (!preview) void this.push(profile, world);
  }

  private write(scope: string, world: string, entry: MirroredSavegame): void {
    this.originals.delete(scopeKey(scope, world));
    const items = { ...this.entries()[scope], [world]: entry };
    this.entries.update((all) => ({ ...all, [scope]: items }));
    if (!this.preview.active()) this.persist(scope, items);
  }

  private persist(scope: string, items: Entries): void {
    if (this.protectedBuffers.has(scope)) return;
    const pending = Object.fromEntries(
      Object.entries(items)
        .filter(([, item]) => item.pending)
        .map(([world, item]) => [world, this.originals.get(scopeKey(scope, world)) ?? item]),
    );
    try {
      this.window?.sessionStorage.setItem('questoria.save.v2.' + scope, JSON.stringify(pending));
    } catch {
      this.window?.alert('Lokales Speichern fehlgeschlagen. Tab geöffnet lassen.');
    }
  }

  private flush(): void {
    const profile = this.game.activeProfileId();
    if (profile !== null && !this.preview.active())
      for (const world of Object.keys(this.current())) void this.push(profile, world);
  }

  private async push(profile: number, world: string): Promise<void> {
    if (this.preview.active()) return;
    const scope = this.scope();
    const key = scopeKey(scope, world);
    if (this.sending.has(key)) return;
    this.sending.add(key);
    const url = `/api/profiles/${profile}/savegames/${encodeURIComponent(world)}`;
    const session = this.auth.sessionChanged$;
    try {
      while (
        scope === this.scope() &&
        !this.protectedBuffers.has(scope) &&
        !this.protectedWorlds.has(key)
      ) {
        const sent = this.current()[world];
        if (!sent?.pending || (sent.state.run && sent.state.worldProgress.releaseId === null))
          return;
        try {
          const { savegame } = await firstValueFrom(
            this.http
              .put<Reply>(url, {
                expected_revision: sent.revision,
                episode_id: sent.episodeId,
                node_id: sent.nodeId,
                state: sent.state,
              })
              .pipe(takeUntil(session)),
          );
          const current = this.entries()[scope]?.[world];
          if (!current) return;
          const confirmed = fromServer(savegame);
          this.write(
            scope,
            world,
            current === sent ? confirmed : { ...current, revision: confirmed.revision },
          );
        } catch (error) {
          if (!(error instanceof HttpErrorResponse) || error.status !== 409) {
            if (error instanceof HttpErrorResponse && error.status === 422) {
              this.protectedWorlds.add(key);
              this.window?.alert(
                error.error?.error?.message === 'update_required'
                  ? 'Bitte die App aktualisieren. Der Spielstand ist schreibgeschützt.'
                  : 'Spielstand abgelehnt. ' +
                      (error.error?.error?.message ?? 'Format oder Größe ungültig.'),
              );
            } else if (!(error instanceof HttpErrorResponse)) {
              if (this.entries()[scope]) this.protect(scope, world);
            } else if (error.status !== 0 && scope === this.scope())
              this.window?.alert('Spielstand konnte nicht gespeichert werden.');
            return;
          }
          const { savegame } = await firstValueFrom(
            this.http.get<Reply>(url).pipe(takeUntil(session)),
          );
          const current = this.entries()[scope]?.[world];
          if (!current) return;
          let server: MirroredSavegame;
          try {
            server = fromServer(savegame);
          } catch {
            this.protect(scope, world);
            return;
          }
          if (!this.separate(scope, world, current)) return;
          this.write(scope, world, server);
          if (scope === this.scope() && this.game.activeThemeId() === world) {
            this.window?.location.replace(resumePath(world, server));
            return;
          }
        }
      }
    } catch {
      // Bei Netzverlust während der Konfliktabfrage bleibt die ursprüngliche Basis erhalten.
    } finally {
      this.sending.delete(key);
    }
  }
}

function resumePath(world: string, position: SavegamePosition | null): string {
  const root = '/theme/' + encodeURIComponent(world);
  if (position?.episodeId) return root + '/episode/' + encodeURIComponent(position.episodeId);
  return position?.nodeId
    ? root + '/map/' + encodeURIComponent(position.nodeId)
    : root + '/timeline';
}

function fromServer(row: SavegameResponse): MirroredSavegame {
  return {
    state: decodeState(row.state),
    episodeId: row.episode_id,
    nodeId: row.node_id,
    revision: row.revision,
    pending: false,
    updatedAt: row.updated_at,
  };
}

function isV3(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'version' in state && state.version === 3;
}

function scopeKey(scope: string, world: string): string {
  return JSON.stringify([scope, world]);
}

function readPending(value: unknown): { item: MirroredSavegame; legacy: boolean } {
  if (!value || typeof value !== 'object') throw new Error();
  const item = value as Partial<MirroredSavegame>;
  const { episodeId, nodeId, revision, updatedAt } = item;
  if (
    item.pending !== true ||
    (episodeId !== null && typeof episodeId !== 'string') ||
    (nodeId !== null && typeof nodeId !== 'string') ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    typeof updatedAt !== 'string'
  )
    throw new Error();
  const state = decodeState(item.state);
  // Ein alter Lauf ohne Release wartet auf die Bindung im Welt-Resolver.
  if (!state.run || state.worldProgress.releaseId !== null) encodeState(state);
  return {
    item: { episodeId, nodeId, revision, updatedAt, pending: true, state },
    legacy: !isV3(item.state),
  };
}
