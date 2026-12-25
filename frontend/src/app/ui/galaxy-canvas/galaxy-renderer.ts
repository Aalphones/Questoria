import { GalaxyWorld } from './galaxy-canvas.types';
import { GalaxyCamera } from './galaxy-camera';
import { GalaxyPalette } from './galaxy-palette';
import {
  CHUNK_SIZE,
  INSTALLED_RADIUS,
  Nebula,
  WorldPoint,
  hash,
  nebulaAt,
} from './galaxy-world';
import { ScreenPoint } from './galaxy-gestures';

const FULL_CIRCLE = Math.PI * 2;

/** Sternebenen: je kleiner der Faktor, desto weiter hinten — sie ziehen langsamer als die Welten (Parallaxe). */
interface StarLayer {
  readonly factor: number;
  readonly cellSize: number;
  readonly alpha: number;
  readonly size: number;
}

const FAR_STARS: StarLayer = { factor: 0.3, cellSize: 170, alpha: 0.3, size: 1.0 };
const MID_STARS: StarLayer = { factor: 0.6, cellSize: 150, alpha: 0.4, size: 1.2 };
const NEAR_STARS: StarLayer = { factor: 1, cellSize: 130, alpha: 0.5, size: 1.3 };
const FOREGROUND_DUST: StarLayer = { factor: 1.5, cellSize: 260, alpha: 0.18, size: 2.4 };

/** Kleinste Antippfläche auf dem Bildschirm, in Pixeln. */
const MIN_HIT_RADIUS_PX = 24;

/** Namensschild einer Welt. */
const LABEL = { fontPx: 17, weight: 700, height: 28 } as const;
const LABEL_PADDING_PX = 10;
const LABEL_RADIUS_PX = 8;

/** Position und Anzeigedaten einer installierten Welt. */
export interface InstalledWorldView {
  readonly world: GalaxyWorld;
  readonly position: WorldPoint;
  /** Farbton der Platzhalterkugel, solange das Weltbild fehlt. */
  readonly hue: number;
  readonly image: HTMLImageElement | null;
}

/** Wohin ein Tipp treffen kann — in der Reihenfolge des Zeichnens, die oberste zuletzt. */
export interface GalaxyHitTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

interface ChunkRange {
  readonly firstX: number;
  readonly lastX: number;
  readonly firstY: number;
  readonly lastY: number;
}

/**
 * Die Zeichnung der Galaxiekarte (E2): eine Funktion von Kamera und Welten auf
 * eine Fläche, ohne eigenen Zustand außer der Trefferliste des letzten Bildes.
 *
 * Reihenfolge von hinten nach vorn: ferne Sterne, Nebel, nahe Sterne, Routen,
 * Welten, Vordergrundstaub.
 */
