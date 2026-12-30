import { learningHaptic } from '../learning-haptic';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { AttentionConfig, canSelect, expected, spawnAt, Stimulus } from './attention.rules';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { startPointer,capturePointer,releasePointer,touchSlop } from '../../../ui/pick-place/pointer-drag';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';

@Component({
  selector: 'qst-attention',
  imports: [TaskCard],
  templateUrl: './attention.html',
  styleUrl: './attention.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Attention {
  private readonly haptic=learningHaptic();
  private readonly content = inject(ContentService);
  private readonly document = inject(DOCUMENT);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  readonly config = input.required<AttentionConfig>();
  readonly context = input.required<EventContext>();
  protected readonly roundIndex = signal(0);
  protected readonly selected = signal<readonly string[]>([]);
  protected readonly answers = signal<readonly string[]>([]);
  protected readonly mistakes = signal(0);
  protected readonly paused = signal(false);
  protected readonly slow = signal(false);
  protected readonly calmMode=signal(false);
  protected toggleCalm():void {this.calmMode.update(v=>!v);}
  protected readonly showAll = signal(false);
  protected readonly elapsedMs = signal(0);
  protected readonly clockRunning = signal(false);
  protected readonly measure = signal(false);
  protected readonly responseTimes = signal<readonly number[]>([]);
  private responseStarted = 0;
  private lastTick = 0;
  protected readonly hint = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly waiting = signal(false);
  protected readonly heldTarget=signal<string|null>(null);
  private targetPointer:{id:number;item:Stimulus;source:HTMLElement;x:number;y:number;slop:number}|null=null;
  private suppressTap=false;
  protected readonly missedId = signal<string | null>(null);
  protected readonly roundTargetCount = computed(() => expected(this.config(), this.round()).length);
  protected readonly slots = computed(() => this.round().items.map((item, index) => ({ item, visible: this.visible(index) })));
  protected readonly sceneImage = computed(() => this.config().background ? 'url("' + this.url(this.config().background!) + '")' : null);
  private missTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly round = computed(() => this.config().rounds[Math.min(this.roundIndex(), this.config().rounds.length - 1)]);
  protected readonly visibleItems = computed(() => this.round().items.filter((_, index) => this.visible(index)));
  protected readonly motionStopped = computed(() => this.paused() || this.calmMode() || (this.round().duration_ms !== undefined && this.elapsedMs() >= (this.round().duration_ms ?? Infinity)));
  protected readonly averageMs = computed(() => {
    const times = this.responseTimes();
    return times.length ? Math.round(times.reduce((sum, item) => sum + item, 0) / times.length) : null;
  });
  protected readonly solved = computed(() => this.roundIndex() >= this.config().rounds.length);
  protected readonly question = computed(() => this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.run.trackInteraction({ roundIndex: this.roundIndex, selected: this.selected, answers: this.answers, mistakes: this.mistakes });
    const tick = setInterval(() => this.tick(), 100);
    inject(DestroyRef).onDestroy(() => { clearTimeout(this.timer); clearTimeout(this.missTimer); clearInterval(tick);this.releaseTarget(); });
  }
  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  protected startAfterQuestion(): void {
    if (this.solved()) return;
    this.clockRunning.set(true); this.lastTick = performance.now();
    if (this.narration.mode() === 'listen') this.speak();
  }
  protected visible(index: number): boolean {
    return this.showAll() || this.elapsedMs() >= spawnAt(this.round(), index);
  }
  private tick(): void {
    const now = performance.now();
    const delta = Math.min(250, Math.max(0, now - this.lastTick));
    this.lastTick = now;
    if (!this.clockRunning() || this.solved() || this.paused() || this.document.hidden) return;
    this.elapsedMs.update(ms => ms + (this.slow() ? delta / 2 : delta));
    if (this.round().duration_ms && this.elapsedMs() >= (this.round().duration_ms ?? 0)) this.showAll.set(true);
    if (this.measure() && !this.waiting() && this.narration.spokenLine() === null && this.visibleItems().length) this.responseStarted += delta;
  }
  protected showEverything(): void { this.showAll.set(true); }
  protected toggleSlow(): void { this.slow.update(v => !v); }
  protected toggleMeasurement(): void {
    this.measure.update(v => !v); this.responseStarted = 0;
    if (!this.measure()) this.responseTimes.set([]);
  }
  private recordResponse(): void {
    if (this.measure()) this.responseTimes.update(items => [...items.slice(-79), Math.round(this.responseStarted)]);
    this.responseStarted = 0;
  }
  protected speak(): void {
    const round = this.round();
    this.narration.speak(round.instruction, round.audio_path ? this.url(round.audio_path) : undefined);
  }
  protected hear(item: Stimulus): void { this.narration.speak(item.label, item.audio_path ? this.url(item.audio_path) : undefined); }
  protected eligible(id: string): boolean { return canSelect(this.config(), this.round(), this.selected(), id); }
  protected targetDown(event:PointerEvent,item:Stimulus):void {
    if(!startPointer(event)||this.targetPointer||this.solved()||this.paused()||this.waiting())return;
    this.suppressTap=false;
    const source=event.currentTarget as HTMLElement;
    this.targetPointer={id:event.pointerId,item,source,x:event.clientX,y:event.clientY,slop:touchSlop(event.pointerType)*1.5};
    if(!capturePointer(source,event.pointerId)){this.releaseTarget();return;}
    this.heldTarget.set(item.id);
  }
  protected targetMove(event:PointerEvent):void {
    const p=this.targetPointer;
    if(p?.id!==event.pointerId)return;
    if(Math.hypot(event.clientX-p.x,event.clientY-p.y)>p.slop){
      this.suppressTap=true;this.releaseTarget();
    }
  }
  protected targetUp(event:PointerEvent):void {
    const p=this.targetPointer;
    if(p?.id!==event.pointerId)return;
    this.suppressTap=true;
    const moved=Math.hypot(event.clientX-p.x,event.clientY-p.y)>p.slop;
    this.releaseTarget();
    if(!moved)this.tap(p.item);
  }
  protected targetCancel(event:PointerEvent):void {
    if(this.targetPointer?.id!==event.pointerId)return;
    this.suppressTap=true;this.releaseTarget();
  }
  private releaseTarget():void {
    const p=this.targetPointer;this.targetPointer=null;this.heldTarget.set(null);
    if(p)releasePointer(p.source,p.id);
  }
  protected targetClick(event:MouseEvent,item:Stimulus):void {
    if(event.detail>0&&(this.suppressTap||this.targetPointer!==null||('isPrimary'in event&&!(event as PointerEvent).isPrimary))){this.suppressTap=false;return;}
    this.tap(item);
  }
  protected tap(item: Stimulus): void {
    if (this.solved() || this.paused() || this.waiting() || !this.visibleItems().some(candidate => candidate.id === item.id)) return;
    if (!this.eligible(item.id)) { this.miss(item.id); return; }
    this.recordResponse();
    this.selected.update(ids => [...ids, item.id]); this.answers.update(ids => [...ids, item.id]);
    this.notice.set('Richtig!'); this.sound.play('gate_right');this.haptic(24);
    if (this.selected().length === expected(this.config(), this.round()).length) this.nextRound();
  }
  protected wait(): void {
    if (this.solved() || this.paused() || this.waiting() || !this.visibleItems().length) return;
    if (expected(this.config(), this.round()).length > 0) { this.miss(); return; }
    this.recordResponse();
    const delay = this.round().wait_ms ?? 0;
    if (!delay) { this.answers.update(ids => [...ids, 'wait']); this.nextRound(); return; }
    this.waiting.set(true);
    this.notice.set('Gut aufgepasst. Warte kurz.');
    this.timer = setTimeout(() => {
      this.waiting.set(false); this.answers.update(ids => [...ids, 'wait']); this.nextRound();
    }, delay);
  }
  protected togglePause(): void {
    this.releaseTarget();
    this.paused.update(value => !value);
    if (this.paused() && this.waiting()) { clearTimeout(this.timer); this.waiting.set(false); }
  }
  protected assist(): void {
    this.showEverything(); this.hint.set(true); this.mistakes.update(n => n + 1); this.narration.markAssisted();
    this.notice.set(expected(this.config(), this.round()).length ? 'Das passende Zeichen ist markiert.' : 'Hier ist Warten richtig.');
  }
  private miss(id?: string): void {
    clearTimeout(this.missTimer);
    this.missedId.set(id ?? 'wait');
    this.missTimer = setTimeout(() => this.missedId.set(null), 420);
    this.sound.play('gate_wrong');this.haptic(12);
    this.mistakes.update(n => n + 1); this.notice.set('Schau auf die Regel. Probiere es noch einmal.');
  }
  private nextRound(): void {
    this.releaseTarget();
    this.missedId.set(null);
    this.roundIndex.update(n => n + 1); this.selected.set([]); this.hint.set(false);
    this.showAll.set(false); this.elapsedMs.set(0); this.responseStarted = 0;
    this.notice.set(this.solved() ? 'Alles geschafft!' : 'Nächste Regel!');
    this.startAfterQuestion();
  }
  protected finish(): void {
    if (!this.solved() && !this.config().free) return;
    if (this.config().free) this.finishStep({ kind: 'story' });
    else this.finishStep({ kind: 'scored', correctFirstTry: this.mistakes() === 0, retries: this.mistakes(), answer: this.answers() });
  }
}
