import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ResourceLoaderParams,
  Type,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';

import {
  Achievement,
  DialogConfig,
  Episode,
  EpisodeEvent,
  EventFile,
  EventType,
  WorldConfig,
  WorldContext,
} from '../../models/content.types';
import { EventContext } from '../../models/event-runtime.types';
import { LoadState, StoredRun } from '../../models/game-state.types';
import { evaluate } from '../../services/achievement.rules';
import { AchievementService } from '../../services/achievement.service';
import { ContentService } from '../../services/content.service';
import { GameStateService } from '../../services/game-state.service';
import { ProgressService } from '../../services/progress.service';
import { RunStoreService } from '../../services/run-store.service';
import { StatisticsService } from '../../services/statistics.service';
import { VariantHistoryService } from '../../services/variant-history.service';
import { seededRandom } from '../../services/variation';
import { ContentError } from '../../ui/content-error/content-error';
import { Hud } from '../../ui/hud/hud';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { Result } from '../result/result';
import { EpisodeRun } from './episode-run';
import { SCORED_EVENT_TYPES, assertPlayableConfig, loadEventComponent } from './event-type-map';
import { eventRefOf, resolveEventConfig } from './resolve-event-config';
import { ResumePrompt } from './resume-prompt/resume-prompt';
import { starsForRun } from '../../services/star.rules';

/**
 * Das Ablauf-Gerüst unter `theme/:themeId/episode/:episodeId`: Es lädt die
 * Episode, spielt ihre Eventliste strikt der Reihe nach ab und setzt pro Event
 * die passende Komponente ein ([ADR-004](../../../../../docs/decisions/004-event-engine.md)).
 * Welcher Eventtyp gerade läuft, weiß es nicht — die Zuordnung steht allein in
 * `event-type-map.ts`.
 *
 * Heißt `EpisodeScreen`, nicht `Episode` — der Name würde sonst den
 * gleichnamigen Content-Typ verdecken, den diese Klasse selbst braucht (gleiche
 * Begründung wie bei `MapScreen`).
 */
@Component({
  selector: 'qst-episode',
  imports: [NgComponentOutlet, RouterLink, Hud, ContentError, ImageSlot, Result, ResumePrompt],
  templateUrl: './episode.html',
  styleUrl: './episode.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EpisodeRun],
})
export class EpisodeScreen {
  private readonly content = inject(ContentService);
  private readonly gameState = inject(GameStateService);
  private readonly progressService = inject(ProgressService);
  private readonly achievementService = inject(AchievementService);
  private readonly statisticsService = inject(StatisticsService);
  private readonly runStore = inject(RunStoreService);
  private readonly variantHistory = inject(VariantHistoryService);
  private readonly run = inject(EpisodeRun);

  readonly themeId = input.required<string>();
  readonly episodeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  /** Zurück führt auf die Ortskarte, aus der die Episode gestartet wurde (Design: `dialog→map`). */
  protected readonly mapBackLink = computed<readonly string[]>(() => {
    const mapId = this.mapIdOfEpisode();

    if (mapId === null) {
      return ['/theme', this.themeId(), 'timeline'];
    }

    return ['/theme', this.themeId(), 'map', mapId];
  });

  protected readonly levelLabel = computed<string | null>(() => {
    const world = this.world();
    const levelId = this.gameState.activeDifficultyLevel();

    return world?.difficulty_levels.find((level) => level.id === levelId)?.label ?? null;
  });

  /** Anzeigename des Orts — der Node-Name, nicht die Episode (die kennt keinen eigenen Namen). */
  protected readonly locationName = computed<string | null>(() => {
    for (const map of this.world()?.maps ?? []) {
      const node = map.nodes.find((entry) => entry.episode_ref === this.episodeId());

      if (node !== undefined) {
        return node.name;
      }
    }

    return null;
  });

  /** `themeId`/`episodeId` sind Pflicht-Inputs, erst zur Laufzeit gesetzt — der HTTP-Aufruf
   * muss also reagieren, statt sie im Feld-Initialisierer direkt zu lesen. */
  private readonly episodeRequest = computed(() => ({
    world: this.world(),
    episodeId: this.episodeId(),
  }));

  private readonly episodeResponse = toSignal(
    toObservable(this.episodeRequest).pipe(
      switchMap((request) =>
        (request.world === null
          ? of<LoadState<Episode>>({ status: 'error', message: 'Diese Welt ist nicht verfügbar.' })
          : asLoadState(this.content.getEpisode(request.world, request.episodeId))
        ).pipe(map((state) => ({ request, state }))),
      ),
    ),
  );

