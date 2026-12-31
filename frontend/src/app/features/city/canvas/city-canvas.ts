import { paintLine } from '../../../services/strategy-core/grid-paint';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import type { CityArea } from '../../../models/economy.types';
import { closedDistrictAt, thingAt, type CityGround, type CityThing, type DistrictView } from '../../../services/city-view.rules';
import { contains, type Cell } from '../../../services/city.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import type { CellMark, CityGhost, CityHit, CityTool } from './city-canvas.types';
import { cityHitChoices, fitCityBox, footprintBox, freeScreen, isBoxVisible } from './city-focus';
import { CityGestures, type CityCursor } from './city-gestures';
import { CityPainter, type CityScene } from './city-painter';
import { readCityPalette } from './city-palette';
import {
  TILE_HEIGHT,
  TILE_WIDTH,
  cellAt,
  cellsBetween,
  centerOf,
  clamp,
  clampCamera,
  fromScreen,
  panned,
  startZoom,
  toScreen,
  zoomed,
  type Camera,
  type Point,
  type Size,
} from './city-projection';

/** Mehr sieht man auf dem Tablet nicht, es kostet nur. */
const MAX_PIXEL_RATIO = 2;
const COAST_PER_MS = 0.995;
const COAST_STOP = 0.02;
const GLIDE_MS = 260;
/** Abstand der Bilder, wenn sich nur das Wasser regt. Schont den Akku. */
const AMBIENT_FRAME_MS = 80;
const KEY_ZOOM = 1.25;
/** Kleine Städte dürfen größer beginnen, bis sie die Fläche füllen. */
const FIT_ZOOM_MAX = 1.6;
const FIT_SHARE = 0.8;

/** Der freie Teil der Fläche zwischen den Leisten: Mitte und Grenzen als Anteil. */
const FOCUS: Point = { x: 0.5, y: 0.42 };
const FREE_AREA = { left: 0.12, right: 0.88, top: 0.24, bottom: 0.56 } as const;

/** Die Leiste am Umriss bleibt mit diesem Abstand im Bild und steht darüber, oben am Rand darunter. */
const CONFIRM_INSET_INLINE = 110;
const CONFIRM_FLIP_TOP = 340;
const CONFIRM_GAP = 40;
/** Unter dem Umriss steht noch das Schild mit dem Grund. */
const CONFIRM_GAP_BELOW = 70;

const ARROW_STEPS: Readonly<Record<string, Cell>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

type OwnDrag =
  | { readonly kind: 'ghost'; readonly grip: Cell; readonly original?:Cell; readonly direct?:boolean }
  | { readonly kind: 'road' | 'paint'; last: Cell }
  | { readonly kind: 'bubbles' };

/**
 * Die Zeichenfläche der Stadt (ADR-053). Was steht und gewählt ist, kommt aus den Signalen der
 * Basis und geht als Ereignis dorthin zurück. Hier liegen nur Blickfeld und laufende Bewegungen.
 * Gezeichnet wird nach einer Änderung oder solange sich etwas bewegt. Regt sich nur das Wasser,
 * genügen wenige Bilder in der Sekunde.
 */
