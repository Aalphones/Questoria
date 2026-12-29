import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import type { WorldContext } from '../../../models/content.types';
import type { LegendaryStep, LegendaryView } from '../../../services/legendary-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { RoundButton } from '../../../ui/round-button/round-button';
import { Benefits } from '../benefits/benefits';
import { Price } from '../price/price';

type LegendTab = 'upgrade' | 'steps';

interface StepEntry extends LegendaryStep {
  readonly imageUrl: string | null;
}

/** Das Fenster eines legendären Gebäudes: nächster Ausbau und alle Stufen. */
@Component({
  selector: 'qst-legend-window',
  imports: [Benefits, Icon, ImageSlot, Price, ReadAloudButton, RoundButton],
  templateUrl: './legend-window.html',
  styleUrl: './legend-window.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegendWindow {
  private readonly content = inject(ContentService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly release = input.required<WorldContext>();
  readonly view = input.required<LegendaryView>();
  readonly isBusy = input(false);
  /** Die verlangte Straße fehlt, die Boni ruhen. */
  readonly isCutOff = input(false);
  /** Was gerade geschah oder nicht ging. Die Zeile der Stadt liegt hinter dem Fenster. */
  readonly message = input<string | null>(null);

  readonly improved = output<void>();
  readonly moved = output<void>();
  readonly stored = output<void>();
  readonly roadWanted = output<void>();
  readonly closed = output<void>();

  protected readonly tab = signal<LegendTab>('upgrade');
  protected readonly imageUrl = computed<string | null>(() => this.urlOf(this.view().image));
  protected readonly steps = computed<readonly StepEntry[]>(() =>
    this.view().steps.map((step: LegendaryStep): StepEntry => ({ ...step, imageUrl: this.urlOf(step.image) })),
  );
  protected readonly spoken = computed<string>(() => {
    const { name, level, steps, next } = this.view();
    const reason = next?.blocker?.text ?? '';

    return `${name}. Stufe ${level} von ${steps.length}. ${reason}`.trim();
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal(), { injector: inject(Injector) });
  }

  private urlOf(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }
}
