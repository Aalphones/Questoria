import { StagePause } from '../../episode/stage-pause';
import { pulseHaptic } from '../../../services/haptics';
import { ChangeDetectionStrategy, Component, DestroyRef, NgZone, computed, effect, untracked, inject, input, output, signal } from '@angular/core';
import { GesturePoint, GestureSpell } from '../../../models/gesture.types';
import { matchesGesture } from './path-match';
import { appendStroke, drawingPoint, insideDrawingSquare } from './stroke-input';

@Component({
  selector: 'qst-gesture-trace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gesture-trace.html',
  styleUrl: './gesture-trace.scss',
})
export class GestureTrace {
  readonly spell = input.required<GestureSpell>();
  readonly cancellable = input(false);
  readonly casted = output<readonly (readonly GesturePoint[])[]>();
  readonly cancelled = output<void>();
  readonly attempted = output<boolean>();

  protected readonly progress = signal(0);
  protected readonly paths = computed(() => [this.spell().path, ...(this.spell().additional_paths ?? [])]);
  protected readonly points = signal<readonly GesturePoint[]>([]);
  protected readonly completed = signal<readonly (readonly GesturePoint[])[]>([]);
  protected readonly completedTrails = computed(() => this.completed().map(path => this.svgPoints(path)));
  protected readonly head = computed(() => this.points().at(-1));
  protected readonly startPoint = computed(() => this.paths()[this.progress()]?.[0]);
  protected readonly targetEnd = computed(() => this.paths()[this.progress()]?.at(-1));
  protected readonly isDone = signal(false);
  protected readonly failed = signal(false);
  protected readonly showHint = signal(false);
  protected readonly demonstration = signal(false);
  protected readonly guideVisible = computed(() => this.spell().guide !== 'memory' || this.showHint() || this.demonstration());
  protected readonly trail = computed(() => this.svgPoints(this.points()));
  protected readonly guide = computed(() => this.svgPoints(this.paths()[this.progress()]));
  private activePointer: number | null = null;
  private activeSurface: SVGSVGElement | null = null;
  private pending: GesturePoint[] = [];
  private frame: number | null = null;
  private readonly zone=inject(NgZone);
  private readonly pause=inject(StagePause,{optional:true});

  constructor() {
    inject(DestroyRef).onDestroy(()=>this.endTracking());
    effect(()=>{if(this.pause?.isOpen())untracked(()=>this.blur());});
  }

  protected start(event: PointerEvent): void {
    if (this.activePointer !== null || this.isDone() || this.pause?.isOpen() || event.button !== 0) return;
    const surface = event.currentTarget as SVGSVGElement;
    const rect=surface.getBoundingClientRect();
    if(!insideDrawingSquare(event.clientX,event.clientY,rect))return;
    event.preventDefault();
    this.activePointer=event.pointerId;
    this.activeSurface=surface;
    try { surface.setPointerCapture(event.pointerId); } catch { /* window fallback */ }
    this.failed.set(false);
    this.demonstration.set(false);
    this.points.set([drawingPoint(event.clientX,event.clientY,rect)]);
    this.zone.runOutsideAngular(()=>{
      window.addEventListener('pointermove',this.move);
      window.addEventListener('pointerup',this.end);
      window.addEventListener('pointercancel',this.cancel);
      window.addEventListener('blur',this.blur);
      window.addEventListener('resize',this.blur);
      document.addEventListener('visibilitychange',this.visibility);
    });
  }

  private readonly move=(event:PointerEvent):void=>{
    const surface=this.activeSurface;
    if(event.pointerId!==this.activePointer || !surface) return;
    if(event.pointerType!=='mouse'&&event.cancelable)event.preventDefault();
    const rect=surface.getBoundingClientRect();
    const coalesced=event.getCoalescedEvents?.() ?? [];
    for(const sample of [...coalesced,event]) this.pending.push(drawingPoint(sample.clientX,sample.clientY,rect));
    if(this.frame===null) this.frame=requestAnimationFrame(()=>{
      this.frame=null;
      this.zone.run(()=>this.flush());
    });
  };

  private readonly end=(event:PointerEvent):void=>{
    if(event.pointerId!==this.activePointer) return;
    this.move(event);
    this.zone.run(()=>{
      this.flush();
      this.endTracking();
      if(matchesGesture(this.points(),{...this.spell(),path:this.paths()[this.progress()]})) {
        this.completed.update(strokes=>[...strokes,this.points()]);
        if(this.progress()+1===this.paths().length) this.cast();
        else {this.progress.update(n=>n+1);this.points.set([]);}
      } else {this.failed.set(true);this.attempted.emit(false);}
    });
  };

  private flush():void {
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    const points=this.pending;
    this.pending=[];
    if(points.length) this.points.update(existing=>appendStroke(existing,points));
  }

  private readonly cancel=(event:PointerEvent):void=>{
    if(event.pointerId===this.activePointer) this.blur();
  };

  private readonly blur=():void=>{
    if(this.activePointer===null) return;
    this.endTracking();
    this.zone.run(()=>this.points.set([]));
  };

  private readonly visibility=():void=>{if(document.hidden)this.blur();};

  protected resetPointer(event:PointerEvent):void {this.cancel(event);}

  private endTracking():void {
    const pointer=this.activePointer,surface=this.activeSurface;
    this.activePointer=null;
    this.activeSurface=null;
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    this.pending=[];
    window.removeEventListener('pointermove',this.move);
    window.removeEventListener('pointerup',this.end);
    window.removeEventListener('pointercancel',this.cancel);
    window.removeEventListener('blur',this.blur);
    window.removeEventListener('resize',this.blur);
    document.removeEventListener('visibilitychange',this.visibility);
    if(pointer!==null && surface?.hasPointerCapture(pointer)) {
      try { surface.releasePointerCapture(pointer); } catch { /* already released */ }
    }
  }

  protected cast(): void {
    if (this.isDone() || this.pause?.isOpen()) return;
    this.endTracking();
    this.isDone.set(true);
    this.attempted.emit(true);
    pulseHaptic(18);
    const strokes = this.completed();
    // Bei Hilfe wird nur der fehlende Pfad ergänzt, eigene gültige Striche bleiben erhalten.
    this.casted.emit([...strokes, ...this.paths().slice(strokes.length)]);
  }

  private svgPoints(points: readonly GesturePoint[]): string {
    return points.map(([x, y]) => `${100 * x},${100 * y}`).join(' ');
  }
}
