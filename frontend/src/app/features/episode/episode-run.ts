import { Service, computed, inject, signal } from '@angular/core';

import { EventOutcome } from '../../models/event-runtime.types';
import { StoredRun } from '../../models/game-state.types';
import { RunToken } from '../../models/world-actions.types';
import { RunStoreService } from '../../services/run-store.service';
import { deriveEventSeed } from '../../services/variation';

/**
 * Der Stand des laufenden Durchgangs durch eine Episode: an welchem Event er
 * steht und wie viele bewertete Events beim ersten Versuch saßen.
 *
 * Wird von `EpisodeScreen` bereitgestellt, **nicht** global — jeder Besuch
 * einer Episode bekommt einen frischen Lauf. Die Event-Komponenten kennen von
 * ihrer Umgebung nur diesen Dienst und melden über `finish()` Vollzug.
 */
/** Ein Zeitabschnitt ohne Ereignis über dieser Dauer zählt nur mit dieser Dauer (Plan Phase 8, AK 4). */
const MAX_GAP_MS = 5 * 60 * 1000;

/** Verbindung eines Laufs zu seinem Eintrag im Spielstand. */
interface RunSlot {
  readonly runId: string;
  /** Der Schritt, den die nächste Speicherung ablöst. Anfangs kann er zu einem fremden Lauf gehören. */
  expected: RunToken | null;
  /** Der letzte Zwischenstand liegt noch nicht auf dem Gerät. */
  isUnsaved: boolean;
}

@Service()
export class EpisodeRun {
  private readonly runStore = inject(RunStoreService);

  /** Für welche Episode dieser Lauf gerade steht — gesetzt von `EpisodeScreen`, nötig um den Fortschritt zuzuordnen (Phase 6). */
  private themeId = '';
  private episodeId = '';

  private slot: RunSlot = newSlot();
  /** Speicherungen laufen nacheinander, jede braucht den Schritt der vorigen. */
  private saving: Promise<void> = Promise.resolve();

  /** Ein anderes Gerät oder ein anderer Tab hat den gespeicherten Lauf übernommen. */
  readonly isDisplaced = signal(false);

  /**
   * Startwert des Variationssystems (Plan Phase 1) — `null`, bis das Gerüst
   * ihn setzt (frisch gezogen oder aus einem angefangenen Lauf zurückgeholt).
   * Solange er fehlt, bleibt die Event-Konfiguration im Ladezustand stehen.
   */
  readonly seed = signal<number | null>(null);

  /**
   * Startwert je Event, abgeleitet aus `seed` und der Position in der
   * Eventliste — dieselbe Aufgabe zieht sonst bei jedem Event denselben
   * ersten Zufallswert.
   */
  readonly eventSeed = computed<number | null>(() => {
    const runSeed = this.seed();

    return runSeed === null ? null : deriveEventSeed(runSeed, this.eventIndex());
  });

  /** Position in `Episode.events` — steht der Index hinter dem letzten Event, ist die Episode durch. */
  readonly eventIndex = signal(0);
  /** Wie viele bewertete Events (Aufgaben) bisher gespielt wurden. */
  readonly scoredCount = signal(0);
  /** Wie viele bewertete Events die Episode insgesamt hat — gesetzt vom Episoden-Screen. */
  readonly scoredTotal = signal(0);
  /** Davon beim ersten Versuch richtig — die Grundlage der Sternenformel (Phase 5). */
  readonly correctFirstTryCount = signal(0);
  /**
   * `card_id` aus einem gespielten `reward`-Event, `null` ohne eine — gemerkt,
   * nicht verwendet. Meilenstein 5 hängt hier die echte Kartenvergabe an.
   */
  readonly pendingCardId = signal<string | null>(null);

  /** Zeitstempel des zuletzt abgeschlossenen Events — Grundlage der Spielzeit-Messung. */
  private lastEventAt: number | null = null;
  /** Summe der Abstände zwischen den Events, gedeckelt (Plan Phase 8, AK 4). */
  readonly playtimeMs = signal(0);

  /** Hält den Statistik-Versand davon ab, sich bei einem erneuten Effekt-Lauf zu wiederholen. */
  private statisticsSent = false;

  /**
   * Kennung dieses Laufs — überlebt das Fortsetzen. Schützt die Statistik vor
   * Doppelzählung, wenn derselbe abgeschlossene Lauf nach totem Server
   * erneut auf die Reise geht.
   */
  get runId(): string {
    return this.slot.runId;
  }

