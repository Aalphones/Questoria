import { ProgressStore, StoredRun } from './game-state.types';

/**
 * Was in `game_state_json` einer Welt steht (Kontrakt-Version 2). Das Backend
 * liest den Inhalt nicht — die Form gilt nur hier (ADR-009).
 */
export interface SavegameState {
  readonly version: 2;
  readonly worldProgress: {
    readonly version: 1;
    readonly releaseId: string | null;
    readonly base: Record<string, unknown>;
    readonly resources: Record<string, number>;
    readonly items: Record<string, number>;
    readonly production: Record<string, unknown>;
    readonly blueprints: readonly string[];
    readonly medals: readonly string[];
    readonly completedMissions: readonly string[];
    readonly receipts: readonly string[];
  };
  /** Fortschritt **dieser** Welt, indiziert über `episode_id`. */
  readonly progress: ProgressStore[string];
  /** Der angefangene Lauf ohne die Welt-Kennung — die steckt schon im Eintrag. */
  readonly run: SavegameRun | null;
  readonly settings: SavegameSettings;
  /**
   * Wie oft jede Episode neu gestartet wurde, Schlüssel = `episode_id` —
   * Grundlage des Startwerts (Plan Phase 1, AK 3). Fehlt bei älteren
   * Spielständen; wird dann wie `{}` behandelt.
   */
  readonly attempts: Readonly<Record<string, number>>;
  /**
   * Die letzten benutzten Pool-Fassungs-IDs je Aufgabe, Schlüssel =
   * `event_id` — überlebt das Beenden der App (Plan Phase 1, AK 5). Fehlt bei
   * älteren Spielständen; wird dann wie `{}` behandelt.
   */
  readonly recentVariants: Readonly<Record<string, readonly string[]>>;
  /**
   * Freigeschaltete Kachel-Ids je Karten-Geltungsbereich: `'arc_overview'` für
   * die Etappenkarte, die `MapEntry.id` für eine Ortskarte. Wächst nur
   * (Hochwassermarke, ADR-020) und wird beim Zurücksetzen der Welt geleert.
   * Fehlt bei älteren Spielständen; wird dann wie `{}` behandelt.
   */
  readonly revealedTiles: Readonly<Record<string, readonly string[]>>;
}

export type SavegameRun = Omit<StoredRun, 'themeId'>;

export interface SavegameSettings {
  readonly difficultyLevel: string | null;
}

/** Position im Spiel, getrennt vom Zustand gespeichert (eigene Spalten). */
export interface SavegamePosition {
  readonly episodeId: string | null;
  readonly nodeId: string | null;
}

/** Ein Spielstand, wie ihn der Server liefert. */
export interface SavegameResponse {
  readonly revision: number;
  readonly theme_id: string;
  readonly episode_id: string | null;
  readonly node_id: string | null;
  readonly state: SavegameState;
  readonly updated_at: string;
}

/** Revision bezeichnet die letzte bestätigte Basis, auch bei offenen Änderungen. */
export interface MirroredSavegame extends SavegamePosition {
  readonly state: SavegameState;
  readonly revision: number;
  readonly updatedAt: string;
  readonly pending: boolean;
}

export const EMPTY_SAVEGAME_STATE: SavegameState = {
  version: 2,
  worldProgress: {
    version: 1,
    releaseId: null,
    base: {},
    resources: {},
    items: {},
    production: {},
    blueprints: [],
    medals: [],
    completedMissions: [],
    receipts: [],
  },
  progress: {},
  run: null,
  settings: { difficultyLevel: null },
  attempts: {},
  recentVariants: {},
  revealedTiles: {},
};
