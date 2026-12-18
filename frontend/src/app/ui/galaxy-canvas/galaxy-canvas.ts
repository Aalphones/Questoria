import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { GalaxyWorld } from './galaxy-canvas.types';
import { GalaxyCamera, HOME_ZOOM, ZOOM_STEP, clampZoom } from './galaxy-camera';
import { GalaxyCovers } from './galaxy-covers';
import { GalaxyCursor, GalaxyGestures, ScreenPoint } from './galaxy-gestures';
import {
  HOME_DISTANCE_PANEL_MIN,
  HOME_POSITION,
  distanceToHome,
  homeIndicatorFor,
} from './galaxy-home';
import { readGalaxyPalette } from './galaxy-palette';
import { GalaxyRenderer, InstalledWorldView } from './galaxy-renderer';
import {
  GalaxyChunkCache,
  WorldPoint,
  formatLightYears,
  hash,
  placeInstalledWorlds,
} from './galaxy-world';

/** Wie lange die Meldung „noch verschlossen" stehen bleibt. */
const TOAST_DURATION_MS = 2200;

/** Höchstauflösung der Zeichenfläche — mehr kostet auf dem Tablet, ohne dass man es sieht. */
const MAX_PIXEL_RATIO = 2;

/** Die Heimat-Entfernung wird in Schritten von 0,1 Lj (10 Weltpixel) gemeldet, nicht pro Bild. */
const DISTANCE_STEP_PX = 10;

/**
 * Die endlose Galaxiekarte der Planetenkarte (ADR-025): eine `<canvas>`-Fläche,
 * auf der jede Gitterzelle ihre Sterne, ihren Nebel und höchstens eine Welt aus
 * Zufallszahlen erzeugt. Es gibt keinen Rand — man zieht, bis man müde wird.
 *
 * Nur installierte Welten sind Content: sie sitzen auf einer Spirale um die
 * Heimatwelt, leuchten und sind antippbar. Entdeckte (nahe) Welten sind blass
 * und verschlossen, alle weiteren sind Fragezeichen.
 *
 * Für Hilfstechnik ist die Zeichenfläche unsichtbar; stattdessen steht eine
 * unsichtbare Liste mit einem Knopf je installierter Welt daneben.
 *
 * Zeichenschleife und Eingabe laufen ohne Signals und ohne Fremdbibliothek
 * (ADR-019); Signals gibt es nur für das, was das Template zeigt.
 */
