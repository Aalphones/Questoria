import { bindGamepadFocus } from '../scene-media/gamepad-focus';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { StorybookConfig, StorybookSegment } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { SceneLayerView } from '../scene-media/scene-layer';

export function isStorybookConfig(value: unknown): value is StorybookConfig {
  const book = value as Partial<StorybookConfig> | null;
  return !!book && typeof book.title === 'string' && Array.isArray(book.pages) && book.pages.length >= 1 &&
    book.pages.length <= 60 && new Set(book.pages.map(p => p.id)).size === book.pages.length &&
    book.pages.every(p => typeof p.id === 'string' && typeof p.illustration === 'string' &&
      Array.isArray(p.segments) && p.segments.length > 0 && p.segments.every((s: StorybookSegment) => typeof s.text === 'string'));
}
@Component({
  selector: 'qst-storybook',
  imports: [SceneLayerView],
  templateUrl: './storybook.html',
  styleUrl: './storybook.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'(keydown.arrowleft)': 'turn(-1)', '(keydown.arrowright)': 'turn(1)'},
})
export class Storybook {
  readonly config = input.required<StorybookConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  protected readonly voice = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly end = this.run.bindFinish();
  private readonly destroy = inject(DestroyRef);
  protected readonly pageIndex = signal(0);
  protected readonly segmentIndex = signal(0);
  protected readonly page = computed(() => this.config().pages[this.pageIndex()] ?? this.config().pages[0]);
  protected readonly segment = computed(() => this.page().segments[this.segmentIndex()] ?? this.page().segments[0]);
  protected readonly auto = signal(true);
  protected readonly paused = signal(false);
  protected readonly textVisible = signal(true);
  protected readonly turning = signal(0);
  protected readonly oldImage = signal('');
  protected readonly layout = computed(() => this.page().layout ?? this.config().layout ?? 'single');
  protected readonly turnDuration = computed(() => this.config().turn_ms ?? 550);
  private readonly running = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private turnTimer?: ReturnType<typeof setTimeout>;
  private stopSound?: () => void;
  private stopTurn?: () => void;
  private touchStart?: number;
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const gamepad = bindGamepadFocus(host);
    inject(DestroyRef).onDestroy(gamepad);
    this.run.trackInteraction({ pageIndex: this.pageIndex, segmentIndex: this.segmentIndex });
    afterNextRender(() => {
      this.auto.set(this.config().auto ?? true);
      const cover = this.config().cover;
      if(cover && this.pageIndex()===0 && this.segmentIndex()===0){
        this.oldImage.set(this.url(cover));
        this.turning.set(1);
        this.turnTimer=setTimeout(()=>{this.turning.set(0);this.startPage(false);},this.turnDuration());
      } else this.startPage(false);
    });
    effect(() => {
      if (!this.running() || this.voice.spokenLine() || this.paused() || this.voice.autoplayBlocked()) return;
      untracked(() => this.scheduleSegment());
    });
    this.destroy.onDestroy(() => this.stop());
  }
  protected url(id: string): string { return this.content.assetUrl(this.context(), id); }
  protected swipeStart(event: TouchEvent): void { this.touchStart = event.changedTouches[0]?.clientX; }
  protected swipeEnd(event: TouchEvent): void {
    const end = event.changedTouches[0]?.clientX;
    if (end !== undefined && this.touchStart !== undefined && Math.abs(end - this.touchStart) > 60) this.turn(end < this.touchStart ? 1 : -1);
    this.touchStart = undefined;
  }
  protected togglePause(): void {
    if (this.paused()) {
      this.paused.set(false);
      if (this.running() && this.voice.spokenLine()) this.voice.resume();
      else this.playSegment();
    } else {
      this.paused.set(true); clearTimeout(this.timer); this.voice.pause();
    }
  }
  protected toggleText(): void { this.textVisible.update(v => !v); }
  protected toggleAuto(): void {
    this.auto.update(a => !a);
    if (this.auto() && !this.paused() && !this.running()) this.playSegment();
  }
  protected replay(): void {
    this.stopSegment(); this.segmentIndex.set(0); this.paused.set(false); this.playSegment();
  }
  protected turn(direction: number): void {
    if (this.turning() || (direction < 0 && this.pageIndex() === 0)) return;
    if (this.pageIndex() + direction >= this.config().pages.length) { this.finish(); return; }
    this.stopSegment();
    this.stopSound?.(); this.stopSound = undefined;
    this.oldImage.set(this.url(this.page().illustration));
    this.pageIndex.update(i => i + direction); this.segmentIndex.set(0);
    this.turning.set(direction);
    const sound = this.config().turn_sound_asset_id;
    if (sound) this.stopTurn = this.sound.playFile(this.url(sound));
    this.turnTimer = setTimeout(() => { this.turning.set(0); this.startPage(false); }, this.turnDuration());
  }
  protected finish(): void { this.stop(); this.end({kind: 'story'}); }
  private startPage(reset: boolean): void {
    if (reset) this.segmentIndex.set(0);
    const page = this.page();
    if (page.sound_asset_id) this.stopSound = this.sound.playFile(this.url(page.sound_asset_id));
    const next = this.config().pages[this.pageIndex() + 1];
    if (next) { const image = new Image(); image.src = this.url(next.illustration); }
    if (!this.paused()) this.playSegment();
  }
  private playSegment(): void {
    clearTimeout(this.timer);
    this.running.set(false);
    const segment = this.segment();
    if (this.voice.soundOn()) {
      this.voice.speak(segment.text, segment.audio_path ? this.url(segment.audio_path) : undefined);
      if (this.voice.spokenLine()) { this.running.set(true); return; }
    }
    this.scheduleSegment();
  }
  private scheduleSegment(): void {
    this.running.set(false);
    clearTimeout(this.timer);
    if (this.paused()) return;
    const silent = !this.voice.soundOn() || this.voice.taskHearing().audioFailed;
    const segment = this.segment();
    const delay = silent ? (segment.reading_ms ?? Math.max(1800, segment.text.length * 52)) : 300;
    this.timer = setTimeout(() => {
      if (this.segmentIndex() + 1 < this.page().segments.length) {
        this.segmentIndex.update(i => i + 1); this.playSegment();
      } else if (this.auto()) this.turn(1);
    }, delay);
  }
  private stopSegment(): void { clearTimeout(this.timer); this.running.set(false); this.voice.stop(); }
  private stop(): void { this.stopSegment(); clearTimeout(this.turnTimer); this.stopSound?.(); this.stopTurn?.(); }
}
