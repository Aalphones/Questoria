import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../ui/icon/icon';

/** Womit die untere Leiste gerade beschäftigt ist. */
export type FooterMode = 'idle' | 'road' | 'proposal' | 'rebuild' | 'demolish';

/** Unten links die Ansicht mit Liste, Karte und Menü, unten rechts Bauen. */
@Component({
  selector: 'qst-city-footer',
  imports: [Icon, RouterLink],
  templateUrl: './city-footer.html',
  styleUrl: './city-footer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityFooter {
  readonly mode = input<FooterMode>('idle');
  /** Name des Gebäudes, das sich gleich noch einmal bauen lässt. */
  readonly again = input<string | null>(null);
  readonly mapLink = input.required<readonly string[]>();
  /** Nur gesetzt, wenn im Atelier etwas auf den Spieler wartet oder die Welt eines hat. */
  readonly atelierLink = input<readonly string[] | null>(null);
  readonly isBusy = input(false);
  /** Wie viele Gebäude im Inventar liegen. */
  readonly storedCount = input(0);
  readonly isPlan = input(false);
  readonly isInfluence = input(false);

  readonly inventoryOpened = output<void>();
  readonly planToggled = output<void>();
  readonly influenceToggled = output<void>();
  readonly undone = output<void>();
  readonly saved = output<void>();
  readonly buildOpened = output<void>();
  readonly againChosen = output<void>();
  readonly finished = output<void>();
  readonly proposalBuilt = output<void>();
  readonly cancelled = output<void>();
  readonly listOpened = output<void>();
  readonly menuOpened = output<void>();

  protected readonly isViewOpen = signal(false);

  protected toggleView(): void {
    this.isViewOpen.update((isOpen: boolean) => !isOpen);
  }

  protected choose(way: 'list' | 'menu'): void {
    this.isViewOpen.set(false);
    if (way === 'list') this.listOpened.emit();
    else this.menuOpened.emit();
  }
}
