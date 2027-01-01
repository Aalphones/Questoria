import { TraceStory } from './trace-story';
import { pulseHaptic } from '../../../services/haptics';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal, effect, untracked } from '@angular/core';
import type { GesturePoint } from '../../../models/gesture.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { GameSound } from '../../../services/game-sound.service';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { TaskCard } from '../../../ui/task-card/task-card';
import { questionAudioUrlOf } from '../question-audio';
import { findTraceStroke, checkpointContact, traceGuideProgress, TraceConfig } from './trace-path.rules';
import { quantizePoint, svgPoints } from '../creative/creative.rules';
import { PointerInput, touchSlop } from '../assembly/pointer-input';
import { BoardNavigation } from '../assembly/board-navigation';

@Component({
  selector: 'qst-trace-path',
  imports: [TaskCard, TraceStory],
  templateUrl: './trace-path.html',
  styleUrl: './trace-path.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill' },
})
export class TracePath {
  readonly config = input.required<TraceConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly pause = inject(StagePause);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  private readonly destroy = inject(DestroyRef);
  protected readonly audio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly question = computed(() => this.narration.textFor(this.config().question, undefined));
  protected readonly matched = signal<readonly number[]>([]);
  protected readonly retries = signal(0);
  protected readonly free = computed(() => this.config().mode === 'free');
  protected readonly solved = computed(() => this.free() || this.matched().length === this.config().strokes.length);
  protected readonly active = computed(() => this.config().strokes.findIndex((_, i) => !this.matched().includes(i)));
  protected readonly keyboardPoint = signal<GesturePoint>([.5,.5]);
  protected readonly keyboardMode = signal(false);
  protected readonly trail = signal<readonly GesturePoint[]>([]);
  protected readonly freePaths = signal<readonly (readonly GesturePoint[])[]>([]);
  protected readonly hints = signal(false);
  protected readonly alternatePoints=signal(false);
  protected readonly demo = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly assistIndex = signal(0);
  protected readonly time = signal<number | null>(null);
  protected readonly guideVisible = computed(() => this.config().guide !== 'memory' || this.hints());
  protected readonly feedback = computed(() => !this.free() && this.guideVisible() && this.config().mode !== 'connect'
    ? traceGuideProgress(this.config(),this.trail(),this.active()) : null);
  protected readonly drawingTip = computed(() => this.trail().at(-1) ?? null);
  protected readonly connectTarget = computed(() => {
    const selected=Math.floor(this.assistIndex()/100);
    const index=this.assistIndex()>0 && !this.matched().includes(selected) && this.config().stroke_order===false ? selected : this.active();
    const path=this.config().strokes[index];
    if (!path) return null;
    const p = this.assistIndex() >= index*100 && this.assistIndex() < index*100+100
      ? this.assistIndex()-index*100 : 0;
    return path[p] ? {index,p,point:path[p]} : null;
  });
  private connectLast: GesturePoint | null = null;
  private readonly pointer=new PointerInput();
  private contactRadius=.045;
  private interrupted=false;
  private keyDrawing = false;
  private clock: ReturnType<typeof setInterval> | null = null;
  private demoTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.run.trackInteraction({ matched: this.matched, retries: this.retries });
    const detach = new BoardNavigation(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, true,()=>this.pause.isOpen()).attach();
    const hide=()=>{if(document.hidden)this.interrupt();};
    document.addEventListener('visibilitychange',hide);
    effect(()=>{if(this.pause.isOpen())untracked(()=>this.interrupt());});
    this.destroy.onDestroy(() => {
      detach();document.removeEventListener('visibilitychange',hide);this.pointer.release();
      if (this.clock !== null) clearInterval(this.clock);
      if (this.demoTimer !== null) clearTimeout(this.demoTimer);
    });
  }
  protected svg(p: readonly GesturePoint[]): string { return svgPoints(p); }
  protected illustration(): string | null {
    return this.config().illustration ? this.content.assetUrl(this.context(), this.config().illustration!) : null;
  }
  protected keyboard(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget || this.pause.isOpen()) return;
    if(event.key==='Escape'&&this.keyDrawing){event.preventDefault();this.cancelKeyboard();return;}
    if ((this.solved() && !this.free()) || this.pointer.active || this.config().mode === 'connect') return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.keyboardMode.set(true);
      // A single confirmation does not pretend to be a completed stroke.
      this.notice.set('Halte die Zeichentaste gedrückt und bewege den Cursor.');
      return;
    }
    const steps: Record<string, GesturePoint> = { ArrowLeft: [-.025,0], ArrowRight: [.025,0], ArrowUp: [0,-.025], ArrowDown: [0,.025] };
    const delta = steps[event.key];
    if (!delta) return;
    event.preventDefault();
    const previous = this.keyboardPoint();
    const next = quantizePoint(previous[0] + delta[0], previous[1] + delta[1]);
    this.keyboardPoint.set(next);
    this.keyboardMode.set(true);
    if (event.shiftKey || this.keyDrawing) {
      if (!this.keyDrawing) {
        this.startAt(previous);
        this.keyDrawing = true;
      }
      this.extend(next);
    }
  }
  protected released(event: KeyboardEvent): void {
    if (event.key === 'Shift' || event.key === 'Enter' || event.key === ' ') this.finishKeyboard();
  }
  protected cancelKeyboard():void {if(this.keyDrawing){this.keyDrawing=false;this.interrupt();this.trail.set([]);}}
  protected finishKeyboard(): void {
    if (!this.keyDrawing) return;
    this.keyDrawing = false;
    if (this.trail().length > 1) this.evaluate();
    else this.trail.set([]);
  }
  protected begin(e:PointerEvent):void {
    if(this.pause.isOpen()||(this.solved()&&!this.free())||!this.pointer.start(e))return;
    e.preventDefault();this.finishKeyboard();this.keyboardMode.set(false);
    const surface=e.currentTarget as SVGSVGElement,p=this.point(e,surface),rect=surface.getBoundingClientRect();
    this.contactRadius=e.pointerType==='touch'?Math.max(.045,touchSlop(Math.min(rect.width,rect.height),22,.13)):.045;
    if(this.config().mode==='connect'){
      if(this.config().stroke_order===false&&this.assistIndex()===0){
        const index=this.config().strokes.map((path,i)=>({i,d:Math.hypot(p[0]-path[0][0],p[1]-path[0][1])}))
          .filter(row=>!this.matched().includes(row.i)&&row.d<=this.contactRadius).sort((a,b)=>a.d-b.d)[0]?.i;
        if(index!==undefined){this.tapCheckpoint(index,0);this.connectLast=p;this.startClock();this.interrupted=false;return;}
      }
      this.connectLast=p;
      this.advanceConnect(p,p);
      this.startClock();this.interrupted=false;
    }else this.startAt(p);
  }
  private startAt(p: GesturePoint): void {
    const previous = this.trail();
    if (!previous.length || Math.hypot(previous.at(-1)![0] - p[0], previous.at(-1)![1] - p[1]) > (this.config().tolerance ?? .09)) {
      if (previous.length > 1 && !this.free() && !this.interrupted) this.retries.update(n => n + 1);
      this.trail.set([p]);
    } else this.trail.update(points => [...points, p]);
    this.interrupted=false;
    this.notice.set(null);
    this.startClock();
  }
  protected move(e: PointerEvent): void {
    if (this.pause.isOpen() || !this.pointer.owns(e)) return;
    const surface=e.currentTarget as SVGSVGElement,rect=surface.getBoundingClientRect();
    const samples = e.getCoalescedEvents?.() ?? [];
    for (const sample of samples.length ? [...samples,e] : [e]) {
      if(sample.clientX<rect.left-12||sample.clientX>rect.right+12||sample.clientY<rect.top-12||sample.clientY>rect.bottom+12){
        this.interrupt();return;
      }
      const p=this.point(sample,surface);
      if (this.config().mode === 'connect') {
        this.advanceConnect(this.connectLast ?? p,p);
        this.connectLast=p;
      } else this.extend(p);
    }
  }
  private advanceConnect(a:GesturePoint,b:GesturePoint):void {
    // All crossed dots count in order, even during a fast swipe with sparsely sampled events.
    let fraction=0;
    const startingIndex=this.connectTarget()?.index;
    for(let i=0;i<64;i++){
      const expected=this.connectTarget();
      if(!expected||expected.index!==startingIndex||this.solved())return;
      const path=this.config().strokes[expected.index],previous=path[expected.p-1],next=path[expected.p+1];
      const distance=(p:GesturePoint)=>Math.hypot(p[0]-expected.point[0],p[1]-expected.point[1]);
      const distances=[previous?distance(previous):1,next?distance(next):1].filter(d=>d>.0001);
      const radius=Math.min(this.contactRadius,...distances.map(d=>d*.47));
      const hit=checkpointContact(a,b,expected.point,radius,fraction);
      if(hit===null)return;
      this.tapCheckpoint(expected.index,expected.p);this.sound.play('collect');
      if(a[0]===b[0]&&a[1]===b[1])return;
      fraction=Math.min(1,hit+.000001);
    }
  }
  private extend(point: GesturePoint): void {
    const last=this.trail().at(-1);
    if (last && Math.hypot(last[0]-point[0],last[1]-point[1]) < .002) return;
    const next = [...this.trail(), point];
    this.trail.set(next.length > 1024 ? next.filter((_, n) => n % 2 === 0 || n === next.length - 1) : next);
  }
  protected end(e: PointerEvent): void {
    if (!this.pointer.owns(e)) return;
    if(this.pause.isOpen()){this.interrupt();return;}
    this.move(e);
    if(!this.pointer.owns(e))return;
    this.pointer.release();this.connectLast=null;
    if (this.config().mode !== 'connect') this.evaluate();
  }
  private evaluate(): void {
    if (this.free()) {
      if (this.trail().length > 1) {
        if (this.freePaths().length < 40) this.freePaths.update(paths => [...paths, this.trail()]);
        else this.notice.set('Die Zeichenfläche ist voll. Du kannst einen Strich rückgängig machen.');
      }
      this.trail.set([]);
      return;
    }
    const index = findTraceStroke(this.config(), this.trail(), this.matched());
    if (index >= 0) this.accept(index);
    else {
      const targets = this.config().strokes.filter((_, n) => !this.matched().includes(n));
      const last = this.trail().at(-1);
      if (last && targets.some(path => Math.hypot(last[0] - path.at(-1)![0], last[1] - path.at(-1)![1]) <= (this.config().tolerance ?? .09))) {
        this.retries.update(n => n + 1);
        this.trail.set([]);
        this.notice.set('Fast! Zeichne die Spur noch einmal.');
      } else this.notice.set('Fahre vom Ende der Spur weiter oder beginne neu.');
    }
  }
  protected cancel(e: PointerEvent): void {
    if (!this.pointer.owns(e)) return;
    this.interrupt();
  }
  private interrupt():void {
    if(this.keyDrawing){this.keyDrawing=false;this.interrupted=true;this.trail.set([]);}
    if(this.pointer.active){this.interrupted=true;this.pointer.release();this.connectLast=null;}
  }
  protected reset(): void {
    if (this.trail().length > 1 && !this.free()) this.retries.update(n => n + 1);
    this.trail.set([]);
    this.pointer.release();this.interrupted=false;this.connectLast=null;
    this.keyDrawing = false;
    this.assistIndex.set(0);
    this.notice.set(null);
  }
  protected undo(): void {
    if (this.free()) { this.freePaths.update(paths => paths.slice(0, -1)); return; }
    if (this.solved()) return;
    if (this.matched().length) {
      this.matched.update(m => m.slice(0, -1));
      this.retries.update(n => n + 1);
    }
    this.reset();
  }
  protected hint(): void {
    if (this.solved()) return;
    this.retries.update(n => n + 1);
    this.hints.set(true);
    this.demo.set(true);
    if (this.demoTimer !== null) clearTimeout(this.demoTimer);
    this.demoTimer = setTimeout(() => this.demo.set(false), 1800);
  }
  protected tapCheckpoint(index: number, p: number): void {
    if (this.solved() || this.free() || (this.config().stroke_order !== false && index !== this.active()) ||
        this.matched().includes(index)) return;
    const path = this.config().strokes[index];
    if (p === 0) {
      this.trail.set([path[0]]);
      this.assistIndex.set(index * 100 + 1);
      return;
    }
    if (this.assistIndex() !== index * 100 + p) {
      if (this.config().mode === 'connect') this.retries.update(n => n + 1);
      this.notice.set('Verbinde die Punkte der Reihe nach.');
      return;
    }
    this.trail.update(points => [...points, path[p]]);
    this.assistIndex.set(index * 100 + p + 1);
    if (p === path.length - 1) {
      if (this.config().mode !== 'connect') this.retries.update(n => n + 1);
      this.accept(index);
    }
  }
  protected doneStory():void { this.finish({kind:'story'}); }
  protected done(): void {
    if (!this.solved()) return;
    this.finish(this.free() ? { kind: 'story' } : { kind: 'scored',
      correctFirstTry: this.retries() === 0, retries: Math.min(this.retries(), 999), answer: this.matched() });
  }
  private accept(index: number): void {
    this.matched.update(m => [...m, index]);
    this.trail.set([]);
    this.assistIndex.set(0);
    this.notice.set(null);
    this.sound.play(this.solved() ? 'gate_right' : 'collect');pulseHaptic(16);
    if (this.solved() && this.clock !== null) { clearInterval(this.clock); this.clock = null; }
  }
  private startClock(): void {
    const limit = this.config().time_limit_ms;
    if (!limit || this.clock !== null || this.time() !== null) return;
    this.time.set(Math.ceil(limit / 1000));
    this.clock = setInterval(() => {
      if (this.pause.isOpen() || document.hidden) return;
      const remaining = Math.max(0, (this.time() ?? 1) - 1);
      this.time.set(remaining);
      if (!remaining) {
        this.notice.set('Du kannst in Ruhe weiterzeichnen.');
        if (this.clock !== null) clearInterval(this.clock);
        this.clock = null;
      }
    }, 1000);
  }
  private point(e: PointerEvent, element: SVGSVGElement): GesturePoint {
    const matrix=element.getScreenCTM();
    if (matrix) {
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      return quantizePoint(p.x/100,p.y/100);
    }
    const rect=element.getBoundingClientRect();
    return quantizePoint((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
  }
}
