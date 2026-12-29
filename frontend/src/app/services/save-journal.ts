import { DOCUMENT } from '@angular/common';
import { Service, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';

import {
  BlockReason,
  ConfirmedSave,
  JournalEntry,
  LocalFailure,
  SaveScope,
} from '../models/save-journal.types';
import { EMPTY_SAVEGAME_STATE, WorldSave } from '../models/savegame.types';
import type { RulesFor, WorldRules } from '../models/world-actions.types';
import { AuthService } from './auth.service';
import { neighbourhoodFor } from './city-share.rules';
import { ContentService } from './content.service';
import { DraftPreviewService } from './draft-preview.service';
import { GameStateService } from './game-state.service';
import { decodeState } from './savegame-codec';

const DATABASE = 'questoria.saves';
const DATABASE_VERSION = 1;
const STORE = 'journal';
const CHANNEL = 'questoria.saves';

type Entries = Readonly<Record<string, JournalEntry>>;
type Change = (entry: JournalEntry) => JournalEntry;

class NeedsRules extends Error {
  constructor(readonly release: string) {
    super('Regeln nachladen');
  }
}

export class RulesUnavailable extends Error {}

export const UNSAVED: ConfirmedSave = {
  state: EMPTY_SAVEGAME_STATE,
  episodeId: null,
  nodeId: null,
  revision: 0,
  updatedAt: '',
};

/**
 * Das Journal je Konto, Profil und Welt in IndexedDB (ADR-034). Bestätigte Basis, offene Züge,
 * Paket und Konflikte ändern sich immer gemeinsam in einer Transaktion, über die auch mehrere Tabs
 * laufen. Die Signale zeigen nur, was schon dauerhaft liegt. Eine Vorschau bleibt im Speicher.
 */
@Service()
export class SaveJournal {
  private readonly auth = inject(AuthService);
  private readonly content = inject(ContentService);
  private readonly game = inject(GameStateService);
  private readonly preview = inject(DraftPreviewService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly channel = this.openChannel();
  private readonly session = signal(0);
  private readonly profiles = signal<Readonly<Record<string, Entries>>>({});
  private readonly blocks = signal<Readonly<Record<string, BlockReason>>>({});
  private database: Promise<IDBDatabase> | null = null;

  /** Letzter Fehlschlag beim Ablegen. Bleibt bis zum nächsten Erfolg sichtbar. */
  readonly failure = signal<LocalFailure | null>(null);
  /** Meldet eine Welt mit neuen Zügen an den Versand. */
  readonly queued$ = new Subject<string>();

  readonly scope = computed<SaveScope | null>(() => {
    const account = this.auth.currentUser()?.id;
    const profile = this.game.playerKey();
    return account === undefined || profile === null
      ? null
      : { account, profile, session: this.session() };
  });

  readonly isOpen = computed(() => this.entriesOf(this.scope()) !== undefined);
  readonly current = computed<Entries>(() => this.entriesOf(this.scope()) ?? {});

  constructor() {
    this.auth.sessionChanged$.subscribe(() => {
      this.session.update((count: number) => count + 1);
      this.profiles.set({});
      this.blocks.set({});
      this.failure.set(null);
    });
  }

  isCurrent(scope: SaveScope): boolean {
    const current = this.scope();
    return current !== null && scopeKey(current) === scopeKey(scope);
  }

  blockOf(world: string): BlockReason | null {
    const scope = this.scope();
    return scope === null ? null : (this.blocks()[entryKey(scope, world)] ?? null);
  }

  block(scope: SaveScope, world: string, reason: BlockReason): void {
    this.blocks.update((all) => ({ ...all, [entryKey(scope, world)]: reason }));
  }

  /** Liest alle Welten des Profils. Einträge einer neueren App-Version bleiben unberührt gesperrt. */
  async readAll(scope: SaveScope): Promise<readonly JournalEntry[]> {
    if (this.preview.active()) return [];
    const { account, profile } = scope;
    const range = IDBKeyRange.bound([account, profile], [account, profile, []]);
    const rows = await this.run('readonly', (store) => store.getAll(range));
    const entries: JournalEntry[] = [];
    for (const row of rows as readonly { readonly world: string }[]) {
      try {
        entries.push(decodeEntry(row));
      } catch {
        this.block(scope, row.world, 'update_required');
      }
    }
    return entries;
  }

  async read(scope: SaveScope, world: string): Promise<JournalEntry | null> {
    if (this.preview.active()) return this.entriesOf(scope)?.[world] ?? null;
    const row = await this.run('readonly', (store) => store.get(recordKey(scope, world)));
    return row === undefined ? null : decodeEntry(row);
  }

  /** Macht die Welten des Profils sichtbar. Erst danach nimmt das Journal Züge an. */
  open(scope: SaveScope, entries: readonly JournalEntry[]): void {
    if (!this.isCurrent(scope)) return;
    this.profiles.update((all) => ({
      ...all,
      [scopeKey(scope)]: Object.fromEntries(entries.map((entry) => [entry.world, entry])),
    }));
  }

  /** Nur zeigen, nicht ablegen: Rückfall, wenn das Gerät kein Journal führen kann. */
  show(scope: SaveScope, entry: JournalEntry): void {
    if (!this.isCurrent(scope) || this.entriesOf(scope) === undefined) return;
    this.profiles.update((all) => ({
      ...all,
      [scopeKey(scope)]: { ...all[scopeKey(scope)], [entry.world]: entry },
    }));
  }

  /**
   * Liest und schreibt in einer Transaktion. `change` läuft synchron und darf werfen, dann bleibt
   * alles beim Alten. Das Ergebnis erscheint erst, wenn die Transaktion abgeschlossen ist.
   */
  async update(scope: SaveScope, world: string, change: Change): Promise<JournalEntry> {
    if (this.preview.active()) {
      const next = change(this.entriesOf(scope)?.[world] ?? newEntry(scope, world));
      this.show(scope, next);
      return next;
    }

    const database = await this.openDatabase();
    const next = await new Promise<JournalEntry>((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite', { durability: 'strict' });
      const store = transaction.objectStore(STORE);
      const request = store.get(recordKey(scope, world));
      let result: JournalEntry | undefined;
      let failure: unknown;
      request.onsuccess = (): void => {
        try {
          const stored: unknown = request.result;
          const before = stored === undefined ? newEntry(scope, world) : decodeEntry(stored);
          result = change(before);
          if (result !== before) store.put(result);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = (): void => {
        if (result === undefined) reject(new Error('Journal ohne Ergebnis.'));
        else resolve(result);
      };
      transaction.onabort = (): void =>
        reject(asError(failure ?? transaction.error, 'Journal nicht beschreibbar.'));
    });

    this.show(scope, next);
    this.channel?.postMessage({ account: scope.account, profile: scope.profile, world });
    return next;
  }

  /** Ergänzt die Regeln einer Basiswelt um die anderen Welten desselben Profils (ADR-065). */
  inCity<Rules extends WorldRules | null>(scope: SaveScope, world: string, rules: Rules): Rules {
    const entries = this.entriesOf(scope);
    if (!rules?.base || entries === undefined) return rules;
    const prefix = scopeKey(scope);
    const hasUnknownNeighbours = Object.entries(this.blocks()).some(
      ([key, reason]: [string, BlockReason]) => {
        const [owner, other] = JSON.parse(key) as [string, string];
        return reason === 'update_required' && owner === prefix && other !== world;
      },
    );
    return {
      ...rules,
      neighbourhood: neighbourhoodFor(world, Object.values(entries)),
      cityWorldId: world,
      hasUnknownNeighbours,
    };
  }

  /** Vor Replay alle beteiligten Releases laden. Bei einem Tabwechsel währenddessen
   * bricht die Transaktion vor dem Schreiben ab und liest mit den neuen Regeln erneut. */
  async withRules(
    scope: SaveScope,
    world: string,
    change: (entry: JournalEntry, rules: RulesFor) => JournalEntry,
    server?: ConfirmedSave,
  ): Promise<JournalEntry> {
    const known = new Map<string, WorldRules | null>();
    const load = async (id: string | null): Promise<void> => {
      if (!id || known.has(id)) return;
      try {
        known.set(id, await this.content.loadRules(world, id));
      } catch {
        throw new RulesUnavailable();
      }
    };
    const rules: RulesFor = (id) => {
      if (id === null) return null;
      if (known.has(id)) return this.inCity(scope, world, known.get(id) ?? null);
      const cached = this.content.rulesFor(world, id);
      if (!cached) throw new NeedsRules(id);
      return this.inCity(scope, world, cached);
    };
    const pending = this.entriesOf(scope)?.[world]?.actions ?? [];
    if (pending.length && server) {
      await load(server.state.worldProgress.releaseId);
      for (const { releaseId, input } of pending) {
        await load(releaseId);
        if (input.type === 'visited') await load(input.releaseId);
      }
    }
    while (this.isCurrent(scope)) {
      try {
        return await this.update(scope, world, (entry) => change(entry, rules));
      } catch (error) {
        if (!(error instanceof NeedsRules)) throw error;
        await load(error.release);
      }
    }
    throw new RulesUnavailable();
  }

  private entriesOf(scope: SaveScope | null): Entries | undefined {
    return scope === null ? undefined : this.profiles()[scopeKey(scope)];
  }

  private async run<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await this.openDatabase();
    return new Promise<T>((resolve, reject) => {
      const request = work(database.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = (): void => resolve(request.result);
      request.onerror = (): void => reject(asError(request.error, 'Journal nicht lesbar.'));
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const factory = this.window?.indexedDB;
      if (!factory) throw new Error('Dieser Browser bietet keinen lokalen Speicher.');
      const request = factory.open(DATABASE, DATABASE_VERSION);
      request.onupgradeneeded = (): void => {
        request.result.createObjectStore(STORE, { keyPath: ['account', 'profile', 'world'] });
      };
      request.onsuccess = (): void => {
        const database = request.result;
        const forget = (): void => {
          this.database = null;
        };
        // Eine neuere App-Version in einem anderen Tab darf die Datenbank umbauen.
        database.onversionchange = (): void => {
          database.close();
          forget();
        };
        database.onclose = forget;
        resolve(database);
      };
      request.onerror = (): void => reject(asError(request.error, 'Journal nicht erreichbar.'));
    }).catch((error: unknown) => {
      this.database = null;
      throw error;
    });
    return this.database;
  }

  private openChannel(): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({
      data,
    }: MessageEvent<Omit<SaveScope, 'session'> & { world: string }>) => {
      const scope = this.scope();
      if (scope?.account !== data.account || scope.profile !== data.profile) return;
      this.read(scope, data.world).then(
        (entry: JournalEntry | null) => {
          if (entry !== null) this.show(scope, entry);
        },
        () => this.failure.set('storage'),
      );
    };
    return channel;
  }
}

export function entryKey(scope: SaveScope, world: string): string {
  return JSON.stringify([scopeKey(scope), world]);
}

function scopeKey({ account, profile, session }: SaveScope): string {
  return JSON.stringify([account, profile, session]);
}

function recordKey({ account, profile }: SaveScope, world: string): IDBValidKey {
  return [account, profile, world];
}

export function newEntry(
  { account, profile }: SaveScope,
  world: string,
  base: ConfirmedSave = UNSAVED,
): JournalEntry {
  const { state, episodeId, nodeId } = base;
  return {
    format: 1,
    account,
    profile,
    world,
    base,
    actions: [],
    local: { state, episodeId, nodeId },
    packet: null,
    conflicts: [],
    touchedAt: '',
  };
}

function decodeEntry(value: unknown): JournalEntry {
  const entry = value as JournalEntry;
  if (entry.format !== 1) throw new Error('Unbekanntes Journalformat.');
  const decoded = <T extends WorldSave>(save: T): T => ({
    ...save,
    state: decodeState(save.state, true),
  });
  return { ...entry, base: decoded(entry.base), local: decoded(entry.local) };
}

function asError(cause: unknown, fallback: string): unknown {
  return cause ?? new Error(fallback);
}
