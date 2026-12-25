import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import type { IdeaAction, IdeaRow } from '../../../services/idea.rules';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { Price } from '../price/price';

/** Alle Ideen als Karten, je Kategorie eine Reihe zum Wischen. */
@Component({
  selector: 'qst-idea-board',
  imports: [Icon, ImageSlot, Price, RouterLink],
  templateUrl: './idea-board.html',
  styleUrl: './idea-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IdeaBoard {
  private readonly content = inject(ContentService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly release = input.required<WorldRelease>();
  readonly rows = input.required<readonly IdeaRow[]>();
  /** Diese Karte steht beim Öffnen im Blick. */
  readonly focusId = input<string | null>(null);
  readonly isBusy = input(false);

  readonly acted = output<IdeaAction>();

  constructor() {
    // Der Knopf, der hierher geführt hat, ist verschwunden. Sein Fokus zieht auf eine Karte um.
    afterNextRender(() => {
      const cards = [...this.host.nativeElement.querySelectorAll<HTMLElement>('.ideas__card')];
      const wanted = cards.find((card: HTMLElement) => card.dataset['id'] === this.focusId());
      wanted?.scrollIntoView({ block: 'center', inline: 'center' });
      const scope = wanted ?? this.host.nativeElement;
      scope.querySelector<HTMLElement>('button:not(:disabled), a')?.focus({ preventScroll: true });
    });
  }

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }

  /** Während des Speicherns bleibt der Knopf stehen und behält den Fokus, tut aber nichts. */
  protected act(action: IdeaAction): void {
    if (!this.isBusy()) {
      this.acted.emit(action);
    }
  }
}
