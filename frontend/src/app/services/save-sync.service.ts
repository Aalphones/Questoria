import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, inject, signal } from '@angular/core';
import { firstValueFrom, takeUntil, timeout } from 'rxjs';

import {
  ConfirmedSave,
  JournalEntry,
  SavePacket,
  SaveScope,
  TransportState,
} from '../models/save-journal.types';
import { SavegameResponse } from '../models/savegame.types';
import type { RulesFor } from '../models/world-actions.types';
import { AuthService } from './auth.service';
import { DraftPreviewService } from './draft-preview.service';
import { SaveJournal, UNSAVED, entryKey } from './save-journal';
import {
  confirm,
  confirmedFrom,
  discardConflict,
  freeze,
  freezeReset,
  reconcile,
  separateRelease,
} from './save-reconcile';
import { SaveSizeError } from './savegame-codec';

interface Reply {
  readonly savegame: SavegameResponse;
}

type PutOutcome =
  | { readonly kind: 'saved'; readonly server: ConfirmedSave }
  | { readonly kind: 'conflict' | 'missing' | 'update_required' | 'rejected' | 'unclear' };

export type ResetOutcome = 'done' | 'offline' | 'unclear' | 'failed';

/** Danach gilt die Antwort als verloren, sonst hielte eine tote Verbindung die Sperre fest. */
const REQUEST_TIMEOUT_MS = 30_000;
/** Fremde Geräte schreiben selten so oft hintereinander dazwischen. Der nächste Anlass versucht es neu. */
const MAX_ROUNDS = 6;
const LOCK_PREFIX = 'questoria.save.';
/** Wortlaut des Servers, der eine spielbare Welt ohne Stand von einer gesperrten unterscheidet. */
const NO_SAVEGAME = 'Kein Spielstand';

/**
 * Bringt offene Züge zum Server. Je Welt läuft über alle Tabs höchstens ein Versand. Wo Web Locks
 * fehlen, senden alle dasselbe eingefrorene Paket, und die Revisionsprüfung lässt nur eines zu.
 * Nach jeder unklaren Antwort steht zuerst ein GET.
 */
