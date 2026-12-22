import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

let nextPanelNumber = 0;

/**
 * Freiwilliges Infoelement neben einer Funktion: ein Knopf, der einen kurzen Erklärtext aufklappt.
 * Er ist per Touch und Tastatur erreichbar, der Text lässt sich vorlesen, und ohne Öffnen entsteht
 * keine Pflicht, ihn zu lesen. Escape schließt und gibt den Fokus an den Knopf zurück.
 */
@Component({
  selector: 'qst-info-hint',
  imports: [ReadAloudButton],
  templateUrl: './info-hint.html',
  styleUrl: './info-hint.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'close($event)' },
})
export class InfoHint {
  /** Wofür der Hinweis gilt, für Screenreader („Info zu Produktion“). */
  readonly topic = input.required<string>();
  readonly text = input.required<string>();

  protected readonly panelId = `info-hint-panel-${nextPanelNumber++}`;
  protected readonly isOpen = signal(false);

  private readonly toggleButton = viewChild<ElementRef<HTMLButtonElement>>('toggleButton');

  protected toggle(): void {
    this.isOpen.update((isOpen: boolean) => !isOpen);
  }

  protected close(event: Event): void {
    if (!this.isOpen()) return;
    // Ein umgebender Dialog würde sonst mitschließen.
    event.preventDefault();
    event.stopPropagation();
    this.isOpen.set(false);
    this.toggleButton()?.nativeElement.focus();
  }
}
