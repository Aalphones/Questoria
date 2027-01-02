import { DOCUMENT, NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  DestroyRef,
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
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import { gameProfileFor, type Adaptation } from '../../services/learning-adapt';
import type { TaskSetBindings } from '../../services/personal-task-sets';
import type { DataPool, MissionData } from '../../models/dynamic-data.types';
import { resolveData } from './resolve-data';

import {
  Achievement,
  DialogConfig,
  Episode,
  EpisodeEvent,
  EventType,
  PictureSequence,
  WorldContext,
} from '../../models/content.types';
import { ItemPower } from '../../models/economy.types';
import { EventContext } from '../../models/event-runtime.types';
import { LoadState, StoredRun } from '../../models/game-state.types';
import type { Loot, TrophyWin } from '../../models/world-actions.types';
import { AchievementService } from '../../services/achievement.service';
import { levelGoals, rewardLines } from '../../services/level-goals.rules';
import { isDirectChest } from '../../services/reward.rules';
import { celebrationFor } from '../../services/celebration.rules';
import { ContentService } from '../../services/content.service';
import { ownedPowers } from '../../services/economy.rules';
import { FullscreenService } from '../../services/fullscreen.service';
import { GameSound } from '../../services/game-sound.service';
import { GameStateService } from '../../services/game-state.service';
import { MusicService } from '../../services/music.service';
import { NarrationService } from '../../services/narration.service';
import { nextEpisodeStep } from '../../services/next-step.rules';
import { CityPerks, NO_PERKS, cityPerks } from '../../services/perks.rules';
import { ProgressService } from '../../services/progress.service';
import { RunStoreService } from '../../services/run-store.service';
import { SaveJournal } from '../../services/save-journal';
import { StatisticsService } from '../../services/statistics.service';
import { VariantHistoryService } from '../../services/variant-history.service';
import { seededRandom } from '../../services/variation';
import { ContentError } from '../../ui/content-error/content-error';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { closeLocalOptions, localOptionsTrigger, openLocalOptions } from '../../ui/game-menu/local-game-options';
import { Icon } from '../../ui/icon/icon';
import { SettingsGlyph } from '../../ui/icon/settings-glyph';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { Result, type TrophyView } from '../result/result';
import { EpisodeRun } from './episode-run';
import { QUESTION_HELP } from '../../ui/question-strip/question-strip';
import { LearningTracker } from './learning-tracker';
import { assertPlayableConfig, isPresentationEvent, loadEventComponent } from './event-type-map';
import { checkSection, scoredTotal } from './rounds';
import { eventRefOf, resolveEventConfig } from './resolve-event-config';
import { ResumePrompt } from './resume-prompt/resume-prompt';
import { RunProgress } from './run-progress/run-progress';
import { StagePause } from './stage-pause';
import { isScenePresentation } from '../events/scene-media/scene-presets';
import { SceneSessionKeeper } from '../events/scene-media/scene-session';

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
  imports: [
    NgComponentOutlet,
    RouterLink,
    GameMenu,
    Icon,
    SettingsGlyph,
    ContentError,
    ImageSlot,
    Result,
    ResumePrompt,
    RunProgress,
  ],
  templateUrl: './episode.html',
  styleUrl: './episode.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EpisodeRun, LearningTracker, StagePause, {
    provide: QUESTION_HELP, useFactory: () => inject(EpisodeScreen).questionHelp,
  }],
  host: { 'data-game-surface': '', 'class':'episode--single-menu','(keydown.escape)':'closeContextMenu($event)', '[class.episode--presentation]': 'immersiveStage()' },
})
export class EpisodeScreen {
  private readonly content = inject(ContentService);
  private readonly gameState = inject(GameStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly progressService = inject(ProgressService);
  private readonly achievementService = inject(AchievementService);
  private readonly statisticsService = inject(StatisticsService);
  private readonly runStore = inject(RunStoreService);
  private readonly variantHistory = inject(VariantHistoryService);
  private readonly music = inject(MusicService);
  private readonly sound = inject(GameSound);
  private readonly narration = inject(NarrationService);
  private readonly journal = inject(SaveJournal);
  private readonly run = inject(EpisodeRun);
  private readonly learning = inject(LearningTracker);
  protected readonly pause = inject(StagePause);
  private readonly pauseNarration=effect(cleanup=>{this.narration.setPaused('episode',this.pause.isOpen());cleanup(()=>this.narration.setPaused('episode',false));});
  private readonly gameHost = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly hasLocalOptions = signal(false);
  private readonly menuOptions = effect(()=>{
    if(this.pause.isOpen())this.hasLocalOptions.set(!!localOptionsTrigger(this.gameHost));
  });
  protected openEpisodeMenu():void {
    if(closeLocalOptions(this.gameHost))return;
    this.hasLocalOptions.set(!!localOptionsTrigger(this.gameHost));
    this.run.checkpointActiveInteraction();
    this.pause.isOpen.set(true);
  }
  /** First hardware/browser Back opens the same explicit pause menu, rather
   * than destroying a running event. Back again or an explicit menu way may leave. */
  prepareGameNavigation(back:boolean):boolean|Promise<boolean> {
    if(!this.isRunning()&&this.completion()!=='saving')return true;
    if(back&&this.isRunning()&&!this.pause.allowBack(()=>this.openEpisodeMenu()))return false;
    this.pause.isOpen.set(true);
    return this.run.prepareExit(()=>this.completion()==='saving');
  }
  constructor(){
    const doc=inject(DOCUMENT),fullscreen=inject(FullscreenService);
    const checkpoint=()=>{this.run.checkpointActiveInteraction();};
    const input=()=>this.pause.deliberateInput();
    for(const name of ['pointerdown','keydown','click'])this.gameHost.addEventListener(name,input,true);
    const hidden=()=>{if(doc.hidden){checkpoint();queueMicrotask(()=>{if(!this.destroyRef.destroyed)checkpoint();});}};
    doc.addEventListener('visibilitychange',hidden);doc.defaultView?.addEventListener('pagehide',checkpoint);
    let wasFullscreen=fullscreen.active();
    effect(()=>{const active=fullscreen.active();if(wasFullscreen&&!active)untracked(()=>{if(this.isRunning()&&!this.pause.isOpen())this.openEpisodeMenu();});wasFullscreen=active;});
    this.destroyRef.onDestroy(()=>{doc.removeEventListener('visibilitychange',hidden);doc.defaultView?.removeEventListener('pagehide',checkpoint);for(const name of ['pointerdown','keydown','click'])this.gameHost.removeEventListener(name,input,true);});
  }
  protected launchEpisodeOptions():void { openLocalOptions(this.gameHost); }
  protected closeContextMenu(event:Event):void {
    if(this.pause.isOpen())return;
    const fromDetails=event.target instanceof Element && !!event.target.closest("details.qst-mechanic-options");
    if(!closeLocalOptions(this.gameHost)&&!fromDetails)return;
    event.preventDefault();
    this.gameHost.querySelector<HTMLElement>('.episode__gear')?.focus({preventScroll:true});
  }


  readonly themeId = input.required<string>();
  readonly episodeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  /** Zurück führt auf die Ortskarte, aus der die Episode gestartet wurde (Design: `dialog→map`). */
  protected readonly mapBackLink = computed<readonly string[]>(() => {
    if (this.world()?.world_type === 'hero_rpg') return ['/theme', this.themeId(), 'rpg'];
    const mapId = this.mapIdOfEpisode();

    if (mapId === null) {
      return ['/theme', this.themeId(), 'timeline'];
    }

    return ['/theme', this.themeId(), 'map', mapId];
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

  private readonly declareMusic = effect(() => {
    const episode = this.loadedEpisode();
    const world = this.world();
    if (episode && world) untracked(() => this.music.enterMission(world.release_id, episode));
  });

  /** Merkt der Vorlese-Schicht, ob diese Welt „alles hörbar“ verlangt. */
  private readonly activateSpokenWorld = effect(() => {
    const world = this.world();
    if (world !== null) {
      untracked(() => this.narration.activateWorld(world.world_id, world.spoken_everything === true));
    }
  });

  private readonly leaveSpokenWorld = this.destroyRef.onDestroy(() => this.narration.leaveWorld());

  /** Großer Lautsprecherknopf mit Handzeichen, bevor die erste Zeile gesprochen wird. */
  protected readonly spokenGate = computed<boolean>(() =>
    this.world()?.spoken_everything === true && !this.narration.spokenStarted(),
  );

  protected confirmSpokenStart(): void {
    this.narration.confirmSpokenStart();
  }

  protected readonly backgroundUrl = computed<string | null>(() => {
    const episode = this.loadedEpisode();

    const world = this.world();

    return episode === null || world === null
      ? null
      : this.content.assetUrl(world, this.backgroundLabel());
  });

  /** Das Bild der Mission; ein Dialog darf für seine Dauer an einem anderen Ort spielen. */
  protected readonly backgroundLabel = computed<string>(() => {
    const missionBackground = this.loadedEpisode()?.background ?? '';
    const event = this.currentEvent();
    if (event?.type !== 'dialog') return missionBackground;

    const { background } = event.config as Partial<DialogConfig>;

    return background ?? missionBackground;
  });

  /** Das Event, das gerade läuft — `null`, sobald die Eventliste durch ist. */
  protected readonly currentEvent = computed<EpisodeEvent | null>(
    () => this.run.boundary() ? null : this.loadedEpisode()?.events[this.run.eventIndex()] ?? null,
  );

  /** Präsentationen verwenden dieselbe Episode und denselben Save-Pfad,
   * aber keinen Platz für Spielstatistiken oder Rahmen. Fehler und Rückfragen
   * behalten die normale Oberfläche. */
  protected readonly immersiveStage = computed<boolean>(() =>
    this.isRunning() &&
    !this.saveFailed() &&
    !this.eventErrorMessage() &&
    isPresentationEvent(this.currentEvent()?.type)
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
    difficultyLevelId: this.run.gameProfile()?.difficultyLevelId ?? this.gameState.activeDifficultyLevel() ?? '',
    // `null`, solange der Startwert dieses Laufs noch nicht feststeht (frisch
    // gezogen oder aus einem angefangenen Lauf zurückgeholt) — die Auflösung
    // wartet dann, statt mit einem geratenen Wert loszulegen (Plan Phase 1, AK 3).
    eventSeed: this.run.eventSeed(),
    index: this.run.eventIndex(),
    round: this.run.round(),
    prepared: this.prepared(),
    data: this.run.data(),
    pools: this.loadedEpisode()?.data_pool_ids ?? [],
    taskSets: this.run.taskSets(),
    adaptation: this.run.adaptation(),
    profileId: this.gameState.playerKey(),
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

  readonly questionHelp = (item: number) => {
    const state = this.resolvedEventState();
    const type = this.currentEvent()?.type;
    const episode = this.loadedEpisode();
    const world = this.world();
    if (state.status !== 'loaded' || !type || !episode || !world) return;
    const hint = this.learning.hint({ type, episode, ...state.data }, item);
    if (!hint) return;
    return { ...hint, audioUrl: hint.audio ? this.content.assetUrl(world, hint.audio) : undefined };
  };

  private readonly rememberTask = effect(() => {
    const state = this.resolvedEventState();

    if (state.status !== 'loaded') return;

    untracked(() => {
      const type = this.currentEvent()?.type;
      const episode = this.loadedEpisode();
      const world=this.world();
      if (type && episode && world) this.learning.remember({ type, episode, ...state.data },world,this.episodeId());
    });
  });

  private readonly runId = computed<string>(() => this.run.runId);

  /** Hält eine Szenensitzung über benachbarte Schritte desselben Laufs; Wechsel gibt alte Handler frei. */
  private readonly sceneSessions = new SceneSessionKeeper();
  private readonly syncSceneSession = effect(() => {
    const runId = this.runId();
    const eventIndex = this.run.eventIndex();
    const state = this.eventConfigState();
    const raw = state.status === 'loaded' && state.data && typeof state.data === 'object'
      ? (state.data as { presentation?: unknown }).presentation
      : undefined;
    const presentation = isScenePresentation(raw) ? raw : undefined;
    untracked(() => this.sceneSessions.observe(runId, eventIndex, presentation));
  });
  private readonly disposeSceneSessions = this.destroyRef.onDestroy(() => this.sceneSessions.dispose());

  /** Ein begonnener Lauf steht auch dann im Lernprotokoll, wenn keine Aufgabe gelöst wird. */
  private readonly reportStart = effect(() => {
    const runId = this.runId();

    untracked(() => this.reportRun(runId, 'open'));
  });

  private readonly reportOutcome = effect(() => {
    const finished = this.run.lastOutcome();

    untracked(() => {
      const world = this.world();
      if (world && finished) this.learning.reportOutcome(world, this.episodeId(), finished);
    });
  });

  /** Ein Wechsel des Events erzeugt eine neue Bühne — sonst spielt die alte Komponente mit neuen Daten weiter. */
  private readonly prepared = computed(() => ['visible', 'covered', 'blocked'].includes(this.run.cursor()?.phase ?? ''));
  protected readonly eventSlot = computed(() => [this.run.slot()]);
  protected readonly boundary = this.run.boundary;
  private readonly roundAction = viewChild<ElementRef<HTMLButtonElement>>('roundAction');
  private readonly focusRound = afterRenderEffect(() => this.roundAction()?.nativeElement.focus());
  protected readonly round = this.run.round;
  protected readonly section = computed(() => this.run.cursor()?.section);
  protected readonly displayRound = computed(() => this.section() ? this.round()+1 : null);
  protected readonly displayRoundTotal = computed(() => { const count=this.section()?.count; return typeof count==='number'?count:null; });
  protected proceed(end = false): void {
    this.run.proceed(end);
  }

  protected readonly eventErrorMessage = computed<string | null>(() => {
    if (this.eventComponent.error() !== undefined) {
      return 'Dieses Ereignis kennt die App noch nicht — geh über „Zurück“ auf die Karte.';
    }

    if (this.eventConfigState().status === 'error' && this.run.taskSets()) {
      return 'Dein gespeicherter persönlicher Aufgabensatz ist gerade nicht erreichbar. Dein Lauf bleibt erhalten. Geh über „Zurück“ zur Karte und versuche es erneut.';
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
      ...(this.currentEvent()?.type==='dialog'?{sceneBackground:this.backgroundUrl()}:{}),
    };
  });

  /** Nur andere Kräfte geben dem laufenden Event einen neuen Kontext, nicht jeder Speicherzug. */
  private readonly powers = computed<readonly ItemPower[]>(
    () => {
      const world = this.world();
      const rules = world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;

      return rules ? ownedPowers(this.progressService.worldProgressOf(this.themeId()), rules) : [];
    },
    { equal: (before, after) => before.join() === after.join() },
  );

  private readonly perks = computed<CityPerks>(
    () => {
      const world = this.world();
      const rules = world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;

      return rules
        ? cityPerks(this.progressService.worldProgressOf(this.themeId()), rules)
        : NO_PERKS;
    },
    { equal: (before, after) => JSON.stringify(before) === JSON.stringify(after) },
  );

  /** Ohne gewählte Lernstufe kommt der Screen gar nicht erst zustande — dafür sorgt der Guard. */
  private readonly eventContext = computed<EventContext | null>(() => {
    const world = this.world();

    return world === null
      ? null
      : {
          output: this.currentEvent()?.outputs?.[0],
          world_id: world.world_id,
          release_id: world.release_id,
          motionCatalog: world.economy?.motion,
          difficultyLevelId: this.run.gameProfile()?.difficultyLevelId ?? this.gameState.activeDifficultyLevel() ?? '',
          gameStage: this.run.gameProfile()?.stage,
          powers: this.powers(),
          ownedItems: this.progressService.worldProgressOf(this.themeId()).items,
          perks: this.perks(),
        };
  });

  /**
   * Wie viele Aufgaben diese Episode hat, für die Leiste über der Bühne. Was
   * bewertet wird, weiß allein die Typ-Tabelle.
   */
  private readonly trackScoredTotal = effect(() => {
    const episode = this.loadedEpisode();
    const world = this.world();
    const rules = world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;
    const climbs = rules?.missions?.[this.episodeId()]?.climbs;
    const total = episode ? scoredTotal(episode, this.run.roundsPlayed(), climbs) : 0;
    this.run.scoredTotal.set(Math.max(total, this.run.scoredCount()));
  });

  protected readonly pendingResume = signal<StoredRun | null>(null);
  private startRequest = 0;
  protected readonly taskSetNotice = signal(false);
  protected readonly saveFailed = this.run.saveFailed;
  /** Der Server hat einen neueren Stand, als diese App lesen kann. Erneutes Speichern hilft nicht. */
  protected readonly isAppOutdated = computed<boolean>(
    () => this.journal.blockOf(this.themeId()) === 'update_required',
  );
  protected readonly missedGoal = signal<string | null>(null);
  protected readonly gains = signal<readonly string[]>([]);
  protected readonly loot = signal<Loot | null>(null);
  protected readonly resultStars = signal(0);
  protected readonly bestStars = signal(0);
  protected readonly newMedalIds = signal<readonly string[]>([]);
  protected readonly celebration = signal<PictureSequence | null>(null);
  protected readonly rewardAudioUrl = signal<string | undefined>(undefined);
  protected readonly newCardIds = signal<readonly string[]>([]);
  protected readonly trophyWins = signal<readonly TrophyView[]>([]);
  protected readonly nextStep = computed(() => {
    const world = this.world();
    if (world?.world_type === 'hero_rpg') return { text: 'Dein Team wartet auf die nächste Herausforderung.', link: ['/theme', world.world_id, 'rpg'], linkLabel: 'Zum Helden-Hub' };
    return world ? nextEpisodeStep(
      world,
      this.content.rulesFor(world.world_id, world.release_id),
      this.progressService.worldProgressOf(this.themeId()),
      this.episodeId(),
      (episodeId) => this.progressService.isEpisodeCompleted(this.themeId(), episodeId),
    ) : null;
  });

  private readonly checkForResumableRun = effect(() => {
    const episode = this.loadedEpisode();
    const themeId = this.themeId();
    const episodeId = this.episodeId();
    untracked(() => {
      this.startRequest++;
      this.taskSetNotice.set(false);
      this.run.configure();
      this.pendingResume.set(null);
      this.completion.set('open');
      this.newAchievements.set([]);
      this.newCardIds.set([]);
      this.trophyWins.set([]);
      this.newMedalIds.set([]);
      this.celebration.set(null);
      this.rewardAudioUrl.set(undefined);
      this.missedGoal.set(null);
      if (!episode) return;
      // Eine Truhe hat keine Bühne: Verweise auf ihre Mission führen zur Karte, dort zahlt sie genau einmal.
      if (this.redirectToChest(themeId, episodeId)) return;
      const stored = this.runStore.load();
      if (stored && stored.themeId === themeId && stored.episodeId === episodeId) {
        if (stored.eventIndex === episode.events.length) this.startAt(stored, true);
        else this.pendingResume.set(stored);
      } else {
        this.startAt(stored, false);
      }
    });
  });

  private redirectToChest(themeId: string, episodeId: string): boolean {
    const world = this.world();
    if (!world || !isDirectChest(this.content.rulesFor(world.world_id, world.release_id), episodeId)) return false;
    for (const map of world.maps) {
      const node = map.nodes.find((entry) => entry.episode_ref === episodeId && entry.kind === 'reward');
      if (node) {
        void this.router.navigate(['/theme', themeId, 'map', map.id], {
          queryParams: { chest: node.id },
          replaceUrl: true,
        });
        return true;
      }
    }

    return false;
  }

  protected startAt(previous: StoredRun | null, resume: boolean): void {
    const episode = this.loadedEpisode(), world = this.world(), profile = this.gameState.playerKey();
    if (!episode || !world || profile === null) return;
    const request = ++this.startRequest, theme = this.themeId(), episodeId = this.episodeId();
    this.pendingResume.set(null);
    this.completion.set('open');
    this.missedGoal.set(null);
    this.taskSetNotice.set(false);
    const start = (sets?: TaskSetBindings, fallback = false, adaptation?: Adaptation): void => {
      if (
        request !== this.startRequest || this.gameState.playerKey() !== profile ||
        this.themeId() !== theme || this.episodeId() !== episodeId ||
        this.world()?.release_id !== world.release_id
      ) return;
      if (fallback) {
        console.warn('Persönliche Aufgaben nicht erreichbar. Neuer Lauf mit Standardaufgaben.');
        this.taskSetNotice.set(true);
      }
      const gameProfile=resume?undefined:gameProfileFor(world.difficulty_levels,this.gameState.activeDifficultyLevel()??'',adaptation?.gameRule);
      this.run.startAt(theme, episodeId, world.release_id, episode.events.length, previous, resume, episode.rounds, sets, adaptation,gameProfile);
    };
    // Auch ein alter Lauf ohne Bindung behält seine ursprüngliche Ziehung.
    const hasGameAxis=gameProfileFor(world.difficulty_levels,this.gameState.activeDifficultyLevel()??'')!==undefined;
    if (resume || (!episode.data_pool_ids?.length && !hasGameAxis)) {
      start();
      return;
    }
    this.run.configure();
    // Nach dem Verlassen darf eine späte Antwort keinen gespeicherten Lauf ersetzen.
    forkJoin({
      sets: this.content.getActiveTaskSets(world, profile, episode.data_pool_ids??[]),
      adaptation: this.content.getLearningState(world, profile),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: ({ sets, adaptation }) => start(sets, false, adaptation), error: () => start(undefined, true) });
  }

  /** The saved completion consumed its run token. Begin a fresh journal run
   * without changing the existing completion, receipts or best trophies. */
  protected replayCompleted():void {
    if(this.completion()!=='saved'||!this.isEpisodeFinished())return;
    this.narration.stop();
    this.run.configure();
    this.gains.set([]);this.loot.set(null);this.newAchievements.set([]);this.newCardIds.set([]);
    this.trophyWins.set([]);this.newMedalIds.set([]);this.celebration.set(null);this.rewardAudioUrl.set(undefined);
    this.startAt(this.runStore.load(),false);
  }

  protected reloadApp(): void {
    location.reload();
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

  /** Zeigt das Ergebnis Sterne? Im Fundmodus auch ohne eine einzige Aufgabe. */
  protected readonly isRated = computed<boolean>(() => {
    const world = this.world();
    const rules = world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;

    return (
      this.run.scoredCount() > 0 || rules?.missions?.[this.episodeId()]?.star_mode === 'finds'
    );
  });

  /** Die Leiste gehört zum laufenden Spiel, nicht zu Rückfragen, Meldungen und Ergebnis. */
  protected readonly isRunning = computed<boolean>(
    () =>
      this.run.eventSeed() !== null &&
      this.pendingResume() === null &&
      this.missedGoal() === null &&
      !this.isRunDisplaced() &&
      !this.isEpisodeFinished(),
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
      this.bestStars.set(Math.max(effect.stars, effect.previousStars));
      this.gains.set(effect.gains);
      this.loot.set(effect.loot);
      this.newCardIds.set(effect.newCardIds);
      this.newMedalIds.set(effect.newMedalIds);
      this.newAchievements.set(this.earnedAchievements(world, themeId));
      this.trophyWins.set(this.trophyViews(world, effect.newTrophies));
      this.rewardAudioUrl.set(
        this.rewardRecording(world, effect.isFirst, effect.newTrophies.flatMap(({ rewardIds }) => rewardIds)),
      );
      const { isFirst, stars, previousStars } = effect;
      const outcome = { episodeId: this.episodeId(), isFirst, stars, previousStars };
      const celebration =
        world &&
        celebrationFor(world, outcome, (episodeId: string) =>
          this.progressService.isEpisodeCompleted(themeId, episodeId),
        );
      this.celebration.set(celebration);
      // Eine Feier mit eigenem Geräusch ersetzt den allgemeinen Abschlussklang.
      if (celebration?.sound_asset_id === undefined) this.sound.play('mission_done');
    }
    this.reportStatistics(themeId);
    this.completion.set('saved');
    this.reportRun(runId, 'completed');
  }

  private reportRun(runId: string, status: 'open' | 'completed'): void {
    const world = this.world();
    if (!world || runId === '') return;

    this.learning.report(
      {
        run_id: runId,
        world_id: world.world_id,
        release_id: world.release_id,
        episode_id: this.episodeId(),
      },
      status,
    );
  }

  private trophyViews(world: WorldContext | null, wins: readonly TrophyWin[]): readonly TrophyView[] {
    const rules = world ? this.content.rulesFor(world.world_id, world.release_id) : undefined;
    const goals = levelGoals(rules?.missions?.[this.episodeId()]?.star_mode, 0);

    return wins.map(({ trophy, rewardIds }: TrophyWin) => ({
      trophy,
      text: goals[trophy - 1]?.text ?? '',
      reward: rewardLines(rules, rewardIds),
    }));
  }

  /**
   * Aufnahme der Rückmeldung eines Pakets, das dieser Abschluss tatsächlich vergeben hat.
   */
  private rewardRecording(
    world: WorldContext | null,
    isFirst: boolean,
    trophyIds: readonly string[],
  ): string | undefined {
    if (world === null) return undefined;
    const rules = this.content.rulesFor(world.world_id, world.release_id);
    const mission = rules?.missions?.[this.episodeId()];
    const ids = [...((isFirst ? mission?.first_clear_reward_ids : mission?.repeat_reward_ids) ?? []), ...trophyIds];
    const assetId = ids
      .map((id: string) => world.economy?.reward[id]?.feedback_asset_id)
      .find((entry: string | undefined): entry is string => entry !== undefined);
    return assetId === undefined ? undefined : this.content.assetUrl(world, assetId);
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
      const data: ResolvedEventState = {
        config: null,
        raw: null,
        pools: [],
        data: undefined,
        usedPoolItemId: null,
        eventId: null,
      };

      return of({ status: 'loaded', data });
    }

    if (request.eventSeed === null) {
      return of({ status: 'loading' });
    }

    const seed = request.eventSeed;
    const world = request.world;
    const ref = eventRefOf(event.config);
    const pools = request.pools.map((id) => {
      const set = request.taskSets && Object.hasOwn(request.taskSets,id) ? request.taskSets[id] : undefined;
      if(!set)return this.content.getDataPool(world,id);
      return this.content.getTaskSet(world,request.profileId??0,set,id);
    });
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
            request.adaptation,
          );
          assertPlayableConfig(event.type, config);
          return {
            config,
            raw: variant.config,
            pools,
            data: request.data,
            usedPoolItemId: variant.usedPoolItemId,
            eventId: file?.event_id ?? null,
            taskSets: request.taskSets,
          };
        }),
      ),
    );
  }

  /** Läuft erst nach der Ablage des Abschlusses, der Fortschritt trägt dann schon den neuen Stand. */
  private earnedAchievements(world: WorldContext | null, themeId: string): readonly Achievement[] {
    if (world === null) return [];

    return this.achievementService.unlockEarned(
      world,
      themeId,
      this.progressService.store()[themeId] ?? {},
      this.progressService.worldProgressOf(themeId),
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
  readonly adaptation?: Adaptation;
  readonly event: EpisodeEvent | null;
  readonly world: WorldContext | null;
  readonly difficultyLevelId: string;
  readonly eventSeed: number | null;
  readonly index: number;
  readonly round: number;
  readonly prepared: boolean;
  readonly data?: MissionData;
  readonly pools: readonly string[];
  readonly taskSets?: TaskSetBindings;
  readonly profileId: number | null;
}

/**
 * Ergebnis der Event-Auflösung vor dem letzten Schnitt: `config` geht an die
 * Komponente, `usedPoolItemId`/`eventId` bleiben im Gerüst — sie füttern nur
 * die Meidungsliste (Plan Phase 1, AK 5/6).
 */
interface ResolvedEventState {
  readonly config: unknown;
  /** Vor dem Einsetzen der Daten, samt Pools und Kontext: daraus liest das Lernprotokoll die Herkunft. */
  readonly raw: unknown;
  readonly pools: readonly DataPool[];
  readonly taskSets?: TaskSetBindings;
  readonly data: MissionData | undefined;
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
