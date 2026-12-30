import {BUILTIN_MOTIONS,sampleMotion} from '../../../services/motion/motion';
import type { CityArea } from '../../../models/economy.types';
import type { CityEffectArea } from '../../../models/world-progress.types';
import { areaPercent, reachOf } from '../../../services/city-work.rules';
import type { CityGround, CityThing, DistrictView, PlanKind } from '../../../services/city-view.rules';
import { CITY_SURFACES } from '../../../services/city-surface.rules';
import { cellKey, contains, type Cell } from '../../../services/city.rules';
import { ICON_PATHS } from '../../../ui/icon/icon-paths';
import type { CellMark, CityGhost } from './city-canvas.types';
import { CityDeco, type DecoView } from './city-deco';
import { CityGroundPainter, type GroundLayer } from './city-ground';
import type { CityPalette } from './city-palette';
import {
  TILE_HEIGHT,
  TILE_WIDTH,
  cellAt,
  centerOf,
  clamp,
  toScreen,
  toWorld,
  type Camera,
  type Point,
  type Size,
} from './city-projection';
import type { WorldBox } from './city-focus';
import { spriteBox } from './city-sprite-box';
import { CitySprites } from './city-sprites';
import { CityWaterLife } from './city-water-life';

const SITE_MS = 2000;
const GAIN_MS = 900;
const OPENING_MS = 1600;
const POP_MS = 260;

const GHOST_ALPHA = 0.7;
/** Gebäude vor dem Umriss geben den Blick darauf frei. */
const COVERING_ALPHA = 0.4;
/** So weit steht der Rahmen um die Grundfläche über, in Feldern. */
const FRAME_OUTSET = 0.15;
const ARROW_SIZE = 9;
const SIGN_FONT_PX = 15;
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
  /** Flacher Plan: farbige Grundflächen mit Zeichen statt Bilder und Bewuchs. */
  readonly showsPlan: boolean;
  /** Einflussbereiche samt Prozentwert an den Werkstätten, beim Setzen eines Bereichs immer. */
  readonly showsInfluence: boolean;
}

/** Ein gezeichnetes Bild in Weltpunkten, für Treffer und für alles, was darüber schwebt. */
type Footprint = Pick<CityThing, 'x' | 'y' | 'width' | 'height'>;

