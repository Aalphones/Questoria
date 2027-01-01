import { learningControls } from '../learning-controls';
import {frameImage,skinInk} from '../../../ui/learning-skin/learning-skin';
import { learningHaptic } from '../learning-haptic';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

import { NumberLineConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { GameSound } from '../../../services/game-sound.service';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { EdgeDragScroll, DragPoint, startPointer, capturePointer, releasePointer, railIndex,touchSlop } from '../../../ui/pick-place/pointer-drag';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { LearningTracker } from '../../episode/learning-tracker';
import { appendLearningAttempt, type LearningAttempt } from '../../../services/learning-attempt';
import { questionAudioUrlOf } from '../question-audio';
import { FieldState, NumberFieldView, fieldValues, isLabelled, numberLineLayout } from './number-line.types';

/** Wie lange ein falsch getroffenes Feld rot bleibt, bevor es wieder aufgeht. */
const WRONG_FEEDBACK_MS = 900;

/**
 * Eventtyp `number_line`: Spielstein über ein diskretes Raster bewegen oder Feld direkt wählen.
 *
 * **Diskrete Rastpunkte statt Feinmotorikprüfung**: Für Klasse 1 wäre
 * millimetergenaues Ziehen auf einer Linie eine Feinmotorik-Prüfung statt einer
 * Rechenaufgabe. Jedes Feld ist ein eigener Knopf — damit ist der Strahl ohne
 * Zutun mit der Tastatur bedienbar; zusätzlich rastet der Schieberegler auf denselben Feldern ein.
 *
 * Ein Fehlgriff ist kein Sackgassen-Ende — das Feld geht wieder auf. Für den
 * Stern zählt der erste Versuch (ADR-014).
 */
@Component({
  selector: 'qst-number-line',
  imports: [TaskCard],
  templateUrl: './number-line.html',
  styleUrl: './number-line.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NumberLine {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly railScroll=new EdgeDragScroll();
  private railPointer:{id:number;source:HTMLElement;x:number;y:number;threshold:number;original:number|null}|null=null;
  protected readonly railDragging=signal(false);
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish();
  private readonly learning=inject(LearningTracker);
  private readonly attempts=signal<readonly LearningAttempt[]>([]);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<NumberLineConfig>();
  /** Wird von jeder Aufgabe gefüllt; der Zahlenstrahl hat keine eigenen Bilddateien. */
  readonly context = input.required<EventContext>();

  /** Das getroffene Feld — gesetzt, sobald die Zahl stimmt. */
  private readonly foundValue = signal<number | null>(null);
  /** Das zuletzt falsch getippte Feld, solange die Rückmeldung steht. */
  private readonly wrongValue = signal<number | null>(null);
  protected readonly markerWrong=computed(()=>this.wrongValue()!==null);
  private readonly mistakeCount = signal(0);

  private wrongTimeout: ReturnType<typeof setTimeout> | undefined;

  protected readonly frameArt=computed(()=>frameImage(this.config().ui_skin,id=>this.content.assetUrl(this.context(),id)));
  protected readonly ink=computed(()=>skinInk(this.config().ui_skin));
  protected readonly cursor = signal<number | null>(null);
  protected readonly cursorIndex = computed(() => {
    const values = fieldValues(this.config());
    const picked = this.foundValue() ?? this.cursor();
    return picked === null ? 0 : Math.max(0, values.indexOf(picked));
  });
  protected readonly cursorPercent = computed(() => this.fields().length <= 1 ? 50 : 100 * (this.cursorIndex() + .5) / this.fields().length);
  protected readonly solved = computed<boolean>(() => this.foundValue() !== null);

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  protected readonly fields = computed<readonly NumberFieldView[]>(() => {
    const config = this.config();
    const values = fieldValues(config);
    const found = this.foundValue();
    const wrong = this.wrongValue();

    return values.map((value: number, index: number) => {
      const state = fieldStateFor(value, found, wrong);

      return {
        value,
        label: isLabelled(config, index, values.length) ? String(value) : null,
        state,
        locked: found !== null,
      };
    });
  });

  protected readonly layout=computed(()=>numberLineLayout(this.fields()));

  protected readonly notice = computed<string | null>(() => {
    if (!this.solved()) {
      return this.mistakeCount() === 0 ? null : MISS_NOTICE;
    }

    return this.mistakeCount() === 0 ? 'Genau die richtige Zahl!' : 'Gefunden!';
  });

  /** Vor dieser Aufgabe abgeschlossene Aufgaben — daraus werden die Fortschrittspunkte. */

  constructor() {
    learningControls(()=>{if(!this.railPointer)return false;this.cursor.set(this.railPointer.original);this.endRail();return true;});
    this.run.trackInteraction({ foundValue: this.foundValue, mistakeCount: this.mistakeCount, learningAttempts:this.attempts, learningHelp:this.learning.answerHelp, learningHearing:this.narration.taskHearingState });
    this.destroyRef.onDestroy(() => {clearTimeout(this.wrongTimeout);this.endRail();});
  }

  protected moveMarker(event: Event): void {
    const index = (event.target as HTMLInputElement).valueAsNumber;
    const field = this.fields()[index];
    if (field && !this.solved()) {this.cursor.set(field.value);this.revealMarker();}
  }

  protected railDown(event:PointerEvent):void {
    if(this.solved()||this.railPointer||!startPointer(event))return;
    const source=event.currentTarget as HTMLElement;
    this.railPointer={id:event.pointerId,source,x:event.clientX,y:event.clientY,threshold:touchSlop(event.pointerType),original:this.cursor()};
    if(!capturePointer(source,event.pointerId)){this.endRail();return;}
    this.moveRail({x:event.clientX,y:event.clientY});
  }
  protected railMove(event:PointerEvent):void {
    const p=this.railPointer;
    if(p?.id!==event.pointerId)return;
    const point={x:event.clientX,y:event.clientY};
    if(!this.railDragging()){
      if(Math.hypot(point.x-p.x,point.y-p.y)<p.threshold)return;
      this.railDragging.set(true);
      this.railScroll.begin(p.source,p=>this.moveRail(p));
    }
    this.railScroll.move(point);this.moveRail(point);
  }
  private moveRail(point:DragPoint):void {
    const p=this.railPointer;
    if(!p)return;
    const rect=p.source.getBoundingClientRect();
    const field=this.fields()[railIndex(point.x,rect.left,rect.width,this.fields().length)];
    if(field)this.cursor.set(field.value);
  }
  protected railUp(event:PointerEvent):void {
    const pointer=this.railPointer;
    if(pointer?.id!==event.pointerId)return;
    const rect=pointer.source.getBoundingClientRect();
    const valid=event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top-pointer.threshold&&event.clientY<=rect.bottom+pointer.threshold;
    if(valid)this.moveRail({x:event.clientX,y:event.clientY});else this.cursor.set(pointer.original);
    this.endRail();
    if(valid)this.landMarker();
  }
  protected railCancel(event:PointerEvent):void{
    if(this.railPointer?.id===event.pointerId){this.cursor.set(this.railPointer.original);this.endRail();}
  }
  private endRail():void{
    const p=this.railPointer;this.railPointer=null;this.railDragging.set(false);this.railScroll.stop();
    if(p)releasePointer(p.source,p.id);
  }
  private revealMarker():void{
    const scroll=this.host.querySelector<HTMLElement>('.number-line__scroll');
    const rail=this.host.querySelector<HTMLElement>('.number-line__rail');
    if(!scroll||!rail||scroll.scrollWidth<=scroll.clientWidth)return;
    const bounds=rail.getBoundingClientRect();
    const x=bounds.width*this.cursorPercent()/100;
    const relative=bounds.left-scroll.getBoundingClientRect().left+x;
    const margin=28;
    if(relative<margin)scroll.scrollLeft+=relative-margin;
    else if(relative>scroll.clientWidth-margin)scroll.scrollLeft+=relative-scroll.clientWidth+margin;
  }
  protected landMarker(): void {
    this.pickField(this.fields()[this.cursorIndex()].value);
  }
  protected pickField(value: number,event?:MouseEvent): void {
    if (this.solved()||this.railPointer!==null||(typeof event?.button==='number'&&event.button!==0)) {
      return;
    }

    if(!fieldValues(this.config()).includes(value))return; // ignore non-field and cancelled gestures
    this.attempts.update(history=>appendLearningAttempt(history,{given:String(value),expected:String(this.config().target),
      correct:value===this.config().target,help:this.learning.answerHelp(),...this.narration.taskHearing(),
      occurredAt:new Date().toISOString(),durationMs:this.run.attemptDuration()},this.mistakeCount()));
    clearTimeout(this.wrongTimeout);
    this.wrongValue.set(null);
    this.cursor.set(value);

    if (value === this.config().target) {
      this.foundValue.set(value);
      this.sound.play('gate_right');this.haptic(24);

      return;
    }

    this.sound.play('gate_wrong');this.haptic(12);
    this.mistakeCount.update((count: number) => count + 1);
    this.wrongValue.set(value);

    this.wrongTimeout = setTimeout(() => this.wrongValue.set(null), WRONG_FEEDBACK_MS);
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.finishStep({ kind: 'scored', correctFirstTry: this.mistakeCount() === 0, retries: this.mistakeCount(),
      answer:[this.foundValue()!],learningEvidence:[],learningAttempts:this.attempts() });
  }
}

function fieldStateFor(value: number, found: number | null, wrong: number | null): FieldState {
  if (value === found) {
    return 'correct';
  }

  if (value === wrong) {
    return 'wrong';
  }

  return 'open';
}
