import {MotionPresenter} from '../../services/motion/motion-presenter';
import type {MotionCatalog} from '../../services/motion/motion';
import { DOCUMENT } from '@angular/common';
import { VisibleDelay, rewardDwellMs, rewardSummaryReady } from './visible-delay';
import { NarrationService } from '../../services/narration.service';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, effect, inject, input, output, signal } from '@angular/core';
import { pulseHaptic } from '../../services/haptics';
import { GameSound } from '../../services/game-sound.service';
import {bindGamepadFocus} from '../../features/events/scene-media/gamepad-focus';
import { StagePause } from '../../features/episode/stage-pause';
import { CARD_FOIL_IDLE, CARD_FOIL_OPEN, CardFoil } from '../card-foil/card-foil';
import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

export type RewardPresentation = 'chest' | 'booster' | 'spotlight';

export interface RewardTile {
  readonly key: string;
  readonly name: string;
  readonly amount: string;
  readonly imageUrl: string | null;
  readonly card?: boolean;
}

/** Pure presentation of an existing grant. Emits intent, never calculates or books rewards. */
@Component({
  selector: 'qst-reward-stage',
  imports: [ReadAloudButton,MotionPresenter,CardFoil],
  templateUrl: './reward-stage.html',
  styleUrl: './reward-stage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RewardStage {
  private readonly sound = inject(GameSound);
  private readonly pause = inject(StagePause, { optional: true });
  private readonly doc=inject(DOCUMENT);
  private readonly narration=inject(NarrationService);
  private readonly hidden=signal(this.doc.hidden);
  protected readonly paused = computed(() => this.hidden() || (this.pause?.isOpen() ?? false));
  private skipChestClick = false;
  private tearStart: { id: number; x: number; y: number } | null = null;
  readonly presentation = input.required<RewardPresentation>();
  readonly tiles = input.required<readonly RewardTile[]>();
  readonly ready = input(true);
  readonly loading = input(false);
  readonly preview = input(false);
  readonly motionId = input<string|undefined>();
  readonly motionCatalog = input<MotionCatalog|undefined>();
  protected readonly cardMotion=computed(()=>[CARD_FOIL_OPEN,CARD_FOIL_IDLE].includes(this.motionId()??'')?undefined:this.motionId());
  /** Overflow/achievement notices on the map get a little longer. */
  readonly dwellMs=input(1800);
  readonly opened = output<void>();
  readonly finished = output<void>();

  protected readonly opening = signal(false);
  protected readonly animationDone = signal(false);
  protected readonly revealed = signal(false);
  protected readonly index = signal(0);
  protected readonly all = signal(false);
  private readonly imageSettled=signal<ReadonlySet<string>>(new Set());
  private readonly imageFailed=signal<ReadonlySet<string>>(new Set());
  private readonly imageWaitExpired=signal(false);
  protected readonly flipWaitExpired=signal(false);
  private readonly emitted=signal(false);
  protected readonly isOpen = computed(() => this.opening() || this.presentation() === 'spotlight');
  protected readonly rewardText = computed(() => this.tiles().map((tile) => tile.name + ' ' + tile.amount).join('. '));
  protected readonly cards = computed(() => this.tiles().filter((tile) => tile.card));
  protected readonly current = computed(() => this.cards()[this.index()]);
  protected readonly canReveal = computed(() => this.ready() && !this.loading() && (this.animationDone() || this.presentation() === 'spotlight'));
  protected readonly summary = computed(() => rewardSummaryReady(this.isOpen(),this.canReveal(),this.presentation(),this.all(),this.cards().length));

  protected readonly finalRevealed=computed(()=>this.revealed()&&!!this.current()&&this.index()+1>=this.cards().length);
  private readonly flipReady=computed(()=>{const card=this.current();return !card?.imageUrl||this.flipWaitExpired()||this.imageSettled().has(this.imageKey(card));});
  private readonly imagesReady=computed(()=>this.imageWaitExpired()||this.tiles().every(t=>!t.imageUrl||this.imageSettled().has(this.imageKey(t))));
  private readonly reading=computed(()=>!!this.rewardText()&&this.narration.spokenLine()?.text===this.rewardText());
  private readonly openingDelay=new VisibleDelay(()=>{if(this.paused())return false;this.animationDone.set(true);return true;});
  private readonly flipDelay=new VisibleDelay(()=>{
    if(this.paused()||!this.revealed()||!this.flipReady())return false;
    if(this.finalRevealed())this.all.set(true);else {this.revealed.set(false);this.index.update(i=>i+1);}
    return true;
  });
  private readonly flipImageDelay=new VisibleDelay(()=>{if(this.paused()||!this.revealed())return false;this.flipWaitExpired.set(true);return true;});
  private readonly imageDelay=new VisibleDelay(()=>{if(this.paused()||!this.summary())return false;this.imageWaitExpired.set(true);return true;});
  private readonly finishDelay=new VisibleDelay(()=>{
    if(this.emitted())return true;
    if(!this.summary()||this.paused()||this.reading())return false;
    this.emitted.set(true);this.finished.emit();return true;
  });

  constructor() {
    const detach=bindGamepadFocus(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,()=>this.paused());
    const visibility=()=>{this.hidden.set(this.doc.hidden);if(this.doc.hidden)this.cancelTear();};
    effect(()=>{if(this.paused())this.cancelTear();});
    this.doc.addEventListener('visibilitychange',visibility);
    inject(DestroyRef).onDestroy(()=>{
      detach();this.doc.removeEventListener('visibilitychange',visibility);
      for(const timer of [this.openingDelay,this.flipDelay,this.flipImageDelay,this.imageDelay,this.finishDelay])timer.destroy();
    });
    this.imageDelay.reset(3500);
    // Pause effects consume elapsed visible time, not the entire dwell again.
    effect(cleanup=>{
      if(!this.opening()||this.animationDone()||this.paused())return;
      this.openingDelay.resume();cleanup(()=>this.openingDelay.pause());
    });
    effect(cleanup=>{
      if(!this.revealed()||this.all()||this.paused()||!this.flipReady())return;
      this.flipDelay.resume();cleanup(()=>this.flipDelay.pause());
    });
    effect(cleanup=>{
      if(!this.revealed()||this.all()||this.paused()||this.flipReady())return;
      this.flipImageDelay.resume();cleanup(()=>this.flipImageDelay.pause());
    });
    effect(cleanup=>{
      if(!this.summary()||this.imagesReady()||this.paused())return;
      this.imageDelay.resume();cleanup(()=>this.imageDelay.pause());
    });
    // The timer is armed once after the actual loot becomes visible. Rules
    // and slow/cached images cannot make a blank screen auto-complete.
    let armed=false;
    effect(cleanup=>{
      if(!this.summary()||!this.imagesReady()||this.emitted()||this.paused()||this.reading())return;
      if(!armed){this.finishDelay.reset(rewardDwellMs(this.dwellMs(),this.tiles().length));armed=true;}
      this.finishDelay.resume();cleanup(()=>this.finishDelay.pause());
    });
  }

  private imageKey(tile:RewardTile):string{return tile.key+'|'+(tile.imageUrl??'');}
  protected hasImage(tile:RewardTile):boolean{return !!tile.imageUrl&&!this.imageFailed().has(this.imageKey(tile))&&(!this.imageWaitExpired()||this.imageSettled().has(this.imageKey(tile)));}
  protected hasFlipImage(tile:RewardTile):boolean{return this.hasImage(tile)&&(!this.flipWaitExpired()||this.imageSettled().has(this.imageKey(tile)));}
  protected settleImage(tile:RewardTile,failed=false):void{
    const key=this.imageKey(tile);
    this.imageSettled.update(keys=>new Set([...keys,key]));
    if(failed)this.imageFailed.update(keys=>new Set([...keys,key]));
  }

  protected open(): void {
    if (this.opening() || this.loading() || this.paused()) return;
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.openingDelay.reset(reduced ? 0 : 650);
    this.opening.set(true);
    this.sound.play('collect');
    pulseHaptic(18);
    this.opened.emit();
  }

  protected startTear(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.opening() || this.paused() || this.tearStart) return;
    this.tearStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.skipChestClick=false;
    try {(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);} catch { /* native click fallback */ }
  }

  protected endTear(event: PointerEvent): void {
    const start = this.tearStart;
    if (start?.id !== event.pointerId) return;
    this.tearStart = null;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 24) this.open();
  }

  protected endChestTap(event: PointerEvent): void {
    const start=this.tearStart;
    if (start?.id!==event.pointerId) return;
    this.tearStart=null;
    this.skipChestClick=Math.hypot(event.clientX-start.x,event.clientY-start.y)>24;
    if (!this.skipChestClick) this.open();
  }

  protected chestClick(event: MouseEvent): void {
    if (event.detail === 0 || !this.skipChestClick) this.open();
    this.skipChestClick=false;
  }

  protected cancelTear(event?:PointerEvent): void {
    if(!this.tearStart||event&&this.tearStart.id!==event.pointerId)return;
    this.skipChestClick=true;
    this.tearStart = null;
  }

  protected flip(): void {
    if (!this.ready() || !this.current() || this.revealed() || this.paused()) return;
    this.flipWaitExpired.set(false);this.flipImageDelay.reset(3500);this.flipDelay.reset(1200);
    this.revealed.set(true);
    this.sound.play('collect');
    pulseHaptic(18);
  }

}
