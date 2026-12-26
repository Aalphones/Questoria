export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 2.2;

/** Zoom nach „zur Heimat" — und Startzoom der Karte. */
export const HOME_ZOOM = 0.75;

const FLIGHT_DURATION_MS = 900;
/** Mit reduzierter Bewegung springt die Kamera: eine Millisekunde statt eines Flugs. */
const REDUCED_FLIGHT_DURATION_MS = 1;

interface Flight {
  readonly startTime: number;
  readonly duration: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly fromZoom: number;
  readonly toX: number;
  readonly toY: number;
  readonly toZoom: number;
}

/**
 * Die Kamera der Galaxiekarte: Mittelpunkt in Weltkoordinaten und Zoom. Anders
 * als bei der Kachelkarte gibt es keine Grenzen — die Galaxie hat keinen Rand.
 *
 * Bewusst veränderlicher Zustand statt Signals: die Werte ändern sich in jedem
 * Bild, und nur die Zeichenschleife liest sie.
 */
export class GalaxyCamera {
  x = 0;
  y = 0;
  zoom = HOME_ZOOM;
  /** Ausdehnung der Zeichenfläche in CSS-Pixeln. */
  width = 0;
  height = 0;

  private flight: Flight | null = null;
  private readonly isMotionReduced: boolean;

  constructor(isMotionReduced: boolean) {
    this.isMotionReduced = isMotionReduced;
  }

  screenX(worldX: number): number {
    return (worldX - this.x) * this.zoom + this.width / 2;
  }

  screenY(worldY: number): number {
    return (worldY - this.y) * this.zoom + this.height / 2;
  }

  advance(now: number): void {
    if (this.flight !== null) this.advanceFlight(this.flight, now);
  }

  stop(): void {
    this.flight = null;
  }

  flyTo(x: number, y: number, zoom: number = this.zoom): void {
    this.flight = {
      startTime: performance.now(),
      duration: this.isMotionReduced ? REDUCED_FLIGHT_DURATION_MS : FLIGHT_DURATION_MS,
      fromX: this.x,
      fromY: this.y,
      fromZoom: this.zoom,
      toX: x,
      toY: y,
      toZoom: zoom,
    };
  }

  /** Zoomt so, dass der Weltpunkt unter (`screenX`, `screenY`) dort liegen bleibt. */
  zoomAt(factor: number, screenX: number, screenY: number): void {
    const worldX = (screenX - this.width / 2) / this.zoom + this.x;
    const worldY = (screenY - this.height / 2) / this.zoom + this.y;

    this.zoom = clampZoom(this.zoom * factor);
    this.x = worldX - (screenX - this.width / 2) / this.zoom;
    this.y = worldY - (screenY - this.height / 2) / this.zoom;
  }

  /** Verschiebt die Karte um eine Strecke in Bildschirmpixeln (Ziehen). */
  panByScreen(deltaX: number, deltaY: number): void {
    this.x -= deltaX / this.zoom;
    this.y -= deltaY / this.zoom;
  }

  private advanceFlight(flight: Flight, now: number): void {
    const progress = Math.min(1, (now - flight.startTime) / flight.duration);
    // Abbremsend: schnell los, sanft an.
    const eased = 1 - Math.pow(1 - progress, 3);

    this.x = flight.fromX + (flight.toX - flight.fromX) * eased;
    this.y = flight.fromY + (flight.toY - flight.fromY) * eased;
    this.zoom = flight.fromZoom + (flight.toZoom - flight.fromZoom) * eased;

    if (progress >= 1) {
      this.flight = null;
    }
  }
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}
