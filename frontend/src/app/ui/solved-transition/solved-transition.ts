import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { NarrationService } from '../../services/narration.service';
import { VisibleDelay } from '../reward-stage/visible-delay';
import { StagePause } from '../../features/episode/stage-pause';

/** One common success transition. It never completes an unfinished puzzle,
 * advances a free-play activity, or fires twice for the same solved state. */
@Component({
  selector:'qst-solved-transition',
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`@if(solved() && badge()) {
    <div class="success" [class.paused]="paused()">
      <span class="badge" aria-hidden="true">✓</span>
      <span class="visually-hidden" role="status">Geschafft!</span>
    </div>
  }`,
  styles:[`
    :host {position:absolute;inset:0;pointer-events:none;z-index:7;display:block;}
    .success {position:absolute;inset:0;display:grid;place-items:center;}
    .badge {translate:0 var(--qst-success-shift-y,0px);}
    .badge {display:grid;place-items:center;width:clamp(64px,18vmin,120px);aspect-ratio:1;border-radius:50%;
      color:#fff9dc;background:#327b55;border:4px solid #f6e1a3;font-size:clamp(2rem,10vmin,4rem);font-weight:900;
      box-shadow:0 0 0 7px #ffe4a655,0 .3rem 1rem #0005;
      animation:solved-pop .85s cubic-bezier(.16,.85,.25,1) both;}
    .paused .badge {animation-play-state:paused;}
    @keyframes solved-pop {0%{scale:.45;opacity:0;}25%{scale:1.13;opacity:1;}45%,80%{scale:1;opacity:1;}100%{scale:.96;opacity:0;}}
    @media(prefers-reduced-motion:reduce){.badge{animation:none;}}
  `],
})
export class SolvedTransition {
  readonly solved=input.required<boolean>();
  readonly blocked=input(false);
  readonly delayMs=input(850);
  readonly badge=input(true);
  readonly completed=output<void>();
  private readonly pause=inject(StagePause,{optional:true});
  private readonly doc=inject(DOCUMENT);
  private readonly narration=inject(NarrationService,{optional:true});
  private readonly hidden=signal(this.doc.hidden);
  protected readonly paused=()=>this.hidden() || this.blocked() || (this.pause?.isOpen() ?? false);
  private emitted=false;
  private armed=false;
  private readonly dwell=new VisibleDelay(()=>{
    if(this.emitted)return true;
    if(!this.solved()||this.paused()||this.narration?.spokenLine())return false;
    this.emitted=true;this.completed.emit();return true;
  });
  constructor(){
    const visibility=()=>this.hidden.set(this.doc.hidden);
    this.doc.addEventListener('visibilitychange',visibility);
    inject(DestroyRef).onDestroy(()=>{this.doc.removeEventListener('visibilitychange',visibility);this.dwell.destroy();});
    effect(cleanup=>{
      if(!this.solved()){
        this.emitted=false;this.armed=false;this.dwell.pause();
        return;
      }
      if(this.emitted)return;
      if(!this.armed){this.dwell.reset(Math.max(850,this.delayMs()));this.armed=true;}
      if(this.paused()||this.narration?.spokenLine())return;
      this.dwell.resume();cleanup(()=>this.dwell.pause());
    });
  }
}