@Component({
  selector: 'qst-galaxy-canvas',
  templateUrl: './galaxy-canvas.html',
  styleUrl: './galaxy-canvas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GalaxyCanvas {
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly homeButtonRef = viewChild.required<ElementRef<HTMLButtonElement>>('homeButton');

  readonly worlds = input<readonly GalaxyWorld[]>([]);
  /**
   * Plätze ausgeblendeter Welten (Filter, Suche): sie bleiben leer, statt dass
   * dort eine erzeugte Welt auftaucht.
   */
  readonly reservedSlots = input<readonly number[]>([]);
  /** Welt, auf die beim Öffnen einmalig zentriert wird — `null` heißt Heimatwelt. */
  readonly focusWorldId = input<string | null>(null);
  readonly startZoom = input<number>(HOME_ZOOM);

  readonly worldChosen = output<string>();
  /** Entfernung der Bildmitte zur Heimat in Weltpixeln; `null`, solange sie unter 300 liegt. */
  readonly homeDistanceChange = output<number | null>();

  protected readonly cursor = signal<GalaxyCursor>('idle');
  protected readonly isHomeOffscreen = signal<boolean>(false);
  protected readonly homeLabel = signal<string>('');
  protected readonly toastMessage = signal<string>('');
  protected readonly isToastVisible = signal<boolean>(false);
  protected readonly focusedWorldId = signal<string | null>(null);

  private readonly isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly camera = new GalaxyCamera(this.isMotionReduced);
  private readonly chunks = new GalaxyChunkCache();
  private readonly covers = new GalaxyCovers(() => this.rebuildInstalledViews());

  private readonly isReady = signal<boolean>(false);
  private renderer: GalaxyRenderer | null = null;
  private installedViews: readonly InstalledWorldView[] = [];
  private frameHandle = 0;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private appliedStartKey: string | null = null;
  private lastDistanceStep = -1;
  /** Gezeichneter Stand — ohne Änderung wird bei reduzierter Bewegung gar nicht neu gezeichnet. */
  private drawnView = { x: NaN, y: NaN, zoom: NaN, width: NaN, height: NaN };
  private isStale = true;

  constructor() {
    afterNextRender(() => this.start());

    effect(() => this.rebuildInstalledViews());

    effect(() => {
      if (!this.isReady()) {
        return;
      }

      const worlds = this.worlds();
      const focusWorldId = this.focusWorldId();
      const zoom = this.startZoom();

      untracked(() => this.applyStartView(worlds, focusWorldId, zoom));
    });
  }

  protected openLegend(dialog: HTMLDialogElement): void {
    dialog.showModal();
  }

  protected zoomBy(factor: number): void {
    this.camera.flyTo(this.camera.x, this.camera.y, clampZoom(this.camera.zoom * factor));
  }

  protected readonly buttonFactor = ZOOM_STEP * ZOOM_STEP;

  protected flyHome(): void {
    this.camera.flyTo(HOME_POSITION.x, HOME_POSITION.y, HOME_ZOOM);
  }

  protected chooseWorld(worldId: string): void {
    this.worldChosen.emit(worldId);
  }

  /** Tastaturfokus auf einer Welt der Liste: die Kamera springt hin, damit der Fokus sichtbar ist. */
  protected focusWorld(worldId: string): void {
    const view = this.installedViews.find((candidate: InstalledWorldView) => candidate.world.id === worldId);

    this.focusedWorldId.set(worldId);
    this.isStale = true;

    if (view !== undefined) {
      this.camera.flyTo(view.position.x, view.position.y);
    }
  }

  protected clearWorldFocus(): void {
    this.focusedWorldId.set(null);
    this.isStale = true;
  }

  private start(): void {
    const canvas = this.canvasRef().nativeElement;
    const context = canvas.getContext('2d');

    if (context === null) {
      return;
    }

    this.renderer = new GalaxyRenderer(
      context,
      readGalaxyPalette(this.hostElement.nativeElement),
      this.chunks,
      this.isMotionReduced,
    );

    const detachGestures = new GalaxyGestures(
      this.camera,
      {
        isHit: (point: ScreenPoint) => (this.renderer?.findHit(point) ?? null) !== null,
        tap: (point: ScreenPoint) => this.handleTap(point),
        cursorChanged: (cursor: GalaxyCursor) => this.cursor.set(cursor),
      },
      this.isMotionReduced,
    ).attach(canvas);

    const resizeObserver = new ResizeObserver(() => this.resize(canvas));

    resizeObserver.observe(canvas);
    this.resize(canvas);
    this.rebuildInstalledViews();
    // Vor dem ersten Bild zentrieren, sonst blitzt kurz der Ursprung auf.
    this.applyStartView(this.worlds(), this.focusWorldId(), this.startZoom());
    this.frameHandle = requestAnimationFrame(this.frame);
    this.isReady.set(true);

    this.destroyRef.onDestroy(() => {
      this.covers.retain(new Set());
      cancelAnimationFrame(this.frameHandle);
      resizeObserver.disconnect();
      detachGestures();

      if (this.toastTimer !== null) {
        clearTimeout(this.toastTimer);
      }
    });
  }

  private resize(canvas: HTMLCanvasElement): void {
    const pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);

    this.camera.width = canvas.clientWidth;
    this.camera.height = canvas.clientHeight;
    canvas.width = Math.round(canvas.clientWidth * pixelRatio);
    canvas.height = Math.round(canvas.clientHeight * pixelRatio);
    this.renderer?.setPixelRatio(pixelRatio);
    this.isStale = true;
  }

  /** Baut aus den Eingängen die Anzeigeliste: Spiralposition, Platzhalterfarbe, Weltbild. */
  private rebuildInstalledViews(): void {
    const worlds = this.worlds();
    const slots = worlds.map((world: GalaxyWorld) => world.slot);
    const positions = placeInstalledWorlds(slots);

    this.covers.retain(new Set(worlds.map((world: GalaxyWorld) => world.coverUrl)));
    this.chunks.setInstalledWorlds(placeInstalledWorlds([...slots, ...this.reservedSlots()]));
    this.installedViews = worlds.map((world: GalaxyWorld, index: number): InstalledWorldView => {
      this.covers.request(world.coverUrl);

      return {
        world,
        position: positions[index] ?? HOME_POSITION,
        // Rechenwert für die Platzhalterkugel, keine Design-Farbe — am Platz, damit sie beim Filtern bleibt.
        hue: Math.floor(hash(world.slot, 0, 77) * 360),
        image: this.covers.loaded(world.coverUrl),
      };
    });
    this.isStale = true;
  }

  /** Setzt die Kamera einmal pro Fokus auf die Welt — ein späteres Ziehen wird nicht zurückgesetzt. */
  private applyStartView(worlds: readonly GalaxyWorld[], focusWorldId: string | null, zoom: number): void {
    if (worlds.length === 0) {
      return;
    }

    const startKey = focusWorldId ?? '';

    if (startKey === this.appliedStartKey) {
      return;
    }

    const focusWorld = worlds.find((world: GalaxyWorld) => world.id === focusWorldId);
    const target: WorldPoint =
      focusWorld === undefined ? HOME_POSITION : (placeInstalledWorlds([focusWorld.slot])[0] ?? HOME_POSITION);

    this.camera.stop();
    this.camera.x = target.x;
    this.camera.y = target.y;
    this.camera.zoom = clampZoom(zoom);
    this.appliedStartKey = startKey;
  }

  private handleTap(point: ScreenPoint): void {
    const hit = this.renderer?.findHit(point) ?? null;

    if (hit === null) {
      return;
    }

    if (hit.kind === 'installed') {
      this.worldChosen.emit(hit.id);
      return;
    }

    this.showToast(`${hit.name}: noch verschlossen.`);
  }

  private showToast(message: string): void {
    this.toastMessage.set(message);
    this.isToastVisible.set(true);

    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }

    this.toastTimer = setTimeout(() => this.isToastVisible.set(false), TOAST_DURATION_MS);
  }

  private readonly frame = (time: number): void => {
    this.frameHandle = requestAnimationFrame(this.frame);
    this.camera.advance(time);

    // Ohne Pulsieren (reduzierte Bewegung) genügt es, bei Änderungen zu zeichnen.
    if (!this.isMotionReduced || this.hasViewChanged()) {
      this.renderer?.render(this.camera, this.installedViews, time, this.focusedWorldId());
      this.isStale = false;
    }

    this.updateHomeIndicator();
  };

  private hasViewChanged(): boolean {
    const { x, y, zoom, width, height } = this.camera;
    const drawn = this.drawnView;
    const hasChanged =
      this.isStale ||
      drawn.x !== x ||
      drawn.y !== y ||
      drawn.zoom !== zoom ||
      drawn.width !== width ||
      drawn.height !== height;

    this.drawnView = { x, y, zoom, width, height };

    return hasChanged;
  }

  /** Heimat-Knopf (Lage, Pfeil, Entfernung) und Entfernungsmeldung für das Panel nachführen. */
  private updateHomeIndicator(): void {
    const distance = distanceToHome(this.camera);
    const distanceStep = Math.round(distance / DISTANCE_STEP_PX);

    if (distanceStep !== this.lastDistanceStep) {
      this.lastDistanceStep = distanceStep;
      this.homeLabel.set(formatLightYears(distanceStep * DISTANCE_STEP_PX));
      this.homeDistanceChange.emit(
        distance < HOME_DISTANCE_PANEL_MIN ? null : distanceStep * DISTANCE_STEP_PX,
      );
    }

    const indicator = homeIndicatorFor(this.camera);

    if (indicator.isOffscreen !== this.isHomeOffscreen()) {
      this.isHomeOffscreen.set(indicator.isOffscreen);
    }

    if (!indicator.isOffscreen) {
      return;
    }

    // Lage und Richtung ändern sich in jedem Bild — direkt als Custom Properties,
    // nicht über Signals, damit nicht jedes Bild die Änderungserkennung anstößt.
    const button = this.homeButtonRef().nativeElement;

    button.style.setProperty('--galaxy-home-x', `${Math.round(indicator.x)}px`);
    button.style.setProperty('--galaxy-home-y', `${Math.round(indicator.y)}px`);
    button.style.setProperty('--galaxy-home-angle', `${indicator.angle}rad`);
  }
}
