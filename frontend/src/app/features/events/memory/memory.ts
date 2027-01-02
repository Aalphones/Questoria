import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { GameSound } from '../../../services/game-sound.service';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  OnInit,
  runInInjectionContext,
  effect,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import type { MemoryConfig } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { seededRandom, shuffle } from '../../../services/variation';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { StagePause } from '../../episode/stage-pause';
import { isMistake, memoryCards, memoryColumns, numberMemoryCards, initialNumberMemory, chooseNumberCard, closeNumberCards, readNumberMemorySave, validNumberMemory, memoryRepresentation, numberMemoryLayout } from './memory.types';
import type { MemoryCard } from './memory.types';

const CLOSE_DELAY_MS = 1200;

@Component({
  selector: 'qst-memory',
  imports: [TaskCard, ImageSlot],
  templateUrl: './memory.html',
  styleUrl: './memory.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Memory implements OnInit {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private stopSound?: () => void;
  private readonly content = inject(ContentService);
  protected readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly pause=inject(StagePause,{optional:true});

  readonly config = input.required<MemoryConfig>();
  readonly context = input.required<EventContext>();

  private readonly matched = signal<readonly number[]>([]);
  private readonly seen = signal<readonly number[]>([]);
  private readonly mistakes = signal(0);
  private readonly open = signal<readonly MemoryCard[]>([]);
  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly groupRaw=signal('');
  private readonly numberAssetsFailed=signal<ReadonlySet<string>>(new Set());
  protected readonly assetEpoch=signal(0);
  protected readonly backFailed=signal(false);
  protected readonly faceFailed=signal(false);
  private readonly hidden=signal(false);
  protected readonly numbers=computed(()=>this.config().number_groups);
  protected readonly groupSize=computed(()=>this.numbers()?.forms.length??2);
  protected readonly groupCount=computed(()=>this.numbers()?.values.length??this.config().pairs?.length??0);
  private readonly groupSeed=computed(()=>this.run.eventSeed()??0);
  protected readonly groupState=computed(()=>{
    const config=this.numbers();if(!config)return null;
    const raw=this.groupRaw();if(!raw)return initialNumberMemory(config,this.groupSeed());
    try{const state=readNumberMemorySave(raw);return validNumberMemory(state,config,this.groupSeed())?state:null;}catch{return null;}
  });
  protected readonly groupBlocked=computed(()=>!!this.numbers()&&(!this.groupState()||this.numberAssetsFailed().size>0));
  protected readonly currentMatched=computed(()=>this.numbers()?(this.groupState()?.matched??[]):this.matched());
  protected readonly openCards=computed(()=>this.numbers()?this.cards().filter(c=>this.groupState()?.open.includes(c.id)):this.open());
  protected readonly groupName=computed(()=>this.groupSize()===3?'Dreiergruppen':'Paare');


  protected readonly cards = linkedSignal(() =>
    shuffle(this.numbers()?numberMemoryCards(this.numbers()!):memoryCards(this.config().pairs??[]), seededRandom(this.run.eventSeed() ?? 0)),
  );
  protected readonly pairCount = computed(() => this.currentMatched().length);
  protected readonly comparing = computed(() => this.openCards().length === this.groupSize());
  protected readonly solved = computed(() => !this.groupBlocked()&&this.groupCount()>0&&this.currentMatched().length === this.groupCount());
  protected readonly questionText = computed(() => {
    const { question, question_simple } = this.config();
    return this.narration.textFor(question, question_simple);
  });
  protected readonly questionAudioUrl = computed(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );
  protected readonly notice = computed(() => {
    if (this.solved()) return this.numbers()?'Alle '+this.groupName()+' gefunden!':'Alle Paare gefunden!';
    if (this.comparing()) return this.numbers()?'Das passt noch nicht zusammen.':'Kein Paar.';
    return null;
  });

  private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('cardButton');
  protected readonly columns = signal(4);
  protected readonly numberCardSize=signal(88);
  protected readonly compactScroll=signal(false);
  protected readonly rows = computed(() => Math.ceil(this.cards().length / this.columns()));
  protected readonly activePosition = signal(0);

  constructor() {
    learningControls();
    this.destroyRef.onDestroy(()=>this.stopSound?.());
    const visibility=()=>this.hidden.set(document.hidden);
    document.addEventListener('visibilitychange',visibility);visibility();
    this.destroyRef.onDestroy(()=>document.removeEventListener('visibilitychange',visibility));
    // For numeric practice only, a full mismatched group stays revealed while
    // paused or hidden. An interrupted group restores and closes exactly once.
    effect(cleanup=>{
      const cfg=this.numbers(),state=this.groupState();
      if(!cfg||!state||state.open.length!==cfg.forms.length||this.pause?.isOpen()||this.hidden())return;
      const captured=this.groupRaw();
      const timer=setTimeout(()=>{if(this.groupRaw()===captured)this.groupRaw.set(JSON.stringify(closeNumberCards(cfg,state)));},CLOSE_DELAY_MS);
      cleanup(()=>clearTimeout(timer));
    });
    afterNextRender(() => {
      const board = this.board().nativeElement;
      const observer = new ResizeObserver(() => {
        const style = getComputedStyle(board);
        const minWidth = Number.parseFloat(style.getPropertyValue('--memory-card-min'));
        const gap=Number.parseFloat(style.columnGap)||6;
        const width=board.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0);
        const height=board.clientHeight-(parseFloat(style.paddingTop)||0)-(parseFloat(style.paddingBottom)||0);
        const count=this.cards().length;
        if(this.numbers()){
          const layout=numberMemoryLayout(count,width,height,gap,minWidth||76);
          this.columns.set(layout.columns);this.numberCardSize.set(layout.size);
          this.compactScroll.set(layout.columns*layout.size+(layout.columns-1)*gap>width+1||
            layout.rows*layout.size+(layout.rows-1)*gap>height+1);
        }else{
          const columns=memoryColumns(count,width,height,gap,minWidth);
          this.columns.set(columns);
          const rows=Math.ceil(count/columns);
          this.compactScroll.set(rows*44+(rows-1)*gap>height+1);
        }
      });
      observer.observe(board);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.closeTimer));
  }

  protected isMatched(card: MemoryCard): boolean {
    return this.currentMatched().includes(card.pairNumber);
  }

  protected isOpen(card: MemoryCard): boolean {
    return this.isMatched(card) || this.openCards().some((openCard: MemoryCard) => openCard.id === card.id);
  }

  protected pictureOnly(card: MemoryCard): boolean {
    if(this.numbers())return false;
    const pair = this.config().pairs?.[card.pairNumber-1];
    return !!card.image && !!pair?.first_image && pair.first_image === (pair.second_image ?? pair.first_image) &&
      (pair.second ?? pair.first) === pair.first;
  }
  protected cardLabel(card: MemoryCard, position: number): string {
    if (!this.isOpen(card)) return `Karte ${position + 1}, verdeckt`;
    const face = card.form==='digit'?'Ziffer '+card.value:card.form==='quantity'?'Menge '+card.value:card.form==='fingers'?'Fingerbild '+card.value:card.text || 'Bild';
    return this.isMatched(card) ? face+(card.form?', gefunden':', gefunden als Paar '+card.pairNumber) : face;
  }

  ngOnInit():void{
    // Inputs and pinned seed are present before first render. Track exactly
    // the old legacy keys for old games, and one versioned field for groups.
    runInInjectionContext(this.injector,()=>{
      if(this.numbers()){
        this.groupRaw.set(JSON.stringify(initialNumberMemory(this.numbers()!,this.groupSeed())));
        this.run.trackInteraction({memoryGroups:this.groupRaw});
      }else this.run.trackInteraction({matched:this.matched,seen:this.seen,mistakes:this.mistakes});
    });
  }
  protected representation(card:MemoryCard){return memoryRepresentation(card.value??0);}
  protected tokens(n:number):readonly number[]{return Array.from({length:n},(_,i)=>i);}
  protected fingerImage(n:number):string|undefined{return this.numbers()?.finger_assets?.[n-1];}
  protected failedArt(id:string):void{this.numberAssetsFailed.update(previous=>new Set([...previous,id]));}
  protected retryImages():void{this.numberAssetsFailed.set(new Set());this.backFailed.set(false);this.faceFailed.set(false);this.assetEpoch.update(n=>n+1);}
  protected resetGroup():void{
    const cfg=this.numbers();
    if(!cfg||this.numberAssetsFailed().size)return;
    this.groupRaw.set(JSON.stringify(initialNumberMemory(cfg,this.groupSeed())));
  }
  private turnNumber(card:MemoryCard):void{
    const cfg=this.numbers(),state=this.groupState();
    if(!cfg||!state||this.groupBlocked()||this.pause?.isOpen()||this.hidden())return;
    const next=chooseNumberCard(cfg,state,card.id);if(next===state)return;
    this.groupRaw.set(JSON.stringify(next));
    if(next.matched.length>state.matched.length){this.sound.play('collect');this.haptic(26);}
    else if(next.open.length===cfg.forms.length){this.sound.play('gate_wrong');this.haptic(12);}
    else this.haptic(10);
    if(this.config().speak_cards&&card.value!==undefined){
      this.narration.markAssisted();this.narration.speak(String(card.value));
    }
  }

  protected imageUrl(image: string): string {
    return this.content.assetUrl(this.context(), image);
  }

  protected turn(card: MemoryCard): void {
    if(this.numbers()){this.turnNumber(card);return;}
    if (this.comparing() && !this.isOpen(card)) return;
    if (this.isOpen(card)) {if(card.sound_asset_id){this.stopSound?.();this.stopSound=this.sound.playFile(this.imageUrl(card.sound_asset_id),true);}return;}
    const open = this.open();
    const first = open.length === 1 ? open[0] : undefined;
    clearTimeout(this.closeTimer);

    const seen = this.seen();
    if (!seen.includes(card.id)) this.seen.set([...seen, card.id]);
    if(card.sound_asset_id){this.stopSound?.();this.stopSound=this.sound.playFile(this.imageUrl(card.sound_asset_id),true);}
    if (this.config().speak_cards && card.text) {
      this.narration.markAssisted();
      this.narration.speak(card.text);
    }

    if (first === undefined) {
      this.open.set([card]);this.haptic(10);
    } else if (first.partnerId === card.id) {
      this.open.set([]);
      this.matched.update((matched: readonly number[]) => [...matched, card.pairNumber]);
      this.sound.play('collect');this.haptic(26);
    } else {
      this.sound.play('gate_wrong');this.haptic(12);
      if (isMistake(first, card, seen)) this.mistakes.update((count: number) => count + 1);
      this.open.set([first, card]);
      this.closeTimer = setTimeout(() => this.open.set([]), CLOSE_DELAY_MS);
    }
  }

  protected moveFocus(event: KeyboardEvent, position: number): void {
    const columns = this.columns();
    const delta=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:event.key==='ArrowUp'?-columns:event.key==='ArrowDown'?columns:0;
    if(!delta)return;
    const cards=this.cards();
    let next=position+delta;
    while(next>=0&&next<cards.length){
      if(Math.abs(delta)===1&&Math.floor(next/columns)!==Math.floor(position/columns))return;
      if(!this.isMatched(cards[next])&&(!this.comparing()||this.isOpen(cards[next]))){
        this.buttons()[next]?.nativeElement.focus();
        event.preventDefault();return;
      }
      next+=delta;
    }

  }

  protected finish(): void {
    if (!this.solved()) return;
    this.stopSound?.();
    this.narration.stop();
    if(this.numbers()){this.finishStep({kind:'story'});return;}
    this.finishStep({
      kind: 'scored',
      answer: this.matched(),
      correctFirstTry: this.mistakes() <= Math.floor((this.config().pairs?.length??0) / 2),
      retries: this.mistakes(),
    });
  }
}
