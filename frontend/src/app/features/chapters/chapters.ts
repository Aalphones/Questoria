import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import type { InstalledTheme, MainHub, WorldContext } from '../../models/content.types';
import { benefitValue, type Benefit, type CostView } from '../../services/base-view.rules';
import { ContentService } from '../../services/content.service';
import { legendaryViewOf, type LegendaryNext } from '../../services/legendary-view.rules';
import { ProgressService } from '../../services/progress.service';
import { stockItems } from '../../services/stock.rules';
import { ContentError } from '../../ui/content-error/content-error';
import { DragScroll } from '../../ui/drag-scroll/drag-scroll';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { NightBar } from '../../ui/night-bar/night-bar';
import { Toast } from '../../ui/toast/toast';
import { TrophyIcon } from '../../ui/trophy-icon/trophy-icon';
import { Chapter, chaptersOf } from './chapters.rules';

const ARROW_STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

interface LegendaryCard {
  readonly buildingId: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly level: string;
  readonly next: string;
  readonly bonuses: string;
}

/** Die Kapitel einer Welt als Hochformatkarten mit Trophäenstand, eine je Etappe (ADR-057). */
@Component({
  selector: 'qst-chapters',
  imports: [ContentError, DragScroll, GameMenu, NightBar, RouterLink, Toast, TrophyIcon],
  templateUrl: './chapters.html',
  styleUrl: './chapters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '' },
})
export class Chapters {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly toast = viewChild(Toast);
  private readonly rail = viewChild<ElementRef<HTMLElement>>('rail');

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  protected readonly isMenuOpen = signal(false);

  /** Das Logo steht am Galaxie-Eintrag, nicht an der Welt. Ohne Katalog bleibt der Name. */
  private readonly catalog = toSignal(
    this.content.getInstalledThemes().pipe(
      map((hub: MainHub): readonly InstalledTheme[] => hub.installed_themes),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );
  protected readonly logoUrl = computed<string | null>(() => {
    const theme = this.catalog().find(({ world_id }: InstalledTheme) => world_id === this.themeId());

    return theme?.logo === undefined ? null : this.content.assetUrl(theme, theme.logo);
  });

  private readonly rules = computed(() => {
    const world = this.world();

    return world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;
  });

  protected readonly chapters = computed<readonly Chapter[]>(() => {
    const world = this.world();
    if (!world) return [];

    return chaptersOf({
      world,
      rules: this.rules(),
      progress: this.progress.worldProgressOf(this.themeId()),
      isCompleted: (episodeId: string) => this.progress.isEpisodeCompleted(this.themeId(), episodeId),
      starsOf: (episodeId: string) => this.progress.starsFor(this.themeId(), episodeId) ?? 0,
    });
  });
  protected readonly doneCount = computed<number>(
    () => this.chapters().filter(({ state }: Chapter) => state === 'done').length,
  );
  private readonly current = computed<Chapter | undefined>(() => {
    const chapters = this.chapters();

    return chapters.find(({ state }: Chapter) => state === 'current')
      ?? [...chapters].reverse().find(({ state }: Chapter) => state === 'done');
  });
  protected readonly currentMapId = computed<string | null>(() => this.current()?.mapId ?? null);

  protected readonly pictures = computed<ReadonlyMap<string, string>>(() => {
    const world = this.world();

    return new Map(
      world
        ? this.chapters()
          .filter(({ stage }: Chapter) => stage.illustration)
          .map(({ mapId, stage }: Chapter) => [mapId, this.content.assetUrl(world, stage.illustration)])
        : [],
    );
  });
  /** Stimmungsbild: die Kachel der Übersicht, auf der das aktuelle Kapitel liegt. */
  protected readonly backgroundUrl = computed<string | null>(() => {
    const world = this.world();
    const tiles = world?.arc_overview.tiles ?? [];
    const tile = tiles.find(({ id }) => id === this.current()?.stage.tile_id) ?? tiles[0];

    return world && tile ? this.content.assetUrl(world, tile.background) : null;
  });

  protected readonly stock = computed(() => {
    const world = this.world();

    return world
      ? stockItems(world, this.progress.worldProgressOf(this.themeId()).resources, (assetId: string) =>
        this.content.assetUrl(world, assetId))
      : [];
  });
  protected readonly cityLink = computed<readonly string[] | null>(() =>
    this.rules()?.base === undefined ? null : ['/stadt', this.themeId()],
  );

  protected readonly legendary = computed<LegendaryCard | null>(() => {
    const world = this.world();
    const rules = this.rules();
    if (!world || rules?.base === undefined) return null;
    const view = legendaryViewOf(world, rules, this.progress.worldProgressOf(this.themeId()));
    if (view === null) return null;
    const { next } = view;

    return {
      buildingId: view.buildingId,
      name: view.name,
      imageUrl: view.image === undefined ? null : this.content.assetUrl(world, view.image),
      level: `Stufe ${view.level} von ${view.steps.length}`,
      next: next === null ? 'Alle Stufen gebaut.' : this.nextText(next),
      bonuses: view.bonuses
        .map((bonus: Benefit) => `${benefitValue(bonus)} ${bonus.label}`.trim())
        .join(', '),
    };
  });

  private nextText({ chapter, costs, blocker }: LegendaryNext): string {
    const price = costs.map(({ amount, name }: CostView) => `${amount} ${name}`).join(', ');
    const condition = chapter === null ? blocker?.text : `nach Kapitel „${chapter.name}“`;

    return `Nächste Stufe ${condition ?? ''}: ${price}`;
  }

  protected readonly notice = effect(() => {
    const message = this.world()?.releaseNotice;
    const toast = this.toast();
    if (message && toast) untracked(() => toast.show(message));
  });

  private hasShownCurrent = false;
  /** Beim Öffnen steht das aktuelle Kapitel sichtbar. */
  private readonly showCurrent = afterRenderEffect(() => {
    const rail = this.rail()?.nativeElement;
    const mapId = this.currentMapId();
    if (!rail || mapId === null || this.hasShownCurrent) return;
    const card = rail.querySelector<HTMLElement>(`[data-chapter="${CSS.escape(mapId)}"]`)?.parentElement;
    const first = rail.querySelector<HTMLElement>('li');
    if (!card || !first) return;
    this.hasShownCurrent = true;
    // Nur rollen, wenn die Karte nicht schon ganz zu sehen ist: Die ersten Kapitel bleiben stehen.
    const offset = card.offsetLeft - first.offsetLeft;
    if (offset + card.offsetWidth > rail.clientWidth) {
      rail.scrollLeft = offset;
    }
  });

  protected explain(chapter: Chapter): void {
    this.toast()?.show(`${chapter.stage.name}. ${chapter.explanation}`);
  }

  protected step(event: KeyboardEvent): void {
    const step = ARROW_STEPS[event.key];
    const cards = [...(this.rail()?.nativeElement.querySelectorAll<HTMLElement>('[data-chapter]') ?? [])];
    if (step === undefined || cards.length === 0) return;
    event.preventDefault();
    cards[cards.indexOf(event.target as HTMLElement) + step]?.focus();
  }
}
