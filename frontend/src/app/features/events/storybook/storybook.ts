import { bindGamepadFocus } from '../scene-media/gamepad-focus';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { StorybookConfig, StorybookSegment } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { PointerInput, swipeAxis } from '../assembly/pointer-input';
import { paperCurl } from './paper-curl';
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
  protected readonly menu = inject(StagePause);
  private readonly run = inject(EpisodeRun);
  private readonly end = this.run.bindFinish();
  private readonly destroy = inject(DestroyRef);
  protected readonly pageIndex = signal(0);
  protected readonly segmentIndex = signal(0);
  protected readonly page = computed(() => this.config().pages[this.pageIndex()] ?? this.config().pages[0]);
  protected readonly segment = computed(() => this.page().segments[this.segmentIndex()] ?? this.page().segments[0]);
  protected readonly auto = signal(true);
  protected readonly paused = signal(false);
  protected readonly isPaused = computed(() => this.paused() || this.menu.isOpen());
  protected readonly textVisible = signal(true);
  protected readonly turning = signal(0);
  protected readonly oldImage = signal('');
  protected readonly layout = computed(() => this.page().layout ?? this.config().layout ?? 'single');
  protected readonly turnDuration = computed(() => this.config().turn_ms ?? 550);
  private readonly running = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private turnFrame=0;
  protected readonly turnProgress=signal(0);
  protected readonly pageWidth=signal(1);
  protected readonly reduced=signal(false);
  protected readonly strips=computed(()=>paperCurl(this.pageWidth(),this.turning(),this.turnProgress()));
  private readonly pageElement=viewChild<ElementRef<HTMLElement>>('bookpage');
  private stopSound?: () => void;
  private stopTurn?: () => void;
  protected readonly dragOffset = signal(0);
  protected readonly readFraction = computed(() => (this.pageIndex() + (this.segmentIndex()+1)/this.page().segments.length)/this.config().pages.length);
  private readonly swipeInput=new PointerInput();
  private swiping?:{x:number;y:number;width:number;time:number;locked:boolean};
  private menuWasOpen = false;
  private finished = false;
  private reachedEnd = false;
  private awaitingStart = true;
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const gamepad = bindGamepadFocus(host);
    inject(DestroyRef).onDestroy(gamepad);
    this.run.trackInteraction({ pageIndex: this.pageIndex, segmentIndex: this.segmentIndex });
    afterNextRender(() => {
      this.auto.set(this.config().auto ?? true);
      this.reduced.set(matchMedia('(prefers-reduced-motion: reduce)').matches);
      const cover = this.config().cover;
      if(cover && this.pageIndex()===0 && this.segmentIndex()===0){
        this.oldImage.set(this.url(cover));
        this.beginTurn(1);
      } else this.startPage(false);
    });
    effect(() => {
      if (!this.running() || this.voice.spokenLine() || this.isPaused() || this.voice.autoplayBlocked()) return;
      untracked(() => this.scheduleSegment());
    });
    effect(() => {
      const open = this.menu.isOpen();
      untracked(() => {
        if (open) { this.menuWasOpen=true; clearTimeout(this.timer); this.voice.pause(); this.clearSwipe(); }
        else if (this.menuWasOpen) {
          this.menuWasOpen=false;
          if (!this.paused() && !this.turning() && !this.finished) {
            if (this.voice.spokenLine()) this.voice.resume();
            else if (this.awaitingStart) this.playSegment();
            else if (!this.reachedEnd) this.scheduleSegment();
            else if (this.auto()) this.turn(1);
          }
        }
      });
    });
    const hide=()=>{if(document.hidden)this.clearSwipe();else this.resumeDeferred();};
    document.addEventListener('visibilitychange',hide);
    this.destroy.onDestroy(()=>{document.removeEventListener('visibilitychange',hide);this.clearSwipe();this.stop();});
  }
  protected url(id: string): string { return this.content.assetUrl(this.context(), id); }
  protected swipeStart(event:PointerEvent):void {
    // Vertical reading/scrolling on the text overlay belongs to the browser. Artwork can be swiped.
    if(this.turning()||this.menu.isOpen()||this.finished||
        (event.target as Element|null)?.closest('.overlay')||!this.swipeInput.start(event))return;
    const element=event.currentTarget as HTMLElement;
    this.swiping={x:event.clientX,y:event.clientY,width:element.clientWidth,time:performance.now(),locked:false};
  }
  protected swipeMove(event:PointerEvent):void {
    const swipe=this.swiping;
    if(!swipe||!this.swipeInput.owns(event))return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    if(!swipe.locked){
      const axis=swipeAxis(dx,dy,9);
      if(axis==='vertical'){this.cancelSwipe(event);return;}
      if(axis!=='horizontal')return;
      swipe.locked=true;
    }
    const bounded=this.pageIndex()===0&&dx>0?dx*.28:dx;
    this.dragOffset.set(Math.max(-.25,Math.min(.25,bounded/Math.max(1,swipe.width))));
  }
  protected swipeEnd(event:PointerEvent):void {
    const swipe=this.swiping;
    if(!swipe||!this.swipeInput.owns(event))return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    const fast=Math.abs(dx)>=24&&Math.abs(dx)/Math.max(1,performance.now()-swipe.time)>.42;
    const intentional=swipeAxis(dx,dy,18)==='horizontal'&&
      (Math.abs(dx)>=Math.min(64,swipe.width*.14)||fast);
    this.clearSwipe();
    if(intentional&&(dx<0||this.pageIndex()>0))this.turn(dx<0?1:-1);
    else this.resumeDeferred();
  }
  protected cancelSwipe(event:PointerEvent):void {
    if(this.swipeInput.owns(event)){this.clearSwipe();this.resumeDeferred();}
  }
  private clearSwipe():void {this.swiping=undefined;this.dragOffset.set(0);this.swipeInput.release();}
  private resumeDeferred():void {
    if(!this.isPaused()&&!this.turning()&&!this.swiping&&this.reachedEnd&&this.auto())this.turn(1);
  }
  protected seek(index: number): void {
    if (this.turning() || this.menu.isOpen() || index < 0 || index >= this.page().segments.length) return;
    this.stopSegment(); this.segmentIndex.set(index); this.paused.set(false); this.reachedEnd=false; this.playSegment();
  }
  protected togglePause(): void {
    if (this.menu.isOpen()) return;
    if (this.paused()) {
      this.paused.set(false);
      if (this.running() && this.voice.spokenLine()) this.voice.resume();
      else if (this.reachedEnd && this.auto()) this.turn(1);
      else this.playSegment();
    } else {
      this.paused.set(true); clearTimeout(this.timer); this.voice.pause();
    }
  }
  protected toggleText(): void { this.textVisible.update(v => !v); }
  protected toggleAuto(): void {
    this.auto.update(a => !a);
    if (this.auto() && !this.isPaused() && !this.running() && !this.turning()) {
      if (this.reachedEnd) this.turn(1);
      else this.playSegment();
    }
  }
  protected replay(): void {
    this.seek(0);
  }
  protected turn(direction: number): void {
    if (this.finished || this.menu.isOpen() || this.turning() || (direction < 0 && this.pageIndex() === 0)) return;
    if (this.pageIndex() + direction >= this.config().pages.length) { this.finish(); return; }
    this.clearSwipe();
    this.stopSegment();
    this.stopSound?.(); this.stopSound = undefined;
    this.oldImage.set(this.url(this.page().illustration));
    this.reachedEnd=false; this.awaitingStart=true; this.dragOffset.set(0);
    this.pageIndex.update(i => i + direction); this.segmentIndex.set(0);
    const sound = this.config().turn_sound_asset_id;
    this.stopTurn?.();
    if (sound && this.voice.soundOn()) this.stopTurn = this.sound.playFile(this.url(sound));
    this.beginTurn(direction);
  }
  private beginTurn(direction:number):void {
    cancelAnimationFrame(this.turnFrame);
    this.pageWidth.set(this.pageElement()?.nativeElement.clientWidth ?? 1);
    this.turnProgress.set(0);
    this.turning.set(direction);
    let elapsed=0,previous=performance.now();
    const duration=this.reduced()?150:Math.max(1,this.turnDuration());
    const animate=(time:number)=>{
      if (this.finished) return;
      if (!this.menu.isOpen() && !document.hidden) elapsed += Math.max(0,Math.min(50,time-previous));
      previous=time;
      const progress=Math.min(1,elapsed/duration);
      this.turnProgress.set(progress);
      if (progress>=1) { this.turning.set(0); this.startPage(false);return; }
      this.turnFrame=requestAnimationFrame(animate);
    };
    this.turnFrame=requestAnimationFrame(animate);
  }
  protected finish(): void { if (this.finished) return; this.finished=true; this.stop(); this.end({kind: 'story'}); }
  private startPage(reset: boolean): void {
    this.stopTurn?.();this.stopTurn=undefined;
    if (reset) this.segmentIndex.set(0);
    this.reachedEnd=false; this.awaitingStart=true;
    const page = this.page();
    if (page.sound_asset_id && this.voice.soundOn()) this.stopSound = this.sound.playFile(this.url(page.sound_asset_id));
    const next = this.config().pages[this.pageIndex() + 1];
    if (next) { const image = new Image(); image.src = this.url(next.illustration); }
    if (!this.isPaused()) this.playSegment();
  }
  private playSegment(): void {
    clearTimeout(this.timer);
    this.running.set(false); this.reachedEnd=false; this.awaitingStart=false;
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
    if (this.isPaused() || this.finished) return;
    const silent = !this.voice.soundOn() || this.voice.taskHearing().audioFailed;
    const segment = this.segment();
    const delay = silent ? (segment.reading_ms ?? Math.max(1800, segment.text.length * 52)) : 300;
    this.timer = setTimeout(() => {
      if (this.segmentIndex() + 1 < this.page().segments.length) {
        this.segmentIndex.update(i => i + 1); this.playSegment();
      } else { this.reachedEnd=true; if (this.auto()&&!this.swiping) this.turn(1); }
    }, delay);
  }
  private stopSegment(): void { clearTimeout(this.timer); this.running.set(false); this.voice.stop(); }
  private stop(): void { this.stopSegment(); cancelAnimationFrame(this.turnFrame); this.stopSound?.(); this.stopTurn?.(); }
}
