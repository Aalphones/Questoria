export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 2.2;

/** Multiplikativer Zoomschritt (Rad); die Knöpfe nehmen ihn zum Quadrat. */
export const ZOOM_STEP = 1.15;

/** Zoom nach „zur Heimat" — und Startzoom der Karte. */
export const HOME_ZOOM = 0.75;

const FLIGHT_DURATION_MS = 900;
/** Mit reduzierter Bewegung springt die Kamera: eine Millisekunde statt eines Flugs. */
const REDUCED_FLIGHT_DURATION_MS = 1;

/** Auslaufen nach dem Loslassen: Restgeschwindigkeit pro Bild. */
const COAST_FRICTION = 0.94;
const COAST_MIN_SPEED = 0.02;
/** Die Geschwindigkeit ist in Pixeln pro Millisekunde gemessen, ein Bild gilt als 16 ms. */
const COAST_FRAME_MS = 16;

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

  /** Pixel pro Millisekunde — der Schwung nach dem Loslassen. */
  velocityX = 0;
  velocityY = 0;

  private flight: Flight | null = null;
  private readonly isMotionReduced: boolean;

  constructor(isMotionReduced: boolean) {
    this.isMotionReduced = isMotionReduced;
  }

  /** Bewegt sich die Kamera von allein (Flug oder Auslaufen)? */
  get isMoving(): boolean {
    return (
      this.flight !== null ||
      Math.abs(this.velocityX) > COAST_MIN_SPEED ||
      Math.abs(this.velocityY) > COAST_MIN_SPEED
    );
  }

  screenX(worldX: number): number {
    return (worldX - this.x) * this.zoom + this.width / 2;
  }

  screenY(worldY: number): number {
    return (worldY - this.y) * this.zoom + this.height / 2;
  }

  /** Einen Schritt weiter: Flug fortsetzen oder mit Schwung auslaufen. */
  advance(now: number): void {
    const flight = this.flight;

    if (flight !== null) {
      this.advanceFlight(flight, now);
      return;
    }

    if (!this.isMoving) {
      return;
    }

    this.x -= (this.velocityX * COAST_FRAME_MS) / this.zoom;
    this.y -= (this.velocityY * COAST_FRAME_MS) / this.zoom;
    this.velocityX *= COAST_FRICTION;
    this.velocityY *= COAST_FRICTION;
  }

  /** Hält Flug und Schwung an — jede neue Berührung übernimmt die Kamera selbst. */
  stop(): void {
    this.flight = null;
    this.velocityX = 0;
    this.velocityY = 0;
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
    this.velocityX = 0;
    this.velocityY = 0;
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