  protected readonly episodeState = computed<LoadState<Episode>>(() => {
    const response = this.episodeResponse();

    return response?.request === this.episodeRequest() ? response.state : { status: 'loading' };
  });

  protected readonly backgroundUrl = computed<string | null>(() => {
    const episode = this.loadedEpisode();

    const world = this.world();

    return episode === null || world === null
      ? null
      : this.content.assetUrl(world, episode.background);
  });

  protected readonly backgroundLabel = computed<string>(
    () => this.loadedEpisode()?.background ?? '',
  );

  /** Das Event, das gerade läuft — `null`, sobald die Eventliste durch ist. */
  protected readonly currentEvent = computed<EpisodeEvent | null>(
    () => this.loadedEpisode()?.events[this.run.eventIndex()] ?? null,
  );

  /**
   * Lädt die Komponente zum laufenden Eventtyp. Ein Typ ohne Eintrag in der
   * Tabelle landet im Fehlerzustand — das Template zeigt dann die Meldung
   * statt einer leeren Bühne.
   */
  protected readonly eventComponent = resource<Type<unknown>, EventType | undefined>({
    // Ohne laufendes Event bleibt die Ressource untätig — Angular ruft den
    // Loader nur auf, wenn `params` einen Wert liefert.
    params: (): EventType | undefined => this.currentEvent()?.type,
    loader: ({ params }: ResourceLoaderParams<EventType | undefined>): Promise<Type<unknown>> =>
      loadEventComponent(params),
  });

  private readonly eventConfigRequest = computed<EventConfigRequest>(() => ({
    event: this.currentEvent(),
    world: this.world(),
    difficultyLevelId: this.gameState.activeDifficultyLevel() ?? '',
    // `null`, solange der Startwert dieses Laufs noch nicht feststeht (frisch
    // gezogen oder aus einem angefangenen Lauf zurückgeholt) — die Auflösung
    // wartet dann, statt mit einem geratenen Wert loszulegen (Plan Phase 1, AK 3).
    eventSeed: this.run.eventSeed(),
  }));

  /**
   * Die fertige Konfiguration des laufenden Events: inline direkt aus der
   * Episode, ausgelagert über `config.ref` nachgeladen, auf die aktive
   * Lernstufe aufgelöst und — seit dem Variationssystem (Plan Phase 1) — bei
   * Pool oder generierter Fassung auf eine konkrete Aufgabe reduziert. Solange
   * geladen wird oder der Startwert fehlt, zeigt die Bühne denselben
   * Zwischenzustand wie beim Episodenladen.
   */
  private readonly eventConfigResponse = toSignal(
    toObservable(this.eventConfigRequest).pipe(
      switchMap((request) =>
        this.loadEventConfig(request).pipe(map((state) => ({ request, state }))),
      ),
    ),
  );

  private readonly resolvedEventState = computed<LoadState<ResolvedEventState>>(() => {
    const response = this.eventConfigResponse();

    return response?.request === this.eventConfigRequest() ? response.state : { status: 'loading' };
  });

  /** Die reine Konfiguration für die Event-Komponente — sie sieht `usedPoolItemId` nie. */
  protected readonly eventConfigState = computed<LoadState<unknown>>(() => {
    const state = this.resolvedEventState();

    return state.status === 'loaded' ? { status: 'loaded', data: state.data.config } : state;
  });

  /** Merkt eine aus einem Pool gezogene Fassung vor — sie soll nicht gleich wieder gezogen werden. */
  private readonly recordVariantUse = effect(() => {
    const state = this.resolvedEventState();

    if (
      state.status !== 'loaded' ||
      state.data.usedPoolItemId === null ||
      state.data.eventId === null
    ) {
      return;
    }

    const eventId = state.data.eventId;
    const usedPoolItemId = state.data.usedPoolItemId;

    untracked(() => this.variantHistory.recordUse(eventId, usedPoolItemId));
  });

  /** Ein Wechsel des Events erzeugt eine neue Bühne — sonst spielt die alte Komponente mit neuen Daten weiter. */
  protected readonly eventSlot = computed<readonly number[]>(() => [this.run.eventIndex()]);

  protected readonly eventErrorMessage = computed<string | null>(() => {
    if (this.eventComponent.error() !== undefined) {
      return 'Dieses Ereignis kennt die App noch nicht — geh über „Zurück“ auf die Karte.';
    }

    if (this.eventConfigState().status === 'error') {
      return 'Dieses Ereignis konnte nicht geladen werden — geh über „Zurück“ auf die Karte.';
    }

    return null;
  });

