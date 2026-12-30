import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import type { ArcStage, InstalledTheme, MainHub, WorldContext } from '../../models/content.types';
import type { ProgressState } from '../../models/game-state.types';
import { ContentService } from '../../services/content.service';
import { nextWorldStep, type NextStep } from '../../services/next-step.rules';
import { missionsOf, nodeStates, stageStates } from '../../services/progress.rules';
import { ProgressService } from '../../services/progress.service';
import { missingText, missionBlocker, missionStates } from '../../services/progression.rules';
import { isDirectChest } from '../../services/reward.rules';
import { stockItems } from '../../services/stock.rules';
import { TrophyTally, trophyTally } from '../../services/trophy.rules';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { DragScroll } from '../../ui/drag-scroll/drag-scroll';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { NightBar } from '../../ui/night-bar/night-bar';
import { NightButton } from '../../ui/night-button/night-button';
import { SpaceSky } from '../../ui/space-sky/space-sky';
import { Toast } from '../../ui/toast/toast';
import { TrophyIcon } from '../../ui/trophy-icon/trophy-icon';
import { ChestDialog } from './chest-dialog/chest-dialog';
import { DiscoveryDialog } from './discovery-dialog/discovery-dialog';
import { LevelBanner } from './level-banner/level-banner';
import {
  BannerView,
  PATH_HEIGHT,
  PathInput,
  PathNodeView,
  PathView,
  bannerView,
  defaultNodeId,
  pathView,
} from './map.rules';
import { PathNode } from './path-node/path-node';

const ARROW_STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

/** Ein Kapitel als Pfad verbundener Knoten mit dem Banner zum gewählten Level (ADR-057). */
@Component({
  selector: 'qst-map',
  imports: [
    ChestDialog,
    ContentError,
    DiscoveryDialog,
    DragScroll,
    GameMenu,
    LevelBanner,
    NightBar,
    NightButton,
    PathNode,
    RouterLink,
    SpaceSky,
    Toast,
    TrophyIcon,
  ],
  templateUrl: './map.html',
  styleUrl: './map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '' },
})
export class MapScreen {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly actions = inject(WorldActions);
  private readonly router = inject(Router);
  private readonly toast = viewChild(Toast);
  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  private readonly chestDialog = viewChild(ChestDialog);

  readonly themeId = input.required<string>();
  readonly mapId = input.required<string>();
  readonly world = input<WorldContext | null>(null);
  /** Knoten, dessen Truhe beim Ankommen aufgeht, etwa nach einem Verweis auf ihre Mission. */
  readonly chest = input<string>();

  protected readonly isMenuOpen = signal(false);
  protected readonly pathHeight = PATH_HEIGHT;

  private readonly isCompleted = (episodeId: string): boolean =>
    this.progress.isEpisodeCompleted(this.themeId(), episodeId);
  private readonly starsOf = (episodeId: string): number => this.progress.starsFor(this.themeId(), episodeId) ?? 0;
  protected readonly assetUrl = (assetId: string): string => {
    const world = this.world();

    return world ? this.content.assetUrl(world, assetId) : '';
  };

  private readonly rules = computed(() => {
    const world = this.world();

    return world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;
  });
  private readonly worldProgress = computed(() => this.progress.worldProgressOf(this.themeId()));

  protected readonly map = computed(() => this.world()?.maps.find(({ id }) => id === this.mapId()));
  private readonly stage = computed<ArcStage | undefined>(() =>
    this.world()?.arc_overview.stages.find(({ map_id }: ArcStage) => map_id === this.mapId()),
  );
  protected readonly title = computed<string>(() => this.stage()?.name ?? this.map()?.name ?? '');

  private readonly pathInput = computed<PathInput | null>(() => {
    const world = this.world();
    const map = this.map();
    const rules = this.rules();
    if (!world || !map) return null;

    return {
      world,
      map,
      rules,
      states: this.nodeStates(),
      isCompleted: this.isCompleted,
      starsOf: this.starsOf,
      assetUrl: this.assetUrl,
    };
  });
  private readonly nodeStates = computed<ReadonlyMap<string, ProgressState>>(() => {
    const world = this.world();
    const map = this.map();
    const rules = this.rules();
    if (!world || !map) return new Map();
    if (rules?.progression) {
      return missionStates(map, this.worldProgress(), rules, this.isCompleted);
    }

    return nodeStates(world, map, this.isCompleted, stageStates(world, this.isCompleted).get(map.id) ?? 'locked');
  });
  protected readonly path = computed<PathView | null>(() => {
    const source = this.pathInput();

    return source ? pathView(source) : null;
  });

  /** Ein anderes Kapitel beginnt wieder beim nächsten Knoten. */
  private readonly chosenId = linkedSignal<string, string | null>({ source: this.mapId, computation: () => null });
  private readonly selected = computed<PathNodeView | undefined>(() => {
    const nodes = this.path()?.nodes ?? [];
    const id = this.chosenId() ?? defaultNodeId(nodes);

    return nodes.find((node: PathNodeView) => node.id === id);
  });
  protected readonly selectedId = computed<string | null>(() => this.selected()?.id ?? null);
  protected readonly banner = computed<BannerView | null>(() => {
    const source = this.pathInput();
    const node = this.selected();

    return source && node ? bannerView(source, node, this.lockReason(node)) : null;
  });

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
  protected readonly trophies = computed<TrophyTally>(() =>
    trophyTally(this.world()?.maps ?? [], this.rules(), this.starsOf),
  );