export class GalaxyRenderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly palette: GalaxyPalette;
  private readonly isMotionReduced: boolean;

  private pixelRatio = 1;
  private hitTargets: GalaxyHitTarget[] = [];

  constructor(context: CanvasRenderingContext2D, palette: GalaxyPalette, isMotionReduced: boolean) {
    this.context = context;
    this.palette = palette;
    this.isMotionReduced = isMotionReduced;
  }

  setPixelRatio(pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
  }

  /** Oberster Treffer an dieser Stelle im zuletzt gezeichneten Bild. */
  findHit(point: ScreenPoint): GalaxyHitTarget | null {
    for (let index = this.hitTargets.length - 1; index >= 0; index--) {
      const target = this.hitTargets[index];

      if (target !== undefined && Math.hypot(target.x - point.x, target.y - point.y) <= target.radius) {
        return target;
      }
    }

    return null;
  }

  render(
    camera: GalaxyCamera,
    installedWorlds: readonly InstalledWorldView[],
    time: number,
    focusedWorldId: string | null,
  ): void {
    const context = this.context;

    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    context.fillStyle = this.palette.background;
    context.fillRect(0, 0, camera.width, camera.height);

    this.hitTargets = [];

    this.drawStars(camera, FAR_STARS);
    this.drawStars(camera, MID_STARS);
    this.drawNebulae(camera, visibleChunkRange(camera));
    this.drawStars(camera, NEAR_STARS);
    this.drawInstalledRoutes(camera, installedWorlds);
    this.drawInstalledWorlds(camera, installedWorlds, time, focusedWorldId);
    this.drawStars(camera, FOREGROUND_DUST);
  }

  private drawStars(camera: GalaxyCamera, layer: StarLayer): void {
    const context = this.context;
    const layerX = camera.x * layer.factor;
    const layerY = camera.y * layer.factor;
    const halfWidth = camera.width / 2 / camera.zoom;
    const halfHeight = camera.height / 2 / camera.zoom;
    const firstX = Math.floor((layerX - halfWidth) / layer.cellSize);
    const lastX = Math.floor((layerX + halfWidth) / layer.cellSize);
    const firstY = Math.floor((layerY - halfHeight) / layer.cellSize);
    const lastY = Math.floor((layerY + halfHeight) / layer.cellSize);
    const salt = Math.round(layer.factor * 100);

    context.fillStyle = this.palette.ink;

    for (let cellX = firstX; cellX <= lastX; cellX++) {
      for (let cellY = firstY; cellY <= lastY; cellY++) {
        const starCount = 1 + Math.floor(hash(cellX, cellY, salt) * 2);

        for (let star = 0; star < starCount; star++) {
          const screenX = ((cellX + hash(cellX, cellY, 30 + star)) * layer.cellSize - layerX) * camera.zoom + camera.width / 2;
          const screenY = ((cellY + hash(cellX, cellY, 40 + star)) * layer.cellSize - layerY) * camera.zoom + camera.height / 2;
          const radius = layer.size * (0.6 + hash(cellX, cellY, 60 + star));

          context.globalAlpha = layer.alpha * (0.35 + hash(cellX, cellY, 50 + star) * 0.65);

          // Wenige Sterne bekommen ein Funkelkreuz.
          if (hash(cellX, cellY, 70 + star) > 0.93) {
            context.fillRect(screenX - radius * 2.2, screenY - 0.5, radius * 4.4, 1);
            context.fillRect(screenX - 0.5, screenY - radius * 2.2, 1, radius * 4.4);
          }

          context.beginPath();
          context.arc(screenX, screenY, radius, 0, FULL_CIRCLE);
          context.fill();
        }
      }
    }

    context.globalAlpha = 1;
  }

  private drawNebulae(camera: GalaxyCamera, range: ChunkRange): void {
    forEachChunk(range, (cellX: number, cellY: number) => {
      this.drawNebula(camera, nebulaAt(cellX, cellY));
    });
  }

  private drawNebula(camera: GalaxyCamera, nebula: Nebula): void {
    const context = this.context;
    const screenX = camera.screenX(nebula.x);
    const screenY = camera.screenY(nebula.y);
    const radius = nebula.radius * camera.zoom;
    // Der Farbton ist ein Rechenwert aus dem Hash, keine Design-Farbe.
    const gradient = context.createRadialGradient(screenX, screenY, 0, screenX, screenY, radius);

    gradient.addColorStop(0, `hsla(${nebula.hue}, 45%, 48%, ${nebula.alpha})`);
    gradient.addColorStop(1, `hsla(${nebula.hue}, 45%, 48%, 0)`);
    context.fillStyle = gradient;
    context.fillRect(screenX - radius, screenY - radius, radius * 2, radius * 2);
  }

  /** Routen zwischen installierten Welten: reihum, die letzte zurück zur ersten. */
  private drawInstalledRoutes(camera: GalaxyCamera, installedWorlds: readonly InstalledWorldView[]): void {
    if (installedWorlds.length < 2) {
      return;
    }

    const context = this.context;
    // Bei zwei Welten wäre „reihum" dieselbe Linie zweimal.
    const routeCount = installedWorlds.length === 2 ? 1 : installedWorlds.length;

    context.setLineDash([2, 10]);
    context.strokeStyle = this.palette.route;
    context.lineWidth = 2.5;

    for (let index = 0; index < routeCount; index++) {
      const from = installedWorlds[index];
      const to = installedWorlds[(index + 1) % installedWorlds.length];

      if (from === undefined || to === undefined) {
        continue;
      }

      context.beginPath();
      context.moveTo(camera.screenX(from.position.x), camera.screenY(from.position.y));
      context.lineTo(camera.screenX(to.position.x), camera.screenY(to.position.y));
      context.stroke();
    }

    context.setLineDash([]);
  }

  private drawInstalledWorlds(
    camera: GalaxyCamera,
    installedWorlds: readonly InstalledWorldView[],
    time: number,
    focusedWorldId: string | null,
  ): void {
    for (const installed of installedWorlds) {
      const screenX = camera.screenX(installed.position.x);
      const screenY = camera.screenY(installed.position.y);
      const radius = Math.max(INSTALLED_RADIUS * camera.zoom, 14);

      if (isOffscreen(camera, screenX, screenY, radius * 4)) {
        continue;
      }

      this.drawInstalledWorld(installed, screenX, screenY, radius, time, installed.world.id === focusedWorldId);
    }
  }

  private drawInstalledWorld(
    installed: InstalledWorldView,
    screenX: number,
    screenY: number,
    radius: number,
    time: number,
    isFocused: boolean,
  ): void {
    const context = this.context;

    // Die gewählte Welt trägt den pulsierenden Ring; ihr Name steht über der Karte.
    if (installed.world.active) {
      const pulse = this.isMotionReduced ? 0.5 : (Math.sin(time / 700) + 1) / 2;

      context.globalAlpha = 0.95 - pulse * 0.5;
      context.strokeStyle = this.palette.liveRing;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(screenX, screenY, radius + 8 + pulse * 7, 0, FULL_CIRCLE);
      context.stroke();
      context.globalAlpha = 1;
    }

    if (installed.image === null) {
      this.drawSphere(screenX, screenY, radius, installed.hue, 62, 60);
    } else {
      this.drawCover(installed.image, screenX, screenY, radius);
    }

    if (isFocused) {
      context.strokeStyle = this.palette.focusRing;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(screenX, screenY, radius * 1.55, 0, FULL_CIRCLE);
      context.stroke();
    }

    if (!installed.world.active) {
      this.drawLabel(installed.world.name, screenX, screenY + radius * 1.45 + 8);
    }

    this.hitTargets.push({
      id: installed.world.id,
      x: screenX,
      y: screenY,
      radius: Math.max(radius * 1.3, MIN_HIT_RADIUS_PX),
    });
  }

  /** Das Weltbild als Kugel: quadratisch aus der Mitte geschnitten, kreisrund beschnitten. */
  private drawCover(image: HTMLImageElement, screenX: number, screenY: number, radius: number): void {
    const context = this.context;
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const sourceX = (image.naturalWidth - side) / 2;
    const sourceY = (image.naturalHeight - side) / 2;

    context.save();
    context.beginPath();
    context.arc(screenX, screenY, radius, 0, FULL_CIRCLE);
    context.clip();
    context.drawImage(image, sourceX, sourceY, side, side, screenX - radius, screenY - radius, radius * 2, radius * 2);
    context.restore();

    this.strokeOutline(screenX, screenY, radius);
  }

  /** Eine schattierte Kugel; Farbton, Sättigung und Helligkeit sind Rechenwerte (HSL). */
  private drawSphere(screenX: number, screenY: number, radius: number, hue: number, saturation: number, lightness: number): void {
    const context = this.context;
    const gradient = context.createRadialGradient(
      screenX - radius * 0.35,
      screenY - radius * 0.35,
      radius * 0.1,
      screenX,
      screenY,
      radius,
    );

    gradient.addColorStop(0, `hsl(${hue} ${saturation}% ${lightness + 24}%)`);
    gradient.addColorStop(1, `hsl(${hue} ${saturation}% ${lightness - 10}%)`);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(screenX, screenY, radius, 0, FULL_CIRCLE);
    context.fill();

    this.strokeOutline(screenX, screenY, radius);
  }

  private strokeOutline(screenX: number, screenY: number, radius: number): void {
    const context = this.context;

    context.beginPath();
    context.arc(screenX, screenY, radius, 0, FULL_CIRCLE);
    context.lineWidth = Math.max(1.5, radius * 0.05);
    context.strokeStyle = this.palette.ink;
    context.globalAlpha = 0.75;
    context.stroke();
    context.globalAlpha = 1;
  }

  /** Namens-Schild; `top` ist die obere Kante. */
  private drawLabel(text: string, centerX: number, top: number): void {
    const context = this.context;

    context.font = `${LABEL.weight} ${LABEL.fontPx}px ${this.palette.fontFamily}`;
    const width = context.measureText(text).width + LABEL_PADDING_PX * 2;

    context.fillStyle = this.palette.labelBackground;
    context.beginPath();
    context.roundRect(centerX - width / 2, top, width, LABEL.height, LABEL_RADIUS_PX);
    context.fill();

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = this.palette.labelText;
    context.fillText(text, centerX, top + LABEL.height / 2 + 1);
  }
}

