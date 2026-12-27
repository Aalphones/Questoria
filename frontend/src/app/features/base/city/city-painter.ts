import type { CityArea } from '../../../models/economy.types';
import type { CityGround, CityThing, DistrictView } from '../../../services/city-view.rules';
import type { Cell } from '../../../services/city.rules';
import { ICON_PATHS } from '../../../ui/icon/icon-paths';
import type { CellMark, CityGhost } from './city-canvas.types';
import { CityGroundPainter, type GroundLayer } from './city-ground';
import type { CityPalette } from './city-palette';
import {
  TILE_HEIGHT,
  TILE_WIDTH,
  centerOf,
  clamp,
  toScreen,
  toWorld,
  type Camera,
  type Point,
  type Size,
} from './city-projection';
import { CitySprites } from './city-sprites';
import { CityWaterLife } from './city-water-life';

const SITE_MS = 2000;
const GAIN_MS = 900;
const OPENING_MS = 1600;
const POP_MS = 260;

const GHOST_ALPHA = 0.75;
/** Gebäude kleiner als das stehen mal so, mal gespiegelt, damit Reihen lebendig wirken. */
const MIRROR_BELOW_CELLS = 3;
const BUBBLE_RADIUS = 15;
/** Trefferfläche einer Blase in Bildpunkten, größer als ihr Bild. */
const BUBBLE_REACH = 26;
const LABEL_FONT_PX = 15;
/** Darüber liegen Menü und Vorrat. Ein halb verdeckter Name liest sich nicht. */
const LABEL_INSET_TOP = 100;

/** Alles, was ein Bild der Stadt zeigt. Kommt unverändert aus den Signalen der Basis. */
export interface CityScene {
  readonly ground: CityGround;
  readonly things: readonly CityThing[];
  readonly ghost: CityGhost | null;
  /** Das Bauwerk, das gerade versetzt wird. Es steht nur noch als Umriss da. */
  readonly movingId: string | null;
  readonly selected: CityArea | null;
  readonly marks: readonly CellMark[];
  readonly cursor: Cell | null;
  readonly showsGrid: boolean;
  /** Blasen, die ein Finger schon mitgenommen hat. */
  readonly swept: ReadonlySet<string>;
  readonly showsBubbles: boolean;
}

/** Ein gezeichnetes Bild in Weltpunkten, für Treffer und für alles, was darüber schwebt. */
interface Drawn {
  readonly thing: CityThing;
  readonly url: string | null;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isMirrored: boolean;
}

interface Gain {
  readonly world: Point;
  readonly text: string;
  readonly startedAt: number;
}

interface Opening {
  readonly areas: readonly CityArea[];
  readonly before: GroundLayer;
  readonly startedAt: number;
}

/** Zeichnet die Stadt und merkt sich, was wo steht. Bewegungen und Tipps kennt er nicht. */
export class CityPainter {
  private readonly sprites: CitySprites;
  private view: Size = { width: 1, height: 1 };
  private pixelRatio = 1;

  private painter: CityGroundPainter | null = null;
  /** Mit welchen fertigen Bildern `painter` arbeitet. */
  private painterKey = '';
  private layer: { readonly of: CityGround; readonly layer: GroundLayer } | null = null;
  private opening: Opening | null = null;
  private pendingOpening: readonly string[] = [];

