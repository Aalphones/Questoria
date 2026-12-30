import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type EffectCleanupRegisterFn,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldRelease, WorldType } from '../../../models/content.types';
import { entryStep } from '../../../services/world-type.rules';
import type { MenuTab } from '../../../services/build-menu.rules';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { Note } from '../../../ui/note/note';
import { Benefits } from '../benefits/benefits';
import { Price } from '../price/price';
import { ProductionPanel } from '../production-panel/production-panel';
import type { CityNoteView } from './city-note.views';

/** Der Zettel zu einem Bauwerk oder Viertel, mit allem, was sich damit tun lässt. */
@Component({
  selector: 'qst-city-note',
  imports: [Benefits, Icon, ImageSlot, Note, Price, ProductionPanel, RouterLink],
  templateUrl: './city-note.html',
  styleUrl: './city-note.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityNote {
  private readonly content = inject(ContentService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly narration = inject(NarrationService);

  readonly release = input.required<WorldRelease & { readonly world_type?: WorldType }>();
  protected readonly worldStep = computed(() => entryStep(this.release().world_type));
  readonly note = input.required<CityNoteView>();
  readonly isBusy = input(false);
  /** Dem Haus fehlt sein Weg, das Fenster bietet ihn an. */
  readonly offersRoad = input(false);

  readonly roadWanted = output<void>();
  readonly menuWanted = output<MenuTab>();
  readonly improved = output<void>();
  readonly moved = output<void>();
  readonly removed = output<void>();
  readonly stored = output<void>();
  readonly ideaOpened = output<string>();
  readonly chosen = output<string>();
  readonly collected = output<void>();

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

  constructor() {
    // Im Vorlesemodus spricht der Zettel beim Öffnen. Nur die Kennung löst aus: ein neuer Stand
    // desselben Bauwerks beginnt nicht von vorn und übertönt keine Rückmeldung.
    effect((onCleanup: EffectCleanupRegisterFn) => {
      this.noteId();
      const text = untracked(() => this.note().text);
      untracked(() => {
        if (this.narration.mode() === 'listen') this.narration.speak(text, this.audioUrl());
      });
      // Beim Wechsel endet nur die eigene Stimme, nicht die Rückmeldung zu einem Abriss.
      onCleanup(() => untracked(() => {
        if (this.narration.spokenLine()?.text === text) this.narration.stop();
      }));
    });
  }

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
