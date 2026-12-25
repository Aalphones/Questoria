import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldContext } from '../../models/content.types';
import type { BaseCommand } from '../../models/economy.types';
import type { WorldRules } from '../../models/world-actions.types';
import {
  baseSnapshot,
  buildOptions,
  collectionOf,
  feedbackText,
  itemForNextGoal,
  nextGoal,
  placedAt,
  placementProblem,
  rejectionText,
  upgradeOf,
  type BaseSnapshot,
  type BuildOption,
  type Collection,
  type NextGoal,
  type PlacedView,
  type ResourceView,
  type UpgradeView,
} from '../../services/base-view.rules';
import { ContentService } from '../../services/content.service';
import { NarrationService } from '../../services/narration.service';
import { ProgressService } from '../../services/progress.service';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { Hud } from '../../ui/hud/hud';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { InfoHint } from '../../ui/info-hint/info-hint';
import { ReadAloudButton } from '../../ui/read-aloud-button/read-aloud-button';
import { RoundButton } from '../../ui/round-button/round-button';
import { BaseGrid } from './base-grid/base-grid';
import {
  BASE_INFO_TEXTS,
  type BaseMessage,
  type BaseSelection,
  type Coordinate,
  type PreviewView,
} from './base.types';
import { CollectionList } from './collection-list/collection-list';
import { Shortfalls } from './shortfalls/shortfalls';

/** Wie oft die Anzeige die Produktion nachrechnet. Gespeichert wird dabei nichts. */
const CLOCK_INTERVAL_MS = 5000;

const OFFLINE_TEXT =
  'Du bist offline. Alles, was du jetzt tust, bleibt auf diesem Gerät und wird später gesichert.';
const EMPTY_TEXT = 'Deine Basis ist noch leer. Tippe ein freies Feld, um etwas zu bauen.';

/**
 * Die 2D-Basis unter `theme/:themeId/base`. Die Ansicht rechnet nichts selbst aus, sie zeigt eine
 * Projektion aus `base-view.rules.ts` und schickt Züge an `WorldActions`. Erst nach dem erfolgreichen
 * Ablegen eines Zuges erscheinen und erklingen seine Wirkungen.
 */
