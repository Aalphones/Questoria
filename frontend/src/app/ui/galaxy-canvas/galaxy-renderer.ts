import { GalaxyWorld } from './galaxy-canvas.types';
import { GalaxyCamera } from './galaxy-camera';
import { GalaxyPalette } from './galaxy-palette';
import {
  CHUNK_SIZE,
  GalaxyChunkCache,
  GeneratedWorld,
  INSTALLED_RADIUS,
  Nebula,
  WorldPoint,
  hash,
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

/** Ab diesem Zoom tragen entdeckte Welten ihr Namens-Schild. */
const DISCOVERED_LABEL_MIN_ZOOM = 0.45;

/** Kleinste Antippfläche auf dem Bildschirm, in Pixeln. */
const MIN_HIT_RADIUS_PX = 24;

/** Die Entfernung, ab der ein unbekannter Planet am blassesten ist, und wie blass das ist. */
const HAZE_DISTANCE = 11000;
const HAZE_MIN_ALPHA = 0.3;

const LABEL_FONT_PX = 13;
const LABEL_STATUS_FONT_PX = 11;
const LABEL_PADDING_PX = 8;
const LABEL_LINE_HEIGHT_PX = 22;
const LABEL_STATUS_LINE_HEIGHT_PX = 16;

/** Eine Welt, die der Weltgenerator nicht kennt: Position und Anzeigedaten der installierten Welt. */
export interface InstalledWorldView {
  readonly world: GalaxyWorld;
  readonly position: WorldPoint;
  /** Farbton der Platzhalterkugel, solange das Weltbild fehlt. */
  readonly hue: number;
  readonly image: HTMLImageElement | null;
}

/** Wohin ein Tipp treffen kann — in der Reihenfolge des Zeichnens, die oberste zuletzt. */
export type GalaxyHitTarget =
  | { readonly kind: 'installed'; readonly id: string; readonly name: string; readonly x: number; readonly y: number; readonly radius: number }
  | { readonly kind: 'discovered'; readonly name: string; readonly x: number; readonly y: number; readonly radius: number };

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
 * Reihenfolge von hinten nach vorn: ferne Sterne, Nebel, nahe Sterne,
 * Sternenstraßen, erzeugte Welten, installierte Welten, Vordergrundstaub.
 */
export class GalaxyRenderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly palette: GalaxyPalette;
  private readonly chunks: GalaxyChunkCache;
  private readonly isMotionReduced: boolean;

  private pixelRatio = 1;
  private hitTargets: GalaxyHitTarget[] = [];

  constructor(
    context: CanvasRenderingContext2D,
    palette: GalaxyPalette,
    chunks: GalaxyChunkCache,
    isMotionReduced: boolean,
  ) {
    this.context = context;
    this.palette = palette;
    this.chunks = chunks;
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

    const range = visibleChunkRange(camera);

    this.drawStars(camera, FAR_STARS);
    this.drawStars(camera, MID_STARS);
    this.drawNebulae(camera, range);
    this.drawStars(camera, NEAR_STARS);
    this.drawLanes(camera, range);
    this.drawInstalledRoutes(camera, installedWorlds);
    this.drawGeneratedWorlds(camera, range);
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
      this.drawNebula(camera, this.chunks.chunkAt(cellX, cellY).nebula);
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

  /** Sternenstraßen zwischen Nachbarbereichen — je weiter weg von den installierten Welten, desto blasser. */
  private drawLanes(camera: GalaxyCamera, range: ChunkRange): void {
    const context = this.context;

    context.lineCap = 'round';
    context.lineWidth = 1.5;
    context.strokeStyle = this.palette.lane;
    context.setLineDash([2, 8]);

    forEachChunk(range, (cellX: number, cellY: number) => {
      const world = this.chunks.chunkAt(cellX, cellY).world;

      if (world === null) {
        return;
      }

      const neighbours = [
        this.chunks.chunkAt(cellX + 1, cellY).world,
        this.chunks.chunkAt(cellX, cellY + 1).world,
      ];

      for (const neighbour of neighbours) {
        if (neighbour === null) {
          continue;
        }

        const nearest = Math.min(world.distanceToInstalled, neighbour.distanceToInstalled);

        context.globalAlpha = Math.max(0.12, 0.55 - nearest / 9000);
        context.beginPath();
        context.moveTo(camera.screenX(world.x), camera.screenY(world.y));
        context.lineTo(camera.screenX(neighbour.x), camera.screenY(neighbour.y));
        context.stroke();
      }
    });

    context.globalAlpha = 1;
    context.setLineDash([]);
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

  private drawGeneratedWorlds(camera: GalaxyCamera, range: ChunkRange): void {
    forEachChunk(range, (cellX: number, cellY: number) => {
      const world = this.chunks.chunkAt(cellX, cellY).world;

      if (world === null) {
        return;
      }

      const screenX = camera.screenX(world.x);
      const screenY = camera.screenY(world.y);
      const radius = Math.max(world.radius * camera.zoom, 4);

      if (isOffscreen(camera, screenX, screenY, radius * 3)) {
        return;
      }

      if (world.isDiscovered) {
        this.drawDiscoveredWorld(camera, world, screenX, screenY, radius);
      } else {
        this.drawUnknownWorld(world, screenX, screenY, radius);
      }
    });
  }

  private drawDiscoveredWorld(
    camera: GalaxyCamera,
    world: GeneratedWorld,
    screenX: number,
    screenY: number,
    radius: number,
  ): void {
    const context = this.context;

    if (world.hasRing) {
      this.drawRingHalf(screenX, screenY, radius, world.ringTilt, false);
    }

    this.drawSphere(screenX, screenY, radius, world.hue, 22, 64);

    if (world.hasRing) {
      this.drawRingHalf(screenX, screenY, radius, world.ringTilt, true);
    }

    context.setLineDash([6, 5]);
    context.strokeStyle = this.palette.hintRing;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(screenX, screenY, radius * 1.4 + 4, 0, FULL_CIRCLE);
    context.stroke();
    context.setLineDash([]);

    if (camera.zoom >= DISCOVERED_LABEL_MIN_ZOOM) {
      this.drawLabel(`${world.name} · verschlossen`, null, screenX, screenY + radius * 1.4 + 10, false);
    }

    this.hitTargets.push({
      kind: 'discovered',
      name: world.name,
      x: screenX,
      y: screenY,
      radius: Math.max(radius * 1.4, MIN_HIT_RADIUS_PX),
    });
  }

  /** Eine graue Scheibe mit Fragezeichen — ausdrücklich nicht antippbar, also kein Eintrag in der Trefferliste. */
  private drawUnknownWorld(world: GeneratedWorld, screenX: number, screenY: number, radius: number): void {
    const context = this.context;
    const haze = Math.max(HAZE_MIN_ALPHA, 1 - world.distanceToInstalled / HAZE_DISTANCE);
    const discRadius = Math.max(radius * 0.62, 5);

    context.globalAlpha = haze;
    context.fillStyle = this.palette.unknownFill;
    context.beginPath();
    context.arc(screenX, screenY, discRadius, 0, FULL_CIRCLE);
    context.fill();

    context.globalAlpha = haze * 0.5;
    context.strokeStyle = this.palette.unknownMark;
    context.lineWidth = 1.5;
    context.stroke();

    if (discRadius > 9) {
      context.globalAlpha = haze;
      context.fillStyle = this.palette.unknownMark;
      context.font = `800 ${Math.round(discRadius * 1.1)}px ${this.palette.fontFamily}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('?', screenX, screenY + 1);
    }

    context.globalAlpha = 1;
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
    const pulse = this.isMotionReduced ? 0 : (Math.sin(time / 600 + installed.position.x) + 1) / 2;

    context.globalAlpha = 0.9 - pulse * 0.6;
    context.strokeStyle = this.palette.liveRing;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(screenX, screenY, radius * (1.35 + pulse * 0.35), 0, FULL_CIRCLE);
    context.stroke();

    context.globalAlpha = installed.world.active ? 0.55 : 0.35;
    context.fillStyle = this.palette.liveGlow;
    context.beginPath();
    context.arc(screenX, screenY, radius * 1.3, 0, FULL_CIRCLE);
    context.fill();
    context.globalAlpha = 1;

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

    this.drawLabel(installed.world.name, installed.world.statusLabel, screenX, screenY + radius * 1.45 + 8, true);

    this.hitTargets.push({
      kind: 'installed',
      id: installed.world.id,
      name: installed.world.name,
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

  /** Eine Hälfte des Planetenrings — die hintere vor, die vordere nach der Kugel gezeichnet. */
  private drawRingHalf(screenX: number, screenY: number, radius: number, tilt: number, isFront: boolean): void {
    const context = this.context;

    context.globalAlpha = isFront ? 0.55 : 0.5;
    context.strokeStyle = this.palette.worldRing;
    context.lineWidth = Math.max(1.5, radius * 0.1);
    context.beginPath();
    context.ellipse(
      screenX,
      screenY,
      radius * 1.75,
      radius * 0.5,
      tilt,
      isFront ? 0 : Math.PI,
      isFront ? Math.PI : FULL_CIRCLE,
    );
    context.stroke();
    context.globalAlpha = 1;
  }

  /** Namens-Schild; mit `status` zweizeilig. `top` ist die obere Kante. */
  private drawLabel(text: string, status: string | null, centerX: number, top: number, isBold: boolean): void {
    const context = this.context;
    const nameFont = `${isBold ? '600 ' : ''}${LABEL_FONT_PX}px ${this.palette.fontFamily}`;
    const statusFont = `${LABEL_STATUS_FONT_PX}px ${this.palette.fontFamily}`;

    context.font = nameFont;
    let textWidth = context.measureText(text).width;

    if (status !== null) {
      context.font = statusFont;
      textWidth = Math.max(textWidth, context.measureText(status).width);
    }

    const width = textWidth + LABEL_PADDING_PX * 2;
    const height = status === null ? LABEL_LINE_HEIGHT_PX : LABEL_LINE_HEIGHT_PX + LABEL_STATUS_LINE_HEIGHT_PX;

    context.fillStyle = this.palette.labelBackground;
    context.beginPath();
    context.roundRect(centerX - width / 2, top, width, height, 7);
    context.fill();

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = this.palette.ink;
    context.font = nameFont;
    context.fillText(text, centerX, top + LABEL_LINE_HEIGHT_PX / 2 + 0.5);

    if (status !== null) {
      context.fillStyle = this.palette.unknownMark;
      context.font = statusFont;
      context.fillText(status, centerX, top + LABEL_LINE_HEIGHT_PX + LABEL_STATUS_LINE_HEIGHT_PX / 2 - 3);
    }
  }
}

function visibleChunkRange(camera: GalaxyCamera): ChunkRange {
  // Ein Bereich Reserve in jede Richtung: Welten und Nebel ragen über ihren Bereich hinaus.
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
