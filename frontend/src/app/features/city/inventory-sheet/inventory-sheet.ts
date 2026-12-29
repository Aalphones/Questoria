import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';

import { MENU_TABS, type MenuTab, type MenuTabView } from '../../../services/build-menu.rules';
import type { InventoryEntry } from '../../../services/inventory.rules';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';

/** Das Inventar: eingelagerte Gebäude nach Art, mit Suche. Aufstellen kostet nichts. */
@Component({
  selector: 'qst-inventory-sheet',
  imports: [Icon, ImageSlot, RoundButton],
  templateUrl: './inventory-sheet.html',
  styleUrl: './inventory-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventorySheet {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly entries = input.required<readonly InventoryEntry[]>();

  /** Die Kennung des Gebäudes, das hingestellt werden soll. */
  readonly chosen = output<string>();

  protected readonly tab = signal<MenuTab>('all');
  protected readonly query = signal('');
  /** Zu welcher Karte die Erklärung aufgeklappt ist. */
  protected readonly explained = signal<string | null>(null);

  /** Nur Reiter, hinter denen etwas liegt. */
  protected readonly tabs = computed<readonly MenuTabView[]>(() => {
    const groups = new Set<MenuTab>(this.entries().map(({ group }: InventoryEntry) => group));

    return MENU_TABS.filter(({ id }: MenuTabView) => id === 'all' || groups.has(id));
  });
  protected readonly shown = computed<readonly InventoryEntry[]>(() => {
    // Ein leer geräumter Reiter verschwindet, dann gilt wieder „Alle“.
    const tab = this.tabs().some(({ id }: MenuTabView) => id === this.tab()) ? this.tab() : 'all';
    const query = this.query().trim().toLocaleLowerCase('de');

    return this.entries().filter(
      ({ group, name }: InventoryEntry) =>
        (tab === 'all' || group === tab) && name.toLocaleLowerCase('de').includes(query),
    );
  });

  open(): void {
    this.query.set('');
    this.explained.set(null);
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected type(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected explain(key: string): void {
    this.explained.update((shown: string | null) => (shown === key ? null : key));
  }

  protected place({ instanceIds }: InventoryEntry): void {
    const [first] = instanceIds;
    if (first === undefined) return;
    this.close();
    this.chosen.emit(first);
  }

}
