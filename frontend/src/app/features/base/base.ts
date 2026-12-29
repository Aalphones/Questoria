import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import type { Achievement, WorldContext } from '../../models/content.types';
import type { BaseCommand, CityCommand } from '../../models/economy.types';
import type { WorldEffect, WorldRules } from '../../models/world-actions.types';
import { AchievementService } from '../../services/achievement.service';
import {
  baseSnapshot,
  buildOptions,
  buildingSpriteBase,
  feedbackText,
  itemForNextGoal,
  nextGoal,
  placementProblem,
  rejectionText,
  type BaseSnapshot,
  type BuildOption,
  type NextGoal,
  type PlacedView,
} from '../../services/base-view.rules';
import {
  cellKeys,
  cellText,
  cityGround,
  cityThings,
  closedDistrictAt,
  hasRoad,
  landmarkBuildingId,
  landmarkThingId,
  peopleOf,
  roadProblem,
  sourceText,
  thingAt,
  type CityGround,
  type CityThing,
  type DistrictView,
  type PeopleView,
  type RoadTool,
} from '../../services/city-view.rules';
import { hasIdeas, ideaRows, type IdeaAction, type IdeaRow } from '../../services/idea.rules';
import { MAX_CELLS_PER_MOVE, contentsOf, nearestPlace, type Cell } from '../../services/city.rules';
import { ContentService } from '../../services/content.service';
import { GameSound } from '../../services/game-sound.service';
import { NarrationService } from '../../services/narration.service';
import { ProgressService } from '../../services/progress.service';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { GameMenu } from '../../ui/game-menu/game-menu';
import type { PauseWay } from '../../ui/game-menu/game-menu.types';
import { Icon } from '../../ui/icon/icon';
import { MainButton } from '../../ui/main-button/main-button';
import { RoundButton } from '../../ui/round-button/round-button';
import { StockBar, type StockItem } from '../../ui/stock-bar/stock-bar';
import type { BaseMessage, BaseSelection } from './base.types';
import { BuildShelf } from './build-shelf/build-shelf';
import { BuildingList } from './building-list/building-list';
import { CityNote } from './city-note/city-note';
import { buildingNote, districtNote, landmarkNote, type CityNoteView } from './city-note/city-note.views';
import { CityCanvas } from './city/city-canvas';
import type { CellMark, CityGhost, CityHit, CityTool } from './city/city-canvas.types';
import { clamp } from './city/city-projection';
import { newlyOpened } from './city/district-memory';
import { IdeaBoard } from './idea-board/idea-board';
import { StockDialog } from './stock-dialog/stock-dialog';

/** Wie oft die Anzeige die Produktion nachrechnet. Gespeichert wird dabei nichts. */
const CLOCK_INTERVAL_MS = 5000;
const DONE_MESSAGE_MS = 4000;
/** Ein großer Augenblick bleibt länger stehen. */
const MOMENT_MESSAGE_MS = 8000;

const NOTHING: BaseSelection = { kind: 'none' };
const OFFLINE_TEXT =
  'Du bist offline. Alles, was du jetzt tust, bleibt auf diesem Gerät und wird später gesichert.';

interface Loaded {
  readonly world: WorldContext;
  readonly rules: WorldRules;
  readonly snapshot: BaseSnapshot;
}

/** Die Uhr rechnet alle paar Sekunden nach. Kommt dasselbe heraus, zeichnet die Stadt nicht neu. */
function hasSameContent(one: unknown, other: unknown): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** Mehrere Blasen auf einmal ergeben eine Zahl je Material. */
function mergeCollected(effects: readonly WorldEffect[]): WorldEffect[] {
  const merged: WorldEffect[] = [];
  for (const next of effects) {
    const index = merged.findIndex(
      (entry) => entry.type === 'collected' && next.type === 'collected' && entry.resourceId === next.resourceId,
    );
    const known = merged[index];
    if (known?.type === 'collected' && next.type === 'collected') {
      merged[index] = { ...known, amount: known.amount + next.amount };
    } else merged.push(next);
  }

  return merged;
}

