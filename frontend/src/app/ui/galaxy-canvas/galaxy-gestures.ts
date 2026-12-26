export const ZOOM_STEP = 1.15;
const DRAG_THRESHOLD_PX = 6;
const COAST_FRICTION = 0.94;
const COAST_MIN_SPEED = 0.02;
const FRAME_MS = 16;

export interface GestureCamera {
  stop?(): void;
  panByScreen(deltaX: number, deltaY: number): void;
  zoomAt(factor: number, screenX: number, screenY: number): void;
}

/** Wurde der Finger länger als das vor dem Loslassen nicht bewegt, gibt es keinen Schwung. */
const COAST_HOLD_LIMIT_MS = 90;

/** Wie stark die jüngste Bewegung die geglättete Geschwindigkeit bestimmt. */
const VELOCITY_SMOOTHING = 0.5;

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export type GalaxyCursor = 'idle' | 'hot' | 'drag';

interface GestureHandlers {
  reset(): void;
  isHit?(point: ScreenPoint): boolean;
  tap?(point: ScreenPoint): void;
  cursorChanged?(cursor: GalaxyCursor): void;
}

/** Gemeinsame Eingabe für die endlose Galaxie und die begrenzten Kachelkarten. */
export class CameraGestures {
  private frame = 0;
  private velocityX = 0;
  private velocityY = 0;

  private readonly pointers = new Map<number, ScreenPoint>();
  private dragStart: ScreenPoint | null = null;
  private isDragging = false;
  private hasMoved = false;
  private lastMoveTime = 0;
  private lastPinchDistance = 0;

  constructor(
    private readonly camera: GestureCamera,
    private readonly handlers: GestureHandlers,
    private readonly isMotionReduced: boolean,
  ) {}

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.velocityX = 0;
    this.velocityY = 0;
    this.camera.stop?.();
  }

  attach(canvas: HTMLElement): () => void {
    const locate = (event: MouseEvent): ScreenPoint => {
      const rect = canvas.getBoundingClientRect();

      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onDown = (event: PointerEvent): void => {
      if (event.button !== 0 || this.pointers.size >= 2) return;
      // Am ursprünglichen Ziel fangen, damit ein Tipp den Link weiterhin erreicht.
      if (event.target instanceof Element) {
        try {
          event.target.setPointerCapture(event.pointerId);
        } catch {
          return; // Der Zeiger wurde bereits losgelassen.
        }
      }
      this.onPointerDown(event.pointerId, locate(event));
    };
    const onMove = (event: PointerEvent): void => this.onPointerMove(event.pointerId, locate(event));
    const onUp = (event: PointerEvent): void => this.onPointerUp(event.pointerId, locate(event));
    const onCancel = (event: PointerEvent): void => {
      if (!this.pointers.has(event.pointerId)) return;
      this.hasMoved = true;
      this.stop();
      this.onPointerUp(event.pointerId, locate(event));
    };
    const onClick = (event: MouseEvent): void => {
      // Ein Wisch oder Pinch kann einen synthetischen Klick auslösen. Tastatur bleibt frei.
      if (!this.hasMoved || event.detail === 0) return;
      event.stopPropagation();
      event.preventDefault();
    };
    const reset = (event: MouseEvent): void => {
      if (event.target instanceof Element && event.target.closest('a,button')) return;
      this.stop();
      this.handlers.reset();
    };
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      this.stop();
      const point = locate(event);
      this.camera.zoomAt(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, point.x, point.y);
    };

    canvas.addEventListener('click', onClick, true);
    canvas.addEventListener('dblclick', reset);
    canvas.addEventListener('lostpointercapture', onCancel);

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      this.stop();
      canvas.removeEventListener('click', onClick, true);
      canvas.removeEventListener('dblclick', reset);
      canvas.removeEventListener('lostpointercapture', onCancel);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('wheel', onWheel);
    };
  }

  private onPointerDown(pointerId: number, point: ScreenPoint): void {
    this.pointers.set(pointerId, point);
    this.stop();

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

  private onPointerMove(pointerId: number, point: ScreenPoint): void {
    const previous = this.pointers.get(pointerId);

    if (previous === undefined) {
      this.handlers.cursorChanged?.(this.handlers.isHit?.(point) ? 'hot' : 'idle');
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
      this.handlers.cursorChanged?.('drag');
    }

    this.drag(point, previous);
  }

  private onPointerUp(pointerId: number, point: ScreenPoint): void {
    if (!this.pointers.delete(pointerId)) return;
    this.handlers.cursorChanged?.('idle');
    this.isDragging = false;

    const [remaining] = this.pointers.values();
    this.dragStart = remaining ?? null;
    if (remaining) {
      this.stop();
      this.lastMoveTime = performance.now();
    } else if (!this.hasMoved) {
      this.handlers.tap?.(point);
    } else if (!this.isMotionReduced && performance.now() - this.lastMoveTime <= COAST_HOLD_LIMIT_MS) {
      this.coast(performance.now());
    }
  }

  private coast(previous: number): void {
    if (Math.max(Math.abs(this.velocityX), Math.abs(this.velocityY)) <= COAST_MIN_SPEED) return;
    this.frame = requestAnimationFrame((now: number) => {
      const elapsed = Math.max(0, Math.min(now - previous, FRAME_MS * 2));
      this.camera.panByScreen(this.velocityX * elapsed, this.velocityY * elapsed);
      const friction = COAST_FRICTION ** (elapsed / FRAME_MS);
      this.velocityX *= friction;
      this.velocityY *= friction;
      this.coast(now);
    });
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

    this.velocityX = this.velocityX * VELOCITY_SMOOTHING + (deltaX / elapsed) * VELOCITY_SMOOTHING;
    this.velocityY = this.velocityY * VELOCITY_SMOOTHING + (deltaY / elapsed) * VELOCITY_SMOOTHING;
  }

  private updatePinch(point: ScreenPoint, previous: ScreenPoint): void {
    const [first, second] = [...this.pointers.values()];

    if (first === undefined || second === undefined) {
      return;
    }

    const distance = Math.hypot(first.x - second.x, first.y - second.y);

    // Erst die alte Mitte verschieben, dann um die neue Mitte zoomen.
    this.camera.panByScreen((point.x - previous.x) / 2, (point.y - previous.y) / 2);
    if (this.lastPinchDistance > 0 && distance > 0) {
      this.camera.zoomAt(
        distance / this.lastPinchDistance,
        (first.x + second.x) / 2,
        (first.y + second.y) / 2,
      );
    }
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
