import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { flightImpact } from './cinema-camera';

/** Gentle visual cue for an authored fictional arrival, no live game physics. */
@Component({
  selector:'qst-cinema-impact',
  template:`
  @if (impact(); as fx) {
    <svg class="impact" aria-hidden="true" viewBox="0 0 100 100" [style.left.%]="fx.x" [style.top.%]="fx.y"
      [style.width.%]="fx.size" [style.opacity]="fx.opacity">
      @if (fx.effect==='ring') {
        <circle cx="50" cy="50" [attr.r]="9+35*fx.progress" stroke="#ffe8aa" stroke-width="2.5" fill="none"/>
        <circle cx="50" cy="50" [attr.r]="5+25*fx.progress" stroke="#fff4d6" stroke-width="1" fill="none"/>
      } @else {
        @if (fx.effect==='burst') {
          <circle cx="50" cy="50" [attr.r]="7+30*fx.progress" fill="#ffc870" fill-opacity=".26"/>
          <circle cx="50" cy="50" [attr.r]="7+29*fx.progress" stroke="#ffdf91" stroke-width="2" fill="none"/>
        }
        @for (angle of angles; track angle) {
          <g [attr.transform]="'translate(50 50) rotate('+angle+') translate(0 '+(-8-32*fx.progress)+')'">
            <path d="M 0 -5 L 1.5 -1.5 L 5 0 L 1.5 1.5 L 0 5 L -1.5 1.5 L -5 0 L -1.5 -1.5 Z" fill="#fff2b0"/>
          </g>
        }
      }
    </svg>
  }`,
  styles:[`:host{display:contents}.impact{position:absolute;aspect-ratio:1;overflow:visible;transform:translate(-50%,-50%);pointer-events:none;filter:drop-shadow(0 0 4px #ffbd65aa)}`],
  changeDetection:ChangeDetectionStrategy.OnPush,
})
export class CinemaImpact {
  readonly impact=input<ReturnType<typeof flightImpact>>();
  protected readonly angles=[0,45,90,135,180,225,270,315];
}
