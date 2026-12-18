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

type Entries = Record<string, MirroredSavegame>;
interface Reply {
  savegame: SavegameResponse;
}

@Service()
export class SavegameService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly game = inject(GameStateService);
  private readonly preview = inject(DraftPreviewService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly entries = signal<Record<string, Entries>>({});
  private readonly loads = new Map<string, Observable<void>>();
  private readonly sending = new Set<string>();

  constructor() {
    this.auth.sessionChanged$.subscribe(() => {
      this.entries.set({});
      this.loads.clear();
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
          const entries: Entries = {};
          for (const row of savegames) entries[row.theme_id] = fromServer(row);
          const raw = this.window?.sessionStorage.getItem('questoria.save.v2.' + scope);
          let conflict = false;
          if (raw) {
            try {
              const pending = JSON.parse(raw) as Entries;
              for (const [world, item] of Object.entries(pending)) {
                if (
                  item?.pending &&
                  item.state?.version === 2 &&
                  item.state.worldProgress?.version === 1 &&
                  (entries[world] || item.revision === 0)
                ) {
                  const remote = entries[world];
                  if (remote && remote.revision !== item.revision) {
                    entries[world] = resolveConflict(remote, item);
                    conflict = true;
                  } else {
                    entries[world] = item;
                  }
                }
              }
            } catch {
              this.window?.alert(
                'Der lokale Spielstand ist beschädigt. Der Serverstand wird verwendet.',
              );
            }
          }
          this.entries.update((all) => ({ ...all, [scope]: entries }));
          if (conflict) {
            this.persist(scope, entries);
            if (scope === this.scope())
              this.window?.alert(
                'Ein anderer Spielstand lag vor. Serverstand und gemeinsame Freischaltungen wurden übernommen.',
              );
          }
          if (scope === this.scope()) this.flush();
        }),
        tap({ error: () => this.loads.delete(scope) }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    this.loads.set(scope, load);
    return load;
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
    const items = { ...this.entries()[scope], [world]: entry };
    this.entries.update((all) => ({ ...all, [scope]: items }));
    if (!this.preview.active()) this.persist(scope, items);
  }

  private persist(scope: string, items: Entries): void {
    const pending = Object.fromEntries(Object.entries(items).filter(([, item]) => item.pending));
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
    const key = scope + world;
    if (this.sending.has(key)) return;
    this.sending.add(key);
    const url = `/api/profiles/${profile}/savegames/${encodeURIComponent(world)}`;
    const session = this.auth.sessionChanged$;
    try {
      while (scope === this.scope()) {
        const sent = this.current()[world];
        if (!sent?.pending) return;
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
          this.write(
            scope,
            world,
            current === sent ? fromServer(savegame) : { ...current, revision: savegame.revision },
          );
        } catch (error) {
          if (!(error instanceof HttpErrorResponse) || error.status !== 409) {
            if (error instanceof HttpErrorResponse && error.status !== 0 && scope === this.scope())
              this.window?.alert('Spielstand konnte nicht gespeichert werden.');
            return;
          }
          const { savegame } = await firstValueFrom(
            this.http.get<Reply>(url).pipe(takeUntil(session)),
          );
          const current = this.entries()[scope]?.[world];
          if (!current) return;
          const server = fromServer(savegame);
          this.write(scope, world, resolveConflict(server, current));
          if (scope === this.scope()) {
            this.window?.alert(
              'Der Spielstand wurde parallel geändert. Du spielst mit dem Serverstand und gemeinsamen Freischaltungen weiter.',
            );
            if (this.game.activeThemeId() === world) {
              this.window?.location.replace(resumePath(world, server));
              return;
            }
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

export function resumePath(world: string, position: SavegamePosition | null): string {
  const root = '/theme/' + encodeURIComponent(world);
  if (position?.episodeId) return root + '/episode/' + encodeURIComponent(position.episodeId);
  return position?.nodeId
    ? root + '/map/' + encodeURIComponent(position.nodeId)
    : root + '/timeline';
}

function fromServer(row: SavegameResponse): MirroredSavegame {
  return {
    state: row.state,
    episodeId: row.episode_id,
    nodeId: row.node_id,
    revision: row.revision,
    pending: false,
    updatedAt: row.updated_at,
  };
}

function resolveConflict(server: MirroredSavegame, current: MirroredSavegame): MirroredSavegame {
  const state = mergeSets(server.state, current.state);
  return { ...server, state, pending: JSON.stringify(state) !== JSON.stringify(server.state) };
}

function mergeSets(server: SavegameState, local: SavegameState): SavegameState {
  const remote = server.worldProgress;
  const mine = local.worldProgress;
  if (remote.releaseId !== mine.releaseId) return server;
  const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];
  const tiles = { ...server.revealedTiles };
  for (const [scope, ids] of Object.entries(local.revealedTiles))
    tiles[scope] = union(tiles[scope] ?? [], ids);
  return {
    ...server,
    revealedTiles: tiles,
    progress: {
      ...server.progress,
      ...Object.fromEntries(Object.entries(local.progress).filter(([id]) => !server.progress[id])),
    },
    worldProgress: {
      ...remote,
      blueprints: union(remote.blueprints, mine.blueprints),
      medals: union(remote.medals, mine.medals),
      completedMissions: union(remote.completedMissions, mine.completedMissions),
      receipts: union(remote.receipts, mine.receipts),
    },
  };
}
