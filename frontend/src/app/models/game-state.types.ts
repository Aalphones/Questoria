/**
 * Ladezustand einer entfernten Ressource als Discriminated Union — kein
 * Nebeneinander aus `isLoading`/`error`/`data`, das ungültige Kombinationen
 * erlauben würde (siehe docs/conventions/typescript.md).
 */
export type LoadState<T> =
  { status: 'loading' } | { status: 'loaded'; data: T } | { status: 'error'; message: string };

/**
 * Zustand eines Orts oder einer Etappe auf den Karten — Regeln dazu in
 * `services/progress.rules.ts`.
 */
export type ProgressState = 'done' | 'current' | 'locked';

export interface EpisodeProgress {
  readonly stars: number;
  readonly completedAt: string;
}

/** Fortschritt einer Welt, indiziert über `episode_id`. */
export type ThemeProgress = Record<string, EpisodeProgress>;

/** Gesamter gespeicherter Stand, indiziert über `theme_id`. */
export type ProgressStore = Record<string, ThemeProgress>;

export interface StepResult {
  readonly step: number;
  readonly round: number;
  readonly retries: number;
  readonly correct: boolean | null;
  readonly collected: Readonly<Record<string, number>>;
  /** Fundstellen der Knöpfe und Fundstücke in `collected` als „spalte,zeile“. */
  readonly found?: readonly string[];
  /** Alle Fäden des Levels gefunden? Fehlt ohne Fäden im Level. */
  readonly allThreads?: boolean;
}

export interface PendingReward {
  readonly step: number;
  readonly round: number;
  readonly kind: 'card' | 'package';
  readonly id: string;
}

/** Ein angefangener Lauf je Profil und Welt. Alte Stände erhalten die Bindung beim Einstieg. */
export interface StepState {
  readonly version: 1;
  readonly section?: import('./content.types').RoundSection;
  readonly round: number;
  readonly phase: 'playing' | 'between' | 'covered' | 'visible' | 'blocked';
  readonly due?: number;
  readonly interaction?: import('./dynamic-data.types').DataObject;
  /** Gewählte Vergabe dieses Schritts, `null` bei erschöpfter Auswahl. Fehlt, solange nicht gewählt wurde. */
  readonly award?: Pick<PendingReward, 'kind' | 'id'> | null;
}

export interface StoredRun {
  /** Optional actual game-only rule/variant, pinned on a fresh opted-in run. */
  readonly gameProfile?: import('../services/learning-adapt').GameProfile;
  /** Immutable personal pool versions chosen only at the start of this run. */
  readonly taskSets?: import('../services/personal-task-sets').TaskSetBindings;
  readonly stages?: import('../services/learning-adapt').Adaptation['stages'];
  readonly due?: readonly string[];
  readonly cursor?: StepState;
  readonly data?: import('./dynamic-data.types').MissionData;
  readonly themeId: string;
  /** Bleibt beim Fortsetzen gleich, ein neuer Versuch bekommt eine neue Kennung. */
  readonly runId: string;
  /** Zählt jede Speicherung dieses Laufs. Nur wer den letzten Schritt kennt, darf weiterschreiben. */
  readonly step: number;
  readonly episodeId: string;
  /** Unterscheidet auch konkurrierende Schreibvorgänge mit gleichem Zähler. */
  readonly stepRevision?: string;
  readonly releaseId?: string;
  readonly eventCount?: number;
  readonly results?: readonly StepResult[];
  readonly pendingRewards?: readonly PendingReward[];
  readonly elapsedMs?: number;
  readonly playtimeMs?: number;
  readonly eventIndex: number;
  readonly scoredCount: number;
  readonly correctFirstTryCount: number;
  /**
   * Startwert des Variationssystems (Plan Phase 1, AK 3). Fehlt bei Läufen,
   * die vor Phase 1 gespeichert wurden — dann wird beim Wiedereinstieg neu
   * gezogen statt eines Fehlers (Plan Phase 1, Risiko 1).
   */
  readonly seed?: number;
}