  private readonly sites = new Map<string, number>();
  /** Seit wann eine Blase schwebt. */
  private readonly bubbles = new Map<string, number>();
  private isPopping = false;
  private gains: Gain[] = [];
  private drawn: readonly Drawn[] = [];
  private ghostTop: Point | null = null;
  private readonly life: CityWaterLife;
  private hasLife = false;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: CityPalette,
    private readonly imageUrl: (assetId: string | undefined) => string | null,
    private readonly isMotionReduced: boolean,
    onChange: () => void,
  ) {
    this.sprites = new CitySprites(onChange);
    this.life = new CityWaterLife(palette.waterGlint, (assetId: string) => {
      const url = this.imageUrl(assetId);
      return url === null ? null : (this.sprites.imageOf(url) ?? null);
    });
  }

  resize(view: Size, pixelRatio: number): void {
    this.view = view;
    this.pixelRatio = pixelRatio;
  }

  /** Zwei Sekunden Baustelle. Das Gebäude zählt schon, hier wächst nur sein Bild. */
  startSite(id: string, now: number): void {
    if (!this.isMotionReduced) this.sites.set(id, now);
  }

  /** Eine Zahl steigt vom Dach auf. */
  showGain(id: string, text: string, now: number): void {
    const drawn = this.drawn.find(({ thing }: Drawn) => thing.id === id);
    if (this.isMotionReduced || drawn === undefined) return;
    this.gains.push({ world: { x: drawn.x + drawn.width / 2, y: drawn.y }, text, startedAt: now });
  }

  /** Diese Viertel bekommen ihre Farbe beim nächsten Bild vom Rand her. */
  openDistricts(ids: readonly string[]): void {
    if (!this.isMotionReduced) this.pendingOpening = ids;
  }

  isAnimating(): boolean {
    return this.sites.size > 0 || this.gains.length > 0 || this.opening !== null || this.isPopping;
  }

  /** Ruhige Bewegung im sichtbaren Wasser. Ihr reichen wenige Bilder in der Sekunde. */
  isAlive(): boolean {
    return this.hasLife && !this.isMotionReduced;
  }

  /** Obere Mitte des Umrisses auf der Zeichenfläche. */
  ghostAnchor(camera: Camera): Point | null {
    return this.ghostTop === null ? null : toScreen(camera, this.view, this.ghostTop);
  }

  bubbleAt(camera: Camera, point: Point): string | null {
    for (const drawn of [...this.drawn].reverse()) {
      if (!this.bubbles.has(drawn.thing.id)) continue;
      const center = toScreen(camera, this.view, bubbleCenter(drawn));
      if (Math.hypot(center.x - point.x, center.y - point.y) <= BUBBLE_REACH) return drawn.thing.id;
    }

    return null;
  }

  /** Das vorderste Bauwerk, dessen Bild am Weltpunkt nicht durchsichtig ist. */
  thingAt({ x, y }: Point): string | null {
    const hit = [...this.drawn].reverse().find((drawn: Drawn) => {
      const u = (x - drawn.x) / drawn.width;
      const v = (y - drawn.y) / drawn.height;
      if (u < 0 || u >= 1 || v < 0 || v >= 1 || drawn.url === null) return false;

      return this.sprites.isOpaque(drawn.url, drawn.isMirrored ? 1 - u : u, v);
    });

    return hit?.thing.id ?? null;
  }

  draw(camera: Camera, scene: CityScene, now: number): void {
    const { context } = this;
    this.expire(now);
    const layer = this.layerOf(scene.ground, now);
    if (this.painter === null) return;

    this.useCells(camera);
    this.painter.paintOutside(context, scene.ground);
    this.useWorld(camera);
    context.imageSmoothingQuality = 'high';
    this.drawLayer(layer);
    const shrinking = this.drawOpening(camera, now);
    const time = this.isMotionReduced ? 0 : now;
    this.hasLife = this.life.draw(context, scene.ground, { camera, view: this.view, time });

    this.useCells(camera);
    this.drawCells(scene);

    this.useWorld(camera);
    this.drawThings(camera, scene, shrinking, now);
    this.drawClosedLabels(camera, scene.ground);
    this.drawBubbles(camera, scene, now);
    this.drawGains(camera, now);
  }

  private expire(now: number): void {
    for (const [id, startedAt] of this.sites) if (now - startedAt >= SITE_MS) this.sites.delete(id);
    this.gains = this.gains.filter(({ startedAt }: Gain) => now - startedAt < GAIN_MS);
    if (this.opening !== null && now - this.opening.startedAt >= OPENING_MS) this.opening = null;
  }

  private useCells({ x, y, zoom }: Camera): void {
    const scale = zoom * this.pixelRatio;
    this.context.setTransform(
      (TILE_WIDTH / 2) * scale,
      (TILE_HEIGHT / 2) * scale,
      (-TILE_WIDTH / 2) * scale,
      (TILE_HEIGHT / 2) * scale,
      (this.view.width / 2 - x * zoom) * this.pixelRatio,
      (this.view.height / 2 - y * zoom) * this.pixelRatio,
    );
  }

  private useWorld({ x, y, zoom }: Camera): void {
    const scale = zoom * this.pixelRatio;
    this.context.setTransform(
      scale,
      0,
      0,
      scale,
      (this.view.width / 2 - x * zoom) * this.pixelRatio,
      (this.view.height / 2 - y * zoom) * this.pixelRatio,
    );
  }

  private useScreen(): void {
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
  }

  /** Der Boden, neu gemalt nur nach einer Änderung oder wenn sein Bild eintrifft. */
  private layerOf(ground: CityGround, now: number): GroundLayer {
    const urls = [
      ground.groundImage,
      ground.roadImage,
      ground.pavingImage,
      ground.waterImage,
      ground.shoreImage,
    ].map((assetId: string | undefined) => this.imageUrl(assetId));
    const images = urls.map((url: string | null) => (url === null ? null : this.sprites.imageOf(url)));
    const key = urls.map((url: string | null, index: number) => (images[index] ? url : '')).join('|');
    if (this.painter === null || this.painterKey !== key) {
      const [grass = null, road = null, paving = null, water = null, shore = null] = images;
      this.painter = new CityGroundPainter(this.palette, { ground: grass, road, paving, water, shore });
      this.painterKey = key;
      this.layer = null;
    }
    if (this.layer?.of !== ground) this.layer = { of: ground, layer: this.painter.paint(ground) };

    // Ohne fertige Bilder liefe die Farbe über Ersatzflächen.
    if (this.pendingOpening.length > 0 && images.every((image) => image !== undefined)) {
      const ids = this.pendingOpening;
      this.pendingOpening = [];
      this.opening = {
        areas: ground.districts.filter(({ id }: DistrictView) => ids.includes(id)),
        before: this.painter.paint(ground, ids),
        startedAt: now,
      };
    }

    return this.layer.layer;
  }

  private drawLayer({ canvas, box }: GroundLayer): void {
    this.context.drawImage(canvas, box.x, box.y, box.width, box.height);
  }

  /** Der graue Rest schrumpft zur Mitte. Rückgabe: die Flächen, die noch grau sind. */
  private drawOpening(camera: Camera, now: number): readonly CityArea[] {
    const { context, opening } = this;
    if (opening === null) return [];
    const progress = clamp((now - opening.startedAt) / OPENING_MS, 0, 1);
    const rest = 1 - progress * progress * (3 - 2 * progress);
    const areas = opening.areas.map(({ x, y, columns, rows }: CityArea) => ({
      x: x + (columns * (1 - rest)) / 2,
      y: y + (rows * (1 - rest)) / 2,
      columns: columns * rest,
      rows: rows * rest,
    }));
    context.save();
    this.useCells(camera);
    context.beginPath();
    for (const { x, y, columns, rows } of areas) context.rect(x, y, columns, rows);
    context.clip();
    this.useWorld(camera);
    this.drawLayer(opening.before);
    context.restore();

    return areas;
  }

  private drawCells({ ground, ghost, selected, marks, cursor, showsGrid }: CityScene): void {
    const { context, palette } = this;
    if (showsGrid) {
      context.strokeStyle = palette.grid;
      context.lineWidth = 0.025;
      context.beginPath();
      for (const { x, y, columns, rows, isOpen } of ground.districts) {
        if (!isOpen) continue;
        for (let column = x; column <= x + columns; column++) {
          context.moveTo(column, y);
          context.lineTo(column, y + rows);
        }
        for (let row = y; row <= y + rows; row++) {
          context.moveTo(x, row);
          context.lineTo(x + columns, row);
        }
      }
      context.stroke();
    }
    if (selected !== null) {
      context.fillStyle = palette.selected;
      context.fillRect(selected.x, selected.y, selected.columns, selected.rows);
    }
    for (const { x, y, isOk } of marks) {
      context.fillStyle = isOk ? palette.valid : palette.invalid;
      context.fillRect(x, y, 1, 1);
    }
    if (ghost !== null) {
      context.fillStyle = ghost.problem === null ? palette.valid : palette.invalid;
      context.fillRect(ghost.x, ghost.y, ghost.width, ghost.height);
    }
    if (cursor !== null) {
      context.strokeStyle = palette.cursorOuter;
      context.lineWidth = 0.16;
      context.strokeRect(cursor.x, cursor.y, 1, 1);
      context.strokeStyle = palette.cursorInner;
      context.lineWidth = 0.08;
      context.strokeRect(cursor.x, cursor.y, 1, 1);
    }
  }

  private drawThings(
    camera: Camera,
    { things, ghost, movingId }: CityScene,
    stillGrey: readonly CityArea[],
    now: number,
  ): void {
    const ghostThing: CityThing | null =
      ghost === null
        ? null
        : { ...ghost, id: '', isLandmark: false, isGrey: false, readyImage: undefined, ready: 0, isFull: false };
    const standing = things.filter(({ id }: CityThing) => id !== movingId);
    const sorted = [...standing, ...(ghostThing === null ? [] : [ghostThing])].sort(
      (one: CityThing, other: CityThing) => depthOf(one) - depthOf(other),
    );
    const drawn: Drawn[] = [];
    this.ghostTop = null;

    for (const thing of sorted) {
      const box = this.boxOf(thing);
      if (thing === ghostThing) this.ghostTop = { x: box.x + box.width / 2, y: box.y };
      if (!this.isVisible(camera, box)) continue;
      const isGrey =
        thing.isGrey ||
        stillGrey.some(
          ({ x, y, columns, rows }: CityArea) =>
            thing.x + thing.width / 2 > x &&
            thing.x + thing.width / 2 < x + columns &&
            thing.y + thing.height / 2 > y &&
            thing.y + thing.height / 2 < y + rows,
        );
      if (thing === ghostThing) this.context.globalAlpha = GHOST_ALPHA;
      else drawn.push(box);
      this.drawThing(camera, box, isGrey, now);
      this.context.globalAlpha = 1;
    }
    this.drawn = drawn;
  }

  /** So breit wie die Grundfläche, untere Kante an der vorderen Ecke. */
  private boxOf(thing: CityThing): Drawn {
    const url = this.imageUrl(thing.image);
    const image = url === null ? null : this.sprites.imageOf(url);
    const width = ((thing.width + thing.height) * TILE_WIDTH) / 2;
    const height = image ? (width * image.naturalHeight) / image.naturalWidth : width / 2;
    const center = centerOf({ x: thing.x, y: thing.y, columns: thing.width, rows: thing.height });
    const front = toWorld(thing.x + thing.width, thing.y + thing.height);

    return {
      thing,
      url: image ? url : null,
      x: center.x - width / 2,
      y: front.y + 1 - height,
      width,
      height,
      isMirrored:
        Math.max(thing.width, thing.height) < MIRROR_BELOW_CELLS &&
        thing.width === thing.height &&
        (thing.x * 7 + thing.y * 3) % 4 > 1,
    };
  }

  private isVisible(camera: Camera, { x, y, width, height }: Drawn): boolean {
    const reach = BUBBLE_REACH / camera.zoom;
    const halfWidth = this.view.width / 2 / camera.zoom;
    const halfHeight = this.view.height / 2 / camera.zoom;

    return (
      x < camera.x + halfWidth &&
      x + width > camera.x - halfWidth &&
      y - reach < camera.y + halfHeight &&
      y + height > camera.y - halfHeight
    );
  }

  private drawThing(camera: Camera, drawn: Drawn, isGrey: boolean, now: number): void {
    const { context, palette } = this;
    const { thing, url, x, y, width, height } = drawn;
    const image =
      url === null
        ? null
        : this.sprites.sized(url, width * camera.zoom * this.pixelRatio, isGrey ? palette.closedTone : null);
    if (image === null) {
      // `undefined` heißt: Das Bild kommt noch. Der Name stünde nur einen Augenblick da.
      const assetUrl = this.imageUrl(thing.image);
      if (assetUrl === null || this.sprites.imageOf(assetUrl) === null) this.drawPlaceholder(thing);
      return;
    }

    const startedAt = this.sites.get(thing.id);
    const grown = startedAt === undefined ? 1 : clamp((now - startedAt) / SITE_MS, 0, 1);
    context.save();
    if (grown < 1) {
      context.beginPath();
      context.rect(x, y + height * (1 - grown), width, height * grown);
      context.clip();
    }
    if (drawn.isMirrored) {
      context.translate(2 * x + width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(image, x, y, width, height);
    context.restore();
    if (grown < 1) this.drawScaffold(drawn, grown);
  }

  /** Raute mit Namen, wenn die Welt kein Bild mitbringt. */
  private drawPlaceholder({ x, y, width, height, name }: CityThing): void {
    const { context, palette } = this;
    const corners = [toWorld(x, y), toWorld(x + width, y), toWorld(x + width, y + height), toWorld(x, y + height)];
    context.beginPath();
    for (const corner of corners) context.lineTo(corner.x, corner.y);
    context.closePath();
    context.fillStyle = palette.bubble;
    context.fill();
    context.strokeStyle = palette.bubbleEdge;
    context.lineWidth = 2;
    context.stroke();
    const center = centerOf({ x, y, columns: width, rows: height });
    context.fillStyle = palette.bubbleEdge;
    context.font = `600 11px ${palette.fontFamily}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, center.x, center.y, (width + height) * (TILE_WIDTH / 2) * 0.8);
  }

  /** Gerüst über dem wachsenden Bild. Es verschwindet zum Schluss. */
  private drawScaffold({ thing, height }: Drawn, grown: number): void {
    const { context, palette } = this;
    const front = toWorld(thing.x + thing.width, thing.y + thing.height);
    const left = toWorld(thing.x, thing.y + thing.height);
    const right = toWorld(thing.x + thing.width, thing.y);
    const tall = Math.min(height * 0.8, height - (front.y - left.y));
    const levels = 3;
    context.globalAlpha = clamp((1 - grown) * 5, 0, 1);
    context.lineCap = 'round';
    for (const [from, to] of [
      [left, front],
      [front, right],
    ] as const) {
      const at = (share: number, level: number): Point => ({
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share - (tall * level) / levels,
      });
      context.strokeStyle = palette.scaffold;
      context.lineWidth = 3;
      context.beginPath();
      for (const share of [0.04, 0.5, 0.96]) {
        context.moveTo(at(share, 0).x, at(share, 0).y);
        context.lineTo(at(share, levels).x, at(share, levels).y);
      }
      context.stroke();
      context.strokeStyle = palette.scaffoldPlank;
      context.lineWidth = 4;
      context.beginPath();
      for (let level = 1; level <= levels; level++) {
        context.moveTo(at(0, level).x, at(0, level).y);
        context.lineTo(at(1, level).x, at(1, level).y);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  /** Schloss und Name in der Mitte jedes geschlossenen Viertels, in fester Größe. */
  private drawClosedLabels(camera: Camera, { districts }: CityGround): void {
    const { context, palette } = this;
    this.useScreen();
    context.font = `700 ${LABEL_FONT_PX}px ${palette.fontFamily}`;
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    for (const district of districts) {
      if (district.isOpen) continue;
      const { x, y } = toScreen(camera, this.view, centerOf(district));
      const width = context.measureText(district.name).width + 46;
      if (x + width / 2 < 0 || x - width / 2 > this.view.width || y < LABEL_INSET_TOP || y > this.view.height + 20) continue;
      context.fillStyle = palette.labelGround;
      context.beginPath();
      context.roundRect(x - width / 2, y - 17, width, 34, 17);
      context.fill();
      context.fillStyle = palette.labelText;
      context.fillText(district.name, x - width / 2 + 34, y + 1);
      context.save();
      context.translate(x - width / 2 + 11, y - 10);
      context.scale(20 / 24, 20 / 24);
      context.strokeStyle = palette.labelText;
      context.lineWidth = 2.6;
      context.lineJoin = 'round';
      context.stroke(LOCK);
      context.restore();
    }
  }

  private drawBubbles(camera: Camera, { things, swept, showsBubbles }: CityScene, now: number): void {
    const { context, palette } = this;
    this.isPopping = false;
    const waiting = new Set(
      things
        .filter(({ id, ready }: CityThing) => showsBubbles && ready > 0 && !swept.has(id) && !this.sites.has(id))
        .map(({ id }: CityThing) => id),
    );
    for (const id of this.bubbles.keys()) if (!waiting.has(id)) this.bubbles.delete(id);
    this.useScreen();
    for (const drawn of this.drawn) {
      const { id, readyImage, isFull } = drawn.thing;
      if (!waiting.has(id)) continue;
      const since = this.bubbles.get(id) ?? now;
      this.bubbles.set(id, since);
      const age = this.isMotionReduced ? 1 : clamp((now - since) / POP_MS, 0, 1);
      if (age < 1) this.isPopping = true;
      const { x, y } = toScreen(camera, this.view, bubbleCenter(drawn));
      const radius = BUBBLE_RADIUS * Math.sqrt(camera.zoom) * (0.4 + 0.6 * age);
      context.fillStyle = palette.bubble;
      context.strokeStyle = palette.bubbleEdge;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
      // Ein volles Lager trägt einen zweiten Ring: Hier geht es erst nach dem Abholen weiter.
      if (isFull) {
        context.beginPath();
        context.arc(x, y, radius + 4, 0, 2 * Math.PI);
        context.stroke();
      }
      const url = this.imageUrl(readyImage);
      const image = url === null ? null : this.sprites.imageOf(url);
      if (!image) continue;
      const scale = (radius * 1.4) / Math.max(image.naturalWidth, image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, x - width / 2, y - height / 2, width, height);
    }
  }

  private drawGains(camera: Camera, now: number): void {
    const { context, palette } = this;
    if (this.gains.length === 0) return;
    this.useScreen();
    context.font = `700 26px ${palette.fontFamily}`;
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.lineWidth = 5;
    context.lineJoin = 'round';
    for (const { world, text, startedAt } of this.gains) {
      const share = clamp((now - startedAt) / GAIN_MS, 0, 1);
      const { x, y } = toScreen(camera, this.view, world);
      context.globalAlpha = 1 - share * share;
      context.strokeStyle = palette.labelGround;
      context.strokeText(text, x, y - share * 36);
      context.fillStyle = palette.labelText;
      context.fillText(text, x, y - share * 36);
    }
    context.globalAlpha = 1;
  }
}

const LOCK = new Path2D(ICON_PATHS.lock);

/** Mitte der Grundfläche. Die vordere Ecke allein ließe große Bauten kleine dahinter verdecken. */
function depthOf({ x, y, width, height }: CityThing): number {
  return 2 * x + width + 2 * y + height;
}

function bubbleCenter({ x, y, width }: Drawn): Point {
  return { x: x + width / 2, y: y + 6 };
}
