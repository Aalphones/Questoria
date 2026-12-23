import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { TUNING_NAMES, TuningName } from '../events/platformer/physics';
import { ProbeGame } from './probe-game';
import { loadTuning, saveTuning } from './probe-store';

/**
 * Das Probestück „Dächer der Altstadt“, erreichbar nur über `/probe`. Die Komponente trägt
 * Anzeige und Pausenmenü, gespielt wird in `ProbeGame`. Der ganze Ordner lässt sich löschen,
 * Bewegung und Level liegen unter `features/events/platformer/`.
 */
@Component({
  selector: 'qst-probe',
  imports: [RouterLink],
  templateUrl: './probe.html',
  styleUrl: './probe.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Probe {
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly counter = viewChild.required<ElementRef<HTMLElement>>('counter');
  private readonly runPad = viewChild.required<ElementRef<HTMLElement>>('runPad');
  private readonly jumpPad = viewChild.required<ElementRef<HTMLElement>>('jumpPad');
  private readonly pauseButton = viewChild.required<ElementRef<HTMLButtonElement>>('pauseButton');
  private readonly menu = viewChild.required<ElementRef<HTMLDialogElement>>('menu');

  /** Aus der Adresse: `?messen=1` blendet die Bildrate ein. */
  readonly messen = input<string>();

  protected readonly tuningNames = TUNING_NAMES;
  protected readonly tuning = signal<TuningName>(loadTuning());
  protected readonly threadCount = signal<number>(0);
  protected readonly threadTotal = signal<number>(0);
  protected readonly buttonCount = signal<number>(0);
  protected readonly buttonTotal = signal<number>(0);
  protected readonly isFinished = signal<boolean>(false);
  protected readonly measurement = signal<string>('');
  /** Auf Telefon und Tablet steht die Steuerung vom ersten Bild an da. */
  protected readonly isTouch = signal<boolean>(matchMedia('(pointer: coarse)').matches);

  protected readonly menuTitle = computed<string>(() => {
    if (this.isFinished()) {
      return 'Geschafft!';
    }

    return 'Pause';
  });

  protected readonly continueLabel = computed<string>(() => {
    if (this.isFinished()) {
      return 'Noch einmal';
    }

    return 'Weiter';
  });

  private game: ProbeGame | null = null;

  constructor() {
    afterNextRender(() => this.start());
  }

  protected openMenu(): void {
    const menu = this.menu().nativeElement;

    this.game?.pause();

    if (!menu.open) {
      menu.showModal();
    }
  }

  /** Läuft bei jedem Schließen, auch über Escape. Nach dem Ausgang beginnt eine neue Runde. */
  protected onMenuClosed(): void {
    if (this.isFinished()) {
      this.resetRound();
    }

    // Der Browser gibt den Fokus an den Pausenknopf zurück — die Leertaste soll aber springen.
    this.pauseButton().nativeElement.blur();
    this.game?.play();
  }

  protected startOver(): void {
    this.resetRound();
    this.menu().nativeElement.close();
  }

  protected chooseTuning(tuning: TuningName): void {
    this.tuning.set(tuning);
    this.game?.setTuning(tuning);
    saveTuning(tuning);
  }

  private resetRound(): void {
    this.isFinished.set(false);
    this.game?.restart();
  }

  private start(): void {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d');

    if (context === null) {
      return;
    }

    const game = new ProbeGame(
      {
        host: this.hostElement.nativeElement,
        canvas,
        counter: this.counter().nativeElement,
        controls: { run: this.runPad().nativeElement, jump: this.jumpPad().nativeElement },
      },
      context,
      {
        threadsChanged: (count: number) => this.threadCount.set(count),
        buttonsChanged: (count: number) => this.buttonCount.set(count),
        finished: () => {
          this.isFinished.set(true);
          this.openMenu();
        },
        pauseRequested: () => this.openMenu(),
        touchDetected: () => this.isTouch.set(true),
        keyboardDetected: () => this.isTouch.set(false),
        measured: (summary: string) => this.measurement.set(summary),
      },
      this.tuning(),
      this.messen() === '1',
    );

    this.game = game;
    this.threadTotal.set(game.threadTotal);
    this.buttonTotal.set(game.buttonTotal);
    game.play();
    this.destroyRef.onDestroy(() => game.destroy());
  }
}
