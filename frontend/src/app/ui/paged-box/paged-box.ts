import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';

import { RoundButton } from '../round-button/round-button';

/**
 * Zeigt Inhalt ohne Rollbalken: Passt er nicht in die Fläche, wird er in Seiten zum Blättern geteilt.
 * Braucht eine Höhe von außen. Was unten fest stehen soll, trägt das Attribut `pagedFooter`.
 */
@Component({
  selector: 'qst-paged-box',
  imports: [RoundButton],
  templateUrl: './paged-box.html',
  styleUrl: './paged-box.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagedBox {
  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
  private readonly flow = viewChild.required<ElementRef<HTMLElement>>('flow');

  protected readonly pageCount = signal(1);
  private readonly wanted = signal(0);
  protected readonly page = computed<number>(() => Math.min(this.wanted(), this.pageCount() - 1));

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      // Die Fläche ändert sich mit Fenster und Fußzeile, der Inhalt mit neuen Zeilen und nachgeladenen Schriften.
      const size = new ResizeObserver(() => this.split());
      size.observe(this.view().nativeElement);
      const content = new MutationObserver(() => this.split());
      content.observe(this.flow().nativeElement, { childList: true, characterData: true, subtree: true });
      void document.fonts.ready.then(() => this.split());
      destroy.onDestroy(() => {
        size.disconnect();
        content.disconnect();
      });
    });
  }

  protected turn(step: number): void {
    this.wanted.set(this.page() + step);
    this.split();
  }

  private split(): void {
    const view = this.view().nativeElement;
    const flow = this.flow().nativeElement;
    if (!view.isConnected) return;

    // Erst ungeteilt messen: Nur was nicht passt, bekommt Spalten.
    flow.classList.remove('paged-box__flow--paged');
    flow.style.columnWidth = '';
    flow.style.translate = '';
    if (flow.offsetHeight <= view.clientHeight) {
      this.pageCount.set(1);
      return;
    }

    flow.classList.add('paged-box__flow--paged');
    flow.style.columnWidth = `${view.clientWidth}px`;
    const gap = parseFloat(getComputedStyle(flow).columnGap) || 0;
    const step = view.clientWidth + gap;
    this.pageCount.set(Math.max(1, Math.round((flow.scrollWidth + gap) / step)));
    flow.style.translate = `${-this.page() * step}px`;
  }
}
