import type { Point } from './city-projection';
import { localPoint, pinchStep, pointDistance } from '../../../services/strategy-core/viewport-geometry';

/** Erst ab dieser Bewegung gilt eine Berührung als Ziehen statt als Tipp. */
const DRAG_THRESHOLD_PX = 6;
/** Lag der Finger vor dem Loslassen länger still, gibt es keinen Schwung. */
const COAST_HOLD_LIMIT_MS = 90;
const VELOCITY_SMOOTHING = 0.5;
const WHEEL_STEP = 1.12;

export type CityCursor = 'idle' | 'hot' | 'drag';

export interface CityGestureHandlers {
  /** Übernimmt die Stadt diese Bewegung selbst (Umriss, Straße, Blasen)? Sonst wird geschoben. */
  begin(point: Point): boolean;
  dragTo(point: Point): void;
  finish(): void;
  /** Ein zweiter Finger macht aus der Bewegung einen Zoom, was sie begann, gilt nicht. */
  abort(): void;
  tap(point: Point): void;
  pan(deltaX: number, deltaY: number): void;
  zoom(factor: number, anchor: Point): void;
  /** Schwung nach dem Loslassen, in Bildpunkten je Millisekunde. */
  coast(velocity: Point): void;
  isHot(point: Point): boolean;
  cursorChanged(cursor: CityCursor): void;
}

const STILL: Point = { x: 0, y: 0 };

/** Übersetzt Zeigerereignisse in Schieben, Zoomen, Tippen und Bewegungen, die der Stadt gehören. */
export class CityGestures {
  private readonly pointers = new Map<number, Point>();
  private start: Point = STILL;
  private mode: 'tap' | 'pan' | 'act' | 'pinch' = 'tap';
  private lastMoveTime = 0;
  private velocity: Point = STILL;

  constructor(private readonly handlers: CityGestureHandlers) {}

  /** Hängt die Eingabe an die Zeichenfläche. Der Rückgabewert löst sie wieder. */
  attach(canvas: HTMLElement): () => void {
    const locate = (event: MouseEvent): Point => {
      const rect = canvas.getBoundingClientRect();
      return localPoint({x:event.clientX,y:event.clientY},{x:rect.left,y:rect.top});
    };
    const onDown = (event: PointerEvent): void => {
      if (event.button === 0) this.onDown(event.pointerId, locate(event));
      else if(event.button===1 && this.pointers.size===0){
        event.preventDefault();
        this.onDown(event.pointerId,locate(event));
        this.mode='pan';this.lastMoveTime=performance.now();
        try {canvas.setPointerCapture(event.pointerId);} catch { /* release still cancels when captured */ }
      }
    };
    const onMove = (event: PointerEvent): void => {
      const isStarting = this.onMove(event.pointerId, locate(event));
      if (!isStarting) return;
      // Erst jetzt einfangen: Ein reiner Tipp soll nichts festhalten.
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Der Finger ist schon weg, dann gibt es nichts zu fangen.
      }
    };
    const onUp = (event: PointerEvent): void => this.onUp(event.pointerId, locate(event));
    const onCancel = (event: PointerEvent): void => this.onCancel(event.pointerId);
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      this.handlers.coast(STILL);
      this.handlers.zoom(event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, locate(event));
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('lostpointercapture', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('lostpointercapture', onCancel);
      canvas.removeEventListener('wheel', onWheel);
    };
  }

  private onDown(pointerId: number, point: Point): void {
    this.pointers.set(pointerId, point);
    this.velocity = STILL;
    this.handlers.coast(STILL);
    if (this.pointers.size === 1) {
      this.start = point;
      this.mode = 'tap';
      return;
    }
    if (this.mode === 'act') this.handlers.abort();
    this.mode = 'pinch';
  }

  /** `true`, wenn mit dieser Bewegung ein Ziehen beginnt. */
  private onMove(pointerId: number, point: Point): boolean {
    const previous = this.pointers.get(pointerId);
    if (previous === undefined) {
      this.handlers.cursorChanged(this.handlers.isHot(point) ? 'hot' : 'idle');
      return false;
    }
    if (this.mode === 'pinch') {
      this.pinch(pointerId, previous, point);
      return false;
    }
    this.pointers.set(pointerId, point);
    if (this.mode === 'tap') {
      if (pointDistance(point, this.start) < DRAG_THRESHOLD_PX) return false;
      this.mode = this.handlers.begin(this.start) ? 'act' : 'pan';
      this.lastMoveTime = performance.now();
      this.handlers.cursorChanged('drag');
      this.move(point, previous);
      return true;
    }
    this.move(point, previous);

    return false;
  }

  private move(point: Point, previous: Point): void {
    if (this.mode === 'act') {
      this.handlers.dragTo(point);
      return;
    }
    const now = performance.now();
    const elapsed = Math.max(1, now - this.lastMoveTime);
    const delta = { x: point.x - previous.x, y: point.y - previous.y };
    this.lastMoveTime = now;
    this.velocity = {
      x: this.velocity.x * (1 - VELOCITY_SMOOTHING) + (delta.x / elapsed) * VELOCITY_SMOOTHING,
      y: this.velocity.y * (1 - VELOCITY_SMOOTHING) + (delta.y / elapsed) * VELOCITY_SMOOTHING,
    };
    this.handlers.pan(delta.x, delta.y);
  }

  private pinch(pointerId: number, previous: Point, point: Point): void {
    const other = [...this.pointers].find(([id]: [number, Point]) => id !== pointerId)?.[1];
    this.pointers.set(pointerId, point);
    if (other === undefined) return;
    const step = pinchStep(previous, point, other);
    if(step.factor !== 1) this.handlers.zoom(step.factor, step.anchor);
    this.handlers.pan(step.delta.x, step.delta.y);
  }

  private onUp(pointerId: number, point: Point): void {
    if (!this.pointers.delete(pointerId)) return;
    this.handlers.cursorChanged('idle');
    const [remaining] = [...this.pointers.values()];
    if (remaining !== undefined) {
      // Ein Finger bleibt liegen und schiebt weiter, ohne Schwung vom Zoomen.
      if (this.pointers.size === 1) this.mode = 'pan';
      this.velocity = STILL;
      return;
    }
    if (this.mode === 'tap') this.handlers.tap(point);
    else if (this.mode === 'act') this.handlers.finish();
    else if (performance.now() - this.lastMoveTime <= COAST_HOLD_LIMIT_MS) this.handlers.coast(this.velocity);
    this.mode = 'tap';
  }

  private onCancel(pointerId: number): void {
    if (!this.pointers.delete(pointerId)) return;
    if (this.mode === 'act') this.handlers.abort();
    this.mode = this.pointers.size === 0 ? 'tap' : 'pan';
    this.handlers.cursorChanged('idle');
  }
}
