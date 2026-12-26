import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** Ab dieser Strecke ist es Ziehen und kein Klick. */
const DRAG_THRESHOLD = 8;

/**
 * Waagerechter Rollbereich, der auch mit der Maus gezogen und mit dem Rad bewegt wird. Mit dem
 * Finger rollt der Browser selbst.
 */
@Directive({
  selector: '[qstDragScroll]',
  host: {
    '(pointerdown)': 'start($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'end()',
    '(pointercancel)': 'end()',
    '(wheel)': 'wheel($event)',
    '(dragstart)': '$event.preventDefault()',
  },
})
export class DragScroll {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private origin: { readonly pointerId: number; readonly x: number; readonly left: number } | null = null;
  private isDragging = false;

  constructor() {
    // Vor den Knöpfen darin: Der Klick nach einem Ziehen wählt nichts.
    const swallow = (event: Event): void => {
      if (this.isDragging) {
        event.stopPropagation();
        event.preventDefault();
        this.isDragging = false;
      }
    };
    this.element.addEventListener('click', swallow, { capture: true });
    inject(DestroyRef).onDestroy(() => this.element.removeEventListener('click', swallow, { capture: true }));
  }

  protected start(event: PointerEvent): void {
    this.isDragging = false;
    if (event.pointerType === 'mouse' && event.button === 0) {
      this.origin = { pointerId: event.pointerId, x: event.clientX, left: this.element.scrollLeft };
    }
  }

  protected move(event: PointerEvent): void {
    if (this.origin?.pointerId !== event.pointerId) return;
    const distance = event.clientX - this.origin.x;
    if (!this.isDragging) {
      if (Math.abs(distance) < DRAG_THRESHOLD) return;
      this.isDragging = true;
      this.element.setPointerCapture(event.pointerId);
      // Während des Ziehens hielte das Einrasten die Fläche fest.
      this.element.style.scrollSnapType = 'none';
    }
    this.element.scrollLeft = this.origin.left - distance;
  }

  protected end(): void {
    this.origin = null;
    this.element.style.scrollSnapType = '';
  }

  protected wheel(event: WheelEvent): void {
    const isSideways = Math.abs(event.deltaX) >= Math.abs(event.deltaY);
    if (isSideways || this.element.scrollWidth <= this.element.clientWidth) return;
    event.preventDefault();
    this.element.scrollBy({ left: event.deltaY });
  }
}
