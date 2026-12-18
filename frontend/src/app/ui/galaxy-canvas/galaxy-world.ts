/**
 * Der Weltgenerator der Galaxiekarte (ADR-025): reine Funktionen, kein Zustand
 * außer dem Zwischenspeicher. Die Galaxie ist keine Datenmenge, sondern eine
 * Rechenvorschrift — zu jeder Gitterzelle liefert `hash` immer dieselben
 * Zufallszahlen, also sieht jede Stelle der Karte bei jedem Besuch gleich aus.
 *
 * Hashfunktion und Verteilungswerte stammen unverändert aus dem Klickdummy
 * (`entwuerfe/galaxie-karte-klickdummy.html`), wo sie am Bildschirm abgenommen
 * wurden. Wer sie ändert, verschiebt jede Welt der Galaxie.
 */

/** Kantenlänge eines Gitterbereichs in Weltpixeln. */
export const CHUNK_SIZE = 900;

/** Bis zu diesem Abstand zur nächsten installierten Welt gilt eine erzeugte Welt als „entdeckt". */
export const HINT_DISTANCE = 2300;

/** Erzeugte Welten halten diesen Mindestabstand zu installierten, damit sie sich nicht überlagern. */
const MIN_INSTALLED_DISTANCE = 650;

/** Weltradius einer installierten Welt bei Zoom 1 — fest, nicht aus dem Content. */
export const INSTALLED_RADIUS = 92;

/** Ein Lichtjahr (Lj) sind 100 Weltpixel — nur Anzeige, keine Physik. */
export const WORLD_PIXELS_PER_LIGHT_YEAR = 100;

/** Beim Überschreiten wird der Zwischenspeicher geleert; er füllt sich beim Weiterziehen von selbst. */
const CACHE_LIMIT = 1500;

/** Goldener Winkel (Bogenmaß) — verteilt installierte Welten gleichmäßig auf einer Spirale. */
const GOLDEN_ANGLE = 2.39996;

const NAME_SYLLABLES: readonly string[] = [
  'ka', 'lu', 'mi', 'ro', 'ta', 'ne', 'vo', 'shi', 'mar', 'el',
  'ba', 'zu', 'dra', 'fi', 'or', 'an', 'ki', 'pu', 'sel', 'tho',
];

/** Nebelfarbtöne (HSL-Hue) — Rechenwerte der Zeichnung, keine Design-Farben. */
const NEBULA_HUES: readonly number[] = [28, 150, 200, 110, 300];

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/** Eine erzeugte (nicht installierte) Welt. */
export interface GeneratedWorld extends WorldPoint {
  readonly radius: number;
  /** HSL-Farbton — Rechenwert aus dem Hash, keine Design-Farbe. */
  readonly hue: number;
  readonly hasRing: boolean;
  readonly ringTilt: number;
  readonly name: string;
  readonly distanceToInstalled: number;
  /** Nah genug an einer installierten Welt, um Namen und Aussehen zu zeigen. */
  readonly isDiscovered: boolean;
}

export interface Nebula extends WorldPoint {
  readonly radius: number;
  readonly hue: number;
  readonly alpha: number;
}

/** Alles, was zu einem Gitterbereich gehört. */
export interface GalaxyChunk {
  readonly world: GeneratedWorld | null;
  readonly nebula: Nebula;
}

/**
 * Reproduzierbare Zufallszahl in [0, 1) aus zwei Gitterkoordinaten und einem
 * Salz. Das Salz trennt die „Würfe" einer Zelle voneinander (Position, Radius,
 * Farbe …), damit sie nicht miteinander korrelieren.
 */
export function hash(first: number, second: number, salt: number): number {
  let value =
    Math.imul(first | 0, 374761393) ^
    Math.imul(second | 0, 668265263) ^
    Math.imul(salt | 0, 2147483647);

  value = Math.imul(value ^ (value >>> 13), 1274126177);
  value ^= value >>> 16;

  return (value >>> 0) / 4294967296;
}

