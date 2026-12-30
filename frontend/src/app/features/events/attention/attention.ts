import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { AttentionConfig, canSelect, expected, Stimulus } from './attention.rules';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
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
  private readonly content = inject(ContentService);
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
  protected readonly hint = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly waiting = signal(false);
  protected readonly round = computed(() => this.config().rounds[Math.min(this.roundIndex(), this.config().rounds.length - 1)]);
  protected readonly solved = computed(() => this.roundIndex() >= this.config().rounds.length);
  protected readonly question = computed(() => this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.run.trackInteraction({ roundIndex: this.roundIndex, selected: this.selected, answers: this.answers, mistakes: this.mistakes });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  protected startAfterQuestion(): void { if (this.narration.mode() === 'listen' && !this.solved()) this.speak(); }
  protected speak(): void {
    const round = this.round();
    this.narration.speak(round.instruction, round.audio_path ? this.url(round.audio_path) : undefined);
  }
  protected hear(item: Stimulus): void { this.narration.speak(item.label, item.audio_path ? this.url(item.audio_path) : undefined); }
  protected eligible(id: string): boolean { return canSelect(this.config(), this.round(), this.selected(), id); }
  protected tap(item: Stimulus): void {
    if (this.solved() || this.paused() || this.waiting()) return;
    if (!this.eligible(item.id)) { this.miss(); return; }
    this.selected.update(ids => [...ids, item.id]); this.answers.update(ids => [...ids, item.id]);
    this.notice.set('Richtig!'); this.sound.play('gate_right');
    if (this.selected().length === expected(this.config(), this.round()).length) this.nextRound();
  }
  protected wait(): void {
    if (this.solved() || this.paused() || this.waiting()) return;
    if (expected(this.config(), this.round()).length > 0) { this.miss(); return; }
    const delay = this.round().wait_ms ?? 0;
    if (!delay) { this.answers.update(ids => [...ids, 'wait']); this.nextRound(); return; }
    this.waiting.set(true);
    this.notice.set('Gut aufgepasst. Warte kurz.');
    this.timer = setTimeout(() => {
      this.waiting.set(false); this.answers.update(ids => [...ids, 'wait']); this.nextRound();
    }, delay);
  }
  protected togglePause(): void {
    this.paused.update(value => !value);
    if (this.paused() && this.waiting()) { clearTimeout(this.timer); this.waiting.set(false); }
  }
  protected assist(): void {
    this.hint.set(true); this.mistakes.update(n => n + 1); this.narration.markAssisted();
    this.notice.set(expected(this.config(), this.round()).length ? 'Das passende Zeichen ist markiert.' : 'Hier ist Warten richtig.');
  }
  private miss(): void {
    this.mistakes.update(n => n + 1); this.notice.set('Schau auf die Regel. Probiere es noch einmal.');
  }
  private nextRound(): void {
    this.roundIndex.update(n => n + 1); this.selected.set([]); this.hint.set(false);
    this.notice.set(this.solved() ? 'Alles geschafft!' : 'Nächste Regel!');
    this.startAfterQuestion();
  }
  protected finish(): void {
    if (!this.solved() && !this.config().free) return;
    if (this.config().free) this.finishStep({ kind: 'story' });
    else this.finishStep({ kind: 'scored', correctFirstTry: this.mistakes() === 0, retries: this.mistakes(), answer: this.answers() });
  }
}