interface Drawn {
  readonly thing: CityThing;
  readonly url: string | null;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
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
  private ghostBottom: Point | null = null;
  private readonly life: CityWaterLife;
  private hasLife = false;
  private readonly deco: CityDeco;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: CityPalette,
    private readonly imageUrl: (assetId: string | undefined) => string | null,
    private readonly isMotionReduced: boolean,
    onChange: () => void,
  ) {
    this.sprites = new CitySprites(onChange);
    this.deco = new CityDeco(palette, this.sprites);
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

  /** Untere Ecke der Grundfläche des Umrisses auf der Zeichenfläche. */
  ghostFoot(camera: Camera): Point | null {
    return this.ghostBottom === null ? null : toScreen(camera, this.view, this.ghostBottom);
  }

  /** Obere Mitte und Fuß eines gezeichneten Bauwerks auf der Zeichenfläche. */
  thingAnchor(camera: Camera, id: string): { readonly top: Point; readonly foot: Point } | null {
    const drawn = this.drawn.find(({ thing }: Drawn) => thing.id === id);
    if (drawn === undefined) return null;
    const { x, y, width, thing } = drawn;

    return {
      top: toScreen(camera, this.view, { x: x + width / 2, y }),
      foot: toScreen(camera, this.view, toWorld(thing.x + thing.width, thing.y + thing.height)),
    };
  }

  bubbleAt(camera: Camera, point: Point): string | null {
    for (const drawn of [...this.drawn].reverse()) {
      if (!this.bubbles.has(drawn.thing.id)) continue;
      const center = toScreen(camera, this.view, bubbleCenter(drawn));
      if (Math.hypot(center.x - point.x, center.y - point.y) <= BUBBLE_REACH) return drawn.thing.id;
    }

    return null;
  }

  thingBounds(thing:CityThing):WorldBox{
    const drawn=this.drawn.find(d=>d.thing.id===thing.id)??this.boxOf(thing);
    return {x:drawn.x,y:drawn.y,width:drawn.width,height:drawn.height};
  }
  /** All opaque sprite hits; edit mode retains its stricter hit rule. */
  visibleThingsAt({x,y}:Point):string[]{
    return [...this.drawn].reverse().filter(d=>{
      const u=(x-d.x)/d.width,v=(y-d.y)/d.height;
      return d.url!==null&&u>=0&&u<1&&v>=0&&v<1&&this.sprites.isOpaque(d.url,u,v);
    }).map(d=>d.thing.id);
  }

  /** Das vorderste Bauwerk, dessen Bild am Weltpunkt nicht durchsichtig ist. */
  thingAt({ x, y }: Point): string | null {
    const cell = cellAt({ x, y });
    const hit = [...this.drawn].reverse().find((drawn: Drawn) => {
      const { thing } = drawn;
      if (thing.isTall && !contains({ ...thing, columns: thing.width, rows: thing.height }, cell)) return false;
      const u = (x - drawn.x) / drawn.width;
      const v = (y - drawn.y) / drawn.height;
      if (u < 0 || u >= 1 || v < 0 || v >= 1 || drawn.url === null) return false;

      return this.sprites.isOpaque(drawn.url, u, v);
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
    this.deco.drawFences(context, scene.ground);
    if (scene.showsPlan) this.drawPlan(camera, scene);
    else {
      this.deco.draw(context, scene.ground, takenCells(scene), this.visibleWorld(camera));
      this.drawThings(camera, scene, shrinking, now);
    }
    this.drawMarkOutlines(camera, scene.marks);
    this.drawInfluence(camera, scene);
    this.drawCutOff(camera, scene);
    this.drawGhostFrame(camera, scene.ghost);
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
    const families = ground.surfaceFamilies?.length ? ground.surfaceFamilies : [ground];
    const images = CITY_SURFACES.map((kind) => {
      // Erst beim Fehlen bzw. Ladefehler eines Bildes weicht die ganze Stadt für dieses
      // Material auf dieselbe nächste Quelle aus. Ein Viertel lädt nie seinen eigenen Belag.
      for (const family of families) {
        const url = this.imageUrl(family[kind]);
        if (url === null) continue;
        const image = this.sprites.imageOf(url);
        if (image !== null) return image;
      }
      return null;
    });
    const key = JSON.stringify(images.map((image) => image?.src ?? null));
    const settled = images.every((image) => image !== undefined);
    // Beim Wechsel der bevorzugten Quelle bleibt die vorige zusammenhängende Texturfamilie
    // sichtbar, bis die neue vollständig geladen bzw. ein Ersatz bestimmt ist.
    if (this.painter === null || (settled && this.painterKey !== key)) {
      const [grass = null, road = null, water = null, shore = null] = images;
      this.painter = new CityGroundPainter(this.palette, { ground: grass, road, water, shore });
      this.painterKey = key;
      this.layer = null;
    }
    if (this.layer?.of !== ground) this.layer = { of: ground, layer: this.painter.paint(ground) };

    // Ohne fertige Bilder liefe die Farbe über Ersatzflächen.
    if (this.pendingOpening.length > 0 && settled) {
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
      context.strokeStyle = palette.cursorInner;
      context.lineWidth = 0.06;
      context.strokeRect(ghost.x, ghost.y, ghost.width, ghost.height);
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
    { things, ghost, movingId, selected, cursor, marks }: CityScene,
    stillGrey: readonly CityArea[],
    now: number,
  ): void {
    const ghostThing: CityThing | null =
      ghost === null
        ? null
        : {
            ...ghost,
            id: '',
            isLandmark: false,
            isGrey: false,
            readyImage: undefined,
            ready: 0,
            isFull: false,
            isCutOff: false,
            isPaused: false,
            isWorkshop: false,
            areaPercent: 0,
            plan: 'other',
          };
    const standing = things.filter(({ id }: CityThing) => id !== movingId);
    const drawn: Drawn[] = [];
    const ghostBox = ghostThing === null ? null : this.boxOf(ghostThing);
    const visible = [...standing, ...(ghostThing === null ? [] : [ghostThing])].filter((thing: CityThing) =>
      this.isVisible(camera, this.boxOf(thing)),
    );
    const boxes = backToFront(visible).map((thing) => this.boxOf(thing));
    const marked = [...marks, ...(cursor === null ? [] : [cursor])].map(({ x, y }) => ({
      point: centerOf({ x, y, columns: 1, rows: 1 }), area: { x, y, width: 1, height: 1 },
    }));
    if (selected !== null) marked.push({
      point: centerOf(selected),
      area: { x: selected.x, y: selected.y, width: selected.columns, height: selected.rows },
    });
    this.ghostTop = ghostBox === null ? null : { x: ghostBox.x + ghostBox.width / 2, y: ghostBox.y };
    this.ghostBottom = ghost === null ? null : toWorld(ghost.x + ghost.width, ghost.y + ghost.height);

    for (const box of boxes) {
      const { thing } = box;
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
      else {
        drawn.push(box);
        const coversGhost = ghostThing !== null && isCovering(box, ghostBox, ghostThing);
        // Eine bloße Überlappung mit einem anderen Haus ist kein Anlass zum Ausblenden.
        const coversTarget = thing.isTall && marked.some(({ point, area }) => isInFront(thing, area) &&
          point.x >= box.x && point.x < box.x + box.width && point.y >= box.y && point.y < box.y + box.height);
        if (coversGhost || coversTarget) this.context.globalAlpha = COVERING_ALPHA;
      }
      this.drawThing(camera, box, isGrey, now);
      this.context.globalAlpha = 1;
    }
    this.drawn = drawn;
  }

  private visibleWorld({ x, y, zoom }: Camera): DecoView {
    const halfWidth = this.view.width / 2 / zoom;
    const halfHeight = this.view.height / 2 / zoom;

    return { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight };
  }

  /** Grundflächen mit Zeichen. Den Umriss selbst färbt schon `drawCells`. */
  private drawPlan(camera: Camera, { things, ghost, movingId, selected, cursor }: CityScene): void {
    const { context, palette } = this;
    const fills: Readonly<Record<PlanKind, string>> = {
      home: palette.planHome,
      workshop: palette.planWork,
      star: palette.planStar,
      culture: palette.planOther,
      decor: palette.planOther,
      other: palette.planOther,
    };
    const standing = things.filter(({ id }: CityThing) => id !== movingId);
    this.useCells(camera);
    context.lineWidth = 0.08;
    context.strokeStyle = palette.planLine;
    for (const { x, y, width, height, plan } of standing) {
      context.fillStyle = fills[plan];
      context.fillRect(x, y, width, height);
      context.strokeRect(x, y, width, height);
      context.save();context.lineWidth=.025;context.strokeStyle=palette.grid;context.beginPath();
      for(let column=x+1;column<x+width;column++){context.moveTo(column,y);context.lineTo(column,y+height)}
      for(let row=y+1;row<y+height;row++){context.moveTo(x,row);context.lineTo(x+width,row)}
      context.stroke();context.restore();
    }
    if(selected){context.lineWidth=.14;context.strokeStyle=palette.cursorOuter;context.strokeRect(selected.x,selected.y,selected.columns,selected.rows);
      context.lineWidth=.065;context.strokeStyle=palette.cursorInner;context.strokeRect(selected.x,selected.y,selected.columns,selected.rows)}
    if(cursor){context.strokeStyle=palette.cursorOuter;context.lineWidth=.14;context.strokeRect(cursor.x,cursor.y,1,1);
      context.strokeStyle=palette.cursorInner;context.lineWidth=.065;context.strokeRect(cursor.x,cursor.y,1,1)}
    this.useWorld(camera);
    this.drawn = standing.map((thing: CityThing): Drawn => {
      const { x, y, width, height } = thing;
      const top = toWorld(x, y);
      const bottom = toWorld(x + width, y + height);
      const left = toWorld(x, y + height);
      const right = toWorld(x + width, y);
      const center = centerOf({ x, y, columns: width, rows: height });
      if (width > 1 || height > 1) this.drawPlanSign(center, PLAN_SIGNS[thing.plan]);
      else {
        context.fillStyle = palette.planSign;
        context.beginPath();
        context.arc(center.x, center.y, 4, 0, 2 * Math.PI);
        context.fill();
      }

      return {
        thing,
        url: null,
        x: left.x,
        y: top.y,
        width: right.x - left.x,
        height: bottom.y - top.y,
      };
    });
    this.ghostTop = ghost === null ? null : toWorld(ghost.x, ghost.y);
    this.ghostBottom = ghost === null ? null : toWorld(ghost.x + ghost.width, ghost.y + ghost.height);
  }

  private drawPlanSign({ x, y }: Point, icon: Path2D): void {
    const { context, palette } = this;
    context.save();
    context.translate(x - 12, y - 12);
    context.strokeStyle = palette.planSign;
    context.lineWidth = 2.4;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke(icon);
    context.restore();
  }

  private boxOf(thing: CityThing): Drawn {
    const url = this.imageUrl(thing.image);
    const image = url === null ? null : this.sprites.imageOf(url);
    const box = spriteBox(
      { x: thing.x, y: thing.y, columns: thing.width, rows: thing.height },
      // Ohne fertiges Bild fehlt das Seitenverhältnis, zu dem der Anker gehört.
      image ? thing.spriteBase : undefined,
      image ? image.naturalHeight / image.naturalWidth : 0.5,
    );

    return { thing, url: image ? url : null, ...box };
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
    const grown = startedAt === undefined ? 1 : sampleMotion(BUILTIN_MOTIONS['builtin_fade_in'],(now-startedAt)*650/SITE_MS,this.isMotionReduced).opacity;
    context.save();
    if (grown < 1) {
      context.beginPath();
      context.rect(x, y + height * (1 - grown), width, height * grown);
      context.clip();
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

  /** Gewählte Wegfelder bekommen ihren Umriss auch über den Häusern, sonst verschwinden sie dahinter. */
  private drawMarkOutlines(camera: Camera, marks: readonly CellMark[]): void {
    const { context, palette } = this;
    if (marks.length === 0) return;
    this.useCells(camera);
    context.lineWidth = 0.08;
    for (const { x, y, isOk } of marks) {
      context.strokeStyle = isOk ? palette.valid : palette.invalid;
      context.strokeRect(x, y, 1, 1);
    }
  }

  /** Reichweite jedes Bereichs am Boden und an jeder Werkstatt darin, was er ihr bringt. */
  private drawInfluence(camera: Camera, { things, ghost, movingId, showsInfluence }: CityScene): void {
    const { context, palette } = this;
    const held = ghost?.area ?? null;
    if (!showsInfluence && held === null) return;
    const standing = things.filter(({ id }: CityThing) => id !== movingId);
    const areas = [...standing, ...(ghost === null ? [] : [ghost])].flatMap(
      ({ x, y, width, height, area }): CityEffectArea[] =>
        area === null ? [] : [{ rect: { x, y, columns: width, rows: height }, ...area }],
    );

    this.useCells(camera);
    context.fillStyle = palette.influence;
    context.strokeStyle = palette.influenceEdge;
    context.lineWidth = 0.1;
    for (const area of areas) {
      const { x, y, columns, rows } = reachOf(area);
      context.fillRect(x, y, columns, rows);
      context.strokeRect(x, y, columns, rows);
    }
    for (const { x, y, width, height, isWorkshop } of standing) {
      if (!isWorkshop) continue;
      const ground = { x, y, columns: width, rows: height };
      const percent = areaPercent(ground, areas);
      if (percent > 0) this.drawSign(toScreen(camera, this.view, centerOf(ground)), `+${percent} %`, JOY);
    }
  }

  /** Rote Grundfläche, rote Kontur und ein Schild über allem, dem sein Weg oder die Bewohner fehlen. */
  private drawCutOff(camera: Camera, { things, movingId }: CityScene): void {
    const { context, palette } = this;
    for (const { id, x, y, width, height, isCutOff, isPaused } of things) {
      if ((!isCutOff && !isPaused) || id === movingId) continue;
      this.useCells(camera);
      context.fillStyle = palette.invalid;
      context.globalAlpha = 0.5;
      context.fillRect(x, y, width, height);
      context.globalAlpha = 1;
      context.strokeStyle = palette.invalid;
      context.lineWidth = 0.14;
      context.strokeRect(x, y, width, height);
      const center = centerOf({ x, y, columns: width, rows: height });
      const sign = toScreen(camera, this.view, center);
      if (isCutOff) this.drawSign(sign, 'Weg fehlt', ROAD);
      else this.drawSign(sign, 'Bewohner fehlen', PEOPLE);
    }
  }

  /** Breiter Rahmen mit vier Pfeilen: Das Haus lässt sich schieben. Darunter steht, warum es nicht geht. */
  private drawGhostFrame(camera: Camera, ghost: CityGhost | null): void {
    if (ghost === null) return;
    const { context, palette } = this;
    const left = ghost.x - FRAME_OUTSET;
    const top = ghost.y - FRAME_OUTSET;
    const width = ghost.width + 2 * FRAME_OUTSET;
    const height = ghost.height + 2 * FRAME_OUTSET;
    const color = ghost.problem === null ? palette.valid : palette.invalid;
    this.useCells(camera);
    context.strokeStyle = color;
    context.lineWidth = 0.16;
    context.strokeRect(left, top, width, height);

    const middle = { x: ghost.x + ghost.width / 2, y: ghost.y + ghost.height / 2 };
    const sides = [
      { x: left, y: middle.y },
      { x: left + width, y: middle.y },
      { x: middle.x, y: top },
      { x: middle.x, y: top + height },
    ];
    const center = toScreen(camera, this.view, toWorld(middle.x, middle.y));
    this.useScreen();
    context.fillStyle = color;
    context.strokeStyle = palette.cursorInner;
    context.lineWidth = 2;
    for (const side of sides) {
      const at = toScreen(camera, this.view, toWorld(side.x, side.y));
      context.save();
      context.translate(at.x, at.y);
      context.rotate(Math.atan2(at.y - center.y, at.x - center.x));
      context.beginPath();
      context.moveTo(2 * ARROW_SIZE, 0);
      context.lineTo(ARROW_SIZE / 2, -ARROW_SIZE);
      context.lineTo(ARROW_SIZE / 2, ARROW_SIZE);
      context.closePath();
      context.stroke();
      context.fill();
      context.restore();
    }
    const foot = this.ghostFoot(camera);
    if (ghost.reason !== null && foot !== null) {
      this.drawSign({ x: foot.x, y: foot.y + 28 }, ghost.reason, REASON_SIGNS[ghost.reason] ?? BLOCKED);
    }
  }

  /** Schild mit Zeichen und Wort in fester Größe. */
  private drawSign({ x, y }: Point, text: string, icon: Path2D): void {
    const { context, palette } = this;
    this.useScreen();
    context.font = `700 ${SIGN_FONT_PX}px ${palette.fontFamily}`;
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    const width = context.measureText(text).width + 46;
    context.fillStyle = palette.labelGround;
    context.beginPath();
    context.roundRect(x - width / 2, y - 16, width, 32, 16);
    context.fill();
    context.fillStyle = palette.labelText;
    context.fillText(text, x - width / 2 + 34, y + 1);
    context.save();
    context.translate(x - width / 2 + 10, y - 10);
    context.scale(20 / 24, 20 / 24);
    context.strokeStyle = palette.labelText;
    context.lineWidth = 2.4;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke(icon);
    context.restore();
  }

  /** Ein Plus kennzeichnet Kaufangebote, ein Schloss tatsächlich geschlossene Viertel. */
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
      context.stroke(district.isForSale ? LAND_FOR_SALE : LOCK);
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
      const pop=sampleMotion(BUILTIN_MOTIONS['builtin_impact'],age*350,this.isMotionReduced).scale;
      const radius = BUBBLE_RADIUS * Math.sqrt(camera.zoom) * pop;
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
      context.globalAlpha = sampleMotion(BUILTIN_MOTIONS['builtin_impact'],share*350,this.isMotionReduced).opacity;
      context.strokeStyle = palette.labelGround;
      context.strokeText(text, x, y - share * 36);
      context.fillStyle = palette.labelText;
      context.fillText(text, x, y - share * 36);
    }
    context.globalAlpha = 1;
  }
}

const LOCK = new Path2D(ICON_PATHS.lock);
const LAND_FOR_SALE = new Path2D(ICON_PATHS.build);
const ROAD = new Path2D(ICON_PATHS.road);
const PEOPLE = new Path2D(ICON_PATHS.people);
const JOY = new Path2D(ICON_PATHS.joy);
const BLOCKED = new Path2D(ICON_PATHS.close);
/** Zeichen zum kurzen Grund. Alles andere bekommt das Kreuz. */
const REASON_SIGNS: Readonly<Record<string, Path2D>> = {
  Wasser: new Path2D(ICON_PATHS.water),
  Weg: ROAD,
  'Weg fehlt': ROAD,
  Zu: LOCK,
};

const PLAN_SIGNS: Readonly<Record<PlanKind, Path2D>> = {
  home: new Path2D(ICON_PATHS.home),
  workshop: new Path2D(ICON_PATHS.hammer),
  culture: new Path2D(ICON_PATHS.joy),
  decor: new Path2D(ICON_PATHS.eye),
  other: new Path2D(ICON_PATHS.city),
  star: new Path2D(ICON_PATHS.city),
};

/** Felder unter Bauwerken, Ruinen und dem Umriss. Das gehaltene Haus gibt seinen alten Platz frei. */
function takenCells({ things, ghost, movingId }: CityScene): ReadonlySet<string> {
  const areas = [...things.filter(({ id }: CityThing) => id !== movingId), ...(ghost === null ? [] : [ghost])];
  const taken = new Set<string>();
  for (const { x, y, width, height } of areas) {
    for (let column = x; column < x + width; column++) {
      for (let row = y; row < y + height; row++) taken.add(cellKey(column, row));
    }
  }

  return taken;
}

/** Ob ein Bauwerk vor dem Umriss steht und ihn verdeckt. */
function isCovering(box: Drawn, ghostBox: Drawn | null, ghost: CityThing): boolean {
  return (
    ghostBox !== null &&
    isInFront(box.thing, ghost) &&
    box.x < ghostBox.x + ghostBox.width &&
    box.x + box.width > ghostBox.x &&
    box.y < ghostBox.y + ghostBox.height &&
    box.y + box.height > ghostBox.y
  );
}

/** Mitte der Grundfläche. Entscheidet nur, wo die Flächen selbst keine Reihenfolge vorgeben. */
function depthOf({ x, y, width, height }: Footprint): number {
  return 2 * x + width + 2 * y + height;
}

/** Ob `front` allein nach den Grundflächen vor `back` steht. Die Mitte allein irrt bei langen Bauten. */
function standsBefore(front: Footprint, back: Footprint): boolean {
  const isBackFurther = back.x + back.width <= front.x || back.y + back.height <= front.y;
  const isFrontFurther = front.x + front.width <= back.x || front.y + front.height <= back.y;

  return isBackFurther && !isFrontFurther;
}

function isInFront(front: Footprint, back: Footprint): boolean {
  return standsBefore(front, back) || (!standsBefore(back, front) && depthOf(front) > depthOf(back));
}

/** Zeichenreihenfolge: jedes Bauwerk erst nach allem, was hinter ihm steht. */
function backToFront(things: readonly CityThing[]): CityThing[] {
  const waiting = [...things]
    .sort((one: CityThing, other: CityThing) => depthOf(one) - depthOf(other))
    .map((thing: CityThing) => ({ thing, behind: things.filter((other) => standsBefore(thing, other)).length }));
  const sorted: CityThing[] = [];
  while (waiting.length > 0) {
    const free = waiting.findIndex(({ behind }) => behind === 0);
    const [next] = waiting.splice(Math.max(free, 0), 1);
    sorted.push(next.thing);
    for (const item of waiting) if (standsBefore(item.thing, next.thing)) item.behind--;
  }

  return sorted;
}

function bubbleCenter({ x, y, width }: Drawn): Point {
  return { x: x + width / 2, y: y + 6 };
}
