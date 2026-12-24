import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

import { ImageSearchConfig, SearchTarget } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { hitTarget } from './image-search.types';

/** Bezugsseitenverhältnis der Suchfläche — passend zum Rest der App (`qst-map-canvas`). */
const IMAGE_ASPECT_RATIO = 16 / 9;
/** Wie lange die „Da ist nichts"-Rückmeldung stehen bleibt. */
const MISS_FEEDBACK_MS = 1200;

interface TargetView {
  readonly target: SearchTarget;
  readonly index: number;
  readonly found: boolean;
}

/**
 * Eventtyp `image_search`: ein Suchbild, versteckte Ziele darauf.
 *
 * Ein Tipp neben einem Ziel ist kein Sackgassen-Ende — er zählt als
 * Fehlversuch, das Weitersuchen bleibt möglich. Für die Sterne zählt, ob beim
 * Lösen **kein** Fehlgriff passiert ist (Plan Meilenstein 3, „Entschieden vor
 * dem Bauen" 1+2).
 */
@Component({
  selector: 'qst-image-search',
  imports: [TaskCard, ImageSlot],
  templateUrl: './image-search.html',
  styleUrl: './image-search.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageSearch {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish();
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<ImageSearchConfig>();
  readonly context = input.required<EventContext>();

  protected readonly foundIndexes = signal<readonly number[]>([]);
  protected readonly missCount = signal(0);
  protected readonly missMarker = signal<{ readonly x: number; readonly y: number } | null>(null);

  /** Der Hinweis bleibt bis zum nächsten Treffer, die Marke im Bild nur kurz. */
  private readonly isMissed = signal(false);

  private missMarkerTimeout: ReturnType<typeof setTimeout> | undefined;

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  protected readonly imageUrl = computed<string>(() =>
    this.content.assetUrl(this.context(), this.config().image),
  );

  protected readonly targetViews = computed<readonly TargetView[]>(() => {
    const found = this.foundIndexes();

    return this.config().targets.map((target: SearchTarget, index: number) => ({
      target,
      index,
      found: found.includes(index),
    }));
  });

  protected readonly foundLabel = computed<string>(
    () => `Gefunden ${this.foundIndexes().length} von ${this.requiredFinds()}`,
  );

  /**
   * Wie viele Treffer zum Lösen reichen — `find_count` deckt Aufgaben ab, bei
   * denen mehr gültige Objekte im Bild stecken als verlangt werden (jedes
   * davon zählt, nicht nur eine fest verdrahtete Teilmenge).
   */
  private readonly requiredFinds = computed<number>(() => {
    const config = this.config();

    return config.find_count ?? (config.find_all ? config.targets.length : 1);
  });

  protected readonly solved = computed<boolean>(
    () => this.foundIndexes().length >= this.requiredFinds(),
  );

  protected readonly notice = computed<string | null>(() => {
    if (this.solved()) {
      return 'Richtig!';
    }

    return this.isMissed() ? MISS_NOTICE : null;
  });

  protected readonly stepDone = this.run.scoredCount;
  protected readonly stepTotal = this.run.scoredTotal;

  constructor() {
    this.run.trackInteraction({ foundIndexes: this.foundIndexes, missCount: this.missCount });
    this.destroyRef.onDestroy(() => clearTimeout(this.missMarkerTimeout));
  }

  /** Fängt Tipps auf die Bildfläche — egal ob auf einem unsichtbaren Ziel oder daneben. */
  protected onImageTap(event: MouseEvent): void {
    // Enter auf der Fläche trägt keine Tipp-Stelle (`detail` 0) und wäre sonst immer ein Fehlgriff.
    if (this.solved() || event.detail === 0) {
      return;
    }

    const area = event.currentTarget as HTMLElement;
    const rect = area.getBoundingClientRect();
    const xPercent = ((event.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((event.clientY - rect.top) / rect.height) * 100;

    this.registerTap(xPercent, yPercent);
  }

  /** Tastatur-Weg: ein Ziel aus der unsichtbaren Liste — Enter zählt als Tipp genau darauf. */
  protected pickTarget(index: number): void {
    if (this.solved() || this.foundIndexes().includes(index)) {
      return;
    }

    this.markFound(index);
  }

  protected clearMissMarker(): void {
    this.missMarker.set(null);
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.finishStep({ kind: 'scored', correctFirstTry: this.missCount() === 0, retries: this.missCount() });
  }

  private registerTap(xPercent: number, yPercent: number): void {
    const targets = this.config().targets;
    const hit = hitTarget(targets, xPercent, yPercent, 1 / IMAGE_ASPECT_RATIO);

    if (hit === null) {
      this.registerMiss(xPercent, yPercent);

      return;
    }

    const index = targets.indexOf(hit);

    if (this.foundIndexes().includes(index)) {
      return;
    }

    this.markFound(index);
  }

  private registerMiss(xPercent: number, yPercent: number): void {
    this.missCount.update((count: number) => count + 1);
    this.missMarker.set({ x: xPercent, y: yPercent });
    this.isMissed.set(true);

    clearTimeout(this.missMarkerTimeout);
    this.missMarkerTimeout = setTimeout(() => this.clearMissMarker(), MISS_FEEDBACK_MS);
  }

  private markFound(index: number): void {
    this.foundIndexes.update((found: readonly number[]) => [...found, index]);
    this.isMissed.set(false);
  }
}