  protected readonly stock = computed(() => {
    const world = this.world();

    return world ? stockItems(world, this.worldProgress().resources, this.assetUrl) : [];
  });
  protected readonly cityLink = computed<readonly string[] | null>(() =>
    this.rules()?.base === undefined ? null : ['/stadt', this.themeId()],
  );
  protected readonly cityParams = computed<Readonly<Record<string, string>>>(() => ({ from: this.mapId() }));

  /** Der Weiter-Knopf steht nur, wenn der nächste Zug nicht auf diesem Pfad liegt. */
  protected readonly elsewhere = computed<NextStep | null>(() => {
    const world = this.world();
    const map = this.map();
    if (!world || !map) return null;
    const step = nextWorldStep(world, this.rules(), this.worldProgress(), this.actions.nowMs(), this.isCompleted);
    const [, , section, target] = step.link;
    const isHere = section === 'episode' && target !== undefined && missionsOf(map).includes(target);

    return isHere ? null : step;
  });

  protected readonly notice = effect(() => {
    const message = this.world()?.releaseNotice;
    const toast = this.toast();
    if (message && toast) untracked(() => toast.show(message));
  });

  private shownMapId: string | null = null;
  /** Der gewählte Knoten bleibt sichtbar, auch wenn Banner oder Fenster ihre Größe ändern. */
  private readonly showSelected = afterRenderEffect((onCleanup) => {
    const scroller = this.track()?.nativeElement.parentElement;
    const id = this.selectedId();
    if (!scroller || id === null) return;
    const node = this.nodeButton(id);
    const isNewMap = this.shownMapId !== this.mapId();
    this.shownMapId = this.mapId();
    node?.scrollIntoView({ inline: isNewMap ? 'center' : 'nearest', block: 'nearest' });
    const observer = new ResizeObserver((): void => node?.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
    observer.observe(scroller);
    onCleanup((): void => observer.disconnect());
  });

  private readonly openRequested = effect(() => {
    const id = this.chest();
    const dialog = this.chestDialog();
    const node = this.path()?.nodes.find((entry: PathNodeView) => entry.id === id);
    if (!dialog || !node || !this.isChest(node)) return;
    untracked(() => {
      this.openChest(node, dialog);
      // Neu laden oder Zurück soll die Truhe nicht noch einmal aufziehen.
      void this.router.navigate([], { queryParams: { chest: null }, queryParamsHandling: 'merge', replaceUrl: true });
    });
  });

  protected choose(node: PathNodeView, discoveries: DiscoveryDialog, chests: ChestDialog): void {
    if (node.scene !== null) {
      discoveries.show(node.scene);
    } else if (this.isChest(node)) {
      // Die Truhe geht über der Karte auf, Auswahl und Ausschnitt bleiben stehen.
      this.openChest(node, chests);
    } else if (node.episodeId === null) {
      this.toast()?.show(node.hint ? `${node.name}. ${node.hint}` : node.name);
    } else {
      this.chosenId.set(node.id);
    }
  }

  protected play(banner: BannerView): void {
    void this.router.navigate(['/theme', this.themeId(), 'episode', banner.episodeId]);
  }

  protected follow(step: NextStep): void {
    const toCity = step.link[0] === '/stadt';
    void this.router.navigate([...step.link], {
      // Führt der Weg in die Stadt, merkt sie sich wie der Stadt-Knopf das Gebiet.
      queryParams: toCity ? { ...step.params, ...this.cityParams() } : null,
    });
  }

  protected move(event: KeyboardEvent): void {
    const step = ARROW_STEPS[event.key];
    const nodes = [...(this.track()?.nativeElement.querySelectorAll<HTMLElement>('[data-node]') ?? [])];
    if (step === undefined || nodes.length === 0) return;
    event.preventDefault();
    nodes[nodes.indexOf(event.target as HTMLElement) + step]?.focus();
  }

  private isChest(node: PathNodeView): boolean {
    return node.kind === 'reward' && node.episodeId !== null && isDirectChest(this.rules(), node.episodeId);
  }

  private openChest(node: PathNodeView, chests: ChestDialog): void {
    if (node.episodeId === null) return;
    chests.show({
      episodeId: node.episodeId,
      name: node.name,
      pictureUrl: node.iconPictureUrl ?? node.pictureUrl,
      lockReason: node.state === 'locked' ? this.lockReason(node) : null,
    });
  }

  private nodeButton(id: string): HTMLElement | null {
    return this.track()?.nativeElement.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`) ?? null;
  }

  private lockReason(node: PathNodeView): string {
    const world = this.world();
    const rules = this.rules();
    if (!world || node.state !== 'locked' || node.episodeId === null) return '';
    if (rules?.progression) {
      const missing = missionBlocker(this.worldProgress(), rules, node.episodeId);
      if (missing) return missingText(missing, world);
    } else if (stageStates(world, this.isCompleted).get(this.mapId()) === 'locked') {
      return 'Schaffe zuerst die Kapitel davor.';
    }
    const previous = this.path()?.nodes.find(({ state, isMain }: PathNodeView) => isMain && state === 'current');

    return previous ? `Spiele zuerst „${previous.name}“.` : 'Noch verschlossen.';
  }
}
