import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, afterNextRender, computed, inject, input } from '@angular/core';
import type { MissionData } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { MainButton } from '../../../ui/main-button/main-button';
import { EpisodeRun } from '../../episode/episode-run';
import type { DisplayData, Face } from './presentation';

@Component({
  selector: 'qst-data-step',
  imports: [MainButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-step.html',
  styleUrl: './data-step.scss',
})
export class DataStep implements OnInit {
  readonly config = input.required<MissionData | DisplayData>();
  readonly context = input.required<EventContext>();
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish();
  private readonly content = inject(ContentService);
  private readonly destroy = inject(DestroyRef);
  protected readonly narration = inject(NarrationService);
  protected readonly phase = this.run.cursor()?.phase;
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
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => {
      const face = this.face();
      if (!face) return;
      const element = host.nativeElement;
      (element.querySelector('button') ?? element.querySelector<HTMLElement>('[tabindex]'))?.focus();
      if (face.sound || this.narration.mode() === 'listen') this.speak(face);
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
    if (this.phase === 'covered' && trigger === 'delay') {
      const due = this.run.cursor()?.due ?? Date.now();
      const timer = setTimeout(() => this.uncover(), Math.max(0, due - Date.now()));
      this.destroy.onDestroy(() => clearTimeout(timer));
    } else if (!this.phase || this.phase === 'playing') {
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

  protected speak(face: Face): void {
    const words = [
      ...(face.layers ?? []).flatMap(layer => layer.label ? [layer.label] : []),
      ...face.items.map(item => item.hidden ? 'Verdeckt' : this.narration.textFor(item.text, item.simple)),
    ];
    if (!words.length && !face.sound) return;
    this.narration.speak(words.join('. '), face.sound ? this.url(face.sound) : undefined);
  }

  protected uncover(): void {
    if (!this.destroy.destroyed && this.phase === 'covered') this.run.present('visible');
  }

  protected next(): void {
    this.finish({ kind: 'story' });
  }
}
