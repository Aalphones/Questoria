import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { FIRST_IMAGES } from './assets';
import { Atelier } from './atelier/atelier';
import { Price } from './atelier/price/price';
import { Finale } from './finale/finale';
import { ProbeCounts, ProbeGame, ProbeScreen, countAllFinds } from './probe-game';
import { ProbeLine } from './probe-lines';
import { ProbeMedia } from './probe-media';
import { Furnishing, Piece, ProbeSave, loadSave } from './probe-store';

/** Länger wartet niemand auf Bilder: dann beginnt das Spiel und sie kommen nach. */
const MAX_LOADING_MILLISECONDS = 12_000;

/**
 * Das Probestück „Dächer der Altstadt“, erreichbar nur über `/probe`. Die Komponente trägt
 * Anzeige und Pausenmenü, gespielt wird in `ProbeGame`. Der ganze Ordner lässt sich löschen,
 * Bewegung und Level liegen unter `features/events/platformer/`.
 */
@Component({
  selector: 'qst-probe',
  imports: [Atelier, Finale, Price, RouterLink],
  providers: [ProbeMedia],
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
  private readonly menu = viewChild.required<ElementRef<HTMLDialogElement>>('menu');

  /** Aus der Adresse: `?messen=1` blendet die Bildrate ein. */
  readonly messen = input<string>();

  private readonly save: ProbeSave = loadSave();
  private readonly media = inject(ProbeMedia);
  private isDestroyed = false;

  /** Geladener Anteil der ersten Bilder, `null`, sobald gespielt wird. */
  protected readonly loading = signal<number | null>(this.media.isConfigured ? 0 : null);
  protected readonly isSoundOn = signal<boolean>(this.save.isSoundOn);
  protected readonly isMusicOn = signal<boolean>(this.save.isMusicOn);
  protected readonly totals = countAllFinds();
  protected readonly counts = signal<ProbeCounts>({
    threads: 0,
    buttons: 0,
    foundThreads: 0,
    foundButtons: 0,
  });
  protected readonly line = signal<ProbeLine | null>(null);
  protected readonly screen = signal<ProbeScreen>({ kind: 'play' });
  protected readonly measurement = signal<string>('');
  /** Auf Telefon und Tablet steht die Steuerung vom ersten Bild an da. */
  protected readonly isTouch = signal<boolean>(matchMedia('(pointer: coarse)').matches);

  private game: ProbeGame | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.game?.destroy();
    });
    afterNextRender(() => void this.prepare());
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
    // Der Browser gibt den Fokus an den Pausenknopf zurück — die Leertaste soll aber springen.
    this.pauseButton().nativeElement.blur();
    this.game?.play();
  }

  /** Aus dem Pausenmenü startet `onMenuClosed` die Schleife, vom Schluss aus niemand sonst. */
  protected startOver(): void {
    const menu = this.menu().nativeElement;

    this.game?.restart();

    if (menu.open) {
      menu.close();
    } else {
      this.game?.play();
    }
  }

  protected repair(piece: Piece): void {
    this.game?.repairPiece(piece);
  }

  protected furnish(item: Furnishing): void {
    this.game?.furnishRoom(item);
  }

  protected leaveAtelier(): void {
    this.game?.leaveAtelier();
  }

  protected finishFinale(): void {
    this.game?.finishFinale();
  }

  protected toggleMusic(): void {
    const isMusicOn = !this.isMusicOn();

    this.isMusicOn.set(isMusicOn);
    this.game?.setMusicOn(isMusicOn);
  }

  protected toggleSound(): void {
    const isSoundOn = !this.isSoundOn();

    this.isSoundOn.set(isSoundOn);
    this.game?.setSoundOn(isSoundOn);
  }

  /** Erst die Bilder der Dächer, dann das Spiel, dann im Hintergrund der Rest. */
  private async prepare(): Promise<void> {
    if (!this.media.isConfigured) {
      this.start();

      return;
    }

    const first = this.media.open().then(() =>
      this.media.load(FIRST_IMAGES, (share: number) => {
        if (this.loading() !== null) {
          this.loading.set(share);
        }
      }),
    );

    await Promise.race([first, delay(MAX_LOADING_MILLISECONDS)]);

    if (this.isDestroyed) {
      return;
    }

    this.loading.set(null);
    this.start();
    await first;
    this.refreshArt();
    await this.media.loadRest();
    this.refreshArt();
  }

  private refreshArt(): void {
    if (!this.isDestroyed) {
      this.game?.refreshArt();
    }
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
        countsChanged: (counts: ProbeCounts) => this.counts.set(counts),
        lineChanged: (line: ProbeLine | null) => this.line.set(line),
        screenChanged: (screen: ProbeScreen) => this.screen.set(screen),
        pauseRequested: () => this.openMenu(),
        touchDetected: () => this.isTouch.set(true),
        keyboardDetected: () => this.isTouch.set(false),
        measured: (summary: string) => this.measurement.set(summary),
      },
      this.save,
      this.media,
      this.messen() === '1',
    );

    this.game = game;
    game.play();
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise<void>((resolve: () => void) => setTimeout(resolve, milliseconds));
}
