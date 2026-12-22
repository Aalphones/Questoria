import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ElementRef,
  afterRenderEffect,
  viewChild,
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
import { Observable, catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import type { DataPool, MissionData } from '../../models/dynamic-data.types';
import { resolveData } from './resolve-data';

import {
  Achievement,
  DialogConfig,
  Episode,
  EpisodeEvent,
  EventType,
  WorldConfig,
  WorldContext,
} from '../../models/content.types';
import { EventContext } from '../../models/event-runtime.types';
import { LoadState, StoredRun } from '../../models/game-state.types';
import { evaluate } from '../../services/achievement.rules';
import { AchievementService } from '../../services/achievement.service';
import { baseSnapshot, nextGoal, nextStepOf, type NextStep } from '../../services/base-view.rules';
import { ContentService } from '../../services/content.service';
import { GameStateService } from '../../services/game-state.service';
import { NarrationService } from '../../services/narration.service';
import { ProgressService } from '../../services/progress.service';
import { RunStoreService } from '../../services/run-store.service';
import { StatisticsService } from '../../services/statistics.service';
import { VariantHistoryService } from '../../services/variant-history.service';
import { seededRandom } from '../../services/variation';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { Hud } from '../../ui/hud/hud';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { Result } from '../result/result';
import { EpisodeRun } from './episode-run';
import { assertPlayableConfig, loadEventComponent } from './event-type-map';
import { checkSection, scoredTotal } from './rounds';
import { eventRefOf, resolveEventConfig } from './resolve-event-config';
import { ResumePrompt } from './resume-prompt/resume-prompt';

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
  private readonly actions = inject(WorldActions);
  private readonly narration = inject(NarrationService);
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
          : asLoadState(this.content.getEpisode(request.world, request.episodeId).pipe(map(checkSection)))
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
    () => this.run.boundary() ? null : this.loadedEpisode()?.events[this.run.eventIndex()] ?? null,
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
    index: this.run.eventIndex(),
    round: this.run.round(),
    prepared: this.prepared(),
    data: this.run.data(),
    pools: this.loadedEpisode()?.data_pool_ids ?? [],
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

    untracked(() => this.run.rememberVariant(eventId, usedPoolItemId));
  });

  /** Ein Wechsel des Events erzeugt eine neue Bühne — sonst spielt die alte Komponente mit neuen Daten weiter. */
  private readonly prepared = computed(() => ['visible', 'covered', 'blocked'].includes(this.run.cursor()?.phase ?? ''));
  protected readonly eventSlot = computed(() => [this.run.slot()]);
  protected readonly boundary = this.run.boundary;
  private readonly roundAction = viewChild<ElementRef<HTMLButtonElement>>('roundAction');
  private readonly focusRound = afterRenderEffect(() => this.roundAction()?.nativeElement.focus());
  protected readonly round = this.run.round;
  protected readonly section = computed(() => this.run.cursor()?.section);
  protected proceed(end = false): void {
    this.run.proceed(end);
  }

  protected readonly eventErrorMessage = computed<string | null>(() => {
    if (this.eventComponent.error() !== undefined) {
      return 'Dieses Ereignis kennt die App noch nicht — geh über „Zurück“ auf die Karte.';
    }

    if (this.run.dataError() || this.eventConfigState().status === 'error') {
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
          output: this.currentEvent()?.outputs?.[0],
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
    const total = episode ? scoredTotal(episode, this.run.roundsPlayed()) : 0;
    this.run.scoredTotal.set(Math.max(total, this.run.scoredCount()));
  });

  protected readonly pendingResume = signal<StoredRun | null>(null);
  protected readonly saveFailed = this.run.saveFailed;
  protected readonly missedGoal = signal<string | null>(null);
  protected readonly gains = signal<readonly string[]>([]);
  protected readonly resultStars = signal(0);
  /** `null`: kein Belohnungssystem in dieser Welt, also keine Aussage darüber. */
  protected readonly isFirstClear = signal<boolean | null>(null);
  protected readonly nextStep = signal<NextStep | null>(null);

  private readonly checkForResumableRun = effect(() => {
    const episode = this.loadedEpisode();
    const themeId = this.themeId();
    const episodeId = this.episodeId();
    untracked(() => {
      this.run.configure();
      this.pendingResume.set(null);
      this.completion.set('open');
      this.newAchievements.set([]);
      this.missedGoal.set(null);
      if (!episode) return;
      const stored = this.runStore.load();
      if (stored && stored.themeId === themeId && stored.episodeId === episodeId) {
        if (stored.eventIndex === episode.events.length) this.startAt(stored, true);
        else this.pendingResume.set(stored);
      } else {
        this.startAt(stored, false);
      }
    });
  });

  protected startAt(previous: StoredRun | null, resume: boolean): void {
    const episode = this.loadedEpisode();
    const world = this.world();
    if (!episode || !world) return;
    this.pendingResume.set(null);
    this.completion.set('open');
    this.missedGoal.set(null);
    this.run.startAt(
      this.themeId(),
      this.episodeId(),
      world.release_id,
      episode.events.length,
      previous,
      resume,
      episode.rounds,
    );
  }

  protected retrySave(): void {
    this.run.retrySave(this.themeId());
  }

  /** Die Eventliste ist durch — der Episoden-Screen zeigt ab hier den Ergebnis-Screen statt der Bühne. */
  protected readonly isEpisodeFinished = computed<boolean>(() => {
    const episode = this.loadedEpisode();

    return (
      episode !== null &&
      this.run.eventSeed() !== null &&
      this.run.eventIndex() === episode.events.length
    );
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
  protected readonly resultScoredTotal = this.run.scoredCount;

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
    if (this.completion() === 'saving' || this.completion() === 'saved') return;
    const world = this.world();
    const themeId = this.themeId();
    const { runId } = this.run;

    this.completion.set('saving');
    const token = this.run.secure();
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

    const effect = result.effects.find(
      (entry) => entry.type === 'mission_completed' || entry.type === 'mission_failed',
    );
    if (!effect) {
      this.completion.set('failed');
      return;
    }
    if (effect.type === 'mission_failed') {
      this.missedGoal.set(effect.reason);
    } else {
      this.resultStars.set(effect.stars);
      this.gains.set(effect.gains);
      const nextStep = this.describeNextStep(world, themeId);
      this.nextStep.set(nextStep);
      this.isFirstClear.set(nextStep === null ? null : effect.isFirst);
      this.evaluateAchievements(world, themeId);
      this.speakRewardFeedback(world, effect.isFirst, effect.gains);
    }
    this.reportStatistics(themeId);
    this.completion.set('saved');
  }

  /**
   * Spricht die aufgenommene Rückmeldung eines Pakets, das dieser Abschluss tatsächlich
   * vergeben hat. Ohne Aufnahme bleibt die Ergebnisansicht beim Text, damit nichts
   * Ungesagtes vertont wird. Bei „Lesen“ oder ausgeschaltetem Ton bleibt es still.
   */
  private speakRewardFeedback(
    world: WorldContext | null,
    isFirst: boolean,
    gains: readonly string[],
  ): void {
    if (world === null || this.narration.mode() !== 'listen') return;
    const rules = this.content.rulesFor(world.world_id, world.release_id);
    const mission = rules?.missions?.[this.episodeId()];
    const ids = (isFirst ? mission?.first_clear_reward_ids : mission?.repeat_reward_ids) ?? [];
    const assetId = ids
      .map((id: string) => world.economy?.reward[id]?.feedback_asset_id)
      .find((entry: string | undefined): entry is string => entry !== undefined);
    if (assetId === undefined || gains.length === 0) return;
    this.narration.speak(gains.join('. '), this.content.assetUrl(world, assetId));
  }

  /** Nur Welten mit Basis nennen ein nächstes Ziel, Altwelten behalten ihre bisherige Ergebnisansicht. */
  private describeNextStep(world: WorldContext | null, themeId: string): NextStep | null {
    const rules = world === null ? undefined : this.content.rulesFor(world.world_id, world.release_id);
    if (world === null || rules?.base === undefined) {
      return null;
    }
    const snapshot = baseSnapshot(
      world,
      rules,
      this.progressService.worldProgressOf(themeId),
      this.actions.nowMs(),
    );

    return snapshot === null ? null : nextStepOf(nextGoal(world, rules, snapshot), themeId);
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

    const seed = request.eventSeed;
    const world = request.world;
    const ref = eventRefOf(event.config);
    const pools = request.pools.map((id) => this.content.getDataPool(world, id));
    return asLoadState(
      forkJoin({
        pools: pools.length ? forkJoin(pools) : of<DataPool[]>([]),
        file: ref === null ? of(null) : this.content.getEvent(world, ref),
      }).pipe(
        map(({ pools, file }): ResolvedEventState => {
          const variant = file
            ? resolveEventConfig(
                event.config,
                file,
                event.type,
                request.difficultyLevelId,
                seededRandom(seed),
                this.variantHistory.recentIdsFor(file.event_id),
              )
            : { config: event.config, usedPoolItemId: null };
          const config = resolveData(
            event,
            variant.config,
            pools,
            seed,
            request.index,
            request.data,
            request.round,
            request.prepared,
          );
          assertPlayableConfig(event.type, config);
          return {
            config,
            usedPoolItemId: variant.usedPoolItemId,
            eventId: file?.event_id ?? null,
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
  readonly index: number;
  readonly round: number;
  readonly prepared: boolean;
  readonly data?: MissionData;
  readonly pools: readonly string[];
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
