import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { PlatformerConfig, PlatformerGate } from '../../../models/content.types';
import { EventContext, EventOutcome } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { Icon } from '../../../ui/icon/icon';
import { QuestionStrip } from '../../../ui/question-strip/question-strip';
import { StockBar, StockItem } from '../../../ui/stock-bar/stock-bar';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { questionAudioUrlOf } from '../question-audio';
import { describeAnswers } from './answer-places';
import { readClimbColors } from './climb-colors';
import {
  ClimbFinds,
  ClimbSave,
  NEW_CLIMB,
  collected,
  heldFinds,
  newFinds,
} from './climb-progress';
import { Gate } from './gates';
import { Box, Level } from './level';
import { GateAnswer, PlatformerGame } from './platformer-game';
import { readLevel } from './platformer.types';

const OPEN_NOTICE = 'Genau! Das Tor ist offen.';
/** So lange bleibt die Frage nach der richtigen Antwort noch stehen. */
const OPEN_NOTICE_MS = 2500;

/**
 * Eventtyp `platformer`: ein Kletterlevel mit null bis fünf Fragentoren. Zeichnen und Rechnen
 * liegen in `PlatformerGame`, hier stehen Vorrat, Frage, Tasten und das Ergebnis.
 */
@Component({
  selector: 'qst-platformer',
  imports: [Icon, QuestionStrip, StockBar],
  templateUrl: './platformer.html',
  styleUrl: './platformer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'episode-stage-fill',
    role: 'group',
    'aria-label': 'Klettern. Laufen mit den Pfeiltasten, springen mit der Leertaste.',
    tabindex: '-1',
  },
})
export class Platformer {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly pause = inject(StagePause);
  private readonly run = inject(EpisodeRun);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<PlatformerConfig>();
  readonly context = input.required<EventContext>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stockElement = viewChild.required('stockBar', { read: ElementRef<HTMLElement> });
  private readonly runPad = viewChild.required<ElementRef<HTMLElement>>('runPad');
  private readonly jumpPad = viewChild.required<ElementRef<HTMLElement>>('jumpPad');

  private readonly level = computed<Level>(() =>
    readLevel(this.config().level, this.config().gates),
  );
  private readonly climb = signal<ClimbSave>(NEW_CLIMB);
  private readonly finds = linkedSignal<ClimbFinds>(() => newFinds(this.climb()));
  private readonly gate = signal<Gate | null>(null);
  /** Das eben geöffnete Tor, solange seine Frage noch steht. */
  private readonly openedGate = signal<Gate | null>(null);
  private readonly isMissed = signal(false);
  private readonly game = signal<PlatformerGame | null>(null);
  private openedTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly hasPads = signal(matchMedia('(pointer: coarse)').matches);