@Service()
export class SaveSync {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly journal = inject(SaveJournal);
  private readonly preview = inject(DraftPreviewService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly transports = signal<Readonly<Record<string, TransportState>>>({});
  private readonly tails = new Map<string, Promise<void>>();
  private readonly waiting = new Set<string>();
  private abort = new AbortController();

  constructor() {
    this.auth.sessionChanged$.subscribe(() => {
      this.abort.abort();
      this.abort = new AbortController();
      this.transports.set({});
    });
    this.journal.queued$.subscribe((world: string) => this.request(world));
    this.window?.addEventListener('online', () => this.flush());
    this.window?.addEventListener('focus', () => this.flush());
  }

  transportOf(world: string): TransportState {
    const scope = this.journal.scope();
    return scope === null ? 'idle' : (this.transports()[entryKey(scope, world)] ?? 'idle');
  }

  flush(): void {
    for (const entry of Object.values(this.journal.current())) {
      if (entry.actions.length > 0 || entry.packet !== null) this.request(entry.world);
    }
  }

  /** Mehrere Anlässe vor dem Start ergeben einen Durchgang. */
  request(world: string): void {
    const scope = this.journal.scope();
    if (scope === null || this.preview.active()) return;
    const key = entryKey(scope, world);
    if (this.waiting.has(key)) return;
    this.waiting.add(key);
    this.exclusive(key, scope, world, async () => {
      this.waiting.delete(key);
      await this.synchronize(scope, world);
    }).catch(() => {
      // Sitzungswechsel oder Speicherfehler. Das Journal behält die Züge.
      this.waiting.delete(key);
    });
  }

  async discard(world: string, conflictId: string): Promise<void> {
    const scope = this.journal.scope();
    if (scope === null) return;
    await this.store(scope, world, (entry) => discardConflict(entry, conflictId));
  }

  /**
   * Setzt die Welt auf Anfang, nur auf frisch bestätigter Basis. Offene Züge enden erst, wenn der
   * Server das Zurücksetzen belegt. `unclear` klärt der nächste Abgleich.
   */
  async reset(world: string): Promise<ResetOutcome> {
    const scope = this.journal.scope();
    if (scope === null || this.journal.blockOf(world) !== null) return 'failed';
    if (this.preview.active()) {
      await this.journal.update(scope, world, (entry) => {
        const { packet } = freezeReset(entry);
        return packet === null ? entry : { ...entry, local: packet };
      });
      return 'done';
    }

    try {
      return await this.exclusive(entryKey(scope, world), scope, world, async () => {
        const fresh = await this.refresh(scope, world);
        if (fresh === null) return 'offline';
        const { packet } = await this.journal.update(scope, world, freezeReset);
        if (packet === null) return 'failed';
        await this.deliver(scope, world, packet);
        const settled = await this.journal.read(scope, world);
        if (settled?.packet?.id === packet.id) return 'unclear';
        const { generation } = packet.state.sync;
        return settled?.base.state.sync.generation === generation ? 'done' : 'failed';
      });
    } catch {
      return 'failed';
    }
  }

  private async synchronize(scope: SaveScope, world: string): Promise<void> {
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      if (!this.journal.isCurrent(scope) || this.journal.blockOf(world) !== null) return;
      let entry = await this.journal.read(scope, world);
      // Ein vorhandenes Paket kann angekommen sein. Erst nachsehen, dann erneut senden.
      if (entry?.packet) entry = await this.refresh(scope, world);
      if (entry === null) return;
      if (entry.packet === null) entry = await this.store(scope, world, freeze);
      if (!entry?.packet) {
        this.mark(scope, world, 'idle');
        return;
      }
      if (!(await this.deliver(scope, world, entry.packet))) return;
    }
    this.mark(scope, world, 'unclear');
  }

  /** `true`, wenn der nächste Durchgang sinnvoll ist. */
  private async deliver(scope: SaveScope, world: string, packet: SavePacket): Promise<boolean> {
    this.mark(scope, world, 'sending');
    const outcome = await this.put(scope, world, packet);

    switch (outcome.kind) {
      case 'saved': {
        const saved = await this.store(
          scope,
          world,
          (entry, rules) => confirm(entry, packet.id, outcome.server, rules),
          outcome.server,
        );
        if (!saved) return false;
        this.mark(scope, world, 'idle');
        return true;
      }
      case 'conflict':
        return (await this.refresh(scope, world)) !== null;
      case 'missing':
        return this.releaseMissing(scope, world, packet);
      case 'update_required':
      case 'rejected':
        this.journal.block(scope, world, outcome.kind);
        this.mark(scope, world, 'idle');
        return false;
      case 'unclear':
        this.mark(scope, world, 'unclear');
        return false;
    }
  }

  /** Antwortet GET, ist nur das Release des Pakets weg, sonst die ganze Welt. */
  private async releaseMissing(
    scope: SaveScope,
    world: string,
    packet: SavePacket,
  ): Promise<boolean> {
    if ((await this.refresh(scope, world)) === null) return false;
    const entry = await this.store(scope, world, (current, rules) =>
      separateRelease(current, packet, rules),
    );
    const { releaseId } = packet.state.worldProgress;
    if (entry === null || entry.base.state.worldProgress.releaseId !== releaseId) return true;
    this.journal.block(scope, world, 'release');
    this.mark(scope, world, 'idle');
    return false;
  }

