import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { Note } from '../../../ui/note/note';
import { OrderList } from '../order-list/order-list';
import { Price } from '../price/price';
import type { CityNoteView } from './city-note.views';

/** Der Zettel zu einem Bauwerk oder Viertel, mit allem, was sich damit tun lässt. */
@Component({
  selector: 'qst-city-note',
  imports: [Icon, ImageSlot, Note, OrderList, Price, RouterLink],
  templateUrl: './city-note.html',
  styleUrl: './city-note.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityNote {
  private readonly content = inject(ContentService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly release = input.required<WorldRelease>();
  readonly note = input.required<CityNoteView>();
  readonly isBusy = input(false);

  readonly improved = output<void>();
  readonly moved = output<void>();
  readonly removed = output<void>();
  readonly ideaOpened = output<string>();
  readonly ordered = output<string>();

  /** Eigenes Signal, sonst nähme jeder neue Stand desselben Zettels die Rückfrage weg. */
  private readonly noteId = computed<string>(() => this.note().id);
  /** Abreißen fragt nach. Ein anderes Bauwerk beginnt wieder ohne Rückfrage. */
  protected readonly isAsking = linkedSignal<string, boolean>({
    source: this.noteId,
    computation: () => false,
  });

  protected readonly audioUrl = computed<string | undefined>(
    () => this.imageUrl(this.note().audioAssetId) ?? undefined,
  );
  protected readonly root = computed<readonly string[]>(() => ['/theme', this.release().world_id]);

  /** Der gedrückte Knopf verschwindet mit dem Wechsel, sein Fokus geht an den ersten neuen. */
  protected ask(isAsking: boolean): void {
    this.isAsking.set(isAsking);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('.city-note__action')?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }
}