  protected readonly question = computed<PlatformerGate | null>(() => {
    const gate = this.gate() ?? this.openedGate();

    return gate === null ? null : (this.config().gates?.[gate.index] ?? null);
  });
  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.question()?.question_audio_path),
  );
  protected readonly notice = computed<string | null>(() => {
    if (this.gate() === null) {
      return OPEN_NOTICE;
    }

    return this.isMissed() ? MISS_NOTICE : null;
  });
  /** Frage und Antworten für Vorleseprogramme, das Ergebnis meldet die Fragezeile selbst. */
  protected readonly announcement = computed<string>(() => {
    const gate = this.gate();

    if (gate === null) {
      return '';
    }

    const { question = '' } = this.config().gates?.[gate.index] ?? {};

    return `${question} ${describeAnswers(gate.blocks, this.labels()[gate.index] ?? [])}`;
  });

  /** Was dieses Level hergibt und die Welt als Rohstoff führt, von Anfang an sichtbar. */
  protected readonly stock = computed<readonly StockItem[]>(() => {
    const level = this.level();
    const { thread, button, treasure } = this.config().loot ?? {};
    const finds = this.finds();
    const hasThreads =
      level.threads.length > 0 || level.boxes.some((box: Box) => box.content === 'threads');
    const amounts = new Map<string, number>();
    const add = (resource: string | undefined, isInLevel: boolean, amount: number): void => {
      if (resource !== undefined && isInLevel) {
        amounts.set(resource, (amounts.get(resource) ?? 0) + amount);
      }
    };

    add(thread, hasThreads, finds.thread);
    add(button, level.buttons.length > 0, finds.button);
    add(treasure, level.treasures.length > 0, finds.treasure);

    return [...amounts].map(([id, amount]: [string, number]) => this.stockItem(id, amount));
  });

  private readonly labels = computed<readonly (readonly string[])[]>(() =>
    (this.config().gates ?? []).map((gate: PlatformerGate) =>
      gate.answers.map((answer: { readonly label: string }) => answer.label),
    ),
  );

  private readonly followPause = effect(() => {
    const game = this.game();
    const isPaused = this.pause.isOpen();

    untracked(() => {
      if (isPaused) {
        game?.pause();
        this.narration.stop();
      } else {
        game?.play();
        // Sonst stünde der Fokus auf dem Pausenknopf, und die Leertaste öffnete sie wieder.
        this.host.nativeElement.focus({ preventScroll: true });
      }
    });
  });

  constructor() {
    this.run.trackInteraction({ climb: this.climb });
    this.pause.ways.set([
      { label: 'Hilf mir rüber', icon: 'jump', run: () => this.game()?.help() },
      { label: 'Zum letzten Haltepunkt', icon: 'back', run: () => this.game()?.returnToCheckpoint() },
    ]);
    afterNextRender(() => this.game.set(this.createGame()));
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.openedTimer);
      this.game()?.destroy();
      this.narration.stop();
      this.pause.ways.set([]);
    });
  }

  /** Auch mit der Maus lässt es sich über die Tasten auf dem Bildschirm spielen. */
  protected showPads(): void {
    this.hasPads.set(true);
  }

  private createGame(): PlatformerGame {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d');

    if (context === null) {
      throw new Error('Der Browser gibt keine 2D-Zeichenfläche her.');
    }

    return new PlatformerGame(
      {
        canvas,
        context,
        stock: this.stockElement().nativeElement,
        controls: { run: this.runPad().nativeElement, jump: this.jumpPad().nativeElement },
      },
      {
        level: this.level(),
        labels: this.labels(),
        colors: readClimbColors(this.host.nativeElement),
        save: this.climb(),
        foundBefore: this.run.foundBefore(),
      },
      {
        findsChanged: (finds: ClimbFinds) => this.finds.set(finds),
        gateChanged: (gate: Gate | null) => this.enterGate(gate),
        answered: (answer: GateAnswer) => this.showAnswer(answer),
        progressMade: (save: ClimbSave) => this.climb.set(save),
        finished: () => this.finish(),
        pauseRequested: () => this.pause.isOpen.set(true),
        touchDetected: () => this.hasPads.set(true),
        keyboardDetected: () => this.hasPads.set(false),
      },
    );
  }

  private enterGate(gate: Gate | null): void {
    this.gate.set(gate);
    this.isMissed.set(false);

    if (gate === null) {
      // Nach der richtigen Antwort läuft die Aufnahme aus, die Frage steht ja noch da.
      if (this.openedGate() === null) {
        this.narration.stop();
      }

      return;
    }

    this.clearOpened();

    const question = this.question();

    if (question !== null && this.narration.mode() === 'listen') {
      this.narration.speak(question.question, this.questionAudioUrl());
    }
  }

  private showAnswer({ gate, isCorrect }: GateAnswer): void {
    this.isMissed.set(!isCorrect);

    if (isCorrect) {
      this.openedGate.set(gate);
      this.openedTimer = setTimeout(() => this.openedGate.set(null), OPEN_NOTICE_MS);
    }
  }

  private clearOpened(): void {
    clearTimeout(this.openedTimer);
    this.openedGate.set(null);
  }

  private finish(): void {
    const level = this.level();
    const save = this.climb();
    const found = heldFinds(level, save, this.run.foundBefore());
    const finds = {
      collected: collected(level, save, found, this.config().loot ?? {}),
      found,
    };
    let outcome: EventOutcome = { kind: 'story', ...finds };

    if (level.gates.length > 0) {
      outcome = {
        kind: 'scored',
        correctFirstTry: save.mistakes === 0,
        retries: save.mistakes,
        answer: save.firstAnswers,
        ...finds,
      };
    }

    this.finishStep(outcome);
  }

  private stockItem(id: string, amount: number): StockItem {
    const context = this.context();
    const rules = this.content.rulesFor(context.world_id, context.release_id);
    const label = rules?.labels?.['resources']?.[id];

    return {
      id,
      name: label?.name ?? id,
      amount,
      imageUrl: label?.image === undefined ? null : this.content.assetUrl(context, label.image),
    };
  }
}
