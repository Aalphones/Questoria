import { SavegameRun, WorldSave } from './savegame.types';

/** Genau dieser Speicherschritt eines Laufs. Ein anderer Stand gehört einem anderen Gerät oder Tab. */
export interface RunToken {
  readonly runId: string;
  readonly step: number;
}

/** Was ein Aufrufer ändern will. Beträge und Ergebnisse stehen nie darin, sie folgen aus den Regeln. */
export type WorldActionInput =
  | {
      readonly type: 'visited';
      readonly releaseId: string;
      readonly episodeId: string | null;
      readonly nodeId: string | null;
    }
  | { readonly type: 'level_chosen'; readonly difficultyLevel: string | null }
  | { readonly type: 'attempt_started'; readonly episodeId: string }
  | { readonly type: 'variant_used'; readonly eventId: string; readonly poolItemId: string }
  | { readonly type: 'tiles_revealed'; readonly scope: string; readonly tileIds: readonly string[] }
  | {
      readonly type: 'run_saved';
      readonly run: Omit<SavegameRun, 'step'>;
      /** Der Lauf, der dabei ersetzt oder fortgeschrieben wird. */
      readonly expected: RunToken | null;
    }
  | { readonly type: 'run_cleared'; readonly expected: RunToken }
  | { readonly type: 'mission_completed'; readonly episodeId: string; readonly run: RunToken }
  | {
      readonly type: 'building_constructed';
      readonly instanceId: string;
      readonly buildingId: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** Unbestätigter Komplettstand aus dem früheren Sitzungspuffer. */
      readonly type: 'legacy_state';
      readonly original: unknown;
      /** `null`, wenn das Original nicht lesbar ist. */
      readonly save: WorldSave | null;
      /** Nur auf genau dieser Revision anwendbar, `null` nie. */
      readonly revision: number | null;
    };

export type WorldActionType = WorldActionInput['type'];

export interface WorldAction {
  readonly id: string;
  readonly worldId: string;
  readonly releaseId: string | null;
  readonly generation: string;
  readonly baseRevision: number;
  readonly atMs: number;
  readonly input: WorldActionInput;
}

/** Spielregeln eines Releases, soweit Aktionen sie brauchen. */
export interface WorldRules {
  readonly buildings: Readonly<
    Record<string, { readonly cost: Readonly<Record<string, number>> }>
  >;
}

/** Liefert `null`, wenn das Release nicht mehr verfügbar ist. */
export type RulesFor = (releaseId: string | null) => WorldRules | null;

export type WorldEffect =
  | {
      readonly type: 'mission_completed';
      readonly episodeId: string;
      readonly stars: number;
      readonly isFirst: boolean;
    }
  | { readonly type: 'building_constructed'; readonly instanceId: string };

export type RejectReason =
  | 'generation'
  | 'history'
  | 'release'
  | 'run'
  | 'funds'
  | 'occupied'
  | 'unknown'
  | 'dependent'
  | 'legacy'
  | 'unreadable';

export interface Rejection {
  readonly error: RejectReason;
  readonly path: string;
}

export type Reduction =
  { readonly state: WorldSave; readonly effects: readonly WorldEffect[] } | Rejection;

/** `storage`: nicht auf dem Gerät abgelegt, `size`: Grenze erreicht, `closed`: Welt gesperrt oder nicht geladen. */
export type DispatchError = RejectReason | 'storage' | 'size' | 'closed';

export type DispatchResult =
  | { readonly ok: true; readonly save: WorldSave; readonly effects: readonly WorldEffect[] }
  | { readonly ok: false; readonly error: DispatchError; readonly path: string };
