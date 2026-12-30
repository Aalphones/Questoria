import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { GestureConfig } from '../../../models/gesture.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { GestureTrace } from './gesture-trace';

@Component({
  selector: 'qst-gesture',
  imports: [GestureTrace],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (cast()) {
      <div class="magic" [style.left.%]="(config().effect.x ?? .5) * 100"
        [style.top.%]="(config().effect.y ?? .5) * 100">
        @if (sprite(); as url) { <img [src]="url" alt="" /> }
      </div>
    } @else {
      <qst-gesture-trace [spell]="config()" (attempted)="recordAttempt()" (casted)="apply()" />
    }
    @if (cast()) { <p class="notice" role="status">Zauber gewirkt!</p> }
  `,
  styles: `
    :host { position: relative; display: grid; place-items: center; overflow: hidden; }
    qst-gesture-trace { position: relative; z-index: 1; }
    .magic { position: absolute; transform: translate(-50%,-50%); width: min(45vw, 60dvh); aspect-ratio: 1;
      display: grid; place-items: center; background: radial-gradient(circle,#fffbd8 0%,#ffb84d88 35%,transparent 72%); }
    .magic img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .notice { align-self: end; padding: .5rem 1rem; color: #fff9e0; background: #173442; border-radius: 1rem; }
  `,
  host: { class: 'episode-stage-fill' },
})
export class Gesture {
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  private readonly destroy = inject(DestroyRef);
  readonly config = input.required<GestureConfig>();
  readonly context = input.required<EventContext>();
  protected readonly cast = signal(false);
  protected readonly attempts = signal(0);

  constructor() {
    this.run.trackInteraction({ magicCast: this.cast, spellAttempts: this.attempts });
    if (this.cast()) this.finishLater();
  }

  protected sprite(): string | null {
    const effect = this.config().effect;
    return effect.kind === 'reveal' ? this.content.assetUrl(this.context(), effect.sprite) : null;
  }

  protected recordAttempt(): void { this.attempts.update(n => n + 1); }

  protected apply(): void {
    if (this.cast()) return;
    this.cast.set(true);
    this.sound.play(this.config().sound ?? 'gate_right');
    this.finishLater();
  }

  private finishLater(): void {
    const timer = setTimeout(() => this.finish({ kind: 'story', spell: { id: this.config().id, attempts: Math.max(1,this.attempts()) } }), 1200);
    this.destroy.onDestroy(() => clearTimeout(timer));
  }
}
