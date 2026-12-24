import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Service, computed, inject } from '@angular/core';
import { Observable, defer, from, map, of, shareReplay, switchMap, takeUntil, tap } from 'rxjs';

import { ConfirmedSave, JournalEntry, SaveScope } from '../models/save-journal.types';
import {
  EMPTY_SAVEGAME_STATE,
  SavegamePosition,
  SavegameResponse,
  SavegameState,
} from '../models/savegame.types';
import type { DispatchResult, RulesFor } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import { AuthService } from './auth.service';
import { ContentService } from './content.service';
import { DraftPreviewService } from './draft-preview.service';
import { GameStateService } from './game-state.service';
import { readLegacyBuffers } from './legacy-save-import';
import { RulesUnavailable, SaveJournal, entryKey, newEntry } from './save-journal';
import { confirmedFrom, reconcile } from './save-reconcile';
import { SaveSync } from './save-sync.service';
import { isReleaseBound } from './savegame-codec';
import { WorldActions, adoptLegacy, previewVisit } from './world-actions';

/**
 * Lesesicht auf die Spielstände des aktiven Profils. Lädt sie einmal je Sitzung und gleicht dabei
 * das Journal ab. Geändert wird ausschließlich über `WorldActions`.
 */
@Service()
export class SavegameService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly game = inject(GameStateService);
  private readonly preview = inject(DraftPreviewService);
  private readonly journal = inject(SaveJournal);
  private readonly sync = inject(SaveSync);
  private readonly actions = inject(WorldActions);
  private readonly content = inject(ContentService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly loads = new Map<string, Observable<void>>();

  constructor() {
    this.window?.document.addEventListener('visibilitychange', () => {
      const world = this.game.activeThemeId();
      if (world && this.window?.document.visibilityState === 'visible') {
        void this.settleOnReturn(world);
      }
    });
    this.auth.sessionChanged$.subscribe(() => {
      this.actions.synchronize(null);
      this.loads.clear();
      this.game.reset();
    });
  }

  readonly statesByTheme = computed<Readonly<Record<string, SavegameState>>>(() =>
    Object.fromEntries(
      Object.entries(this.journal.current()).map(([world, entry]) => [world, entry.local.state]),
    ),
  );

  /** Zuletzt gespielte Welt. Offene Züge sind immer jünger als jeder Serverstand. */
  readonly latest = computed<string | null>(() => {
    const [first] = Object.values(this.journal.current())
      .filter((entry: JournalEntry) => this.journal.blockOf(entry.world) === null)
      .filter((entry: JournalEntry) => entry.base.revision > 0 || entry.actions.length > 0)
      .sort(
        (a: JournalEntry, b: JournalEntry) =>
          Number(b.actions.length > 0) - Number(a.actions.length > 0) ||
          playedAt(b).localeCompare(playedAt(a)),
      );
    return first?.world ?? null;
  });

  ensureLoaded(profile: number): Observable<void> {
    const scope = this.journal.scope();
    if (scope === null) return of(undefined);
    if (this.preview.active()) {
      // Die Entwurfsvorschau startet leer und fragt den Server nie nach einem Spielstand.
      if (!this.journal.isOpen()) this.journal.open(scope, []);
      return of(undefined);
    }

    const key = entryKey(scope, '');
    const cached = this.loads.get(key);
    if (cached) {
      this.sync.flush();
      return cached;
    }
    const load = defer(() => from(this.readJournal(scope))).pipe(
      // Zuerst das Journal: Seine Revisionen zeigen, ob die Antwort des Servers veraltet ist.
      switchMap((stored: readonly JournalEntry[]) =>
        this.http
          .get<{ savegames: SavegameResponse[] }>(`/api/profiles/${profile}/savegames`, {
            observe: 'response',
          })
          .pipe(
            switchMap(({ headers, body }) => {
              if (!body) throw new Error('Spielstände fehlen');
              this.actions.synchronize(headers.get('Date'));
              return from(this.adopt(scope, stored, body.savegames));
            }),
          ),
      ),
      takeUntil(this.auth.sessionChanged$),
      map(() => undefined),
      tap({ error: () => this.loads.delete(key) }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.loads.set(key, load);
    return load;
  }

  stateFor(world: string): SavegameState {
    return this.journal.current()[world]?.local.state ?? EMPTY_SAVEGAME_STATE;
  }

  positionFor(world: string): SavegamePosition | null {
    return this.journal.current()[world]?.local ?? null;
  }

  restore(world: string): void {
    this.game.setActiveTheme(world);
    const { difficultyLevel } = this.stateFor(world).settings;
    // Ließ sich die Wahl nicht ablegen, gilt sie wenigstens in diesem Tab weiter.
    if (difficultyLevel !== null) this.game.activeDifficultyLevel.set(difficultyLevel);
  }

  /** Züge, die noch auf den Versand warten. Solange welche da sind, wechselt die Welt kein Release. */
  hasPendingActions(world: string): boolean {
    return (this.journal.current()[world]?.actions.length ?? 0) > 0;
  }

  /**
   * Der Stand, den ein Besuch von `releaseId` ergäbe, samt Übergängen und Freischaltungen, ohne ihn
   * abzulegen. Fehlen Regeln im Speicher, bleibt der bisherige Stand die Grundlage.
   */
  projectedProgress(world: string, releaseId: string): WorldProgress {
    const scope = this.journal.scope();
    const entry = this.journal.current()[world] ?? (scope === null ? null : newEntry(scope, world));
    const fallback = this.stateFor(world).worldProgress;
    if (entry === null) return fallback;
    const rules: RulesFor = (id: string | null) =>
      id === null ? null : (this.content.rulesFor(world, id) ?? null);
    return previewVisit(entry, releaseId, rules, this.actions.nowMs())?.state.worldProgress ?? fallback;
  }

  /** `null`, wenn nichts zu sichern war. */
  async visit(
    world: string,
    releaseId: string,
    position: SavegamePosition,
  ): Promise<DispatchResult | null> {
    const { settings, worldProgress } = this.stateFor(world);
    const { episodeId, nodeId } = position;
    const difficultyLevel = this.game.activeDifficultyLevel();
    const previous = this.positionFor(world);
    if (
      previous?.episodeId === episodeId &&
      previous.nodeId === nodeId &&
      settings.difficultyLevel === difficultyLevel &&
      worldProgress.releaseId === releaseId &&
      this.latest() === world
    ) {
      await this.settleOnReturn(world);
      return null;
    }
    return this.actions.dispatch(
      world,
      { type: 'level_chosen', difficultyLevel },
      { type: 'visited', releaseId, episodeId, nodeId },
    );
  }

  private async settleOnReturn(world: string): Promise<void> {
    const { releaseId } = this.stateFor(world).worldProgress;
    if (releaseId && this.content.rulesFor(world, releaseId)?.base)
      await this.actions.dispatch(world, { type: 'settle' });
  }

  private async readJournal(scope: SaveScope): Promise<readonly JournalEntry[]> {
    try {
      return await this.journal.readAll(scope);
    } catch {
      this.journal.failure.set('storage');
      return [];
    }
  }

  private async adopt(
    scope: SaveScope,
    stored: readonly JournalEntry[],
    savegames: readonly SavegameResponse[],
  ): Promise<void> {
    const known = new Map(stored.map((entry) => [entry.world, entry.base.revision]));
    const upgraded = new Set<string>();
    const confirmed = new Map<string, ConfirmedSave>();
    for (const row of savegames) {
      if (isReleaseBound(row.state)) {
        upgraded.add(row.theme_id);
      }
      try {
        confirmed.set(row.theme_id, confirmedFrom(row));
      } catch {
        this.journal.block(scope, row.theme_id, 'update_required');
      }
    }
    this.journal.open(scope, stored);

    for (const [world, server] of confirmed) {
      try {
        await this.journal.withRules(
          scope,
          world,
          (entry, rules) => reconcile(entry, server, known.get(world) ?? 0, rules),
          server,
        );
      } catch (error) {
        if (error instanceof RulesUnavailable) throw error;
        this.journal.failure.set('storage');
        this.journal.show(scope, newEntry(scope, world, server));
      }
    }

    const listed = new Set(savegames.map((row) => row.theme_id));
    for (const { world, base } of stored) {
      if (base.revision > 0 && !listed.has(world)) this.journal.block(scope, world, 'unavailable');
    }

    await this.importLegacy(scope, upgraded);
    if (this.journal.isCurrent(scope)) this.sync.flush();
  }

  /** Ein Puffer verschwindet erst, wenn alle seine Welten im Journal liegen. */
  private async importLegacy(scope: SaveScope, upgraded: ReadonlySet<string>): Promise<void> {
    const storage = this.window?.sessionStorage;
    if (!storage) return;
    try {
      const buffers = readLegacyBuffers(storage, scope.account, scope.profile, upgraded);
      for (const { storageKey, saves } of buffers) {
        for (const { id, world, input } of saves) {
          await this.journal.withRules(scope, world, (entry, rules) =>
            adoptLegacy(entry, id, input, rules),
          );
        }
        storage.removeItem(storageKey);
      }
    } catch {
      this.window?.alert(
        'Ein älterer Zwischenstand aus diesem Tab ließ sich nicht übernehmen. Er bleibt hier unverändert liegen. Bitte den Tab geöffnet lassen.',
      );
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

function playedAt(entry: JournalEntry): string {
  return entry.actions.length > 0 ? entry.touchedAt : entry.base.updatedAt;
}
