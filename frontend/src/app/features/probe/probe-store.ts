import { Cell } from '../events/platformer/level';
import { NO_SKILLS, Skills } from '../events/platformer/skills';
import { SECTION_IDS, SectionId } from './levels';

/**
 * Stand des Probestücks, nur in diesem Browser. Bewusste Ausnahme von Critical Rule 4:
 * nichts davon geht in echte Spielstände über.
 */
const STORAGE_KEY = 'questoria.probe.v1';

/** Was Romy im Atelier flicken kann. */
export type Piece = 'umbrella' | 'lantern';

export const PIECES: readonly Piece[] = ['umbrella', 'lantern'];

/** Was sich für Knöpfe ins Atelier stellen lässt. */
export type Furnishing = 'nest' | 'lights' | 'player';

export const FURNISHINGS: readonly Furnishing[] = ['nest', 'lights', 'player'];

/** Funde eines Abschnitts als `spalte:zeile`. Kästchen mit Item füllen sich wieder, sie fehlen hier. */
export interface SectionFinds {
  readonly threads: readonly string[];
  readonly buttons: readonly string[];
  readonly boxes: readonly string[];
  readonly crates: readonly string[];
}

export interface ProbeSave {
  /** Aus schaltet alles stumm, auch Musik und Stimmen. */
  readonly isSoundOn: boolean;
  readonly isMusicOn: boolean;
  readonly section: SectionId;
  /** Haltepunkt als `spalte:zeile`, `null` ist der Start des Abschnitts. */
  readonly respawn: string | null;
  readonly skills: Skills;
  /** Abschnitte, die bis zur letzten Tür geschafft sind. */
  readonly finishedSections: readonly SectionId[];
  readonly saidLines: readonly string[];
  readonly finds: Readonly<Partial<Record<SectionId, SectionFinds>>>;
  /** Fäden, die Zwirn dazugelegt hat. Ausgegebenes folgt aus Stücken und Einrichtung. */
  readonly giftedThreads: number;
  readonly furniture: readonly Furnishing[];
  /** Romy steht im Atelier. Neuladen führt dorthin zurück. */
  readonly isInAtelier: boolean;
  /** Geflickt und noch nicht hinausgetragen: beim Hinausgehen zeigt die Kamera den Ort. */
  readonly newPiece: Piece | null;
  /** Der Schluss ist gesehen und kommt nicht noch einmal. */
  readonly isFinaleSeen: boolean;
}

export const NO_FINDS: SectionFinds = { threads: [], buttons: [], boxes: [], crates: [] };

/** Ein neues Spiel. Ton und Musik sind an, bis jemand sie ausschaltet. */
export function newSave(isSoundOn = true, isMusicOn = true): ProbeSave {
  return {
    isSoundOn,
    isMusicOn,
    section: 'roofs',
    respawn: null,
    skills: NO_SKILLS,
    finishedSections: [],
    saidLines: [],
    finds: {},
    giftedThreads: 0,
    furniture: [],
    isInAtelier: false,
    newPiece: null,
    isFinaleSeen: false,
  };
}

/** Fehlende oder unlesbare Angaben fallen auf ein neues Spiel zurück. */
export function loadSave(): ProbeSave {
  let saved: unknown;

  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // Gesperrter oder beschädigter Speicher: das Spiel startet trotzdem.
    return newSave();
  }

  const fields = readRecord(saved);
  const skills = readRecord(fields['skills']);
  const finds = readRecord(fields['finds']);
  const respawn = fields['respawn'];
  const gifted = fields['giftedThreads'];

  return {
    isSoundOn: fields['isSoundOn'] !== false,
    isMusicOn: fields['isMusicOn'] !== false,
    section: SECTION_IDS.find((id: SectionId) => id === fields['section']) ?? 'roofs',
    respawn: typeof respawn === 'string' ? respawn : null,
    skills: {
      hasUmbrella: skills['hasUmbrella'] === true,
      hasLantern: skills['hasLantern'] === true,
    },
    finishedSections: SECTION_IDS.filter((id: SectionId) =>
      readStrings(fields['finishedSections']).includes(id),
    ),
    saidLines: readStrings(fields['saidLines']),
    finds: Object.fromEntries(
      SECTION_IDS.map((id: SectionId) => [id, readFinds(finds[id])] as const),
    ),
    giftedThreads:
      typeof gifted === 'number' && Number.isInteger(gifted) && gifted > 0 ? gifted : 0,
    furniture: FURNISHINGS.filter((item: Furnishing) =>
      readStrings(fields['furniture']).includes(item),
    ),
    isInAtelier: fields['isInAtelier'] === true,
    newPiece: PIECES.find((piece: Piece) => piece === fields['newPiece']) ?? null,
    isFinaleSeen: fields['isFinaleSeen'] === true,
  };
}

export function storeSave(save: ProbeSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ohne Speicher gilt der Stand nur bis zum Neuladen.
  }
}

export function keyOf(cell: Cell): string {
  return `${cell.column}:${cell.row}`;
}

/** Zurück zu den Zellen des Levels. Was es dort nicht mehr gibt, entfällt. */
export function cellsFor<T extends Cell>(cells: readonly T[], keys: readonly string[]): Set<T> {
  return new Set<T>(cells.filter((cell: T) => keys.includes(keyOf(cell))));
}

function readFinds(value: unknown): SectionFinds {
  const fields = readRecord(value);

  return {
    threads: readStrings(fields['threads']),
    buttons: readStrings(fields['buttons']),
    boxes: readStrings(fields['boxes']),
    crates: readStrings(fields['crates']),
  };
}

function readRecord(value: unknown): Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) {
    return {};
  }

  return { ...value };
}

function readStrings(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((entry: unknown): entry is string => typeof entry === 'string');
}
