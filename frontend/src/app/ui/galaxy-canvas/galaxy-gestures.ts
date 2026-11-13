import { GalaxyCamera, ZOOM_STEP } from './galaxy-camera';

/** Erst ab dieser Bewegung gilt eine Berührung als Ziehen statt als Tipp (wie bei `map-canvas`). */
const DRAG_THRESHOLD_PX = 6;

/** Wurde der Finger länger als das vor dem Loslassen nicht bewegt, gibt es keinen Schwung. */
const COAST_HOLD_LIMIT_MS = 90;

/** Wie stark die jüngste Bewegung die geglättete Geschwindigkeit bestimmt. */
const VELOCITY_SMOOTHING = 0.5;

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export type GalaxyCursor = 'idle' | 'hot' | 'drag';

export interface GalaxyGestureHandlers {
  /** Liegt an dieser Stelle etwas Antippbares? Steuert nur den Mauszeiger. */
  isHit(point: ScreenPoint): boolean;
  tap(point: ScreenPoint): void;
  cursorChanged(cursor: GalaxyCursor): void;
}

/**
 * Eingabe der Galaxiekarte ohne Fremdbibliothek (ADR-019): Ziehen mit Schwung,
 * Zwei-Finger-Zoom und -Schieben, Mausrad, Tipp. Übersetzt Zeigerereignisse in
 * Kamerabewegungen; was ein Tipp bedeutet, entscheidet der Aufrufer.
 */
export class GalaxyGestures {
  private readonly camera: GalaxyCamera;
  private readonly handlers: GalaxyGestureHandlers;
  private readonly isMotionReduced: boolean;

  private readonly pointers = new Map<number, ScreenPoint>();
  private dragStart: ScreenPoint | null = null;
  private isDragging = false;
  private hasMoved = false;
  private lastMoveTime = 0;
  private lastPinchDistance = 0;

  constructor(camera: GalaxyCamera, handlers: GalaxyGestureHandlers, isMotionReduced: boolean) {
    this.camera = camera;
    this.handlers = handlers;
    this.isMotionReduced = isMotionReduced;
  }

  /** Hängt die Eingabe an die Zeichenfläche; der Rückgabewert löst sie wieder. */
  attach(canvas: HTMLCanvasElement): () => void {
    const locate = (event: MouseEvent): ScreenPoint => {
      const rect = canvas.getBoundingClientRect();

      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onDown = (event: PointerEvent): void => this.onPointerDown(event.pointerId, locate(event));
    const onMove = (event: PointerEvent): void => this.onPointerMove(canvas, event.pointerId, locate(event));
    const onUp = (event: PointerEvent): void => this.onPointerUp(event.pointerId, locate(event));
    const onCancel = (event: PointerEvent): void => this.onPointerCancel(event.pointerId);
    const onWheel = (event: WheelEvent): void => {
      // `passive: false` ist der Grund für die Handarbeit: sonst scrollt die Seite mit.
      event.preventDefault();
      this.camera.stop();

      const point = locate(event);

      this.camera.zoomAt(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, point.x, point.y);
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('wheel', onWheel);
    };
  }

  private onPointerDown(pointerId: number, point: ScreenPoint): void {
    this.pointers.set(pointerId, point);
    this.camera.stop();

    if (this.pointers.size === 1) {
      this.dragStart = point;
      this.isDragging = false;
      this.hasMoved = false;
      this.lastMoveTime = performance.now();
      return;
    }

    if (this.pointers.size === 2) {
      this.lastPinchDistance = this.currentPinchDistance();
      this.isDragging = true;
      this.hasMoved = true;
    }
  }

  private onPointerMove(canvas: HTMLCanvasElement, pointerId: number, point: ScreenPoint): void {
    const previous = this.pointers.get(pointerId);

    if (previous === undefined) {
      this.handlers.cursorChanged(this.handlers.isHit(point) ? 'hot' : 'idle');
      return;
    }

    this.pointers.set(pointerId, point);

    if (this.pointers.size === 2) {
      this.updatePinch(point, previous);
      return;
    }

    if (!this.isDragging) {
      const start = this.dragStart;

      if (start === null || Math.hypot(point.x - start.x, point.y - start.y) < DRAG_THRESHOLD_PX) {
        return; // noch ein Tipp
      }

      this.isDragging = true;
      this.hasMoved = true;
      this.handlers.cursorChanged('drag');
      // Erst jetzt einfangen: ein reiner Tipp soll nichts festhalten.
      try {
        canvas.setPointerCapture(pointerId);
      } catch {
        // Der Zeiger ist schon weg (z. B. Finger gehoben) — dann gibt es nichts zu fangen.
      }
    }

    this.drag(point, previous);
  }

  private onPointerUp(pointerId: number, point: ScreenPoint): void {
    this.pointers.delete(pointerId);
    this.handlers.cursorChanged('idle');

    if (this.pointers.size === 0) {
      this.finishGesture(point);
      return;
    }

    // Ein Finger bleibt liegen: weiterziehen, aber ohne Schwung vom Zoomen.
    const [remaining] = [...this.pointers.values()];

    this.dragStart = remaining ?? null;
    this.isDragging = false;
    this.camera.velocityX = 0;
    this.camera.velocityY = 0;
  }

  private onPointerCancel(pointerId: number): void {
    this.pointers.delete(pointerId);
    this.isDragging = false;
    this.handlers.cursorChanged('idle');
  }

  private finishGesture(point: ScreenPoint): void {
    if (!this.hasMoved) {
      this.camera.velocityX = 0;
      this.camera.velocityY = 0;
      this.handlers.tap(point);
    } else if (performance.now() - this.lastMoveTime > COAST_HOLD_LIMIT_MS) {
      // Der Finger stand still, bevor er losließ — nicht auslaufen lassen.
      this.camera.velocityX = 0;
      this.camera.velocityY = 0;
    }

    this.isDragging = false;
  }

  private drag(point: ScreenPoint, previous: ScreenPoint): void {
    const now = performance.now();
    const elapsed = Math.max(1, now - this.lastMoveTime);
    const deltaX = point.x - previous.x;
    const deltaY = point.y - previous.y;

    this.lastMoveTime = now;
    this.camera.panByScreen(deltaX, deltaY);

    if (this.isMotionReduced) {
      return; // kein Schwung bei reduzierter Bewegung
    }

    this.camera.velocityX =
      this.camera.velocityX * VELOCITY_SMOOTHING + (deltaX / elapsed) * VELOCITY_SMOOTHING;
    this.camera.velocityY =
      this.camera.velocityY * VELOCITY_SMOOTHING + (deltaY / elapsed) * VELOCITY_SMOOTHING;
  }

  private updatePinch(point: ScreenPoint, previous: ScreenPoint): void {
    const [first, second] = [...this.pointers.values()];

    if (first === undefined || second === undefined) {
      return;
    }

    const distance = Math.hypot(first.x - second.x, first.y - second.y);

    if (this.lastPinchDistance > 0) {
      this.camera.zoomAt(
        distance / this.lastPinchDistance,
        (first.x + second.x) / 2,
        (first.y + second.y) / 2,
      );
    }

    // Jeder der beiden Finger bewegt die Mitte nur zur Hälfte.
    this.camera.panByScreen((point.x - previous.x) / 2, (point.y - previous.y) / 2);
    this.lastPinchDistance = distance;
  }

  private currentPinchDistance(): number {
    const [first, second] = [...this.pointers.values()];

    if (first === undefined || second === undefined) {
      return 0;
    }

    return Math.hypot(first.x - second.x, first.y - second.y);
  }
}
