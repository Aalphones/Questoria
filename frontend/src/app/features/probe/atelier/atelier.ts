import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { SpokenLine } from '../probe-lines';
import { ProbeMedia } from '../probe-media';
import {
  FURNISHING_PRICES,
  atelierLine,
  buttonBalance,
  canFurnish,
  canRepair,
  isDoorHeld,
  isRepaired,
  repairedCount,
  townHouses,
} from '../probe-state';
import { FURNISHINGS, Furnishing, PIECES, Piece, ProbeSave } from '../probe-store';
import { Town } from '../town/town';
import { FurnitureArt } from './furniture-art/furniture-art';
import { PieceArt } from './piece-art/piece-art';
import { Preview, Subject } from './preview/preview';
import { Price } from './price/price';
import { RomyArt } from './romy-art/romy-art';
import { ZwirnArt } from './zwirn-art/zwirn-art';

interface PieceSpot {
  readonly piece: Piece;
  readonly isRepaired: boolean;
  readonly label: string;
}

interface FurnitureSpot {
  readonly item: Furnishing;
  readonly isOwned: boolean;
  readonly label: string;
}

const PIECE_NAMES: Readonly<Record<Piece, string>> = { umbrella: 'Schirm', lantern: 'Laterne' };

const FURNISHING_NAMES: Readonly<Record<Furnishing, string>> = {
  nest: 'Zwirns Nest',
  lights: 'Lichterkette',
  player: 'Plattenspieler',
};

/** So lange zeigt Zwirn nach einem Tipp an die Tür deutlich auf den Tisch. */
const HINT_MILLISECONDS = 1600;

/**
 * Das Atelier als Raum: kaputte Stücke, freie Plätze, das Fenster zur Altstadt und die Tür nach
 * draußen. Was gilt, rechnet `probe-state.ts` aus dem Spielstand, geändert wird er in `ProbeGame`.
 */
@Component({
  selector: 'qst-probe-atelier',
  imports: [FurnitureArt, PieceArt, Preview, Price, RomyArt, Town, ZwirnArt],
  templateUrl: './atelier.html',
  styleUrl: './atelier.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.background-image]': 'roomImage()' },
})
export class Atelier {
  readonly save = input.required<ProbeSave>();
  /** So viele Fäden hat Zwirn beim Hereinkommen dazugelegt. */
  readonly gift = input<number>(0);
  readonly repaired = output<Piece>();
  readonly furnished = output<Furnishing>();
  readonly left = output<void>();

  private readonly injector = inject(Injector);
  private readonly media = inject(ProbeMedia);
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly door = viewChild.required<ElementRef<HTMLButtonElement>>('door');

  /** Was gerade groß vorn steht. */
  protected readonly subject = signal<Subject | null>(null);
  protected readonly isPointing = signal<boolean>(false);

  protected readonly pieces = computed<readonly PieceSpot[]>(() =>
    PIECES.map((piece: Piece): PieceSpot => {
      const done = isRepaired(this.save(), piece);
      const name = PIECE_NAMES[piece];

      return { piece, isRepaired: done, label: done ? `${name}, geflickt` : `${name}, kaputt` };
    }),
  );
  protected readonly furnishings = computed<readonly FurnitureSpot[]>(() =>
    FURNISHINGS.map((item: Furnishing): FurnitureSpot => {
      const isOwned = this.save().furniture.includes(item);
      const name = FURNISHING_NAMES[item];
      const price = FURNISHING_PRICES[item];
      const unit = price === 1 ? 'Knopf' : 'Knöpfe';

      return {
        item,
        isOwned,
        label: isOwned ? name : `Freier Platz für ${name}, kostet ${price} ${unit}`,
      };
    }),
  );
  protected readonly prices = FURNISHING_PRICES;
  /** Ohne Bild des Raums bleiben Wand und Dielen aus dem Stylesheet. */
  protected readonly roomImage = computed<string | null>(() => {
    const image = this.media.image('atelier.room');

    return image === null ? null : `url("${image.src}")`;
  });
  protected readonly houses = computed(() => townHouses(this.save()));
  protected readonly repairedCount = computed<number>(() => repairedCount(this.save()));
  protected readonly isDoorHeld = computed<boolean>(() => isDoorHeld(this.save()));
  protected readonly buttons = computed<number>(() => buttonBalance(this.save()));
  protected readonly isAffordable = computed<boolean>(() => {
    const subject = this.subject();

    if (subject === null) {
      return false;
    }

    return subject === 'umbrella' || subject === 'lantern'
      ? canRepair(this.save(), subject)
      : canFurnish(this.save(), subject);
  });
  protected readonly line = computed<SpokenLine | null>(() => atelierLine(this.save()));

  private hintTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearHint());
  }

  protected open(subject: Subject): void {
    this.subject.set(subject);
  }

  protected onDone(): void {
    const subject = this.subject();

    if (subject === 'umbrella' || subject === 'lantern') {
      this.repaired.emit(subject);
    } else if (subject !== null) {
      this.furnished.emit(subject);
    }
  }

  /** Der Fokus geht an den Gegenstand zurück. Gibt es ihn nicht mehr, an die Tür. */
  protected onPreviewClosed(): void {
    const subject = this.subject();

    this.subject.set(null);
    afterNextRender(
      () => {
        const thing = this.hostElement.nativeElement.querySelector<HTMLElement>(
          `[data-subject="${subject}"]`,
        );

        (thing ?? this.door().nativeElement).focus();
      },
      { injector: this.injector },
    );
  }

  protected leave(): void {
    if (!this.isDoorHeld()) {
      this.left.emit();

      return;
    }

    this.clearHint();
    this.isPointing.set(true);
    this.hintTimer = setTimeout(() => this.isPointing.set(false), HINT_MILLISECONDS);
  }

  private clearHint(): void {
    if (this.hintTimer !== null) {
      clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
  }
}