/**
 * Die gemalte Stadt unter `theme/:themeId/base` (ADR-053). Hier steht, was gewählt und in der Hand
 * ist. Die Ansicht rechnet nichts selbst aus: Sie zeigt eine Projektion aus `base-view.rules` und
 * `city-view.rules` und schickt Züge an `WorldActions`. Wirkungen erscheinen erst nach dem Ablegen.
 */
@Component({
  selector: 'qst-base',
  imports: [
    BuildShelf,
    BuildingList,
    CityCanvas,
    CityNote,
    ContentError,
    GameMenu,
    Icon,
    IdeaBoard,
    MainButton,
    RoundButton,
    StockBar,
    StockDialog,
  ],
  templateUrl: './base.html',
  styleUrl: './base.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:offline)': 'showOffline()',
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class Base {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly achievements = inject(AchievementService);
  private readonly actions = inject(WorldActions);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;

  private readonly canvas = viewChild(CityCanvas);
  private readonly noteElement = viewChild(CityNote, { read: ElementRef });
  private readonly buildingList = viewChild(BuildingList);

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);
  /** Query-Parameter `from`: das Gebiet, von dem aus die Basis geöffnet wurde. */
  readonly from = input<string | undefined>(undefined);
  /** Query-Parameter `build`: ein Gebäude oder `road`, das gleich in die Hand kommt. */
  readonly build = input<string | undefined>(undefined);
  /** Query-Parameter `focus`: Gebäude oder Instanz, deren Zettel offen sein soll. */
  readonly focus = input<string | undefined>(undefined);
  /** Query-Parameter `idea`: die Ideen-Ansicht mit dieser Karte. */
  readonly idea = input<string | undefined>(undefined);

  protected readonly selection = signal<BaseSelection>(NOTHING);
  /** Das Regal ist offen. */
  protected readonly isBuilding = signal(false);
  protected readonly isBrowsingIdeas = signal(false);
  protected readonly ideaFocus = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly cursor = signal<Cell | null>(null);
  protected readonly stroke = signal<readonly CellMark[]>([]);
  protected readonly swept = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly openings = signal<readonly string[]>([]);
  /** Nur für Vorleseprogramme: was unter dem Feldzeiger liegt und was eingesammelt wurde. */
  protected readonly announcement = signal('');
  private readonly message = signal<BaseMessage | null>(
    this.window?.navigator.onLine === false ? { kind: 'error', text: OFFLINE_TEXT } : null,
  );
  private readonly strokeProblem = signal<string | null>(null);
  private readonly now = signal(this.actions.nowMs());
  private hasFollowedLink = false;

  protected readonly extraWays: readonly PauseWay[] = [
    // Erst schließt das Menü und gibt den Fokus zurück, dann öffnet sich die Liste.
    { label: 'Gebäude', icon: 'home', run: () => queueMicrotask(() => this.buildingList()?.open()) },
  ];

  private readonly clock = effect((onCleanup: (cleanup: () => void) => void) => {
    const timer = this.window?.setInterval(() => this.now.set(this.actions.nowMs()), CLOCK_INTERVAL_MS);
    onCleanup(() => this.window?.clearInterval(timer));
  });

  /** Was gelungen ist, verschwindet von selbst. Eine Absage bleibt bis zum nächsten Handgriff. */
  private readonly messageExpiry = effect((onCleanup: (cleanup: () => void) => void) => {
    const kind = this.message()?.kind;
    if (kind !== 'done' && kind !== 'moment') return;
    const visibleMs = kind === 'moment' ? MOMENT_MESSAGE_MS : DONE_MESSAGE_MS;
    const timer = this.window?.setTimeout(() => this.message.set(null), visibleMs);
    onCleanup(() => this.window?.clearTimeout(timer));
  });

  /** Häuser, die hier leer zu sehen waren. Was schon gefüllt ankommt, meldet sich nicht. */
  private readonly emptyHouses = new Set<string>();
  private readonly chimeWhenStocked = effect(() => {
    const placed = this.loaded()?.snapshot.placed ?? [];

    untracked(() => {
      let isNewlyStocked = false;
      for (const { instance, ready } of placed) {
        if (ready === 0) this.emptyHouses.add(instance.id);
        else if (this.emptyHouses.delete(instance.id)) isNewlyStocked = true;
      }
      if (isNewlyStocked) this.sound.play('order_ready');
    });
  });

  protected readonly loaded = computed<Loaded | null>(() => {
    const world = this.world();
    const rules = world === null ? undefined : this.content.rulesFor(world.world_id, world.release_id);
    if (world === null || rules?.base === undefined) return null;
    const snapshot = baseSnapshot(world, rules, this.progress.worldProgressOf(this.themeId()), this.now());

    return snapshot === null ? null : { world, rules, snapshot };
  });

  protected readonly ground = computed<CityGround | null>(
    () => {
      const loaded = this.loaded();

      return loaded === null ? null : cityGround(loaded.world, loaded.rules, loaded.snapshot.world);
    },
    { equal: hasSameContent },
  );
  protected readonly things = computed<readonly CityThing[]>(
    () => {
      const loaded = this.loaded();

      return loaded === null ? [] : cityThings(loaded.world, loaded.rules, loaded.snapshot);
    },
    { equal: hasSameContent },
  );
  protected readonly people = computed<PeopleView | null>(() => {
    const loaded = this.loaded();

    return loaded === null ? null : peopleOf(loaded.rules, loaded.snapshot.world);
  });

  private readonly noteNewDistricts = effect(() => {
    const ground = this.ground();
    if (ground === null) return;
    const open = ground.districts.filter(({ isOpen }: DistrictView) => isOpen).map(({ id }: DistrictView) => id);
    const opened = newlyOpened(this.window?.localStorage, untracked(this.themeId), open);
    if (opened.length > 0) this.openings.set(opened);
  });

  protected readonly backLink = computed<readonly string[]>(() => {
    const origin = this.from();
    const root = ['/theme', this.themeId()];

    return origin !== undefined && this.world()?.maps.some((map) => map.id === origin)
      ? [...root, 'map', origin]
      : [...root, 'timeline'];
  });
  protected readonly atelierLink = computed<readonly string[]>(() => ['/theme', this.themeId(), 'atelier']);

  protected readonly goal = computed<NextGoal | null>(() => {
    const loaded = this.loaded();

    return loaded === null ? null : nextGoal(loaded.world, loaded.rules, loaded.snapshot);
  });
  /** Dem nächsten Ziel fehlt ein Ding, das im Atelier geflickt wird. */
  protected readonly needsAtelier = computed<boolean>(() => {
    const loaded = this.loaded();

    return loaded !== null && itemForNextGoal(loaded.world, loaded.rules, loaded.snapshot) !== null;
  });

  protected readonly stock = computed<readonly StockItem[]>(() => {
    const loaded = this.loaded();

    return (loaded?.snapshot.resources ?? []).map(({ id, name, image, stock }) => ({
      id,
      name,
      amount: stock,
      imageUrl: loaded === null || image === undefined ? null : this.content.assetUrl(loaded.world, image),
    }));
  });

  protected readonly options = computed<readonly BuildOption[]>(() => {
    const loaded = this.loaded();

    return loaded === null ? [] : buildOptions(loaded.world, loaded.rules, loaded.snapshot);
  });
  protected readonly hasRoads = computed<boolean>(() => this.loaded()?.rules.base?.city !== undefined);
  protected readonly offersIdeas = computed<boolean>(() => {
    const loaded = this.loaded();

    return loaded !== null && hasIdeas(loaded.rules);
  });
  protected readonly ideas = computed<readonly IdeaRow[]>(() => {
    const loaded = this.loaded();

    return loaded === null || !this.isBrowsingIdeas() ? [] : ideaRows(loaded.world, loaded.rules, loaded.snapshot);
  });
  /** Ein Verweis von außen wird einmal befolgt, sobald Stadt und Leinwand stehen. */
  private readonly followLink = effect(() => {
    if (this.hasFollowedLink || this.loaded() === null || this.canvas()?.isReady() !== true) return;
    this.hasFollowedLink = true;
    untracked(() => this.openWanted());
  });

  protected readonly note = computed<CityNoteView | null>(() => {
    const selection = this.selection();
    const loaded = this.loaded();
    if (loaded === null) return null;
    const { world, rules, snapshot } = loaded;
    if (selection.kind === 'building') {
      const placed = this.placedOf(selection.id);

      return placed === null ? null : buildingNote(world, rules, snapshot, placed);
    }
    if (selection.kind === 'landmark') return landmarkNote(world, rules, snapshot, selection.id);
    if (selection.kind === 'district') {
      const district = this.ground()?.districts.find(({ id }: DistrictView) => id === selection.id);

      return district === undefined ? null : districtNote(world, rules, snapshot, district);
    }
    return null;
  });

  protected readonly ghost = computed<CityGhost | null>(() => {
    const selection = this.selection();
    const loaded = this.loaded();
    if (loaded === null || (selection.kind !== 'place' && selection.kind !== 'move')) return null;
    const placed = selection.kind === 'move' ? this.placedOf(selection.id) : null;
    const buildingId = selection.kind === 'place' ? selection.buildingId : placed?.instance.buildingId;
    const look = placed ?? this.options().find((option: BuildOption) => option.buildingId === buildingId);
    if (look === undefined || buildingId === undefined) return null;
    const { x, y } = selection;

    return {
      x,
      y,
      width: look.width,
      height: look.height,
      name: look.name,
      image: look.image,
      spriteBase: buildingSpriteBase(loaded.world, buildingId, placed?.instance.level ?? 1),
      problem: placementProblem(
        loaded.world,
        loaded.rules,
        loaded.snapshot.world,
        { buildingId, x, y },
        placed?.instance.id ?? null,
      ),
    };
  });

  protected readonly tool = computed<CityTool>(() => {
    const { kind } = this.selection();
    if (kind === 'road') return 'road';

    return kind === 'place' || kind === 'move' ? 'place' : 'look';
  });
  protected readonly isMoving = computed<boolean>(() => this.selection().kind === 'move');
  protected readonly movingId = computed<string | null>(() => {
    const selection = this.selection();

    return selection.kind === 'move' ? selection.id : null;
  });
  protected readonly selectedId = computed<string | null>(() => {
    const selection = this.selection();

    return selection.kind === 'building' || selection.kind === 'landmark' ? selection.id : null;
  });
  protected readonly chosenId = computed<string | null>(() => {
    const selection = this.selection();

    return selection.kind === 'place' ? selection.buildingId : null;
  });
  protected readonly roadTool = computed<RoadTool | null>(() => {
    const selection = this.selection();

    return selection.kind === 'road' ? selection.tool : null;
  });

  /** Die eine Zeile oben: erst was nicht geht, dann was gerade geschah, sonst was zu tun ist. */
  protected readonly hint = computed<BaseMessage | null>(() => {
    const message = this.message();
    if (message !== null) return message;
    const problem = this.ghost()?.problem ?? null;
    if (problem !== null) return { kind: 'error', text: problem };
    const text = this.usageText();

    return text === null ? null : { kind: 'done', text };
  });

  protected press({ cell, thingId }: CityHit): void {
    this.cursor.set(null);
    this.message.set(null);
    if (thingId !== null) {
      this.pickThing(thingId);
      return;
    }
    const ground = this.ground();
    const district = ground === null ? null : closedDistrictAt(ground, cell);
    if (district !== null) this.isBuilding.set(false);
    this.selection.set(district === null ? NOTHING : { kind: 'district', id: district.id });
  }

  /** Öffnet den Zettel. Was im Haus bereitliegt, kommt gleich mit. */
  protected pickThing(id: string): void {
    const thing = this.things().find((entry: CityThing) => entry.id === id);
    if (thing === undefined) return;
    this.isBuilding.set(false);
    this.selection.set({ kind: thing.isLandmark ? 'landmark' : 'building', id });
    this.revealAboveNote(thing);
    if (thing.ready > 0) void this.collect([id]);
  }

  protected pickFromList(id: string): void {
    this.message.set(null);
    this.pickThing(id);
    this.canvas()?.focus();
  }

  protected sweep(id: string): void {
    this.swept.update((ids: ReadonlySet<string>) => new Set([...ids, id]));
  }

  protected async collectSwept(): Promise<void> {
    const ids = [...this.swept()];
    if (ids.length > 0) await this.collect(ids);
    this.swept.update((swept: ReadonlySet<string>) => new Set([...swept].filter((id) => !ids.includes(id))));
  }

  protected startBuilding(): void {
    this.message.set(null);
    this.selection.set(NOTHING);
    this.isBuilding.set(true);
  }

  protected stopBuilding(): void {
    this.message.set(null);
    this.selection.set(NOTHING);
    this.isBuilding.set(false);
    this.canvas()?.focus();
  }

  protected chooseOption({ buildingId, blocker }: BuildOption): void {
    this.message.set(null);
    if (blocker?.planId !== undefined && this.offersIdeas()) {
      this.openIdeas(blocker.planId);
      return;
    }
    if (blocker !== null) {
      this.selection.set(NOTHING);
      const source = sourceText(blocker.shortfalls);
      this.message.set({ kind: 'error', text: source === null ? blocker.text : `${blocker.text} ${source}` });
      return;
    }
    this.takeInHand(buildingId, this.canvas()?.middleCell() ?? { x: 0, y: 0 });
    this.canvas()?.focus();
  }

  protected openIdeas(focusId: string | null = null): void {
    this.message.set(null);
    this.selection.set(NOTHING);
    this.ideaFocus.set(focusId);
    this.isBrowsingIdeas.set(true);
  }

  protected closeIdeas(): void {
    this.message.set(null);
    this.isBrowsingIdeas.set(false);
    // Das Regal holt sich den Fokus selbst.
    if (!this.isBuilding()) afterNextRender(() => this.canvas()?.focus(), { injector: this.injector });
  }

  protected async actOnIdea(action: IdeaAction): Promise<void> {
    switch (action.kind) {
      case 'buy':
        await this.run({ type: 'buy_idea', blueprintId: action.blueprintId });
        break;
      case 'shelf':
        this.isBrowsingIdeas.set(false);
        this.offerBuilding(action.buildingId);
        break;
      case 'building':
        this.isBrowsingIdeas.set(false);
        this.pickThing(action.instanceId);
        break;
    }
  }

  protected async chooseProduction(recipeId: string): Promise<void> {
    const selection = this.selection();
    if (this.isSaving() || selection.kind !== 'building') return;
    await this.run({ type: 'start_order', id: selection.id, recipeId });
    this.canvas()?.focus();
  }

  protected async collectSelected(): Promise<void> {
    const selection = this.selection();
    if (this.isSaving() || selection.kind !== 'building') return;
    await this.collect([selection.id]);
    this.canvas()?.focus();
  }

  protected tellPeople({ sentence }: PeopleView): void {
    this.report(sentence, false);
  }

  protected chooseRoad(tool: RoadTool): void {
    this.message.set(null);
    this.selection.set({ kind: 'road', tool });
    this.canvas()?.focus();
  }

  protected putAway(): void {
    this.message.set(null);
    this.selection.set(NOTHING);
  }

  protected moveGhost({ x, y }: Cell): void {
    const selection = this.selection();
    const ghost = this.ghost();
    const ground = this.ground();
    if (ghost === null || ground === null || this.isSaving()) return;
    if (selection.kind !== 'place' && selection.kind !== 'move') return;
    const next = {
      x: clamp(x, 0, ground.columns - ghost.width),
      y: clamp(y, 0, ground.rows - ghost.height),
    };
    if (next.x === selection.x && next.y === selection.y) return;
    this.message.set(null);
    this.selection.set({ ...selection, ...next });
  }

  protected startMove(): void {
    const selection = this.selection();
    const placed = selection.kind === 'building' ? this.placedOf(selection.id) : null;
    if (placed === null) return;
    const { id, x, y } = placed.instance;
    this.message.set(null);
    this.selection.set({ kind: 'move', id, x, y });
    this.canvas()?.focus();
  }

  /** Legt weg, was in der Hand ist, sonst den Zettel und zuletzt das Regal. */
  protected cancel(): void {
    const selection = this.selection();
    if (this.isBrowsingIdeas()) {
      this.closeIdeas();
      return;
    }
    this.message.set(null);
    if (selection.kind === 'none') {
      if (this.isBuilding()) this.stopBuilding();
      return;
    }
    this.selection.set(selection.kind === 'move' ? { kind: 'building', id: selection.id } : NOTHING);
    this.canvas()?.focus();
  }

  /** Ein offener Dialog behält den Vorrang. */
  protected onEscape(event: Event): void {
    if (event.defaultPrevented || this.document.querySelector('dialog[open]') !== null) return;
    if (this.cursor() !== null && this.selection().kind === 'none' && !this.isBuilding()) this.cursor.set(null);
    this.cancel();
  }

  protected async confirm(): Promise<void> {
    const selection = this.selection();
    const problem = this.ghost()?.problem ?? null;
    if (this.isSaving() || problem !== null) return;
    if (selection.kind === 'move') {
      const { id, x, y } = selection;
      if ((await this.run({ type: 'move_building', id, x, y })) !== null) this.selection.set({ kind: 'building', id });
    } else if (selection.kind === 'place') {
      const { buildingId, x, y } = selection;
      if ((await this.run({ type: 'build', buildingId, x, y })) === null) return;
      const option = this.options().find((entry: BuildOption) => entry.buildingId === buildingId);
      // Solange das Material reicht, bleibt dasselbe Haus in der Hand.
      if (option !== undefined && option.blocker === null) this.takeInHand(buildingId, { x, y });
      else this.selection.set(NOTHING);
    }
    this.canvas()?.focus();
  }

  protected async improve(): Promise<void> {
    const selection = this.selection();
    if (this.isSaving()) return;
    if (selection.kind === 'building') await this.run({ type: 'upgrade', id: selection.id });
    if (selection.kind === 'district') {
      if ((await this.run({ type: 'buy_parcel', parcelId: selection.id })) !== null) this.selection.set(NOTHING);
    }
    if (selection.kind === 'landmark') {
      const buildingId = landmarkBuildingId(selection.id);
      for (const entry of (await this.run({ type: 'restore_landmark', buildingId })) ?? []) {
        if (entry.type === 'landmark_restored') this.selection.set({ kind: 'building', id: entry.instanceId });
      }
    }
    // Der gedrückte Knopf ist während des Speicherns gesperrt und verliert dabei den Fokus.
    this.canvas()?.focus();
  }

  protected async remove(): Promise<void> {
    const selection = this.selection();
    if (this.isSaving() || selection.kind !== 'building') return;
    if ((await this.run({ type: 'remove_building', id: selection.id })) === null) return;
    this.selection.set(NOTHING);
    this.canvas()?.focus();
  }

  /** Nimmt auf, was geht. Was nicht geht, wird rot und bleibt beim Ablegen außen vor. */
  protected extendStroke(cells: readonly Cell[]): void {
    const tool = this.roadTool();
    const loaded = this.loaded();
    const ground = this.ground();
    if (tool === null || loaded === null || ground === null || this.isSaving()) return;
    if (this.stroke().length === 0) {
      this.message.set(null);
      this.strokeProblem.set(null);
    }
    const marks = [...this.stroke()];
    for (const cell of cells) {
      const isKnown = marks.some(({ x, y }: CellMark) => x === cell.x && y === cell.y);
      if (isKnown || hasRoad(ground, cell) === (tool === 'lay')) continue;
      const taken = marks.filter(({ isOk }: CellMark) => isOk);
      if (taken.length >= MAX_CELLS_PER_MOVE) {
        this.strokeProblem.set('Länger geht ein Weg nicht auf einmal. Lass los und ziehe dann weiter.');
        break;
      }
      const problem = roadProblem(loaded.world, loaded.rules, loaded.snapshot.world, tool, taken, cell);
      if (problem !== null) this.strokeProblem.set(problem);
      marks.push({ ...cell, isOk: problem === null });
    }
    this.stroke.set(marks);
  }

  protected async finishStroke(): Promise<void> {
    const tool = this.roadTool();
    const cells = this.stroke().filter(({ isOk }: CellMark) => isOk);
    const problem = this.strokeProblem();
    if (tool === null || cells.length === 0) {
      this.dropStroke();
      if (problem !== null) this.message.set({ kind: 'error', text: problem });
      return;
    }
    await this.run({ type: tool === 'lay' ? 'lay_roads' : 'remove_roads', cells: cellKeys(cells) });
    this.dropStroke();
  }

  protected dropStroke(): void {
    this.stroke.set([]);
    this.strokeProblem.set(null);
  }

  protected stepCursor(step: Cell): void {
    const ghost = this.ghost();
    const ground = this.ground();
    const canvas = this.canvas();
    if (ground === null || canvas === undefined) return;
    if (ghost !== null) {
      this.moveGhost({ x: ghost.x + step.x, y: ghost.y + step.y });
      canvas.reveal({ x: ghost.x + step.x, y: ghost.y + step.y, columns: ghost.width, rows: ghost.height });
      return;
    }
    const from = this.cursor();
    const cell =
      from === null
        ? canvas.middleCell()
        : { x: clamp(from.x + step.x, 0, ground.columns - 1), y: clamp(from.y + step.y, 0, ground.rows - 1) };
    this.cursor.set(cell);
    canvas.reveal({ ...cell, columns: 1, rows: 1 });
    this.announcement.set(cellText(ground, this.things(), this.loaded()?.snapshot.placed ?? [], cell));
  }

  protected async pressCursor(): Promise<void> {
    if (this.ghost() !== null) {
      await this.confirm();
      return;
    }
    const cell = this.cursor();
    if (cell === null) this.stepCursor({ x: 0, y: 0 });
    else if (this.roadTool() !== null) {
      this.extendStroke([cell]);
      await this.finishStroke();
    } else {
      this.press({ cell, thingId: thingAt(this.things(), cell)?.id ?? null });
      this.cursor.set(cell);
    }
  }

  protected showOffline(): void {
    this.message.set({ kind: 'error', text: OFFLINE_TEXT });
  }

  private usageText(): string | null {
    const selection = this.selection();
    if (this.strokeProblem() !== null) return this.strokeProblem();
    switch (selection.kind) {
      case 'place':
        return 'Schieb das Haus an seinen Platz. Der Haken baut es.';
      case 'move':
        return 'Schieb das Haus an seinen neuen Platz. Das kostet nichts.';
      case 'road':
        return selection.tool === 'lay'
          ? 'Zieh den Weg mit dem Finger.'
          : 'Wisch über die Wege, die weg sollen.';
      case 'none':
        if (this.isBrowsingIdeas()) return null;
        if (this.isBuilding()) return 'Wähle unten etwas aus.';
        return (this.loaded()?.snapshot.placed.length ?? 0) <= 1
          ? 'Hier ist noch viel Platz. Tippe auf „Bauen“.'
          : null;
      default:
        return null;
    }
  }

  private openWanted(): void {
    const idea = this.idea();
    const build = this.build();
    const focus = this.focus();
    if (idea !== undefined && this.offersIdeas()) this.openIdeas(idea);
    else if (build === 'road' && this.hasRoads()) {
      this.startBuilding();
      this.chooseRoad('lay');
    } else if (build !== undefined) this.offerBuilding(build);
    else if (focus !== undefined) {
      const placed = this.loaded()?.snapshot.placed.find(({ instance }: PlacedView) => instance.buildingId === focus);
      this.pickThing(placed?.instance.id ?? focus);
    }
  }

  /** Öffnet das Regal und nimmt das Haus in die Hand, oder sagt, was noch fehlt. */
  private offerBuilding(buildingId: string): void {
    const option = this.options().find((entry: BuildOption) => entry.buildingId === buildingId);
    if (option === undefined) {
      // Ein Wahrzeichen steht nicht im Regal, sondern als Ruine an seinem Platz.
      this.pickThing(landmarkThingId(buildingId));
      return;
    }
    this.startBuilding();
    this.chooseOption(option);
  }

  /** Erst wenn der Zettel steht, ist bekannt, wie viel Stadt er verdeckt. */
  private revealAboveNote({ x, y, width, height }: CityThing): void {
    afterNextRender(
      () => {
        const note = this.noteElement()?.nativeElement as HTMLElement | undefined;
        this.canvas()?.reveal({ x, y, columns: width, rows: height }, note?.getBoundingClientRect().top);
      },
      { injector: this.injector },
    );
  }

  private placedOf(id: string): PlacedView | null {
    return this.loaded()?.snapshot.placed.find(({ instance }: PlacedView) => instance.id === id) ?? null;
  }

  private takeInHand(buildingId: string, near: Cell): void {
    const loaded = this.loaded();
    if (loaded === null) return;
    const { rules, snapshot } = loaded;
    const cell = nearestPlace(snapshot.world, rules, { id: '', buildingId, level: 1, x: 0, y: 0 }, near);
    if (cell === null) {
      this.selection.set(NOTHING);
      this.message.set({
        kind: 'error',
        text: this.hasRoads()
          ? 'Dafür ist gerade kein Platz frei. Ziehe einen neuen Weg oder reiße etwas ab.'
          : 'Dafür ist gerade kein Platz frei. Reiße etwas ab.',
      });
      return;
    }
    this.selection.set({ kind: 'place', buildingId, ...cell });
    const { width = 1, height = 1 } = rules.buildings[buildingId] ?? {};
    this.canvas()?.reveal({ ...cell, columns: width, rows: height });
  }

  /**
   * Mehrere Züge gelten alle oder keiner. Häuser, für deren Inhalt kein Platz mehr ist, bleiben
   * deshalb draußen, solange wenigstens eines etwas abgeben kann. Sonst erklärt die Absage den Grund.
   */
  private async collect(ids: readonly string[]): Promise<void> {
    const settlement = this.loaded()?.snapshot.settlement;
    const room = new Map(settlement?.free);
    const fitting = ids.filter((id: string) => {
      let isFitting = false;
      for (const { resource_id, amount } of settlement ? contentsOf(settlement.world, id) : []) {
        const free = room.get(resource_id) ?? 0;
        if (free > 0) isFitting = true;
        room.set(resource_id, Math.max(0, free - amount));
      }
      return isFitting;
    });
    const chosen = fitting.length > 0 ? fitting : ids.slice(0, 1);
    await this.run(...chosen.map((id: string): BaseCommand => ({ type: 'collect', id })));
  }

  /**
   * Vom Antippen bis zur bestätigten Ablage. Mehrere Züge gelten alle oder keiner. Rückgabe: die
   * Wirkungen, `null` nach einer Absage.
   */
  private async run(...commands: readonly (BaseCommand | CityCommand)[]): Promise<readonly WorldEffect[] | null> {
    const before = this.loaded();
    if (before === null) return null;
    this.isSaving.set(true);
    const result = await this.actions.dispatch(this.themeId(), ...commands);
    this.isSaving.set(false);
    this.now.set(this.actions.nowMs());
    if (!result.ok) {
      this.message.set({ kind: 'error', text: rejectionText(result.error) });
      return null;
    }
    const { effects, save } = result;
    const { world, rules, snapshot } = before;
    const earned = this.achievements.unlockEarned(
      world,
      this.themeId(),
      this.progress.store()[this.themeId()] ?? {},
      save.state.worldProgress,
    );
    const text = [
      ...mergeCollected(effects).map((entry) =>
        feedbackText(entry, world, rules, snapshot.world, save.state.worldProgress),
      ),
      ...earned.map(({ title }: Achievement) => `Neuer Erfolg: „${title}“.`),
    ]
      .filter((line) => line !== null)
      .join(' ');
    this.showEffects(effects);
    const isMoment = earned.length > 0 || effects.some(({ type }) => type === 'landmark_restored');
    if (text !== '') {
      const isOnlyCollected = earned.length === 0 && effects.every(({ type }) => type === 'collected');
      this.report(text, isOnlyCollected, isMoment ? 'moment' : 'done');
    }

    return effects;
  }

  private showEffects(effects: readonly WorldEffect[]): void {
    for (const entry of effects) {
      switch (entry.type) {
        case 'building_constructed':
        case 'building_upgraded':
        case 'landmark_restored':
          this.canvas()?.startSite(entry.instanceId);
          this.sound.play(entry.type === 'building_constructed' ? 'build' : 'upgrade');
          break;
        case 'collected':
          this.canvas()?.showGain(entry.instanceId, `+${entry.amount}`);
          this.sound.play('collect');
          break;
        case 'parcel_bought':
        case 'roads_laid':
          this.sound.play('build');
          break;
      }
    }
  }

  /** Beim Einsammeln steigt schon die Zahl vom Dach auf, der Satz ist dann nur zu hören. */
  private report(text: string, isOnlyCollected: boolean, kind: BaseMessage['kind'] = 'done'): void {
    if (isOnlyCollected) this.announcement.set(text);
    else this.message.set({ kind, text });
    if (this.narration.mode() === 'listen') this.narration.speak(text);
  }
}