@Component({
  selector: 'qst-base',
  imports: [
    RouterLink,
    Hud,
    ContentError,
    ImageSlot,
    InfoHint,
    ReadAloudButton,
    RoundButton,
    Shortfalls,
    CollectionList,
    BaseGrid,
  ],
  templateUrl: './base.html',
  styleUrl: './base.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:online)': 'isOnline.set(true)',
    '(window:offline)': 'isOnline.set(false)',
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class Base {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly actions = inject(WorldActions);
  private readonly narration = inject(NarrationService);
  private readonly window = inject(DOCUMENT).defaultView;

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);
  /** Query-Parameter `from`: das Gebiet, von dem aus die Basis geöffnet wurde. */
  readonly from = input<string | undefined>(undefined);

  protected readonly info = BASE_INFO_TEXTS;
  protected readonly isOnline = signal(this.window?.navigator.onLine ?? true);
  protected readonly isSaving = signal(false);
  protected readonly selection = signal<BaseSelection>({ kind: 'none' });
  protected readonly message = signal<BaseMessage | null>(null);
  /** Das zuletzt gewählte Feld, an das der Fokus nach einem Abbruch zurückkehrt. */
  private readonly lastCell = signal<Coordinate>({ x: 0, y: 0 });
  private readonly now = signal(this.actions.nowMs());

  private readonly grid = viewChild(BaseGrid);
  private readonly collectionDialog = viewChild<ElementRef<HTMLDialogElement>>('collectionDialog');

  private readonly clock = effect((onCleanup: (cleanup: () => void) => void) => {
    const timer = this.window?.setInterval(
      () => this.now.set(this.actions.nowMs()),
      CLOCK_INTERVAL_MS,
    );
    onCleanup(() => {
      if (timer !== undefined) this.window?.clearInterval(timer);
    });
  });

  private readonly rules = computed<WorldRules | null>(() => {
    const world = this.world();
    const rules = world === null ? undefined : this.content.rulesFor(world.world_id, world.release_id);

    return rules?.base === undefined ? null : rules;
  });

  protected readonly columns = computed<number>(() => this.rules()?.base?.width ?? 0);
  protected readonly rows = computed<number>(() => this.rules()?.base?.height ?? 0);

  protected readonly snapshot = computed<BaseSnapshot | null>(() => {
    const world = this.world();
    const rules = this.rules();

    return world === null || rules === null
      ? null
      : baseSnapshot(world, rules, this.progress.worldProgressOf(this.themeId()), this.now());
  });

  protected readonly backLink = computed<readonly string[]>(() => {
    const origin = this.from();
    const root = ['/theme', this.themeId()];

    return origin !== undefined && this.world()?.maps.some((map) => map.id === origin)
      ? [...root, 'map', origin]
      : [...root, 'timeline'];
  });

  protected readonly hqLevel = computed<number | null>(
    () => this.snapshot()?.placed.find((view: PlacedView) => view.isHq)?.instance.level ?? null,
  );

  protected readonly goal = computed<NextGoal | null>(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();

    return world === null || rules === null || snapshot === null
      ? null
      : nextGoal(world, rules, snapshot);
  });

  protected readonly atelierLink = computed<readonly string[]>(() => ['/theme', this.themeId(), 'atelier']);
  /** Dem nächsten Ziel fehlt ein Ding, das im Atelier geflickt wird. */
  protected readonly needsAtelier = computed<boolean>(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();

    return world !== null && rules !== null && snapshot !== null && itemForNextGoal(world, rules, snapshot) !== null;
  });

  protected readonly options = computed<readonly BuildOption[]>(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();

    return world === null || rules === null || snapshot === null
      ? []
      : buildOptions(world, rules, snapshot);
  });

  protected readonly collection = computed<Collection | null>(() => {
    const world = this.world();
    const rules = this.rules();

    return world === null || rules === null
      ? null
      : collectionOf(world, rules, this.progress.worldProgressOf(this.themeId()));
  });

  protected readonly collectionCount = computed<number>(() => {
    const collection = this.collection();

    return collection === null
      ? 0
      : collection.medals.length +
          collection.items.length +
          collection.blueprints.length +
          collection.cards.length;
  });

  protected readonly panel = computed<BaseSelection['kind']>(() => this.selection().kind);

  protected readonly selectedCell = computed<Coordinate | null>(() => {
    const selection = this.selection();

    return selection.kind === 'cell' ? { x: selection.x, y: selection.y } : null;
  });

  protected readonly selectedBuilding = computed<PlacedView | null>(() => {
    const selection = this.selection();
    const snapshot = this.snapshot();
    if (snapshot === null) return null;
    const id = selection.kind === 'building' || selection.kind === 'move' ? selection.id : null;

    return snapshot.placed.find((view: PlacedView) => view.instance.id === id) ?? null;
  });

  protected readonly upgrade = computed<UpgradeView | null>(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();
    const building = this.selectedBuilding();

    return world === null || rules === null || snapshot === null || building === null
      ? null
      : upgradeOf(world, rules, snapshot, building.instance);
  });

  protected readonly pendingOption = computed<BuildOption | null>(() => {
    const selection = this.selection();
    if (selection.kind !== 'place') return null;

    return this.options().find((option: BuildOption) => option.buildingId === selection.buildingId) ?? null;
  });

  protected readonly preview = computed<PreviewView | null>(() => {
    const selection = this.selection();
    const rules = this.rules();
    const snapshot = this.snapshot();
    if (rules === null || snapshot === null) return null;

    if (selection.kind === 'place') {
      const option = this.pendingOption();
      if (option === null) return null;
      return {
        x: selection.x,
        y: selection.y,
        width: option.width,
        height: option.height,
        name: option.name,
        image: option.image,
        problem: placementProblem(rules, snapshot.world, selection, null),
      };
    }
    if (selection.kind === 'move') {
      const building = this.selectedBuilding();
      if (building === null) return null;
      return {
        x: selection.x,
        y: selection.y,
        width: building.width,
        height: building.height,
        name: building.name,
        image: building.image,
        problem: placementProblem(
          rules,
          snapshot.world,
          { buildingId: building.instance.buildingId, x: selection.x, y: selection.y },
          building.instance.id,
        ),
      };
    }
    return null;
  });

  /** Der Anker der Vorschau, solange platziert oder verschoben wird. */
  protected readonly anchor = computed<Coordinate | null>(() => {
    const selection = this.selection();

    return selection.kind === 'place' || selection.kind === 'move'
      ? { x: selection.x, y: selection.y }
      : null;
  });

  protected readonly selectedBuildingId = computed<string | null>(() => {
    const selection = this.selection();

    return selection.kind === 'building' ? selection.id : null;
  });

  protected readonly movingId = computed<string | null>(() => {
    const selection = this.selection();

    return selection.kind === 'move' ? selection.id : null;
  });

  protected readonly fullResources = computed<readonly ResourceView[]>(() =>
    (this.snapshot()?.resources ?? []).filter(
      (resource: ResourceView) => resource.limit > 0 && resource.stock + resource.ready >= resource.limit,
    ),
  );

  protected readonly canCollectAll = computed<boolean>(() =>
    (this.snapshot()?.placed ?? []).some((view: PlacedView) => view.ready > 0),
  );

  /** Was die Live-Region sagt: erst die letzte Rückmeldung, sonst der dauerhafte Zustand. */
  protected readonly statusText = computed<string>(() => {
    const message = this.message();
    if (message !== null && message.kind !== 'error') return message.text;
    if (!this.isOnline()) return OFFLINE_TEXT;
    const full = this.fullResources();
    if (full.length > 0) {
      const names = full.map((resource: ResourceView) => resource.name).join(', ');
      return `Lager voll: ${names}. Die Produktion pausiert, bis du etwas ausgibst oder einsammelst.`;
    }
    const placedCount = this.snapshot()?.placed.length ?? 0;
    return placedCount <= 1 ? EMPTY_TEXT : '';
  });

  protected readonly errorText = computed<string | null>(() => {
    const message = this.message();

    return message?.kind === 'error' ? message.text : null;
  });

  protected readonly isBusy = computed<boolean>(() => this.message()?.kind === 'working');

  protected imageUrl(assetId: string | undefined): string | null {
    const world = this.world();

    return world === null || assetId === undefined ? null : this.content.assetUrl(world, assetId);
  }

  protected episodeLink(episodeId: string): readonly string[] {
    return ['/theme', this.themeId(), 'episode', episodeId];
  }

  protected onCellPress(cell: Coordinate): void {
    if (this.isSaving()) return;
    this.lastCell.set(cell);
    const selection = this.selection();
    if (selection.kind === 'place' || selection.kind === 'move') {
      this.selection.set({ ...selection, x: cell.x, y: cell.y });
      return;
    }
    this.message.set(null);
    const occupant = placedAt(this.snapshot()?.placed ?? [], cell.x, cell.y);
    this.selection.set(
      occupant === null
        ? { kind: 'cell', x: cell.x, y: cell.y }
        : { kind: 'building', id: occupant.instance.id },
    );
  }

  /** Beim Platzieren und Verschieben wandert die Vorschau mit dem Fokus. */
  protected onCursorMove(cell: Coordinate): void {
    this.lastCell.set(cell);
    const selection = this.selection();
    if (selection.kind === 'place' || selection.kind === 'move') {
      this.selection.set({ ...selection, x: cell.x, y: cell.y });
    }
  }

  /** Escape bricht die Auswahl ab. Ein offener Dialog oder ein Infotext behält den Vorrang. */
  protected onEscape(event: Event): void {
    if (event.defaultPrevented || this.collectionDialog()?.nativeElement.open === true) return;
    const selection = this.selection();
    if (selection.kind === 'none') return;
    event.preventDefault();
    this.cancel();
  }

  protected chooseOption(option: BuildOption): void {
    const selection = this.selection();
    if (selection.kind !== 'cell' || option.blocker !== null) return;
    this.selection.set({ kind: 'place', buildingId: option.buildingId, x: selection.x, y: selection.y });
    // Der gedrückte Knopf verschwindet mit der Auswahlliste; ohne das fiele der Fokus auf den Seitenanfang.
    this.focusCell(selection.x, selection.y);
  }

  protected startMove(building: PlacedView): void {
    const { id, x, y } = building.instance;
    this.selection.set({ kind: 'move', id, x, y });
    this.lastCell.set({ x, y });
    this.focusCell(x, y);
  }

  /** Bricht Vorschau oder Auswahl ab und gibt den Fokus an das Feld zurück, von dem aus es begann. */
  protected cancel(): void {
    const selection = this.selection();
    const origin = this.originOf(selection);
    this.selection.set(this.selectionBeforePreview(selection, origin));
    this.focusCell(origin.x, origin.y);
  }

  protected async confirm(): Promise<void> {
    const selection = this.selection();
    if (this.isSaving()) return;
    if (selection.kind === 'place') {
      const name = this.pendingOption()?.name ?? 'Gebäude';
      await this.run(
        { type: 'build', buildingId: selection.buildingId, x: selection.x, y: selection.y },
        `„${name}“ wird gebaut …`,
        selection,
      );
    } else if (selection.kind === 'move') {
      const name = this.selectedBuilding()?.name ?? 'Gebäude';
      await this.run(
        { type: 'move_building', id: selection.id, x: selection.x, y: selection.y },
        `„${name}“ wird verschoben …`,
        selection,
      );
    }
  }

  protected async upgradeBuilding(building: PlacedView): Promise<void> {
    if (this.isSaving()) return;
    await this.run(
      { type: 'upgrade', id: building.instance.id },
      `„${building.name}“ wird ausgebaut …`,
      building.instance,
    );
  }

  protected async collectFrom(building: PlacedView): Promise<void> {
    if (this.isSaving()) return;
    await this.run({ type: 'collect', id: building.instance.id }, 'Wird eingesammelt …', building.instance);
  }

  protected async collectAll(): Promise<void> {
    const ready = (this.snapshot()?.placed ?? []).filter((view: PlacedView) => view.ready > 0);
    if (this.isSaving() || ready.length === 0) return;
    // Jeder Zug meldet nur sich selbst; am Ende steht alles Eingesammelte zusammen da.
    const collected: string[] = [];
    for (const building of ready) {
      const ok = await this.run(
        { type: 'collect', id: building.instance.id },
        'Wird eingesammelt …',
        building.instance,
      );
      if (!ok) return;
      collected.push(this.message()?.text ?? '');
    }
    if (collected.length < 2) return;
    const text = collected.join(' ');
    this.message.set({ kind: 'done', text });
    if (this.narration.mode() === 'listen') this.narration.speak(text);
  }

  protected openCollection(): void {
    this.collectionDialog()?.nativeElement.showModal();
  }

  protected closeCollection(): void {
    this.collectionDialog()?.nativeElement.close();
  }

  /** Ein Zug vom Antippen bis zur bestätigten Ablage. Wirkungen zeigt und spricht erst das Ergebnis. */
  private async run(
    command: BaseCommand,
    workingText: string,
    focusAt: Coordinate,
  ): Promise<boolean> {
    const world = this.world();
    const rules = this.rules();
    const before = this.snapshot();
    if (world === null || rules === null || before === null) return false;

    this.isSaving.set(true);
    this.message.set({ kind: 'working', text: workingText });
    const result = await this.actions.dispatch(this.themeId(), command);
    this.isSaving.set(false);
    this.now.set(this.actions.nowMs());

    if (!result.ok) {
      this.message.set({ kind: 'error', text: rejectionText(result.error) });
      return false;
    }
    const after = result.save.state.worldProgress;
    const texts = result.effects
      .map((effect) => feedbackText(effect, world, rules, before.world, after))
      .filter((text: string | null): text is string => text !== null);
    const text = texts.join(' ');
    this.message.set({ kind: 'done', text: text === '' ? 'Nichts zu tun.' : text });
    this.selection.set(this.afterSuccess(command, result.effects, focusAt));
    this.focusCell(focusAt.x, focusAt.y);
    if (text !== '' && this.narration.mode() === 'listen') this.narration.speak(text);
    return true;
  }

  private afterSuccess(
    command: BaseCommand,
    effects: readonly { readonly type: string; readonly instanceId?: string }[],
    focusAt: Coordinate,
  ): BaseSelection {
    if (command.type === 'build') {
      const built = effects.find((effect) => effect.type === 'building_constructed');
      return built?.instanceId === undefined ? { kind: 'none' } : { kind: 'building', id: built.instanceId };
    }
    if (command.type === 'move_building') return { kind: 'building', id: command.id };
    if (command.type === 'upgrade' || command.type === 'collect') return { kind: 'building', id: command.id };
    return { kind: 'cell', x: focusAt.x, y: focusAt.y };
  }

  /** Das Feld, auf das der Fokus nach einem Abbruch zurückkehrt: der Beginn der Auswahl. */
  private originOf(selection: BaseSelection): Coordinate {
    if (selection.kind === 'cell' || selection.kind === 'place') {
      return { x: selection.x, y: selection.y };
    }
    if (selection.kind === 'building' || selection.kind === 'move') {
      const selectedId = selection.id;
      const instance = this.snapshot()?.placed.find(
        (view: PlacedView) => view.instance.id === selectedId,
      )?.instance;
      return instance === undefined ? this.lastCell() : { x: instance.x, y: instance.y };
    }
    return this.lastCell();
  }

  /** Nach einem Abbruch zurück zu dem, was vor der Vorschau gewählt war. */
  private selectionBeforePreview(selection: BaseSelection, origin: Coordinate): BaseSelection {
    if (selection.kind === 'move') return { kind: 'building', id: selection.id };
    if (selection.kind === 'place') return { kind: 'cell', x: origin.x, y: origin.y };

    return { kind: 'none' };
  }

  private focusCell(x: number, y: number): void {
    this.lastCell.set({ x, y });
    this.grid()?.focusCell(x, y);
  }
}