  /** Für welche Episode gespeichert wird — aufgerufen von `EpisodeScreen` bei jedem Episodenwechsel. */
  configure(themeId: string, episodeId: string): void {
    this.themeId = themeId;
    this.episodeId = episodeId;
  }

  finish(outcome: EventOutcome): void {
    if (outcome.kind === 'scored') {
      this.scoredCount.update((count: number) => count + 1);

      if (outcome.correctFirstTry) {
        this.correctFirstTryCount.update((count: number) => count + 1);
      }
    }

    this.eventIndex.update((index: number) => index + 1);
    this.trackPlaytime();
    this.persist();
  }

  restart(): void {
    this.eventIndex.set(0);
    this.scoredCount.set(0);
    this.correctFirstTryCount.set(0);
    this.pendingCardId.set(null);
    this.lastEventAt = null;
    this.playtimeMs.set(0);
    this.seed.set(null);
    this.statisticsSent = false;
    this.isDisplaced.set(false);
    this.slot = newSlot();
  }

  /** Startet einen neuen Lauf. Er löst ab, was jetzt im Spielstand steht. */
  begin(seed: number): void {
    this.slot.expected = this.runStore.currentToken(this.themeId);
    this.seed.set(seed);
  }

  /** Setzt einen gespeicherten Lauf fort („Weiterspielen"). Er bleibt dabei gespeichert. */
  resume(stored: StoredRun, seed: number): void {
    const { runId, step } = stored;
    this.slot = { runId, expected: { runId, step }, isUnsaved: false };
    this.eventIndex.set(stored.eventIndex);
    this.scoredCount.set(stored.scoredCount);
    this.correctFirstTryCount.set(stored.correctFirstTryCount);
    this.seed.set(seed);
  }

  /**
   * Wartet, bis der letzte Zwischenstand auf dem Gerät liegt, und versucht es nach einem Fehlschlag
   * noch einmal. `null`, wenn er nicht abgelegt werden konnte.
   */
  async secure(): Promise<RunToken | null> {
    const { slot } = this;
    await this.saving;
    if (slot === this.slot && slot.isUnsaved && !this.isDisplaced()) {
      this.persist();
      await this.saving;
    }
    return slot.isUnsaved ? null : slot.expected;
  }

  /**
   * Einmalig aufrufbar — der Aufrufer (`EpisodeScreen`) markiert damit, dass
   * die Statistik dieses Laufs schon auf die Reise ging. `true`, wenn dieser
   * Aufruf der erste war (Plan Phase 8, Checkliste Doppelzählung a).
   */
  markStatisticsSent(): boolean {
    if (this.statisticsSent) {
      return false;
    }

    this.statisticsSent = true;
    return true;
  }

  /**
   * Zählt den Abstand zum vorherigen Event dazu, gedeckelt auf `MAX_GAP_MS` —
   * ein liegen gelassenes Spiel darf keine Stunden gutgeschrieben bekommen
   * (Plan Phase 8, AK 4). Vor dem ersten Event gibt es keinen Abstand.
   */
  private trackPlaytime(): void {
    const now = Date.now();

    if (this.lastEventAt !== null) {
      const gap = Math.min(now - this.lastEventAt, MAX_GAP_MS);
      this.playtimeMs.update((elapsed: number) => elapsed + gap);
    }

    this.lastEventAt = now;
  }

  /** Nach jedem abgeschlossenen Event — ein geschlossener Tab meldet sich nicht ab (Plan AK 2). */
  private persist(): void {
    const { slot, themeId, episodeId } = this;
    const seed = this.seed();

    if (themeId === '' || episodeId === '' || seed === null) {
      return;
    }

    const run = {
      themeId,
      runId: slot.runId,
      episodeId,
      eventIndex: this.eventIndex(),
      scoredCount: this.scoredCount(),
      correctFirstTryCount: this.correctFirstTryCount(),
      seed,
    };

    slot.isUnsaved = true;
    this.saving = this.saving.then(async () => {
      const result = await this.runStore.save(run, slot.expected);
      if (result.ok) {
        const { step } = result.save.state.run ?? { step: 0 };
        slot.expected = { runId: slot.runId, step };
        slot.isUnsaved = false;
      } else if (slot === this.slot && (result.error === 'run' || result.error === 'release')) {
        this.isDisplaced.set(true);
      }
    });
  }
}

function newSlot(): RunSlot {
  return { runId: crypto.randomUUID(), expected: null, isUnsaved: false };
}
