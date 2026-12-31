import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { AttentionConfig, advanceAttentionClock, presentedSignal, canSelect, expected, spawnAt, Stimulus } from './attention.rules';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { startPointer,capturePointer,releasePointer,touchSlop } from '../../../ui/pick-place/pointer-drag';
import { TaskCard } from '../../../ui/task-card/task-card';
import {StagePause} from '../../episode/stage-pause';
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
  private readonly stage=inject(StagePause);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  readonly config = input.required<AttentionConfig>();
  readonly context = input.required<EventContext>();
  protected readonly roundIndex = signal(0);
  protected readonly selected = signal<readonly string[]>([]);
  protected readonly answers = signal<readonly string[]>([]);
  protected readonly mistakes = signal(0);
  protected readonly paused = this.stage.isOpen;
  private readonly hidden=signal(this.document.hidden);
  protected readonly optionsOpen=signal(false);
  protected readonly helpOpen=signal(false);
  protected optionsChanged(event:Event):void{const open=(event.target as HTMLDetailsElement).open;this.optionsOpen.set(open);if(!open)this.helpOpen.set(false);}
  protected readonly roundFeedback=signal(false);
  private roundFeedbackMs=0;
  protected readonly goMode=computed(()=>this.config().mode==='go_no_go');
  protected readonly canonicalOnly=computed(()=>this.goMode()&&this.config().rounds.every(r=>presentedSignal(this.config(),r,r.items[0])!==null));
  protected readonly interactionBlocked=computed(()=>this.paused()||this.hidden()||this.optionsOpen()||this.roundFeedback()||(this.goMode()&&(!this.clockRunning()||this.narration.spokenLine()!==null)));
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
  private dwellMs=0;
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
  protected readonly motionStopped = computed(() => (this.interactionBlocked()&&!this.roundFeedback()) || this.paused() || this.hidden() || this.optionsOpen() || this.calmMode() || (this.round().duration_ms !== undefined && this.elapsedMs() >= (this.round().duration_ms ?? Infinity)));
  protected readonly averageMs = computed(() => {
    const times = this.responseTimes();
    return times.length ? Math.round(times.reduce((sum, item) => sum + item, 0) / times.length) : null;
  });
  protected readonly solved = computed(() => this.roundIndex() >= this.config().rounds.length);
  protected readonly question = computed(() => this.canonicalOnly()?'Bei LOS tippen. Bei STOPP warten.':this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudio = computed(() => {
    // Previously authored voice remains useful unless it tells players to press a removed Wait control.
    const outdated=this.canonicalOnly()&&/(?:drück\w*|klick\w*|tipp\w*)\s+(?:auf\s+)?[„"']?warten\b|warten[- ](?:taste|knopf|button)/i.test(this.config().question);
    return outdated?undefined:questionAudioUrlOf(this.content,this.context(),this.config().question_audio_path);
  });

  constructor() {
    learningControls(()=>{if(!this.targetPointer)return false;this.suppressTap=true;this.releaseTarget();return true;});
    this.run.trackInteraction({ roundIndex: this.roundIndex, selected: this.selected, answers: this.answers, mistakes: this.mistakes });
    const visibility=()=>{this.hidden.set(this.document.hidden);this.lastTick=performance.now();if(this.document.hidden){this.suppressTap=true;this.releaseTarget();}};
    this.document.addEventListener('visibilitychange',visibility);
    effect(()=>{const paused=this.paused(),spoken=this.narration.spokenLine(),options=this.optionsOpen();untracked(()=>{this.lastTick=performance.now();if(paused||spoken!==null||options){this.suppressTap=true;this.releaseTarget();}});});
    // A resumed save can contain the final correct selection while a short
    // visual reward was visible. Re-enter the same bounded feedback phase,
    // never require a second tap or add the answer again.
    effect(()=>{const target=this.roundTargetCount(),count=this.selected().length;if(!this.solved()&&target>0&&count===target&&!this.roundFeedback())untracked(()=>this.beginRoundFeedback());});
    const tick = setInterval(() => this.tick(), 50);
    inject(DestroyRef).onDestroy(() => { this.document.removeEventListener('visibilitychange',visibility);clearTimeout(this.missTimer); clearInterval(tick);this.releaseTarget(); });
  }
  protected hitSize(item:Stimulus):number{return Math.max(44,item.hit_size??this.config().hit_size??60);}
  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  protected startAfterQuestion(): void {
    if (this.solved()) return;
    this.clockRunning.set(true); this.lastTick = performance.now();
    if (!this.canonicalOnly()&&this.narration.mode() === 'listen'&&this.round().instruction.trim()!==this.question().trim()) this.speak();
  }
  protected visible(index: number): boolean {
    return this.showAll() || this.elapsedMs() >= spawnAt(this.round(), index);
  }
  private tick(): void {
    const now = performance.now();
    const delta = Math.min(250, Math.max(0, now - this.lastTick));
    this.lastTick = now;
    if (!this.clockRunning() || this.solved() || this.paused() || this.document.hidden || this.optionsOpen()) return;
    if(this.roundFeedback()){this.roundFeedbackMs+=delta;if(this.roundFeedbackMs>=320)this.nextRound();return;}
    if(this.narration.spokenLine()!==null)return;
    const old=this.elapsedMs(),result=advanceAttentionClock(this.config(),this.round(),{elapsed:old,dwell:this.dwellMs},delta,true,this.showAll(),this.targetPointer!==null,this.slow());
    this.elapsedMs.set(result.clock.elapsed);this.dwellMs=result.clock.dwell;
    if (this.round().duration_ms && this.elapsedMs() >= (this.round().duration_ms ?? 0)) this.showAll.set(true);
    if (this.measure()&&this.visibleItems().length&&(!this.goMode()||this.roundTargetCount()>0))this.responseStarted+=delta;
    if(result.withheld){this.answers.update(ids=>[...ids,'wait']);this.sound.play('gate_right');this.haptic(18);this.nextRound();}
  }
  protected showEverything(): void { this.showAll.set(true); }
  protected repeatRule():void{
    this.optionsOpen.set(false);
    if(this.canonicalOnly())this.narration.speak(this.question(),this.questionAudio());else this.speak();
  }
  protected resetAttention():void{
    // Deliberate reset abandons trial progress but must never erase mistakes
    // for the existing scored outcome or replayed assistance flag.
    this.optionsOpen.set(false);this.suppressTap=true;this.releaseTarget();clearTimeout(this.missTimer);this.missedId.set(null);
    this.roundFeedback.set(false);this.roundFeedbackMs=0;
    this.roundIndex.set(0);this.selected.set([]);this.answers.set([]);this.hint.set(false);this.showAll.set(false);
    this.elapsedMs.set(0);this.dwellMs=0;this.responseStarted=0;this.responseTimes.set([]);this.notice.set(null);
    this.startAfterQuestion();
  }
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
  protected signalKind(item:Stimulus){return presentedSignal(this.config(),this.round(),item);}
  protected hear(item: Stimulus): void { this.narration.speak(item.label, item.audio_path ? this.url(item.audio_path) : undefined); }
  protected eligible(id: string): boolean { return canSelect(this.config(), this.round(), this.selected(), id); }
  protected targetDown(event:PointerEvent,item:Stimulus):void {
    if(!startPointer(event)||this.targetPointer||this.solved()||this.interactionBlocked())return;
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
    if (this.solved() || this.interactionBlocked() || !this.visibleItems().some(candidate => candidate.id === item.id)) return;
    if (!this.eligible(item.id)) { this.miss(item.id); return; }
    this.recordResponse();
    this.selected.update(ids => [...ids, item.id]); this.answers.update(ids => [...ids, item.id]);
    this.notice.set(this.goMode()?null:'Richtig!'); this.sound.play('gate_right');this.haptic(24);
    if (this.selected().length === expected(this.config(), this.round()).length) this.beginRoundFeedback();
  }
  protected assist(): void {
    this.optionsOpen.set(false);this.showEverything(); this.hint.set(true); this.mistakes.update(n => n + 1); this.narration.markAssisted();
    this.notice.set(expected(this.config(), this.round()).length ? 'Das passende Zeichen ist markiert.' : 'Hier ist Warten richtig.');
  }
  private miss(id?: string): void {
    clearTimeout(this.missTimer);
    this.missedId.set(id ?? 'wait');
    this.missTimer = setTimeout(() => this.missedId.set(null), 420);
    this.sound.play('gate_wrong');this.haptic(12);
    this.mistakes.update(n => n + 1);
    if(this.goMode()){this.dwellMs=0;this.lastTick=performance.now();}
    this.notice.set(this.goMode()?(this.canonicalOnly()?'STOPP – nicht tippen.':'Noch einmal.'):'Schau auf die Regel. Probiere es noch einmal.');
  }
  private beginRoundFeedback():void{
    if(this.roundFeedback())return;
    this.roundFeedbackMs=0;this.roundFeedback.set(true);
  }
  private nextRound(): void {
    this.roundFeedback.set(false);this.roundFeedbackMs=0;
    this.releaseTarget();
    clearTimeout(this.missTimer);this.missedId.set(null);this.dwellMs=0;
    this.roundIndex.update(n => n + 1); this.selected.set([]); this.hint.set(false);
    this.showAll.set(false); this.elapsedMs.set(0); this.responseStarted = 0;
    this.notice.set(this.goMode()?null:this.solved()?'Alles geschafft!':'Nächste Regel!');
    this.startAfterQuestion();
  }
  protected finish(): void {
    if (!this.solved() && !this.config().free) return;
    if (this.config().free) this.finishStep({ kind: 'story' });
    else this.finishStep({ kind: 'scored', correctFirstTry: this.mistakes() === 0, retries: this.mistakes(), answer: this.answers() });
  }
}
