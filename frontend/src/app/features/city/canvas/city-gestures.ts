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
    const owner=canvas.ownerDocument,win=owner.defaultView??window;
    const within=(point: Point)=>{const r=canvas.getBoundingClientRect();return point.x>=0&&point.y>=0&&point.x<r.width&&point.y<r.height;};
    const capt=(id:number)=>{try{canvas.setPointerCapture(id);}catch{/* Window fallback. */}};
    const release=(id:number)=>{try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{/* already lost */}};
    const reset=()=>{const ids=[...this.pointers.keys()];this.reset();ids.forEach(release);};
    const onDown = (event: PointerEvent): void => {
      if(this.pointers.has(event.pointerId)||this.pointers.size>=2)return;
      if(event.button!==0&&!(event.pointerType==='mouse'&&event.button===1&&this.pointers.size===0))return;
      this.onDown(event.pointerId,locate(event));
      if(event.button===1){this.mode='pan';this.lastMoveTime=performance.now();}
      if(event.cancelable)event.preventDefault();
      canvas.focus({preventScroll:true});capt(event.pointerId);
    };
    const onMove = (event: PointerEvent): void => {
      const p=locate(event);
      if(!this.pointers.has(event.pointerId)){if(event.target===canvas)this.onMove(event.pointerId,p);return;}
      if(event.cancelable)event.preventDefault();
      // A captured finger can leave the viewport. Never extend a road/paint stroke outside it.
      if(this.mode==='act'&&!within(p)){reset();return;}
      this.onMove(event.pointerId,p);
    };
    const onUp = (event: PointerEvent): void => {
      if(!this.pointers.has(event.pointerId))return;
      const p=locate(event);if(!within(p)&&(this.mode==='tap'||this.mode==='act')){reset();return;}
      // Include a final in-bounds point not reported as pointermove before the release.
      if(within(p)&&this.mode==='act'&&pointDistance(this.pointers.get(event.pointerId)!,p)>0)this.onMove(event.pointerId,p);
      this.onUp(event.pointerId,p);release(event.pointerId);
    };
    const onCancel = (event: PointerEvent): void => {if(this.pointers.has(event.pointerId))reset();};
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();this.handlers.coast(STILL);
      if(event.deltaY)this.handlers.zoom(event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, locate(event));
    };
    const hide=()=>{if(owner.hidden)reset();};
    canvas.addEventListener('pointerdown',onDown,{passive:false});
    canvas.addEventListener('lostpointercapture',onCancel);
    win.addEventListener('pointermove',onMove,{passive:false});win.addEventListener('pointerup',onUp);win.addEventListener('pointercancel',onCancel);win.addEventListener('blur',reset);win.addEventListener('resize',reset);
    owner.addEventListener('visibilitychange',hide);canvas.addEventListener('wheel',onWheel,{passive:false});
    return ()=>{reset();canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('lostpointercapture',onCancel);win.removeEventListener('pointermove',onMove);win.removeEventListener('pointerup',onUp);win.removeEventListener('pointercancel',onCancel);win.removeEventListener('blur',reset);win.removeEventListener('resize',reset);owner.removeEventListener('visibilitychange',hide);canvas.removeEventListener('wheel',onWheel);};
  }
  private reset():void{
    if(this.mode==='act')this.handlers.abort();this.pointers.clear();this.mode='tap';this.velocity=STILL;this.handlers.coast(STILL);this.handlers.cursorChanged('idle');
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

}
