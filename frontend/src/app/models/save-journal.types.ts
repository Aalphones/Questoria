import { SavegameState, WorldSave } from './savegame.types';
import { RejectReason, WorldAction } from './world-actions.types';

/** Konto und Profil einer Sitzung. Nach einem Wechsel gilt der alte Bereich nicht mehr. */
export interface SaveScope {
  readonly account: number;
  readonly profile: number;
  readonly session: number;
}

/** Vom Server bestätigter Stand. Revision 0 heißt, dass dort noch keiner liegt. */
export interface ConfirmedSave extends WorldSave {
  readonly revision: number;
  readonly updatedAt: string;
}

/** Eingefrorener Inhalt eines PUT. Nach einer unklaren Antwort geht genau er erneut hinaus. */
export interface SavePacket {
  readonly id: string;
  readonly expectedRevision: number;
  readonly actionIds: readonly string[];
  readonly episodeId: string | null;
  readonly nodeId: string | null;
  readonly state: SavegameState;
  readonly isReset: boolean;
}

export interface RejectedMove {
  readonly action: WorldAction;
  readonly reason: RejectReason;
  readonly path: string;
}

/** Züge, die nicht zum bestätigten Stand passen. Sie bleiben, bis der Spieler sie verwirft. */
export interface SaveConflict {
  readonly id: string;
  readonly atMs: number;
  readonly moves: readonly RejectedMove[];
}

/** Ein Datensatz je Konto, Profil und Welt, immer als Ganzes geschrieben. */
export interface JournalEntry {
  readonly format: 1;
  readonly account: number;
  readonly profile: number;
  readonly world: string;
  readonly base: ConfirmedSave;
  readonly actions: readonly WorldAction[];
  /** Ergebnis aus `base` und `actions`, das der Spieler sieht. */
  readonly local: WorldSave;
  readonly packet: SavePacket | null;
  readonly conflicts: readonly SaveConflict[];
  readonly touchedAt: string;
}

export type BlockReason = 'update_required' | 'rejected' | 'release' | 'unavailable';
export type TransportState = 'idle' | 'sending' | 'unclear';
export type LocalFailure = 'storage' | 'size';
