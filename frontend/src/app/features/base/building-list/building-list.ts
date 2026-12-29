import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, viewChild } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import type { Benefit, PlacedView } from '../../../services/base-view.rules';
import type { CityThing } from '../../../services/city-view.rules';
import { Icon } from '../../../ui/icon/icon';
import { RoundButton } from '../../../ui/round-button/round-button';
import { Benefits } from '../benefits/benefits';

interface ListEntry {
  readonly id: string;
  readonly name: string;
  readonly state: string;
  readonly benefits: readonly Benefit[];
}

function placedState({ instance, ready, isFull, isCutOff }: PlacedView): string {
  const states = [`Stufe ${instance.level}`];
  if (isCutOff) states.push('ohne Straße');
  if (isFull) states.push('Lager voll');
  else if (ready > 0) states.push('etwas liegt bereit');

  return states.join(', ');
}

/** Alle Bauwerke als Liste, für alle, die nicht auf der Zeichenfläche suchen wollen oder können. */
@Component({
  selector: 'qst-building-list',
  imports: [Benefits, Icon, RoundButton],
  templateUrl: './building-list.html',
  styleUrl: './building-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingList {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly release = input.required<WorldRelease>();
  readonly placed = input.required<readonly PlacedView[]>();
  readonly things = input.required<readonly CityThing[]>();

  readonly chosen = output<string>();

  protected readonly entries = computed<readonly ListEntry[]>(() => [
    ...this.placed().map(
      (view: PlacedView): ListEntry => ({
        id: view.instance.id,
        name: view.name,
        state: placedState(view),
        benefits: view.benefits,
      }),
    ),
    ...this.things()
      .filter(({ isLandmark }: CityThing) => isLandmark)
      .map(
        ({ id, name, isGrey }: CityThing): ListEntry => ({
          id,
          name,
          state: isGrey ? 'im geschlossenen Viertel' : 'noch eine Ruine',
          benefits: [],
        }),
      ),
  ]);

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected choose(id: string): void {
    this.close();
    this.chosen.emit(id);
  }
}
