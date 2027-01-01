import type {LearningAttempt} from '../services/learning-attempt';
import type {MotionCatalog} from '../services/motion/motion';
import type { RosterWrite } from '../features/events/squad-battle/squad.rules';
import type { WorldRelease } from './content.types';
import type { DataObject, DataOutput, DataValue, MissionData } from './dynamic-data.types';
import type { CityPerks } from '../services/perks.rules';
import type { ItemPower } from './economy.types';
import type { AssemblyProjectWrite, HillGarageWrite } from './world-progress.types';

/**
 * Die Außenfläche zwischen Ablauf-Gerüst und Event-Komponente — verbindlich
 * beschrieben im Plan zu Meilenstein 3 (Abschnitt „Kontrakt"). Eine
 * Event-Komponente bekommt Konfiguration und Kontext, spielt sie und meldet
 * genau ein Ergebnis zurück. Mehr weiß sie über die Umgebung nicht.
 */

/** One deliberate, unambiguous submitted answer. A game win, loss, motion or
 * random cascade is not an answer. Stable item numbers survive a saved run. */
export interface LearningEvidence {
  readonly item: number;
  readonly question?: string | null;
  readonly given: string | null;
  readonly expected: string | null;
  readonly correct: boolean;
  readonly retries: number;
}

/** Was ein Event zurückmeldet, wenn es fertig ist. */
export type EventOutcome = (
  | { readonly kind: 'story'; readonly cardId?: string }
  | { readonly kind: 'scored'; readonly correctFirstTry: boolean; readonly retries?: number }
) & {
  /** Explicitly empty means no academic evidence; no outcome fallback. */
  readonly learningEvidence?: readonly LearningEvidence[];
  /** Persisted deliberate attempts; the tracker also emits them while the event is open. */
  readonly learningAttempts?: readonly LearningAttempt[];
  readonly data?: MissionData;
  readonly answer?: DataValue;
  readonly spell?: { readonly id: string; readonly attempts: number };
  /** Typspezifische, vom Autor ausdrücklich deklarierte Ergebnisse. */
  readonly details?: DataObject;
  readonly heroRoster?: RosterWrite;
  readonly hillGarage?: HillGarageWrite;
  readonly assemblyProject?: AssemblyProjectWrite;
  /** Fehlversuche je Klettertor, in der Reihenfolge der Tore. */
  readonly gateRetries?: readonly number[];
  readonly round?: number;
  /** Rohstoffe aus dem Level, auch die an schon früher gefundenen Stellen. */
  readonly collected?: Readonly<Record<string, number>>;
  /** Fundstellen der Knöpfe und Fundstücke in `collected` als „spalte,zeile“. */
  readonly found?: readonly string[];
  /** Alle Fäden des Levels gefunden? Fehlt ohne Fäden im Level. */
  readonly allThreads?: boolean;
  readonly rewardIds?: readonly string[];
};

/** Was jede Event-Komponente über die Umgebung wissen darf — mehr nicht. */
export interface EventContext extends WorldRelease {
  readonly difficultyLevelId: string;
  readonly gameStage?: 1 | 2 | 3;
  /** Immutable recipe catalog from the current release. Shared built-ins need no catalog entry. */
  readonly motionCatalog?:MotionCatalog;
  readonly output?: DataOutput;
  /** Kräfte aus geflickten Dingen. Leer in Welten ohne Atelier. */
  readonly powers: readonly ItemPower[];
  /** Bereits verdiente Weltgegenstände; reine Lesesicht für Kartenfreischaltung. */
  readonly ownedItems?: Readonly<Record<string, number>>;
  /** Was die Stadt beiträgt. Ohne Stadt ist alles leer. */
  readonly perks: CityPerks;
}
