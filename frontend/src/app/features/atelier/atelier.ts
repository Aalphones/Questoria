import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import type { WorldContext } from '../../models/content.types';
import {
  atelierItems,
  baseSnapshot,
  itemForNextGoal,
  missionOpenedBy,
  openMissionFor,
  rejectionText,
  type AtelierItem,
} from '../../services/base-view.rules';
import { nextWorldStep } from '../../services/next-step.rules';
import { ContentService } from '../../services/content.service';
import { GameSound } from '../../services/game-sound.service';
import { ProgressService } from '../../services/progress.service';
import { WorldActions } from '../../services/world-actions';
import { entryLabel, entryStep } from '../../services/world-type.rules';
import { ContentError } from '../../ui/content-error/content-error';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { Icon } from '../../ui/icon/icon';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { MainButton } from '../../ui/main-button/main-button';
import { Note } from '../../ui/note/note';
import { StockBar, type StockItem } from '../../ui/stock-bar/stock-bar';
import { Toast } from '../../ui/toast/toast';

interface NoteView {
  readonly heading: string;
  readonly text: string;
  readonly audioUrl: string | undefined;
  /** Preis und, wenn etwas fehlt, woher es kommt. */
  readonly price: string | null;
}

/** Was der Hauptknopf tut: ohne Ziel flickt er das gewählte Ding. */
interface NextMove {
  readonly text: string;
  readonly detail: string | null;
  readonly link: readonly string[] | null;
  readonly params?: Readonly<Record<string, string>>;
}

function amounts(entries: readonly { readonly amount: number; readonly name: string }[]): string {
  return entries.map(({ amount, name }) => `${amount} ${name}`).join(', ');
}

/** Die Werkstatt der Welt unter `theme/:themeId/atelier`: Kaputtes hängt grau im Raum, Geflicktes farbig. */
@Component({
  selector: 'qst-atelier',
  imports: [ContentError, GameMenu, Icon, ImageSlot, MainButton, Note, StockBar, Toast],
  templateUrl: './atelier.html',
  styleUrl: './atelier.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '' },
})
export class Atelier {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly actions = inject(WorldActions);
  private readonly sound = inject(GameSound);
  private readonly toast = viewChild(Toast);
  private readonly seam = viewChild<ElementRef<SVGSVGElement>>('seam');

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  private readonly chosenId = signal<string | null>(null);
  /** Vom Antippen bis zum Ende der Naht. So lange nimmt der Hauptknopf nichts an. */
  protected readonly repairingId = signal<string | null>(null);
  /** Die Dauer steht nur im Stylesheet. Bei reduzierter Bewegung läuft keine Animation, dann ist sofort Schluss. */
  private readonly finishWhenSewn = afterRenderEffect(() => {
    const seam = this.seam()?.nativeElement;
    if (seam === undefined) return;
    void Promise.allSettled(
      seam.getAnimations({ subtree: true }).map(({ finished }: Animation) => finished),
    ).then(() => this.repairingId.set(null));
  });

  private readonly rules = computed(() => {
    const world = this.world();

    return world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;
  });
  private readonly worldProgress = computed(() => this.progress.worldProgressOf(this.themeId()));
  protected readonly snapshot = computed(() => {
    const world = this.world();
    const rules = this.rules();

    return world && rules ? baseSnapshot(world, rules, this.worldProgress(), this.actions.nowMs()) : null;
  });

  protected readonly backgroundUrl = computed<string | null>(() => {
    const world = this.world();
    const base = world?.base_id ? world.economy?.base?.[world.base_id] : undefined;

    return this.imageUrl(base?.atelier_asset_id);
  });
  protected readonly stock = computed<readonly StockItem[]>(() =>
    (this.snapshot()?.resources ?? []).map(({ id, name, image, stock }) => ({
      id,
      name,
      amount: stock,
      imageUrl: this.imageUrl(image),
    })),
  );