function generateName(cellX: number, cellY: number): string {
  const syllableCount = 3 + Math.floor(hash(cellX, cellY, 9) * 2);
  let name = '';

  for (let index = 0; index < syllableCount; index++) {
    const syllableIndex = Math.floor(hash(cellX, cellY, 20 + index) * NAME_SYLLABLES.length);

    name += NAME_SYLLABLES[syllableIndex] ?? '';
  }

  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * Position der installierten Welten (E5): eine Welt mit Platz `n` sitzt auf
 * Punkt `n` einer Goldwinkel-Spirale, Platz 0 im Ursprung. Den Platz vergibt
 * der Server einmal je Welt, deshalb verschiebt kein Filter und kein
 * Sichtbarkeitswechsel anderer Welten einen Planeten.
 */
export function placeInstalledWorlds(slots: readonly number[]): readonly WorldPoint[] {
  return slots.map((slot: number): WorldPoint => {
    const angle = slot * GOLDEN_ANGLE;
    const radius = CHUNK_SIZE * Math.sqrt(slot);

    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

/** Entfernung in Weltpixeln → Anzeige „x,x Lj" mit Komma. */
export function formatLightYears(worldPixels: number): string {
  const lightYears = worldPixels / WORLD_PIXELS_PER_LIGHT_YEAR;

  return `${lightYears.toFixed(1).replace('.', ',')} Lj`;
}

/**
 * Zwischenspeicher der erzeugten Bereiche. Die Entfernung zu installierten
 * Welten steckt in jedem Bereich — ändert sich deren Liste, wird alles verworfen.
 */
export class GalaxyChunkCache {
  private readonly chunks = new Map<string, GalaxyChunk>();
  private installedWorlds: readonly WorldPoint[] = [];

  setInstalledWorlds(installedWorlds: readonly WorldPoint[]): void {
    this.installedWorlds = installedWorlds;
    this.chunks.clear();
  }

  chunkAt(cellX: number, cellY: number): GalaxyChunk {
    const key = `${cellX},${cellY}`;
    const cached = this.chunks.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const chunk: GalaxyChunk = {
      world: this.generateWorld(cellX, cellY),
      nebula: generateNebula(cellX, cellY),
    };

    if (this.chunks.size > CACHE_LIMIT) {
      this.chunks.clear();
    }

    this.chunks.set(key, chunk);

    return chunk;
  }

  private generateWorld(cellX: number, cellY: number): GeneratedWorld | null {
    if (hash(cellX, cellY, 1) >= 0.6) {
      return null;
    }

    const x = cellX * CHUNK_SIZE + (0.15 + 0.7 * hash(cellX, cellY, 2)) * CHUNK_SIZE;
    const y = cellY * CHUNK_SIZE + (0.15 + 0.7 * hash(cellX, cellY, 3)) * CHUNK_SIZE;
    const distanceToInstalled = this.distanceToNearestInstalled(x, y);

    if (distanceToInstalled <= MIN_INSTALLED_DISTANCE) {
      return null;
    }

    return {
      x,
      y,
      radius: 32 + hash(cellX, cellY, 4) * 46,
      hue: Math.floor(hash(cellX, cellY, 5) * 360),
      hasRing: hash(cellX, cellY, 6) > 0.72,
      ringTilt: (hash(cellX, cellY, 7) - 0.5) * 0.8,
      name: generateName(cellX, cellY),
      distanceToInstalled,
      isDiscovered: distanceToInstalled < HINT_DISTANCE,
    };
  }

  /** Ohne installierte Welt gibt es nichts zu entdecken: alles liegt „unendlich" weit weg. */
  private distanceToNearestInstalled(x: number, y: number): number {
    let nearest = Number.POSITIVE_INFINITY;

    for (const installed of this.installedWorlds) {
      nearest = Math.min(nearest, Math.hypot(installed.x - x, installed.y - y));
    }

    return nearest;
  }
}

function generateNebula(cellX: number, cellY: number): Nebula {
  const hueIndex = Math.floor(hash(cellX, cellY, 11) * NEBULA_HUES.length);

  return {
    x: cellX * CHUNK_SIZE + hash(cellX, cellY, 12) * CHUNK_SIZE,
    y: cellY * CHUNK_SIZE + hash(cellX, cellY, 13) * CHUNK_SIZE,
    radius: 260 + hash(cellX, cellY, 14) * 320,
    hue: NEBULA_HUES[hueIndex] ?? 28,
    alpha: 0.05 + hash(cellX, cellY, 15) * 0.09,
  };
}
