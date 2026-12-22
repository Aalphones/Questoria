import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { Achievement, WorldRelease } from '../../models/content.types';
import type { NextStep } from '../../services/base-view.rules';
import { ContentService } from '../../services/content.service';
import { STORAGE_FULL_PREFIX } from '../../services/reward.rules';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { ReadAloudButton } from '../../ui/read-aloud-button/read-aloud-button';

const HINT_TEXT = 'Toll gemacht! Du hast diesen Ort geschafft.';
const STAR_INDEXES = [0, 1, 2] as const;
/** Reine Dekoration — Anzahl und Reihenfolge sind ohne Bedeutung, nur der Effekt zählt. */
const CONFETTI_PIECES = Array.from({ length: 10 }, (_unused: unknown, index: number) => index);

/**
 * Zeigt der Episoden-Screen nach dem letzten Event — keine eigene Route, ein
 * Ergebnis ohne vorangegangenen Lauf gibt es nicht (Plan Meilenstein 3, Phase
 * 5, AK 8). Liest den Lauf, rechnet nicht selbst: Sterne und Zahlen kommen
 * als Eingaben herein.
 */
@Component({
  selector: 'qst-result',
  imports: [RouterLink, ReadAloudButton, ImageSlot],
  templateUrl: './result.html',
  styleUrl: './result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Result {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  /** Tatsächlich gebuchte Zuwächse und Verluste am vollen Lager, wie `credit` sie meldet. */
  readonly gains = input.required<readonly string[]>();
  /** `null`: In dieser Welt gibt es keinen Unterschied zwischen Erstabschluss und Wiederholung. */
  readonly isFirstClear = input<boolean | null>(null);
  readonly nextStep = input<NextStep | null>(null);
  readonly stars = input.required<number>();
  readonly correctFirstTry = input.required<number>();
  readonly scoredTotal = input.required<number>();
  readonly dialogLines = input.required<number>();
  /** In dieser Welt insgesamt geschaffte Aufgaben — die dritte Kachel (Plan Phase 8). */
  readonly eventsCompletedTotal = input.required<number>();
  /** Neu freigeschaltete Erfolge dieses Laufs — leer, wenn keiner fällig wurde. */
  readonly achievements = input<readonly Achievement[]>([]);
  readonly mapLink = input.required<readonly string[]>();
  readonly timelineLink = input.required<readonly string[]>();

  protected readonly hintText = HINT_TEXT;
  protected readonly starIndexes = STAR_INDEXES;
  protected readonly confettiPieces = CONFETTI_PIECES;

  protected readonly receivedLines = computed<readonly string[]>(() =>
    this.gains().filter((line: string) => !line.startsWith(STORAGE_FULL_PREFIX)),
  );

  /** Was das Lager nicht mehr aufnehmen konnte. Es ist verloren und wird deshalb eigens genannt. */
  protected readonly lostLines = computed<readonly string[]>(() =>
    this.gains().filter((line: string) => line.startsWith(STORAGE_FULL_PREFIX)),
  );

  protected readonly clearText = computed<string | null>(() => {
    const isFirst = this.isFirstClear();
    if (isFirst === null) return null;
    if (isFirst) return 'Erster Abschluss: Du bekommst die Belohnung dieser Mission.';

    return this.receivedLines().length > 0
      ? 'Wiederholung: Du bekommst die Wiederholungsbelohnung.'
      : 'Wiederholung: Diesmal gibt es keine neue Belohnung.';
  });

  protected readonly correctAnswersLabel = computed<string>(
    () => `${this.correctFirstTry()} / ${this.scoredTotal()}`,
  );

  protected achievementIconUrl(achievement: Achievement): string {
    return this.content.assetUrl(this.release(), achievement.icon);
  }
}