  protected readonly eventInputs = computed<Record<string, unknown>>(() => {
    const state = this.eventConfigState();

    return {
      config: state.status === 'loaded' ? state.data : null,
      context: this.eventContext(),
    };
  });

  /** Ohne gewählte Lernstufe kommt der Screen gar nicht erst zustande — dafür sorgt der Guard. */
  private readonly eventContext = computed<EventContext | null>(() => {
    const world = this.world();

    return world === null
      ? null
      : {
          world_id: world.world_id,
          release_id: world.release_id,
          difficultyLevelId: this.gameState.activeDifficultyLevel() ?? '',
        };
  });

  /**
   * Wie viele Aufgaben diese Episode hat — die Aufgaben-Karte zeigt daraus ihre
   * Fortschrittspunkte. Welche Typen bewertet werden, weiß allein die Typ-Tabelle.
   */
  private readonly trackScoredTotal = effect(() => {
    const episode = this.loadedEpisode();
    const scoredEvents = (episode?.events ?? []).filter((event: EpisodeEvent) =>
      SCORED_EVENT_TYPES.has(event.type),
    );

    untracked(() => this.run.scoredTotal.set(scoredEvents.length));
  });

  /** Eine andere Episode heißt ein neuer Lauf — die Route lässt den Screen sonst stehen. */
  private readonly resetOnEpisodeChange = effect(() => {
    const themeId = this.themeId();
    const episodeId = this.episodeId();

    untracked(() => {
      this.run.configure(themeId, episodeId);
      this.run.restart();
      this.completion.set('open');
      this.newAchievements.set([]);
    });
  });

  /**
   * Angefangener Lauf im Browser-Speicher — `null` sobald die Entscheidung
   * gefallen ist oder gar keiner passt. Solange er gesetzt ist, zeigt das
   * Template den Dialog statt der Bühne (Plan Phase 6, AK 3/5).
   */
  protected readonly pendingResume = signal<StoredRun | null>(null);

  /**
   * Prüft einmal je Episodenladen, ob ein passender angefangener Lauf
   * existiert. Ein Eintrag zu einer anderen Episode bleibt unangetastet — er
   * gehört dorthin und wird erst durch deren eigenes Speichern überschrieben.
   */
  private readonly checkForResumableRun = effect(() => {
    const episode = this.loadedEpisode();
    const themeId = this.themeId();
    const episodeId = this.episodeId();

    if (episode === null) {
      return;
    }

    untracked(() => {
      const stored = this.runStore.load();

      if (stored !== null && stored.themeId === themeId && stored.episodeId === episodeId) {
        const isResumable = stored.eventIndex > 0 && stored.eventIndex < episode.events.length;

        if (isResumable) {
          this.pendingResume.set(stored);
          return;
        }

        if (stored.eventIndex === episode.events.length) {
          // Alles gespielt, nur der Abschluss fehlt noch — etwa nach einem geschlossenen Tab.
          void this.resumeStoredRun(stored);
          return;
        }

        // Passt nicht mehr zur Episode — still verwerfen (Plan AK 7).
        void this.discardStoredRun();
        return;
      }

      // Kein Wiedereinstieg zu entscheiden — der Lauf startet frisch, braucht
      // also gleich seinen eigenen Startwert (Plan Phase 1, AK 3).
      void this.startFresh(episodeId);
    });
  });

  /** Zieht einen neuen Startwert und zählt damit den Versuch dieser Episode hoch. */
  private async startFresh(episodeId: string): Promise<void> {
    const { runId } = this.run;
    const seed = await this.runStore.startSeedFor(episodeId);

    if (this.run.runId === runId) {
      this.run.begin(seed);
    }
  }

  /** Die Eventliste ist durch — der Episoden-Screen zeigt ab hier den Ergebnis-Screen statt der Bühne. */
  protected readonly isEpisodeFinished = computed<boolean>(() => {
    const episode = this.loadedEpisode();

    return episode !== null && this.run.eventIndex() >= episode.events.length;
  });

  /**
   * Summe der Dialogzeilen aller `dialog`-Events der Episode — die einzige
   * Stelle, an der das Gerüst einen Eventtyp beim Namen nennt. Es ist eine
   * Statistik über den Content, keine Ablaufsteuerung, und fällt weg, sobald
   * Meilenstein 4 echte Statistiken führt.
   */
  protected readonly dialogLineCount = computed<number>(() =>
    (this.loadedEpisode()?.events ?? [])
      .filter((event: EpisodeEvent): boolean => event.type === 'dialog')
      .reduce(
        (sum: number, event: EpisodeEvent) => sum + (event.config as DialogConfig).lines.length,
        0,
      ),
  );

