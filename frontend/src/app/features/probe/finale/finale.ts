import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';

import { FINALE_LINE } from '../probe-lines';
import { TownHouse, repairedCount, townHouses } from '../probe-state';
import { ProbeSave } from '../probe-store';
import { Town } from '../town/town';

/** Der Schluss: die ganze Altstadt bekommt ihre Farbe zurück, ein Turm bleibt grau. */
@Component({
  selector: 'qst-probe-finale',
  imports: [Town],
  templateUrl: './finale.html',
  styleUrls: ['../probe-buttons.scss', './finale.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Finale {
  readonly save = input.required<ProbeSave>();
  readonly continued = output<void>();
  readonly restarted = output<void>();

  private readonly continueButton = viewChild.required<ElementRef<HTMLButtonElement>>('proceed');

  protected readonly text = FINALE_LINE.text;
  protected readonly houses = computed<readonly TownHouse[]>(() =>
    townHouses(this.save()).map((house: TownHouse) => ({ ...house, isColored: true })),
  );
  protected readonly repaired = computed<number>(() => repairedCount(this.save()));

  constructor() {
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.focusContinue();
      }
    });
  }

  /** Erst wenn die Knöpfe zu sehen sind, nehmen sie den Fokus an. */
  protected focusContinue(): void {
    this.continueButton().nativeElement.focus();
  }
}