function visibleChunkRange(camera: GalaxyCamera): ChunkRange {
  // Ein Bereich Reserve in jede Richtung: Nebel ragen über ihren Bereich hinaus.
  const halfWidth = camera.width / 2 / camera.zoom + CHUNK_SIZE;
  const halfHeight = camera.height / 2 / camera.zoom + CHUNK_SIZE;

  return {
    firstX: Math.floor((camera.x - halfWidth) / CHUNK_SIZE),
    lastX: Math.floor((camera.x + halfWidth) / CHUNK_SIZE),
    firstY: Math.floor((camera.y - halfHeight) / CHUNK_SIZE),
    lastY: Math.floor((camera.y + halfHeight) / CHUNK_SIZE),
  };
}

function forEachChunk(range: ChunkRange, visit: (cellX: number, cellY: number) => void): void {
  for (let cellX = range.firstX; cellX <= range.lastX; cellX++) {
    for (let cellY = range.firstY; cellY <= range.lastY; cellY++) {
      visit(cellX, cellY);
    }
  }
}

function isOffscreen(camera: GalaxyCamera, screenX: number, screenY: number, margin: number): boolean {
  return (
    screenX < -margin ||
    screenX > camera.width + margin ||
    screenY < -margin ||
    screenY > camera.height + margin
  );
}