  protected readonly timelineLink = computed<readonly string[]>(() => [
    '/theme',
    this.themeId(),
    'timeline',
  ]);

  /** Eingaben für den Ergebnis-Screen — der rechnet nicht selbst (Plan AK 13). */
  protected readonly resultCorrectFirstTry = this.run.correctFirstTryCount;
  protected readonly resultScoredTotal = this.run.scoredTotal;
  protected readonly resultStars = computed<number>(() =>
    starsForRun(this.run.scoredCount(), this.run.correctFirstTryCount()),
  );

  /**
   * Insgesamt in dieser Welt geschaffte Aufgaben — die dritte Statistik-Kachel
   * (Plan Phase 8, „Entschieden vor dem Bauen" Punkt 6). Bestätigter
   * Serverstand plus noch offene Zuwächse, inklusive des gerade geschafften
   * Laufs, sobald `completeWhenFinished` ihn eingereicht hat.
   */
  protected readonly resultEventsCompletedTotal = computed<number>(
    () => this.statisticsService.totalsByTheme()[this.themeId()]?.eventsCompleted ?? 0,
  );

  /**
   * Neu erreichte Erfolge dieses Laufs — wandern an die Pille im
   * Ergebnis-Screen (Plan Phase 7, Checkliste). Leer, solange nichts fällig
   * wurde oder die Welt keine Erfolge kennt.
   */
  protected readonly newAchievements = signal<readonly Achievement[]>([]);

  /** Das Ergebnis erscheint erst, wenn der Abschluss auf dem Gerät liegt. */
  protected readonly completion = signal<'open' | 'saving' | 'saved' | 'failed'>('open');
  protected readonly isRunDisplaced = this.run.isDisplaced;

  /** Schreibt den Fortschritt genau einmal, sobald die Eventliste durch ist. */
  private readonly completeWhenFinished = effect(() => {
    if (this.isEpisodeFinished()) {
      untracked(() => {
        if (this.completion() === 'open') void this.completeRun();
      });
    }
  });

  protected async completeRun(): Promise<void> {
    const world = this.world();
    const themeId = this.themeId();
    const { runId } = this.run;

    this.completion.set('saving');
    const token = await this.run.secure();
    const result =
      token === null
        ? null
        : await this.progressService.completeEpisode(themeId, this.episodeId(), token);

    if (this.run.runId !== runId) {
      return;
    }

    if (!result?.ok) {
      this.run.isDisplaced.update(
        (isDisplaced: boolean) =>
          isDisplaced || result?.error === 'run' || result?.error === 'release',
      );
      this.completion.set('failed');
      return;
    }

    this.evaluateAchievements(world, themeId);
    this.reportStatistics(themeId);
    this.completion.set('saved');
  }

  /**
   * Reicht den Zuwachs dieses Laufs ein — genau einmal (Plan Phase 8,
   * Checkliste Doppelzählung a): `EpisodeRun.markStatisticsSent()` bewacht das,
   * falls der Effekt aus anderem Grund erneut liefe. Falsche Antworten sind
   * bewertete Events, die beim ersten Versuch nicht saßen — dieselbe Zahl, die
   * auch die „Richtige Antworten"-Kachel gegenrechnet.
   */
  private reportStatistics(themeId: string): void {
    if (!this.run.markStatisticsSent()) {
      return;
    }

    const scoredCount = this.run.scoredCount();
    const correctFirstTryCount = this.run.correctFirstTryCount();

    this.statisticsService.add(themeId, {
      runId: this.run.runId,
      eventsCompleted: scoredCount,
      correctAnswers: correctFirstTryCount,
      wrongAnswers: scoredCount - correctFirstTryCount,
      playtimeMinutes: Math.round(this.run.playtimeMs() / 60000),
    });
  }

  /**
   * „Weiterspielen": Lauf auf den gemerkten Stand setzen. Der Eintrag bleibt
   * liegen, bis der nächste Schritt ihn ablöst. Fehlt dem gemerkten Lauf der
   * Startwert (gespeichert vor Plan Phase 1), wird frisch gezogen — kein
   * Fehler, siehe Risiko 1.
   */
  protected async resumeStoredRun(stored: StoredRun): Promise<void> {
    this.pendingResume.set(null);
    const { runId } = this.run;
    const seed = stored.seed ?? (await this.runStore.startSeedFor(stored.episodeId));

    if (this.run.runId === runId) {
      this.run.resume(stored, seed);
    }
  }

  /** „Von vorn anfangen": Der Lauf steht bereits bei Event 0 (`resetOnEpisodeChange`), braucht aber noch einen eigenen Startwert. */
  protected async discardStoredRun(): Promise<void> {
    this.pendingResume.set(null);
    const episodeId = this.episodeId();
    await this.runStore.clear();
    await this.startFresh(episodeId);
  }

