import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { FURNISHING_PRICES, REPAIR_PRICE } from '../../probe-state';
import { Furnishing, PIECES, Piece } from '../../probe-store';
import { FurnitureArt } from '../furniture-art/furniture-art';
import { PieceArt } from '../piece-art/piece-art';
import { Price } from '../price/price';
import { RomyArt } from '../romy-art/romy-art';

export type Subject = Piece | Furnishing;

interface Details {
  readonly name: string;
  readonly text: string;
}

const DETAILS: Readonly<Record<Subject, Details>> = {
  umbrella: { name: 'Schirm', text: 'Trägt dich durch die Luft' },
  lantern: { name: 'Laterne', text: 'Zeigt, was im Dunkeln liegt' },
  nest: { name: 'Zwirns Nest', text: 'Ein weiches Nest für Zwirn' },
  lights: { name: 'Lichterkette', text: 'Kleine Lichter für den Abend' },
  player: { name: 'Plattenspieler', text: 'Musik für das Atelier' },
};

/** So lange näht der Faden entlang der Bruchstelle. */
const SEW_SECONDS = 1.5;
/** So lange leuchtet die Naht und springt das Stück zu Romy, dann schließt die Ansicht. */
const DONE_MILLISECONDS = 1100;
const HOLD_KEYS: ReadonlySet<string> = new Set([' ', 'Enter']);

/**
 * Ein Gegenstand kommt groß nach vorn, mit einer Zeile und einem Knopf. Ein Stück wird durch
 * Halten geflickt, die Einrichtung durch einen Tipp aufgestellt. Daneben tippen legt zurück.
 */
@Component({
  selector: 'qst-probe-preview',
  imports: [FurnitureArt, PieceArt, Price, RomyArt],
  templateUrl: './preview.html',
  styleUrls: ['../../probe-buttons.scss', './preview.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Preview {
  readonly subject = input.required<Subject>();
  readonly isAffordable = input.required<boolean>();
  /** Geflickt oder gekauft: ab jetzt gilt es, auch wenn die Ansicht noch offen ist. */
  readonly done = output<void>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');

  protected readonly details = computed<Details>(() => DETAILS[this.subject()]);
  protected readonly piece = computed<Piece | null>(
    () => PIECES.find((piece: Piece) => piece === this.subject()) ?? null,
  );
  protected readonly furnishing = computed<Furnishing | null>(() => {
    const subject = this.subject();

    return subject === 'umbrella' || subject === 'lantern' ? null : subject;
  });
  protected readonly price = computed<number>(() => {
    const furnishing = this.furnishing();

    return furnishing === null ? REPAIR_PRICE : FURNISHING_PRICES[furnishing];
  });

  protected readonly sewn = signal<number>(0);
  protected readonly isDone = signal<boolean>(false);
  protected readonly label = computed<string>(() => {
    if (this.piece() === null) {
      return 'Aufstellen';
    }

    // Wer zu früh loslässt, erfährt hier, dass Halten zählt.
    if (this.sewn() > 0 && !this.isDone()) {
      return 'Halten';
    }

    return 'Flicken';
  });
  protected readonly buttonName = computed<string>(() => {
    const unit = this.piece() === null ? 'Knöpfe' : 'Fäden';
    const hold = this.piece() === null ? '' : ', gedrückt halten';

    return `${this.label()}, kostet ${this.price()} ${unit}${hold}`;
  });

  private frameHandle: number | null = null;
  private lastFrameTime: number | null = null;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Finger, Maus oder Taste haben gedrückt. Ein Klick ohne das kommt von einer Vorlesehilfe. */
  private wasPressed = false;

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;

      // Nur ein Tipp auf den abgedunkelten Rand trifft das Fenster selbst. Die Tastatur legt
      // mit Escape zurück, das bringt `<dialog>` mit.
      dialog.addEventListener('click', (event: MouseEvent) => {
        if (event.target === dialog) {
          dialog.close();
        }
      });
      dialog.showModal();
      this.button().nativeElement.focus();
    });
    inject(DestroyRef).onDestroy(() => {
      this.stopSewing();

      if (this.closeTimer !== null) {
        clearTimeout(this.closeTimer);
      }
    });
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }

    this.button().nativeElement.setPointerCapture(event.pointerId);
    this.press();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (this.piece() === null || !HOLD_KEYS.has(event.key)) {
      return;
    }

    event.preventDefault();

    if (!event.repeat) {
      this.press();
    }
  }

  protected onKeyUp(event: KeyboardEvent): void {
    if (this.piece() !== null && HOLD_KEYS.has(event.key)) {
      event.preventDefault();
      this.stopSewing();
    }
  }

  /** Loslassen hält nur an, die Naht bleibt so weit, wie sie ist. */
  protected stopSewing(): void {
    if (this.frameHandle !== null) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = null;
    }
  }

  protected onClick(): void {
    const wasPressed = this.wasPressed;

    this.wasPressed = false;

    if (!this.isAffordable() || this.isDone()) {
      return;
    }

    if (this.piece() === null) {
      this.finish();
    } else if (!wasPressed) {
      // Vorlesehilfen können nicht halten: hier näht der Faden von selbst zu Ende.
      this.startSewing();
    }
  }

  private press(): void {
    this.wasPressed = true;

    if (this.piece() !== null) {
      this.startSewing();
    }
  }

  private startSewing(): void {
    if (this.frameHandle !== null || !this.isAffordable() || this.isDone()) {
      return;
    }

    this.lastFrameTime = null;
    this.frameHandle = requestAnimationFrame(this.sew);
  }

  private readonly sew = (time: number): void => {
    const seconds = this.lastFrameTime === null ? 0 : (time - this.lastFrameTime) / 1000;

    this.lastFrameTime = time;
    this.sewn.update((sewn: number) => Math.min(sewn + seconds / SEW_SECONDS, 1));

    if (this.sewn() >= 1) {
      this.frameHandle = null;
      this.finish();

      return;
    }

    this.frameHandle = requestAnimationFrame(this.sew);
  };

  private finish(): void {
    this.isDone.set(true);
    this.done.emit();

    const delay = this.piece() === null ? 0 : DONE_MILLISECONDS;

    this.closeTimer = setTimeout(() => this.dialog().nativeElement.close(), delay);
  }
}
