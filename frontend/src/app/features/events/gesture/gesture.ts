import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { GestureConfig, GesturePoint } from '../../../models/gesture.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { GestureTrace } from './gesture-trace';
import { questionAudioUrlOf } from '../question-audio';

@Component({
  selector: 'qst-gesture',
  imports:[GestureTrace,SolvedTransition],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (cast()) {
      <svg class="spell-flight" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        @for (stroke of castPaths(); track $index) {
          <path class="spell-flight__trace" [attr.d]="stroke" pathLength="100"/>
        }
        <path class="spell-flight__line" [attr.d]="flightPath()" pathLength="100" />
        <circle class="spell-flight__orb" r="1.5" fill="#ffffdf">
          <animateMotion dur=".62s" fill="freeze" [attr.path]="flightPath()" />
        </circle>
      </svg>
      <div class="magic" [style.left.%]="(config().effect.x ?? .5) * 100"
        [style.top.%]="(config().effect.y ?? .5) * 100">
        <span class="magic__ring"></span><span class="magic__ring second"></span>
        @if (sprite(); as url) { <img [src]="url" alt="" /> }
      </div>
    } @else {
      <qst-gesture-trace [spell]="config()" [instructionAudioUrl]="instructionAudio()"
        [autoNarrate]="true" (attempted)="recordAttempt()" (casted)="apply($event)" />
    }
    @if (cast()) { <p class="notice" role="status">Zauber gewirkt!</p> }
    <qst-solved-transition [solved]="cast()" [badge]="false" [delayMs]="1750" (completed)="finishCast()" />
  `,
  styles: `
    :host { position: relative; display: grid; place-items: center; overflow: hidden; }
    qst-gesture-trace { position: absolute; inset: 0; z-index: 1; }
    .magic { position: absolute; transform: translate(-50%,-50%); width: min(45vw, 60dvh); aspect-ratio: 1;
      display: grid; place-items: center; background: radial-gradient(circle,#fffbd8 0%,#ffb84d88 35%,transparent 72%); }
    .magic { animation: magicReveal 1.35s .35s ease-out both; }
    .magic__ring { position:absolute; inset:24%; border:3px solid #fff3ae; border-radius:50%; animation: magicRing 1s .45s ease-out both; }
    .magic__ring.second { animation-delay:.62s; border-width:1px; }
    .spell-flight { position:absolute; inset:0; width:100%;height:100%;pointer-events:none; }
    .spell-flight__trace,.spell-flight__line { fill:none; stroke:#ffe5a0; stroke-linecap:round; stroke-linejoin:round; stroke-width:.65; filter:drop-shadow(0 0 2px #ffba39); }
    .spell-flight__trace { animation: traceFade .75s ease-out both; }
    .spell-flight__line { stroke-dasharray:100;animation:drawFlight .62s linear both; }
    .spell-flight__orb { filter:drop-shadow(0 0 2px #fff3a1); animation:orbFade .9s both; }
    @keyframes traceFade { 0%,30% { opacity:1; } to {opacity:0;} }
    @keyframes drawFlight { from{stroke-dashoffset:100;} to{stroke-dashoffset:0;opacity:.1;} }
    @keyframes orbFade { 0%,75% { opacity:1; } to{opacity:0;} }
    @keyframes magicReveal { 0% { opacity:0; scale:.3;} 30%{opacity:1;scale:1.12;} 65%,100% { opacity:1;scale:1;} }
    @keyframes magicRing { from {scale:.3;opacity:1;} to{scale:2.2;opacity:0;} }
    @media(prefers-reduced-motion:reduce) {
      .spell-flight,.magic__ring { display:none; }
      .magic { animation:none; }
    }
    .magic img { position:relative;max-width: 100%; max-height: 100%; object-fit: contain; }
    .notice { align-self: end; padding: .5rem 1rem; color: #fff9e0; background: #173442; border-radius: 1rem; }
  `,
  host: { class: 'episode-stage-fill' },
})
export class Gesture {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  readonly config = input.required<GestureConfig>();
  readonly context = input.required<EventContext>();
  protected readonly instructionAudio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly cast = signal(false);
  protected readonly attempts = signal(0);
  private readonly strokes = signal<readonly (readonly GesturePoint[])[]>([]);
  protected readonly castPaths = computed(() => this.strokes().map(stroke => toScenePath(stroke)));
  protected readonly flightPath = computed(() => {
    const stroke = this.strokes().at(-1);
    const point = stroke?.at(-1) ?? [50,50];
    const {x=.5,y=.5} = this.config().effect;
    return `M${point[0]} ${point[1]} Q${(point[0]+x*100)/2} ${Math.min(point[1],y*100)-12} ${x*100} ${y*100}`;
  });

  constructor() {
    this.run.trackInteraction({ magicCast: this.cast, spellAttempts: this.attempts });
  }

  protected sprite(): string | null {
    const effect = this.config().effect;
    return effect.kind === 'reveal' ? this.content.assetUrl(this.context(), effect.sprite) : null;
  }

  protected recordAttempt(): void { this.attempts.update(n => n + 1); }

  protected apply(strokes: readonly (readonly GesturePoint[])[]): void {
    if (this.cast()) return;
    const stage=this.host.getBoundingClientRect();
    const surface=this.host.querySelector('.spell__surface')?.getBoundingClientRect();
    this.strokes.set(strokes.map(stroke=>stroke.map(point=>scenePoint(point,stage,surface))));

    this.cast.set(true);
    this.sound.play(this.config().sound ?? 'gate_right');
  }

  protected finishCast():void {this.finish({kind:'story',spell:{id:this.config().id,attempts:Math.max(1,this.attempts())}});}
}

function scenePoint(point: GesturePoint,stage:DOMRect,surface?:DOMRect): GesturePoint {
  if(!surface || !stage.width || !stage.height)return [25+point[0]*50,25+point[1]*50];
  const size=Math.min(surface.width,surface.height);
  return [100*(surface.left-stage.left+(surface.width-size)/2+point[0]*size)/stage.width,
    100*(surface.top-stage.top+(surface.height-size)/2+point[1]*size)/stage.height];
}

function toScenePath(stroke: readonly GesturePoint[]): string {
  return stroke.map((point,index) => `${index === 0 ? 'M' : 'L'}${point.join(' ')}`).join(' ');
}
