import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import type { BuildOption } from '../../../services/base-view.rules';
import type { RoadTool } from '../../../services/city-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import type { IconName } from '../../../ui/icon/icon-paths';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { Price } from '../price/price';

type ShelfTab = 'home' | 'workshop' | 'culture' | 'decor' | 'other' | 'road';

interface TabView {
  readonly id: ShelfTab;
  readonly label: string;
}

interface RoadToolView {
  readonly id: RoadTool;
  readonly name: string;
  readonly detail: string;
  readonly icon: IconName;
}

const TABS: readonly TabView[] = [
  { id: 'home', label: 'Wohnen' },
  { id: 'workshop', label: 'Werkstatt' },
  { id: 'culture', label: 'Kultur' },
  { id: 'decor', label: 'Schmuck' },
  { id: 'other', label: 'Gebäude' },
  { id: 'road', label: 'Weg' },
];

const ROAD_TOOLS: readonly RoadToolView[] = [
  { id: 'lay', name: 'Weg legen', detail: 'kostenlos', icon: 'road' },
  { id: 'remove', name: 'Weg entfernen', detail: 'nur selbst gelegte', icon: 'erase' },
];

/** Ab hier ist es ein Schieben und kein Antippen mehr. */
const DRAG_THRESHOLD = 6;

function tabOf({ category }: BuildOption): ShelfTab {
  return category === null || category === 'landmark' ? 'other' : category;
}

/** Das Regal am unteren Rand: Reiter je Kategorie, darin Häuser zum Setzen und der Straßenpinsel. */
@Component({
  selector: 'qst-build-shelf',
  imports: [Icon, ImageSlot, Price],
  templateUrl: './build-shelf.html',
  styleUrl: './build-shelf.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildShelf {
  private readonly content = inject(ContentService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly release = input.required<WorldRelease>();
  readonly options = input.required<readonly BuildOption[]>();
  readonly hasRoads = input(false);
  readonly chosenId = input<string | null>(null);
  readonly roadTool = input<RoadTool | null>(null);

  readonly chosen = output<BuildOption>();
  readonly roadChosen = output<RoadTool>();
  /** Ein Wechsel des Reiters legt weg, was in der Hand war. */
  readonly tabChanged = output<void>();

  protected readonly roadTools = ROAD_TOOLS;
  private readonly pickedTab = signal<ShelfTab | null>(null);

  protected readonly tabs = computed<readonly TabView[]>(() => {
    const filled = new Set<ShelfTab>(this.options().map(tabOf));
    if (this.hasRoads()) filled.add('road');

    return TABS.filter(({ id }: TabView) => filled.has(id));
  });
  protected readonly tab = computed<ShelfTab | null>(() => this.pickedTab() ?? this.tabs()[0]?.id ?? null);
  protected readonly shown = computed<readonly BuildOption[]>(() =>
    this.options().filter((option: BuildOption) => tabOf(option) === this.tab()),
  );

  private drag: { readonly pointerId: number; readonly startX: number; readonly scrollLeft: number } | null = null;
  private hasDragged = false;

  constructor() {
    // Der gedrückte Knopf „Bauen“ ist mit dem Regal verschwunden, sein Fokus zieht hierher um.
    afterNextRender(() => this.host.nativeElement.querySelector('button')?.focus({ preventScroll: true }));
  }

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }

  protected pickTab(tab: ShelfTab): void {
    if (tab === this.tab()) return;
    this.pickedTab.set(tab);
    this.tabChanged.emit();
  }

  protected choose(option: BuildOption): void {
    const wasDragged = this.hasDragged;
    this.hasDragged = false;
    if (!wasDragged) this.chosen.emit(option);
  }

  /** Finger wischen von selbst. Der Maus fehlt ohne Rollbalken sonst der Weg nach rechts. */
  protected startDrag(event: PointerEvent, rail: HTMLElement): void {
    this.hasDragged = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    this.drag = { pointerId: event.pointerId, startX: event.clientX, scrollLeft: rail.scrollLeft };
  }

  protected moveDrag(event: PointerEvent, rail: HTMLElement): void {
    if (this.drag?.pointerId !== event.pointerId || event.buttons !== 1) return;
    const delta = event.clientX - this.drag.startX;
    if (!this.hasDragged && Math.abs(delta) < DRAG_THRESHOLD) return;
    this.hasDragged = true;
    rail.scrollLeft = this.drag.scrollLeft - delta;
  }

  protected endDrag(): void {
    this.drag = null;
  }
}
