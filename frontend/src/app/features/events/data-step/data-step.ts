import { learningControls } from '../learning-controls';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { MissionData } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { DOCUMENT } from '@angular/common';
import { VisibleDelay } from '../../../ui/reward-stage/visible-delay';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import type { DisplayData, Face } from './presentation';

@Component({
  selector: 'qst-data-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-step.html',
  styleUrl: './data-step.scss',
  host:{class:'episode-stage-fill','data-game-surface':''},
})
export class DataStep implements OnInit {
  readonly config = input.required<MissionData | DisplayData>();
  readonly context = input.required<EventContext>();
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish();
  private readonly content = inject(ContentService);
  private readonly destroy = inject(DestroyRef);
  private readonly menu = inject(StagePause);
  protected readonly narration = inject(NarrationService);
  protected readonly phase = this.run.cursor()?.phase;
  private wasPaused = false;
  private readonly doc = inject(DOCUMENT);
  private readonly hidden = signal(this.doc.hidden);
  private readonly rendered = signal(false);
  protected readonly optionsOpen=signal(false);
  private readonly imagesReady = signal(false);
  private readonly imageDeadline = new VisibleDelay(() => { this.imagesReady.set(true); });
  private readonly advance = new VisibleDelay(() => {
    if (this.menu.isOpen() || this.optionsOpen() || this.doc.hidden || this.narration.spokenLine()) return false;
    this.finish({ kind: 'story' });
    return true;
  });
  protected readonly display = computed(() => {
    const config = this.config();
    return 'presentation' in config ? config.presentation : null;
  });
  protected readonly face = computed<Face | null>(() => {
    const config = this.display();
    if (!config) return null;
    if (this.phase === 'visible') return config.visible;
    if (this.phase === 'covered' || this.phase === 'blocked')
      return config.covered ?? { items: [{ text: 'Verdeckt' }] };
    return null;
  });

  constructor() {
    learningControls();
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    const visibility = () => this.hidden.set(this.doc.hidden);
    this.doc.addEventListener('visibilitychange', visibility);
    this.destroy.onDestroy(() => {
      this.doc.removeEventListener('visibilitychange', visibility);
      this.advance.destroy();
      this.imageDeadline.destroy();
    });
    afterNextRender(() => {
      const face = this.face();
      if (!face) return;
      const element = host.nativeElement;
      (element.querySelector('button') ?? element.querySelector<HTMLElement>('[tabindex]'))?.focus();
      if (face.sound || this.narration.mode() === 'listen' && this.readableWords(face).length) this.speak(face);
      const images = Array.from(element.querySelectorAll('img'));
      if (images.every(img => img.complete)) this.imagesReady.set(true);
      else {
        const settled = () => {
          if (!this.destroy.destroyed && images.every(img => img.complete)) this.imagesReady.set(true);
        };
        for (const img of images) {
          img.addEventListener('load', settled, {once:true});
          img.addEventListener('error', settled, {once:true});
        }
      }
      this.imageDeadline.reset(3500);
      const words = face.items.reduce((sum, item) => sum + (item.text?.trim().split(/\s+/).filter(Boolean).length ?? 0), 0);
      this.advance.reset(Math.max(2000, 1000 + words * 330, 1000 + (face.layers?.length ?? face.items.length) * 400));
      this.rendered.set(true);
    });
    effect(onCleanup => {
      const paused = this.menu.isOpen() || this.hidden();
      const config = this.display();
      if (paused) {
        this.narration.pause();
        this.wasPaused = true;
        return;
      }
      if (this.wasPaused) {
        this.wasPaused = false;
        this.narration.resume();
      }
      // Die bestehende gespeicherte Frist bleibt erhalten; die Aufdeckung selbst
      // darf nicht unter dem geöffneten Pausenmenü stattfinden.
      if (this.phase === 'covered' && config?.trigger === 'delay') {
        const due = untracked(() => this.run.cursor()?.due ?? Date.now());
        const timer = setTimeout(() => this.uncover(), Math.max(0, due - Date.now()));
        onCleanup(() => clearTimeout(timer));
      }
    });
    effect(cleanup => {
      if (!this.rendered() || this.imagesReady() || this.menu.isOpen() || this.optionsOpen() || this.hidden()) return;
      this.imageDeadline.resume();
      cleanup(() => this.imageDeadline.pause());
    });
    effect(cleanup => {
      if (!this.rendered() || !this.imagesReady() || this.menu.isOpen() || this.optionsOpen() || this.hidden() || this.narration.spokenLine()) return;
      if (this.phase !== 'visible' && this.phase !== 'blocked') return;
      this.advance.resume();
      cleanup(() => this.advance.pause());
    });
    this.destroy.onDestroy(() => this.narration.stop());
  }

  ngOnInit(): void {
    const config = this.config();
    if (!('presentation' in config)) {
      this.finish({ kind: 'story', data: config });
      return;
    }
    const { trigger, step, delay_ms: delay } = config.presentation;
    if (!this.phase || this.phase === 'playing') {
      const blocked = trigger === 'successful_interaction' && !this.run.succeeded(step ?? -1);
      const covered = trigger === 'confirmation' || trigger === 'delay';
      this.run.present(blocked ? 'blocked' : covered ? 'covered' : 'visible', config.draw,
        delay === undefined ? undefined : Date.now() + delay);
    }
  }

  protected url(id: string): string {
    return this.content.assetUrl(this.context(), id);
  }

  /** Der Bildstapel ist ein Bild für Hilfstechnik. Die Namen der Ebenen beschreiben es. */
  protected stageLabel(face: Face): string {
    const labels = (face.layers ?? []).flatMap(layer => layer.label ? [layer.label] : []);
    return labels.length ? labels.join(', ') : 'Bild';
  }

  private readableWords(face:Face):string[]{
    return [
      ...(face.layers ?? []).flatMap(layer => layer.label ? [layer.label] : []),
      ...face.items.filter(item=>!item.hidden&&!!item.text).map(item=>this.narration.textFor(item.text,item.simple)),
    ].filter((line):line is string=>!!line?.trim());
  }
  protected canSpeak(face:Face):boolean{return !!face.sound || this.readableWords(face).length>0;}

  protected speak(face: Face): void {
    const words=this.readableWords(face);
    if (!words.length && !face.sound) return;
    this.narration.speak(words.join('. '), face.sound ? this.url(face.sound) : undefined);
  }

  protected uncover(): void {
    if (!this.destroy.destroyed && !this.menu.isOpen() && !this.doc.hidden && this.phase === 'covered') this.run.present('visible');
  }

}