  /** Liest den Serverstand und gleicht das Journal ab. `null` heißt: jetzt nicht möglich. */
  private async refresh(scope: SaveScope, world: string): Promise<JournalEntry | null> {
    const known = (await this.journal.read(scope, world))?.base.revision ?? 0;
    let server: ConfirmedSave;
    try {
      const { savegame } = await this.send(this.http.get<Reply>(this.url(scope, world)));
      try {
        server = confirmedFrom(savegame);
      } catch {
        this.journal.block(scope, world, 'update_required');
        this.mark(scope, world, 'idle');
        return null;
      }
    } catch (error) {
      if (!this.journal.isCurrent(scope)) return null;
      if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
        this.mark(scope, world, 'unclear');
        return null;
      }
      if (messageOf(error) !== NO_SAVEGAME) {
        this.journal.block(scope, world, 'unavailable');
        this.mark(scope, world, 'idle');
        return null;
      }
      server = UNSAVED;
    }
    return this.store(
      scope,
      world,
      (entry, rules) => reconcile(entry, server, known, rules),
      server,
    );
  }

  private async put(scope: SaveScope, world: string, packet: SavePacket): Promise<PutOutcome> {
    let reply: Reply;
    try {
      reply = await this.send(
        this.http.put<Reply>(this.url(scope, world), {
          expected_revision: packet.expectedRevision,
          episode_id: packet.episodeId,
          node_id: packet.nodeId,
          state: packet.state,
        }),
      );
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) return { kind: 'unclear' };
      switch (error.status) {
        case 409:
          return { kind: 'conflict' };
        case 404:
          return { kind: 'missing' };
        case 422:
          return { kind: messageOf(error) === 'update_required' ? 'update_required' : 'rejected' };
        default:
          return { kind: 'unclear' };
      }
    }
    try {
      return { kind: 'saved', server: confirmedFrom(reply.savegame) };
    } catch {
      return { kind: 'update_required' };
    }
  }

  private send<T>(request: ReturnType<typeof this.http.get<T>>): Promise<T> {
    return firstValueFrom(
      request.pipe(timeout(REQUEST_TIMEOUT_MS), takeUntil(this.auth.sessionChanged$)),
    );
  }

  /** `null`, wenn das Gerät nicht schreibt. Die Züge liegen dann unverändert im Journal. */
  private async store(
    scope: SaveScope,
    world: string,
    change: (entry: JournalEntry, rules: RulesFor) => JournalEntry,
    server?: ConfirmedSave,
  ): Promise<JournalEntry | null> {
    try {
      return await this.journal.withRules(scope, world, change, server);
    } catch (error) {
      if (error instanceof SaveSizeError) this.journal.failure.set('size');
      this.mark(scope, world, 'unclear');
      return null;
    }
  }

  /** Reiht Arbeit an derselben Welt im Tab hintereinander und sperrt sie für andere Tabs. */
  private exclusive<T>(
    key: string,
    { account, profile }: SaveScope,
    world: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const { signal: aborted } = this.abort;
    const lock = LOCK_PREFIX + JSON.stringify([account, profile, world]);
    const job = (this.tails.get(key) ?? Promise.resolve()).then(async (): Promise<T> => {
      aborted.throwIfAborted();
      const locks: LockManager | undefined = this.window?.navigator.locks;
      return locks === undefined ? work() : locks.request(lock, { signal: aborted }, work);
    });
    this.tails.set(
      key,
      job.then(
        () => undefined,
        () => undefined,
      ),
    );
    return job;
  }

  private mark(scope: SaveScope, world: string, state: TransportState): void {
    if (!this.journal.isCurrent(scope)) return;
    this.transports.update((all) => ({ ...all, [entryKey(scope, world)]: state }));
  }

  private url({ profile }: SaveScope, world: string): string {
    return `/api/profiles/${profile}/savegames/${encodeURIComponent(world)}`;
  }
}

function messageOf(error: HttpErrorResponse): string | null {
  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('error' in body)) return null;
  const { error: detail } = body as { readonly error: { readonly message?: unknown } | null };
  return typeof detail?.message === 'string' ? detail.message : null;
}
