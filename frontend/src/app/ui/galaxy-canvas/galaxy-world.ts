/**
 * Rechenregeln der Galaxiekarte (ADR-025): reine Funktionen, kein Zustand.
 * Sterne und Nebel sind keine Datenmenge, sondern eine Rechenvorschrift — zu
 * jeder Gitterzelle liefert `hash` immer dieselben Zufallszahlen, also sieht
 * jede Stelle der Karte bei jedem Besuch gleich aus. Planeten gibt es nur für
 * installierte Welten.
 *
 * Hashfunktion und Verteilungswerte stammen unverändert aus dem Klickdummy
 * (`entwuerfe/galaxie-karte-klickdummy.html`), wo sie am Bildschirm abgenommen
 * wurden.
 */

/** Kantenlänge eines Gitterbereichs in Weltpixeln. */
export const CHUNK_SIZE = 900;

/** Weltradius einer installierten Welt bei Zoom 1 — fest, nicht aus dem Content. */
export const INSTALLED_RADIUS = 92;

/** Goldener Winkel (Bogenmaß) — verteilt installierte Welten gleichmäßig auf einer Spirale. */
const GOLDEN_ANGLE = 2.39996;

/** Nebelfarbtöne (HSL-Hue) — Rechenwerte der Zeichnung, keine Design-Farben. */
const NEBULA_HUES: readonly number[] = [28, 150, 200, 110, 300];

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

export interface Nebula extends WorldPoint {
  readonly radius: number;
  readonly hue: number;
  readonly alpha: number;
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

/** Der Nebel eines Gitterbereichs. */
export function nebulaAt(cellX: number, cellY: number): Nebula {
  const hueIndex = Math.floor(hash(cellX, cellY, 11) * NEBULA_HUES.length);

  return {
    x: cellX * CHUNK_SIZE + hash(cellX, cellY, 12) * CHUNK_SIZE,
    y: cellY * CHUNK_SIZE + hash(cellX, cellY, 13) * CHUNK_SIZE,
    radius: 260 + hash(cellX, cellY, 14) * 320,
    hue: NEBULA_HUES[hueIndex] ?? 28,
    alpha: 0.05 + hash(cellX, cellY, 15) * 0.09,
  };
}
