import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { DragScroll } from '../drag-scroll/drag-scroll';
import { TrophyIcon } from '../trophy-icon/trophy-icon';
import { FieldPlace, fieldLayout } from './world-field.layout';
import type { FieldWorld } from './world-field.types';

/** Spaltenabstand in Inselbreiten. */
const PITCH_PER_ISLAND = 1.65;
const ISLAND_MAX = 230;
const ISLAND_MIN = 56;
/** Freier Rand links und rechts des Feldes, wie in world-field.scss. */
const EDGE = 32;
const ARROW_STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

interface PlacedIsland extends FieldPlace {
  readonly world: FieldWorld | null;
}

/**
 * Die Galaxie als Feld aus Weltinseln, versetzt in drei Reihen und waagerecht ziehbar. Freie
 * Plätze zeigen dunkle Wolken.
 */
@Component({
  selector: 'qst-world-field',
  imports: [DragScroll, TrophyIcon],
  templateUrl: './world-field.html',
  styleUrl: './world-field.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--island.px]': 'island()', '[style.--pitch.px]': 'pitch()' },
})
export class WorldField {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  readonly worlds = input.required<readonly FieldWorld[]>();
  readonly selectedId = input<string | null>(null);

  /** Antippen oder Enter. */
  readonly worldChosen = output<string>();
  /** Die Pfeiltasten wählen, ohne zu öffnen. */
  readonly worldFocused = output<string>();

  private readonly size = signal({ width: 0, height: 0 });
  /** Bilder, die sich nicht laden ließen; an ihrer Stelle steht die neutrale Insel. */
  protected readonly broken = signal<ReadonlySet<string>>(new Set());

  protected readonly island = computed<number>(() => {
    const { width, height } = this.size();

    return Math.round(Math.max(ISLAND_MIN, Math.min(height * 0.33, width * 0.27, ISLAND_MAX)));
  });
  protected readonly pitch = computed<number>(() => Math.round(this.island() * PITCH_PER_ISLAND));

  protected readonly layout = computed(() => {
    const worlds = this.worlds();
    const fitting = Math.floor((this.size().width - 2 * EDGE) / this.pitch());
    const { columns, places } = fieldLayout(worlds.map(({ slot }: FieldWorld) => slot), fitting);
    const bySlot = new Map(worlds.map((world: FieldWorld) => [world.slot, world]));

    return {
      columns,
      places: places.map((place: FieldPlace): PlacedIsland => ({ ...place, world: bySlot.get(place.slot) ?? null })),
    };
  });

  private readonly observeSize = afterNextRender(() => {
    const viewport = this.scroller().nativeElement;
    const observer = new ResizeObserver(() =>
      this.size.set({ width: viewport.clientWidth, height: viewport.clientHeight }),
    );
    observer.observe(viewport);
    this.destroyRef.onDestroy(() => observer.disconnect());
  });

  private hasShownSelection = false;
  private readonly followSelection = afterRenderEffect(() => {
    const selectedId = this.selectedId();
    this.layout();
    if (selectedId === null || this.size().width === 0) return;
    this.reveal(selectedId, this.hasShownSelection ? 'smooth' : 'instant');
    this.hasShownSelection = true;
  });

  /** Rückt die Welt in die Mitte: beim Öffnen immer, sonst nur, wenn sie nicht ganz zu sehen ist. */
  reveal(worldId: string, behavior: ScrollBehavior = 'smooth'): void {
    const scroller = this.scroller().nativeElement;
    const place = this.buttonOf(worldId)?.parentElement;
    if (!place) return;

    const left = place.offsetLeft - place.offsetWidth / 2;
    const isVisible = left >= scroller.scrollLeft && left + place.offsetWidth <= scroller.scrollLeft + scroller.clientWidth;
    if (isVisible && behavior !== 'instant') return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ left: place.offsetLeft - scroller.clientWidth / 2, behavior: reduced ? 'instant' : behavior });
  }

  protected step(event: KeyboardEvent, worldId: string): void {
    const step = ARROW_STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();

    const order = this.layout().places.flatMap(({ world }: PlacedIsland) => (world === null ? [] : [world.id]));
    const next = order[order.indexOf(worldId) + step];
    if (next === undefined) return;
    this.worldFocused.emit(next);
    this.buttonOf(next)?.focus({ preventScroll: true });
  }

  protected markBroken(url: string): void {
    this.broken.update((urls: ReadonlySet<string>) => new Set([...urls, url]));
  }

  private buttonOf(worldId: string): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(`[data-world="${CSS.escape(worldId)}"]`);
  }
}
