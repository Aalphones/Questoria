import { ProgressStore, StoredRun } from './game-state.types';
import { WorldProgress } from './world-progress.types';

/** Normalisierte Lesesicht und Schreibformat (ADR-034, ADR-050). */
export interface SavegameState {
  readonly version: 4;
  readonly worldProgress: WorldProgress;
  readonly sync: SavegameSync;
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

/** Belegt, welche Pakete in welcher Revision stecken (ADR-034). */
export interface SavegameSync {
  /** Wechselt beim Zurücksetzen. Züge einer früheren Generation gelten nie wieder. */
  readonly generation: string;
  /** Revision und Paket-ID, lückenlos aufsteigend. Bei Platzmangel fehlt der Anfang. */
  readonly packages: readonly (readonly [revision: number, packageId: string])[];
}

export const INITIAL_GENERATION = 'initial';

export interface SavegameSettings {
  readonly difficultyLevel: string | null;
}

/** Position im Spiel, getrennt vom Zustand gespeichert (eigene Spalten). */
export interface SavegamePosition {
  readonly episodeId: string | null;
  readonly nodeId: string | null;
}

/** Zustand samt Position, die Einheit jeder Änderung. */
export interface WorldSave extends SavegamePosition {
  readonly state: SavegameState;
}

/** Ein Spielstand, wie ihn der Server liefert. */
export interface SavegameResponse {
  readonly revision: number;
  readonly theme_id: string;
  readonly episode_id: string | null;
  readonly node_id: string | null;
  readonly state: unknown;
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
  version: 4,
  worldProgress: {
    version: 3,
    releaseId: null,
    base: { buildings: [] },
    resources: {},
    items: {},
    production: {},
    blueprints: [],
    medals: [],
    cards: [],
    completedMissions: [],
    receipts: [],
    unlockedAreas: [],
    unlockedMissions: [],
    roads: [],
    orders: {},
    foundButtons: {},
  },
  sync: { generation: INITIAL_GENERATION, packages: [] },
  progress: {},
  run: null,
  settings: { difficultyLevel: null },
  attempts: {},
  recentVariants: {},
  revealedTiles: {},
};