  protected readonly items = computed<readonly AtelierItem[]>(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();

    return world && rules && snapshot ? atelierItems(world, rules, snapshot.world) : [];
  });
  /** Ohne eigene Wahl das Ding, das dem nächsten Ziel fehlt. */
  protected readonly selected = computed<AtelierItem | null>(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();
    const id =
      this.chosenId() ?? (world && rules && snapshot ? itemForNextGoal(world, rules, snapshot) : null);

    return this.items().find((item: AtelierItem) => item.id === id) ?? null;
  });

  /** Die Mission, die das gewählte geflickte Ding geöffnet hat. */
  private readonly opened = computed(() => {
    const world = this.world();
    const rules = this.rules();
    const snapshot = this.snapshot();
    const item = this.selected();

    return world && rules && snapshot && item?.isOwned
      ? missionOpenedBy(world, rules, snapshot.world, item.id)
      : null;
  });

  protected readonly note = computed<NoteView>(() => {
    const item = this.selected();
    if (item === null) return this.roomNote();
    if (item.isOwned && this.repairingId() !== item.id) return this.repairedNote(item);

    return {
      heading: item.name,
      text: item.description ?? 'Das ist kaputt. Du kannst es flicken.',
      audioUrl: this.audioUrl(item.audio),
      price: this.priceText(item),
    };
  });

  protected readonly move = computed<NextMove>(() => {
    const item = this.selected();
    if (item === null) return this.moveOn();
    if (this.repairingId() !== null) return { text: 'Flicken', detail: null, link: null };
    if (item.isOwned) {
      const opened = this.opened();

      return opened ? this.play(opened) : this.toWorld();
    }
    if (item.shortfalls.length === 0) return { text: 'Flicken', detail: null, link: null };
    const mission = openMissionFor(item.shortfalls);
    if (mission) return this.play(mission);
    const isProduced = item.shortfalls.some(({ sources }) => sources.some(({ kind }) => kind === 'production'));

    return isProduced ? { text: 'Zur Stadt', detail: 'Weiter', link: ['/stadt', this.themeId()] } : this.moveOn();
  });

  protected imageUrl(assetId: string | undefined): string | null {
    const world = this.world();

    return world && assetId ? this.content.assetUrl(world, assetId) : null;
  }

  protected choose(item: AtelierItem): void {
    if (this.repairingId() === null) this.chosenId.set(item.id);
  }

  /** Erst wird abgelegt, dann genäht: Wer währenddessen geht, behält das Ding trotzdem. */
  protected async repair(): Promise<void> {
    const item = this.selected();
    if (item === null || this.move().link !== null || this.repairingId() !== null) return;
    this.chosenId.set(item.id);
    this.repairingId.set(item.id);
    const result = await this.actions.dispatch(this.themeId(), { type: 'repair_item', itemId: item.id });
    if (!result.ok) {
      this.repairingId.set(null);
      this.toast()?.show(rejectionText(result.error));
      return;
    }
    this.sound.play('repair');
  }

  private audioUrl(assetId: string | undefined): string | undefined {
    return this.imageUrl(assetId) ?? undefined;
  }

  private path(...segments: string[]): readonly string[] {
    return ['/theme', this.themeId(), ...segments];
  }

  private play({ episodeId, name }: { readonly episodeId: string; readonly name: string }): NextMove {
    return { text: name, detail: 'Weiter', link: this.path('episode', episodeId) };
  }

  private toWorld(): NextMove {
    const type = this.world()?.world_type;
    return { text: entryLabel(type), detail: 'Weiter', link: this.path(entryStep(type)) };
  }

  /** Nur Abenteuer folgen hier dem Missionspfad. */
  private moveOn(): NextMove {
    const world = this.world();
    if (!world || (world.world_type ?? 'adventure') !== 'adventure') return this.toWorld();
    const step = nextWorldStep(
      world,
      this.rules(),
      this.worldProgress(),
      this.actions.nowMs(),
      (episodeId: string) => this.progress.isEpisodeCompleted(this.themeId(), episodeId),
    );

    return step.link.at(-1) === 'atelier'
      ? this.toWorld()
      : { text: step.linkLabel, detail: 'Weiter', link: step.link, params: step.params };
  }

  private roomNote(): NoteView {
    const items = this.items();
    const [heading, text] =
      items.length === 0
        ? ['Das Atelier', 'Hier gibt es noch nichts zu flicken.']
        : items.every(({ isOwned }: AtelierItem) => isOwned)
          ? ['Alles geflickt', 'Hier ist nichts mehr kaputt.']
          : ['Such dir eins aus', 'Tippe auf ein Ding, das du flicken möchtest.'];

    return { heading, text, audioUrl: undefined, price: null };
  }

  private repairedNote({ name, power }: AtelierItem): NoteView {
    const [heading, use] =
      power === 'glide'
        ? ['Du kannst gleiten', 'Halte in der Luft den Sprung gedrückt, dann gleitest du.']
        : power === 'light'
          ? ['Du hast Licht', 'Im Dunkeln leuchtet es jetzt um dich herum.']
          : [`„${name}“ ist geflickt`, 'Das ist wieder heil.'];
    const opened = this.opened();

    return {
      heading,
      text: opened ? `${use} Der Weg zu „${opened.name}“ ist offen.` : use,
      audioUrl: undefined,
      price: null,
    };
  }

  private priceText({ costs, shortfalls }: AtelierItem): string {
    const price = `Zum Flicken: ${amounts(costs)}.`;
    if (shortfalls.length === 0) return price;
    const missing = amounts(shortfalls.map(({ missing: amount, name }) => ({ amount, name })));
    const source = openMissionFor(shortfalls) ?? shortfalls.flatMap(({ sources }) => sources)[0];

    return `${price} Dir fehlt: ${missing}.${source ? ` Das gibt es bei „${source.name}“.` : ''}`;
  }
}
