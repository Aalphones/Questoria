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

import { ProbeGame, countAllFinds } from './probe-game';
import { ProbeLine } from './probe-lines';
import { ProbeSave, loadSave } from './probe-store';

/** Was Romy im Atelier flicken kann. */
type Piece = 'umbrella' | 'lantern';

/**
 * Das Probestück „Dächer der Altstadt“, erreichbar nur über `/probe`. Die Komponente trägt
 * Anzeige und Pausenmenü, gespielt wird in `ProbeGame`. Der ganze Ordner lässt sich löschen,
 * Bewegung und Level liegen unter `features/events/platformer/`.
 */
@Component({
  selector: 'qst-probe',
  imports: [RouterLink],
  templateUrl: './probe.html',
  styleUrls: ['./probe-palette.scss', './probe.scss', './probe-buttons.scss'],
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
  private readonly bubble = viewChild.required<ElementRef<HTMLElement>>('bubble');
  private readonly atelier = viewChild.required<ElementRef<HTMLDialogElement>>('atelier');
  private readonly menu = viewChild.required<ElementRef<HTMLDialogElement>>('menu');

  /** Aus der Adresse: `?messen=1` blendet die Bildrate ein. */
  readonly messen = input<string>();

  private readonly save: ProbeSave = loadSave();

  protected readonly isMusicOn = signal<boolean>(this.save.isMusicOn);
  protected readonly totals = countAllFinds();
  protected readonly threadCount = signal<number>(0);
  protected readonly buttonCount = signal<number>(0);
  protected readonly line = signal<ProbeLine | null>(null);
  /** Platzhalter bis P3: diese Stücke stehen im Atelier zur Wahl. */
  protected readonly offers = signal<readonly Piece[]>([]);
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
      return 'Weiter spielen';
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

  /** Läuft bei jedem Schließen, auch über Escape. */
  protected onMenuClosed(): void {
    this.isFinished.set(false);

    // Der Browser gibt den Fokus an den Pausenknopf zurück — die Leertaste soll aber springen.
    this.pauseButton().nativeElement.blur();
    this.game?.play();
  }

  protected startOver(): void {
    this.game?.restart();
    this.menu().nativeElement.close();
  }

  protected repair(piece: Piece): void {
    this.atelier().nativeElement.close(piece);
  }

  /** Auch Escape schließt: dann geht Romy ohne ein neues Stück hinaus. */
  protected onAtelierClosed(): void {
    const dialog = this.atelier().nativeElement;
    const piece = dialog.returnValue;

    dialog.returnValue = '';

    if (piece === 'umbrella') {
      this.game?.leaveAtelier({ hasUmbrella: true });
    } else if (piece === 'lantern') {
      this.game?.leaveAtelier({ hasLantern: true });
    } else {
      this.game?.leaveAtelier({});
    }
  }

  protected toggleMusic(): void {
    const isMusicOn = !this.isMusicOn();

    this.isMusicOn.set(isMusicOn);
    this.game?.setMusicOn(isMusicOn);
  }

  /** Das zweite Stück gibt es erst, wenn der Weg des ersten geschafft ist. */
  private enterAtelier(): void {
    const { game } = this;

    if (game === null) {
      return;
    }

    const { hasUmbrella, hasLantern } = game.skills;
    const isTowerDone = game.hasFinished('tower');
    const isYardDone = game.hasFinished('yard');

    if (isTowerDone && isYardDone) {
      this.isFinished.set(true);
      this.openMenu();

      return;
    }

    const offers: Piece[] = [];

    if (!hasUmbrella && (!hasLantern || isYardDone)) {
      offers.push('umbrella');
    }

    if (!hasLantern && (!hasUmbrella || isTowerDone)) {
      offers.push('lantern');
    }

    this.offers.set(offers);
    this.atelier().nativeElement.showModal();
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
        bubble: this.bubble().nativeElement,
        controls: { run: this.runPad().nativeElement, jump: this.jumpPad().nativeElement },
      },
      context,
      {
        threadsChanged: (count: number) => this.threadCount.set(count),
        buttonsChanged: (count: number) => this.buttonCount.set(count),
        lineChanged: (line: ProbeLine | null) => this.line.set(line),
        atelierEntered: () => this.enterAtelier(),
        pauseRequested: () => this.openMenu(),
        touchDetected: () => this.isTouch.set(true),
        keyboardDetected: () => this.isTouch.set(false),
        measured: (summary: string) => this.measurement.set(summary),
      },
      this.save,
      this.messen() === '1',
    );

    this.game = game;
    game.play();
    this.destroyRef.onDestroy(() => game.destroy());
  }
}
