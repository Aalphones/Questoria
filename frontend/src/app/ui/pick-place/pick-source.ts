import { Directive, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';

import { PickPlace } from './pick-place';
import { EdgeDragScroll, DragPoint, startPointer, capturePointer, releasePointer, touchSlop } from './pointer-drag';

/** Wo der Finger aufgesetzt hat — Bezugspunkt für die Verschiebung beim Ziehen. */
interface DragStart {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly threshold:number;
}

/**
 * Macht ein Element zu einem Gegenstand, den das Kind aufheben kann. Gehört auf
 * einen `<button>` — der Tipp-Weg ist damit ohne Zutun tastaturbedienbar, und
 * das Ziehen kommt obendrauf.
 *
 * **Warum Pointer-Ereignisse und nicht die Ziehen-und-Ablegen-Schnittstelle des
 * Browsers:** Die greift auf Touch-Geräten nicht zuverlässig — und genau dort
 * wird gespielt. Pointer-Ereignisse behandeln Finger, Stift und Maus gleich.
 *
 * `touch-action: none` ist Pflicht und steht deshalb hier statt im Stylesheet
 * der Aufgabe: Ohne das reißt der Browser die Geste als Bildlauf an sich, und
 * der Gegenstand bleibt liegen, während die Seite wegrutscht.
 */
@Directive({
  selector: '[qstPickSource]',
  host: {
    '[style.touch-action]': "qstPickDragEnabled() ? 'none' : 'manipulation'",
    '[style.translate]': 'dragTranslate()',
    '[class.pick-source--dragging]': 'isDragging()',
    '[class.pick-source--selected]': 'isSelected()',
    '[attr.aria-pressed]': 'isSelected()',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel($event)',
    '(lostpointercapture)': 'onPointerCancel($event)',
    '(click)': 'onClick($event)',
  },
})
export class PickSource {
  private readonly pickPlace = inject(PickPlace);
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly autoScroll=new EdgeDragScroll();
  constructor(){inject(DestroyRef).onDestroy(()=>this.endGesture());}

  /** Die id des Gegenstands — dieselbe, die das Ziel später gemeldet bekommt. */
  readonly itemId = input.required<string>({ alias: 'qstPickSource' });
  readonly qstPickDragEnabled=input(true);

  private readonly dragStart = signal<DragStart | null>(null);
  private readonly dragOffset = signal<{ readonly x: number; readonly y: number } | null>(null);

  /**
   * Merkt sich, dass die gerade beendete Geste ein Ziehen war. Der Browser
   * schickt nach jedem `pointerup` noch ein `click` hinterher — ohne diese
   * Sperre würde ein abgelegter Gegenstand direkt danach wieder aufgehoben.
   */
  private suppressNextClick = false;

  protected readonly isSelected = computed<boolean>(
    () => this.pickPlace.selectedItemId() === this.itemId(),
  );

  protected readonly isDragging = computed<boolean>(
    () => this.pickPlace.draggedItemId() === this.itemId(),
  );

  /** Der Gegenstand klebt am Finger, statt dass ein Geisterbild durch die Seite reist. */
  protected readonly dragTranslate = computed<string | null>(() => {
    const offset = this.dragOffset();

    return offset === null ? null : `${offset.x}px ${offset.y}px`;
  });

  protected onPointerDown(event: PointerEvent): void {
    if(!this.qstPickDragEnabled()){if(startPointer(event))this.suppressNextClick=false;return;}
    if(!startPointer(event)||!this.pickPlace.beginPointer(event.pointerId,this.itemId())){
      // A second finger can never take the item from the first.
      if(!this.dragStart())this.suppressNextClick=true;
      return;
    }
    this.suppressNextClick = false;
    this.dragStart.set({
      pointerId:event.pointerId,clientX:event.clientX,clientY:event.clientY,
      threshold:touchSlop(event.pointerType),
    });
    if(!capturePointer(this.hostElement.nativeElement,event.pointerId)){this.suppressNextClick=true;this.endGesture();}
  }

  private update(point:DragPoint):void {
    const start=this.dragStart();
    if(!start)return;
    const delta=this.autoScroll.delta;
    this.dragOffset.set({x:point.x-start.clientX+delta.x,y:point.y-start.clientY+delta.y});
    this.pickPlace.hoveredTargetId.set(this.pickPlace.targetIdAt(point.x,point.y));
  }

  protected onPointerMove(event: PointerEvent): void {
    const start=this.dragStart();
    if(!start||start.pointerId!==event.pointerId||!this.pickPlace.ownsPointer(event.pointerId,this.itemId()))return;
    const point={x:event.clientX,y:event.clientY};
    if(!this.isDragging()){
      if(Math.hypot(point.x-start.clientX,point.y-start.clientY)<start.threshold)return;
      this.pickPlace.draggedItemId.set(this.itemId());
      this.autoScroll.begin(this.hostElement.nativeElement,p=>this.update(p));
    }
    this.autoScroll.move(point);
    this.update(point);
  }

  protected onPointerUp(event: PointerEvent): void {
    if(this.dragStart()?.pointerId!==event.pointerId)return;
    // Some mobile browsers deliver a final release position without prior move.
    this.onPointerMove(event);
    const wasDragging=this.isDragging();
    const targetId=wasDragging?this.pickPlace.targetIdAt(event.clientX,event.clientY):null;
    this.endGesture();
    if(!wasDragging)return;
    this.suppressNextClick=true;
    if(targetId!==null)this.pickPlace.place(targetId,this.itemId());
  }

  protected onPointerCancel(event:PointerEvent):void {
    if(this.dragStart()?.pointerId!==event.pointerId)return;
    this.suppressNextClick=true;
    this.endGesture();
  }

  protected onClick(event:MouseEvent):void {
    if(event.detail>0&&(this.suppressNextClick||this.pickPlace.pointerActive||('isPrimary' in event&&!(event as PointerEvent).isPrimary))){
      this.suppressNextClick=false;
      return;
    }
    this.pickPlace.toggleSelection(this.itemId());
  }

  /** Setzt alles zurück, was nur während einer Geste gilt — der Gegenstand springt zurück. */
  private endGesture(): void {
    const start=this.dragStart();
    this.dragStart.set(null);
    this.dragOffset.set(null);
    this.autoScroll.stop();
    if(start){
      this.pickPlace.endPointer(start.pointerId,this.itemId());
      releasePointer(this.hostElement.nativeElement,start.pointerId);
    }
  }
}