  /**
   * Inline-Events sind sofort da, ausgelagerte kommen über die
   * Content-Schnittstelle. Beide Wege enden in derselben Prüfung: passt die
   * Konfiguration nicht zum Eventtyp, landet das Event im Fehlerpfad statt als
   * leere Aufgabe auf der Bühne.
   *
   * Ohne Startwert bleibt die Auflösung im Ladezustand stehen — die
   * Pool-/Generator-Auswahl braucht ihn (Plan Phase 1, AK 3).
   */
  private loadEventConfig(request: EventConfigRequest): Observable<LoadState<ResolvedEventState>> {
    const event = request.event;

    if (event === null || request.world === null) {
      return of({ status: 'loaded', data: { config: null, usedPoolItemId: null, eventId: null } });
    }

    if (request.eventSeed === null) {
      return of({ status: 'loading' });
    }

    const random = seededRandom(request.eventSeed);
    const ref = eventRefOf(event.config);

    if (ref === null) {
      return asLoadState(
        of(event.config).pipe(
          map((config: unknown): ResolvedEventState => {
            assertPlayableConfig(event.type, config);

            return { config, usedPoolItemId: null, eventId: null };
          }),
        ),
      );
    }

    return asLoadState(
      this.content.getEvent(request.world, ref).pipe(
        map((eventFile: EventFile): ResolvedEventState => {
          const recentPoolItemIds = this.variantHistory.recentIdsFor(eventFile.event_id);
          const resolved = resolveEventConfig(
            event.config,
            eventFile,
            event.type,
            request.difficultyLevelId,
            random,
            recentPoolItemIds,
          );
          assertPlayableConfig(event.type, resolved.config);

          return {
            config: resolved.config,
            usedPoolItemId: resolved.usedPoolItemId,
            eventId: eventFile.event_id,
          };
        }),
      ),
    );
  }

  /**
   * Wertet die Erfolge der Welt gegen den (bereits geschriebenen) Fortschritt
   * aus und schaltet neu erfüllte frei. Läuft erst nach der Ablage des
   * Abschlusses, das Signal trägt dann schon den neuen Stand (Plan Phase 7,
   * AK 1/7).
   */
  private evaluateAchievements(world: WorldConfig | null, themeId: string): void {
    if (world === null || world.achievements === undefined || world.achievements.length === 0) {
      return;
    }

    const themeProgress = this.progressService.store()[themeId] ?? {};
    const satisfiedKeys = evaluate(world.achievements, world, themeProgress);
    const newKeys = satisfiedKeys.filter(
      (key: string) => !this.achievementService.isUnlocked(themeId, key),
    );

    for (const key of newKeys) {
      this.achievementService.unlock(themeId, key);
    }

    this.newAchievements.set(
      world.achievements.filter((achievement: Achievement) => newKeys.includes(achievement.key)),
    );
  }

  private loadedEpisode(): Episode | null {
    const state = this.episodeState();

    return state.status === 'loaded' ? state.data : null;
  }

  private mapIdOfEpisode(): string | null {
    const world = this.world();
    const mapId = world?.maps.find((map) =>
      map.nodes.some((node) => node.episode_ref === this.episodeId()),
    )?.id;

    return mapId ?? null;
  }
}

/** Woraus die Konfiguration des laufenden Events entsteht. */
interface EventConfigRequest {
  readonly event: EpisodeEvent | null;
  readonly world: WorldContext | null;
  readonly difficultyLevelId: string;
  readonly eventSeed: number | null;
}

/**
 * Ergebnis der Event-Auflösung vor dem letzten Schnitt: `config` geht an die
 * Komponente, `usedPoolItemId`/`eventId` bleiben im Gerüst — sie füttern nur
 * die Meidungsliste (Plan Phase 1, AK 5/6).
 */
interface ResolvedEventState {
  readonly config: unknown;
  readonly usedPoolItemId: string | null;
  readonly eventId: string | null;
}

/** Verpackt einen HTTP-Aufruf in den Ladezustand, den die Templates lesen. */
function asLoadState<T>(source: Observable<T>): Observable<LoadState<T>> {
  return source.pipe(
    map((data: T): LoadState<T> => ({ status: 'loaded', data })),
    startWith({ status: 'loading' } as LoadState<T>),
    catchError((error: unknown): Observable<LoadState<T>> => {
      const message = error instanceof Error ? error.message : 'Unbekannter Fehler';

      return of({ status: 'error', message });
    }),
  );
}