@Component({
  selector: 'qst-city-canvas',
  imports: [Icon],
  templateUrl: './city-canvas.html',
  styleUrl: './city-canvas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityCanvas {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly content = inject(ContentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly confirmRef = viewChild.required<ElementRef<HTMLElement>>('confirm');

  readonly release = input.required<WorldRelease>();
  readonly ground = input.required<CityGround>();
  readonly things = input.required<readonly CityThing[]>();
  readonly tool = input<CityTool>('look');
  readonly ghost = input<CityGhost | null>(null);
  readonly directMove = input(false);
  readonly movingId = input<string | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly marks = input<readonly CellMark[]>([]);
  readonly cursor = input<Cell | null>(null);
  readonly swept = input<ReadonlySet<string>>(new Set<string>());
  /** Im Baumodus: Raster sichtbar, keine Blasen. */
  readonly isBuilding = input(false);
  readonly isBusy = input(false);
  /** Viertel, die seit dem letzten Besuch aufgegangen sind. */
  readonly openings = input<readonly string[]>([]);
  readonly confirmLabel = input('Hier bauen');
  readonly cancelLabel = input('Abbrechen');
  /** Dritter Knopf am Umriss, etwa „Einlagern“. */
  readonly secondLabel = input<string | null>(null);
  /** Bauwerk, an dem die Leiste ohne Umriss steht, etwa beim Abreißen. */
  readonly toolbarId = input<string | null>(null);
  /** Flacher Plan: Grundflächen statt Bilder. */
  readonly isPlan = input(false);
  /** Zeigt die Einflussbereiche und was sie den Werkstätten bringen. */
  readonly isInfluence = input(false);

  readonly pressed = output<CityHit>();
  readonly ghostMoved = output<Cell>();
  readonly directMoveStarted=output<string>();
  readonly directMoveAborted=output<void>();
  readonly strokeMoved = output<readonly Cell[]>();
  readonly strokeEnded = output<void>();
  readonly strokeAborted = output<void>();
  readonly bubbleSwept = output<string>();
  readonly sweepEnded = output<void>();
  readonly confirmed = output<void>();
  readonly secondChosen = output<void>();
  readonly cancelled = output<void>();
  readonly cursorStepped = output<Cell>();
  readonly cursorPressed = output<void>();

  protected readonly pointer = signal<CityCursor>('idle');

  private readonly isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Erst dann kennt die Leinwand ihre Größe. */
  readonly isReady = signal(false);
  private painter: CityPainter | null = null;
  private view: Size = { width: 0, height: 0 };
  private camera: Camera = { x: 0, y: 0, zoom: 1 };
  private hasStarted = false;
  private velocity: Point = { x: 0, y: 0 };
  private glide: { readonly from: Camera; readonly to: Camera; readonly startedAt: number } | null = null;
  private ownDrag: OwnDrag | null = null;
  private frameHandle = 0;
  private lastFrameAt = 0;
  private ambientTimer = 0;

  /** Jedes Bild fragt nach jeder Adresse, deshalb entsteht sie nur einmal. */
  private readonly urlOf = computed(() => {
    const release = this.release();
    const urls = new Map<string, string>();

    return (assetId: string | undefined): string | null => {
      if (assetId === undefined) return null;
      if (assetId.startsWith('/') || assetId.startsWith('http:') || assetId.startsWith('https:') || assetId.startsWith('blob:')) return assetId;
      const url = urls.get(assetId) ?? this.content.assetUrl(release, assetId);
      urls.set(assetId, url);

      return url;
    };
  });

  private readonly scene = computed<CityScene>(() => {
    const things = this.things();
    const selected = things.find(({ id }: CityThing) => id === this.selectedId());

    return {
      ground: this.ground(),
      things,
      ghost: this.ghost(),
      movingId: this.movingId(),
      selected:
        selected === undefined
          ? null
          : { x: selected.x, y: selected.y, columns: selected.width, rows: selected.height },
      marks: this.marks(),
      cursor: this.cursor(),
      showsGrid: this.isBuilding() || this.isPlan(),
      swept: this.swept(),
      showsBubbles: !this.isBuilding() && !this.isPlan(),
      showsPlan: this.isPlan(),
      showsInfluence: this.isInfluence(),
    };
  });

  constructor() {
    afterNextRender(() => this.start());
    effect(() => {
      this.scene();
      this.toolbarId();
      if (this.isReady()) untracked(() => this.requestDraw());
    });
    effect(() => {
      const openings = this.openings();
      if (openings.length === 0 || !this.isReady()) return;
      untracked(() => {
        this.painter?.openDistricts(openings);
        const first = this.ground().districts.find(({ id }: DistrictView) => openings.includes(id));
        if (first !== undefined) this.glideTo(centerOf(first));
        this.requestDraw();
      });
    });
  }

  /** Das Feld in der Mitte des freien Ausschnitts. */
  middleCell(): Cell {
    const { x, y } = cellAt(fromScreen(this.camera, this.view, this.focusPoint()));
    const { columns, rows, minX = 0, minY = 0 } = this.ground();

    return { x: clamp(x, minX, columns - 1), y: clamp(y, minY, rows - 1) };
  }

  center(area: CityArea): void {
    this.glideTo(centerOf(area));
  }

  /**
   * Holt eine Fläche ins Bild, wenn eine Leiste sie verdeckt oder sie außerhalb liegt. `coveredFrom`
   * ist die Oberkante dessen, was unten darüber liegt, in Bildpunkten des Fensters.
   */
  reveal(area: CityArea, coveredFrom = Infinity): void {
    const target = centerOf(area);
    const { x, y } = toScreen(this.camera, this.view, target);
    const { width, height } = this.view;
    const floor = coveredFrom - this.host.nativeElement.getBoundingClientRect().top;
    const reach = ((area.columns + area.rows) * TILE_HEIGHT * this.camera.zoom) / 4;
    const isFree =
      x >= width * FREE_AREA.left &&
      x <= width * FREE_AREA.right &&
      y >= height * FREE_AREA.top &&
      y <= Math.min(height * FREE_AREA.bottom, floor - reach);
    if (!isFree) this.glideTo(target, Math.min(height * FOCUS.y, floor - reach));
  }

  revealThing(id:string,area:CityArea,coveredFrom=Infinity,enlarge=false):void{
    if(!this.isReady())return;
    const floor=coveredFrom-this.host.nativeElement.getBoundingClientRect().top;
    const free=freeScreen(this.view,floor);
    const thing=this.things().find(t=>t.id===id);
    const box=this.isPlan()||!thing?footprintBox(area):(this.painter?.thingBounds(thing)??footprintBox(area));
    if(!enlarge&&isBoxVisible(this.camera,this.view,box,free))return;
    const to=clampCamera(fitCityBox(this.camera,this.view,box,free,enlarge),this.ground());
    this.velocity={x:0,y:0};this.glide=null;
    if(this.isMotionReduced)this.camera=to;
    else this.glide={from:this.camera,to,startedAt:performance.now()};
    this.requestDraw();
  }
  zoomIn():void{this.velocity={x:0,y:0};this.zoomBy(KEY_ZOOM)}
  zoomOut():void{this.velocity={x:0,y:0};this.zoomBy(1/KEY_ZOOM)}

  startSite(id: string): void {
    this.painter?.startSite(id, performance.now());
    this.requestDraw();
  }

  showGain(id: string, text: string): void {
    this.painter?.showGain(id, text, performance.now());
    this.requestDraw();
  }

  focus(): void {
    this.canvasRef().nativeElement.focus({ preventScroll: true });
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = ARROW_STEPS[event.key];
    if (step !== undefined) this.cursorStepped.emit(step);
    else if (event.key === 'Enter' || event.key === ' ') {
      if (!event.repeat) this.cursorPressed.emit();
    } else if (event.key === '+') this.zoomBy(KEY_ZOOM);
    else if (event.key === '-') this.zoomBy(1 / KEY_ZOOM);
    else return;
    event.preventDefault();
  }

  private start(): void {
    const canvas = this.canvasRef().nativeElement;
    const context = canvas.getContext('2d', { alpha: false });
    if (context === null) return;
    this.painter = new CityPainter(
      context,
      readCityPalette(this.host.nativeElement),
      (assetId: string | undefined) => untracked(this.urlOf)(assetId),
      this.isMotionReduced,
      () => this.requestDraw(),
    );
    const detach = new CityGestures({
      begin: (point: Point) => this.begin(point),
      dragTo: (point: Point) => this.dragTo(point),
      finish: () => this.finishDrag(),
      abort: () => this.abortDrag(),
      tap: (point: Point) => this.tap(point),
      pan: (deltaX: number, deltaY: number) => this.moveCamera(panned(this.camera, deltaX, deltaY)),
      zoom: (factor: number, anchor: Point) => this.moveCamera(zoomed(this.camera, this.view, factor, anchor)),
      coast: (velocity: Point) => this.coast(velocity),
      isHot: (point: Point) => this.thingUnder(point) !== null || (!this.isPlan() && this.painter?.bubbleAt(this.camera, point) != null),
      cursorChanged: (cursor: CityCursor) => this.pointer.set(cursor),
    }).attach(canvas);
    const observer = new ResizeObserver(() => this.resize(canvas));
    observer.observe(canvas);
    this.resize(canvas);
    this.isReady.set(true);

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.frameHandle);
      clearTimeout(this.ambientTimer);
      observer.disconnect();
      detach();
    });
  }

  private resize(canvas: HTMLCanvasElement): void {
    const pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    this.view = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.width = Math.round(this.view.width * pixelRatio);
    canvas.height = Math.round(this.view.height * pixelRatio);
    this.painter?.resize(this.view, pixelRatio);
    if (!this.hasStarted && this.view.width > 0) this.applyStartView();
    // Eine neue Größe leert die Fläche. Ein Bild später wäre das als Blitz zu sehen.
    this.draw(performance.now());
  }

  /** Alle offenen Viertel, wenn sie ins Bild passen, sonst die Mitte dessen, was schon steht. */
  private applyStartView(): void {
    const { columns, rows, districts } = this.ground();
    const open = districts.filter(({ isOpen }: DistrictView) => isOpen);
    const left = Math.min(...open.map(({ x }: DistrictView) => x), columns);
    const top = Math.min(...open.map(({ y }: DistrictView) => y), rows);
    const right = Math.max(...open.map(({ x, columns: width }: DistrictView) => x + width), 0);
    const bottom = Math.max(...open.map(({ y, rows: height }: DistrictView) => y + height), 0);
    const area =
      open.length === 0
        ? { x: 0, y: 0, columns, rows }
        : { x: left, y: top, columns: right - left, rows: bottom - top };
    const span = area.columns + area.rows;
    const fit = Math.min(
      (this.view.width * FIT_SHARE) / ((span * TILE_WIDTH) / 2),
      (this.view.height * FIT_SHARE) / ((span * TILE_HEIGHT) / 2),
    );
    const zoom = clamp(fit, startZoom(this.view), Math.max(FIT_ZOOM_MAX, startZoom(this.view)));
    const center = fit >= zoom ? centerOf(area) : (this.centerOfBuildings() ?? centerOf(area));
    this.camera = clampCamera({ ...center, zoom }, this.ground());
    this.hasStarted = true;
  }

  private centerOfBuildings(): Point | null {
    const centers = this.things()
      .filter(({ isLandmark }: CityThing) => !isLandmark)
      .map(({ x, y, width, height }: CityThing) => centerOf({ x, y, columns: width, rows: height }));
    if (centers.length === 0) return null;
    const sum = centers.reduce((total: Point, { x, y }: Point) => ({ x: total.x + x, y: total.y + y }));

    return { x: sum.x / centers.length, y: sum.y / centers.length };
  }

  private begin(point: Point): boolean {
    const cell = this.cellUnder(point);
    const ghost = this.ghost();
    if (ghost !== null) {
      const { x, y, width, height } = ghost;
      const reach = { x: x - 1, y: y - 1, columns: width + 2, rows: height + 2 };
      if (!contains(reach, cell)) return false;
      this.ownDrag = { kind: 'ghost', grip: { x: cell.x - x, y: cell.y - y }, original:{x,y} };
    } else if(this.directMove()&&!this.isBusy()&&this.tool()==='look'){
      const thing=this.things().find(t=>t.id===this.thingUnder(point)&&!t.isLandmark);
      if(!thing)return false;
      this.directMoveStarted.emit(thing.id);
      this.ownDrag={kind:'ghost',direct:true,grip:{x:clamp(cell.x-thing.x,0,thing.width-1),y:clamp(cell.y-thing.y,0,thing.height-1)},original:{x:thing.x,y:thing.y}};
    } else if (this.tool() === 'road' || this.tool() === 'paint') {
      this.ownDrag = { kind: this.tool() === 'paint'?'paint':'road', last: cell };
      this.strokeMoved.emit([cell]);
    } else if (!this.isPlan() && this.painter?.bubbleAt(this.camera, point)) {
      this.ownDrag = { kind: 'bubbles' };
      this.sweep(point);
    } else return false;

    return true;
  }

  private dragTo(point: Point): void {
    const drag = this.ownDrag;
    const cell = this.cellUnder(point);
    if (drag?.kind === 'ghost') {
      this.ghostMoved.emit({ x: cell.x - drag.grip.x, y: cell.y - drag.grip.y });
    } else if (drag?.kind === 'road' || drag?.kind === 'paint') {
      const cells = drag.kind === 'paint'?paintLine(drag.last,cell):cellsBetween(drag.last, cell);
      drag.last = cell;
      if (cells.length > 0) this.strokeMoved.emit(cells);
    } else if (drag?.kind === 'bubbles') this.sweep(point);
  }

  private sweep(point: Point): void {
    const id = this.painter?.bubbleAt(this.camera, point);
    if (id && !this.swept().has(id)) this.bubbleSwept.emit(id);
  }

  private finishDrag(): void {
    const kind = this.ownDrag?.kind;
    this.ownDrag = null;
    if (kind === 'road' || kind === 'paint') this.strokeEnded.emit();
    if (kind === 'bubbles') this.sweepEnded.emit();
  }

  private abortDrag(): void {
    const drag=this.ownDrag,kind=drag?.kind;
    this.ownDrag = null;
    if(drag?.kind==='ghost'){if(drag.direct)this.directMoveAborted.emit();else if(drag.original)this.ghostMoved.emit(drag.original);}
    if (kind === 'road' || kind === 'paint') this.strokeAborted.emit();
    // Was schon eingesammelt aussieht, wird auch eingesammelt.
    if (kind === 'bubbles') this.sweepEnded.emit();
  }

  private tap(point: Point): void {
    const cell = this.cellUnder(point);
    const ghost = this.ghost();
    if (ghost !== null) {
      this.ghostMoved.emit({
        x: cell.x - Math.floor(ghost.width / 2),
        y: cell.y - Math.floor(ghost.height / 2),
      });
    } else if (this.tool() === 'road' || this.tool() === 'paint') {
      this.strokeMoved.emit([cell]);
      this.strokeEnded.emit();
    } else if (!this.isPlan() && this.painter?.bubbleAt(this.camera, point)) {
      this.sweep(point);
      this.sweepEnded.emit();
    } else if(!this.isBuilding()){
      const world=fromScreen(this.camera,this.view,point);
      const footprint=closedDistrictAt(this.ground(),cell)===null?thingAt(this.things(),cell)?.id??null:null;
      const candidates=cityHitChoices(this.painter?.visibleThingsAt(world)??[],footprint,this.isPlan());
      this.pressed.emit({cell,thingId:candidates[0]??null,...(candidates.length>1?{alternatives:candidates}: {})});
    }else this.pressed.emit({ cell, thingId: this.thingUnder(point) });
  }

  private cellUnder(point: Point): Cell {
    return cellAt(fromScreen(this.camera, this.view, point));
  }

  /** Erst das Bild, dann die Grundfläche: So trifft auch ein Tipp neben die schmale Hausecke. */
  private thingUnder(point: Point): string | null {
    const world = fromScreen(this.camera, this.view, point);
    const cell = cellAt(world);
    const painted = this.isPlan()?null:this.painter?.thingAt(world) ?? null;
    if (painted !== null) return painted;
    if (closedDistrictAt(this.ground(), cell) !== null) return null;

    return thingAt(this.things(), cell)?.id ?? null;
  }

  private focusPoint(): Point {
    return { x: this.view.width * FOCUS.x, y: this.view.height * FOCUS.y };
  }

  private zoomBy(factor: number): void {
    this.moveCamera(zoomed(this.camera, this.view, factor, this.focusPoint()));
  }

  private moveCamera(camera: Camera): void {
    this.glide = null;
    this.camera = clampCamera(camera, this.ground());
    this.requestDraw();
  }

  private coast(velocity: Point): void {
    this.velocity = this.isMotionReduced ? { x: 0, y: 0 } : velocity;
    if (this.isCoasting()) this.requestDraw();
  }

  private isCoasting(): boolean {
    return Math.hypot(this.velocity.x, this.velocity.y) > COAST_STOP;
  }

  /** Fährt so, dass `world` im freien Ausschnitt auf Höhe `focusY` steht. */
  private glideTo(world: Point, focusY = this.view.height * FOCUS.y): void {
    const focus = { x: this.view.width * FOCUS.x, y: focusY };
    const to = clampCamera(
      {
        x: world.x - (focus.x - this.view.width / 2) / this.camera.zoom,
        y: world.y - (focus.y - this.view.height / 2) / this.camera.zoom,
        zoom: this.camera.zoom,
      },
      this.ground(),
    );
    this.velocity = { x: 0, y: 0 };
    if (this.isMotionReduced) this.camera = to;
    else this.glide = { from: this.camera, to, startedAt: performance.now() };
    this.requestDraw();
  }

  private requestDraw(): void {
    if (this.frameHandle !== 0) return;
    this.frameHandle = requestAnimationFrame((now: number) => {
      this.frameHandle = 0;
      this.advance(now);
      this.draw(now);
      if (this.isCoasting() || this.glide !== null || this.painter?.isAnimating()) this.requestDraw();
      else {
        this.lastFrameAt = 0;
        this.scheduleAmbient();
      }
    });
  }

  private scheduleAmbient(): void {
    clearTimeout(this.ambientTimer);
    if (this.painter?.isAlive()) this.ambientTimer = window.setTimeout(() => this.requestDraw(), AMBIENT_FRAME_MS);
  }

  private advance(now: number): void {
    const elapsed = this.lastFrameAt === 0 ? 0 : Math.min(64, now - this.lastFrameAt);
    this.lastFrameAt = now;
    if (this.glide !== null) {
      const { from, to, startedAt } = this.glide;
      const share = clamp((now - startedAt) / GLIDE_MS, 0, 1);
      const eased = 1 - (1 - share) ** 3;
      this.camera = {
        x: from.x + (to.x - from.x) * eased,
        y: from.y + (to.y - from.y) * eased,
        zoom: from.zoom+(to.zoom-from.zoom)*eased,
      };
      if (share === 1) this.glide = null;
    } else if (this.isCoasting()) {
      const { x, y } = this.velocity;
      this.camera = clampCamera(panned(this.camera, x * elapsed, y * elapsed), this.ground());
      const rest = COAST_PER_MS ** elapsed;
      this.velocity = { x: x * rest, y: y * rest };
    }
  }

  private draw(now: number): void {
    if (this.painter === null || this.view.width === 0) return;
    this.painter.draw(this.camera, untracked(this.scene), now);
    this.placeConfirm(this.painter);
  }

  /** Bewusst am Element statt über ein Signal: Der Platz ändert sich mit jedem Bild. */
  private placeConfirm(painter: CityPainter): void {
    const toolbarId = untracked(this.toolbarId);
    const held = toolbarId === null ? null : painter.thingAnchor(this.camera, toolbarId);
    const anchor = painter.ghostAnchor(this.camera) ?? held?.top ?? null;
    if (anchor === null) return;
    const { width, height } = this.view;
    const { style } = this.confirmRef().nativeElement;
    // Mit drittem Knopf ist die Leiste um dessen Hälfte breiter.
    const inset = untracked(this.secondLabel) === null ? CONFIRM_INSET_INLINE : CONFIRM_INSET_INLINE * 1.5;
    style.setProperty('--confirm-x', `${clamp(anchor.x, inset, width - inset)}px`);
    const foot = painter.ghostFoot(this.camera) ?? held?.foot ?? anchor;
    const y = anchor.y < Math.min(CONFIRM_FLIP_TOP, height * 0.45) ? foot.y + CONFIRM_GAP_BELOW : anchor.y - CONFIRM_GAP;
    style.setProperty('--confirm-y', `${clamp(y, CONFIRM_GAP, height - CONFIRM_GAP)}px`);
  }
}
