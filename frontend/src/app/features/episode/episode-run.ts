import {
  DestroyRef,
  Service,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import type { RoundSection } from '../../models/content.types';
import type { DataObject, DataOutput, DataValue, MissionData } from '../../models/dynamic-data.types';
import type { EventOutcome } from '../../models/event-runtime.types';
import type { StepResult, StepState, StoredRun } from '../../models/game-state.types';
import type { TaskSetBindings } from '../../services/personal-task-sets';
import type { Hearing } from '../../models/learning.types';
import type { AwardChoice, DispatchResult, RunToken, WorldRules } from '../../models/world-actions.types';
import { eligibleAwards, pickAward } from '../../services/award.rules';
import type { ScoredOutcome } from '../../services/learning-record';
import { recordOutcome } from '../../services/mission-result';
import { NarrationService } from '../../services/narration.service';
import { RunStoreService } from '../../services/run-store.service';
import { deriveEventSeed } from '../../services/variation';
import { settleGameCheckpoint } from '../../services/game-checkpoint';
import { tokenOf } from '../../services/world-actions';
import { interactionData } from './resolve-data';
import { playing, repeat } from './rounds';

/** Nur für die Statistik gilt die bisherige Obergrenze je Abstand. */
const MAX_GAP_MS = 5 * 60 * 1000;
/** Höchste Dauer, die das Lernprotokoll je Aufgabe annimmt. */
const MAX_STEP_MS = 10 * 60 * 1000;

/** Ein bewerteter, bereits gesicherter Schritt. */
export interface StepOutcome extends Hearing {
  readonly runId: string;
  readonly slot: string;
  readonly step: number;
  readonly round: number;
  readonly outcome: ScoredOutcome;
  readonly durationMs: number;
  readonly occurredAt: string;
}

@Service()
export class EpisodeRun {
  private readonly runStore = inject(RunStoreService);
  private readonly narration = inject(NarrationService);
  /** Gemeldet wird erst, wenn der Schritt gesichert ist, auch nach einem zweiten Versuch. */
  private unreported: StepOutcome | null = null;
  private readonly reported = signal<StepOutcome | null>(null);
  readonly lastOutcome = this.reported.asReadonly();
  private readonly current = signal<StoredRun | null>(null);
  private generation = 0;
  private saving = false;
  private startedAt = 0;
  private lastEventAt: number | null = null;
  private statisticsSent = false;
  private retry: { operation: () => Promise<DispatchResult>; partial: boolean } | null = null;
  private variant: { eventId: string; poolItemId: string } | null = null;

  private queued: (() => void) | null = null;
  private queuedFinish: (() => void) | null = null;
  private readonly interactionReaders=new Map<object,{slot:string;read:()=>DataObject;owner:DestroyRef}>();
  private section?: RoundSection;
  readonly cursor = computed(() => this.current()?.cursor);
  readonly round = computed(() => this.cursor()?.round ?? 0);
  readonly roundsPlayed = computed(() => {
    const run = this.current();
    if (!this.section || !run || run.eventIndex <= this.section.end) return this.round() + 1;
    return run.results?.filter(result => result.step === this.section?.end).length ?? 1;
  });
  readonly slot = computed(() => [this.runId, this.eventIndex(), this.round(), this.cursor()?.phase ?? 'playing'].join('/'));
  readonly boundary = computed(() => {
    const run = this.current();
    if (this.section?.count === 'free' && run?.cursor?.phase === 'between') return 'between';
    return null;
  });
  readonly data = computed(() => this.current()?.data);
  readonly taskSets = computed(() => this.current()?.taskSets);
  readonly gameProfile = computed(() => this.current()?.gameProfile);
  readonly adaptation = computed(() => {
    const run = this.current();
    return run?.stages ? { stages: run.stages, due: run.due ?? [] } : undefined;
  }, { equal: (a, b) => a?.stages === b?.stages && a?.due === b?.due });
  /** Die Projekte stammen aus dem Journalstand desselben Spielerprofils und derselben Welt. */
  rosterProgress() { return this.runStore.worldProgress(); }
  projects() { return this.runStore.worldProgress()?.assemblyProjects ?? {}; }
  project(slot: string) { return this.projects()[slot]; }
  readonly pending = computed(() => this.current()?.pendingRewards ?? []);
  /** Stellen mit Knöpfen und Fundstücken, die frühere Läufe dieser Mission geholt haben. */
  readonly foundBefore = computed<readonly string[]>(() => {
    const episodeId = this.current()?.episodeId ?? '';

    return this.runStore.worldProgress()?.foundButtons[episodeId] ?? [];
  });
  readonly results = computed<readonly StepResult[]>(() => this.current()?.results ?? []);
  /** Knöpfe, die das laufende Event gerade hält. Es meldet sie, damit die Leiste sofort mitzählt. */
  readonly heldButtons = linkedSignal<string, readonly string[]>({
    source: () => this.slot(),
    computation: () => [],
  });
  readonly dataError = signal(false);
  readonly isDisplaced = signal(false);
  readonly saveFailed = signal(false);
  readonly scoredTotal = signal(0);
  readonly eventIndex = computed(() => this.current()?.eventIndex ?? 0);
  readonly scoredCount = computed(() => this.current()?.scoredCount ?? 0);
  readonly correctFirstTryCount = computed(() => this.current()?.correctFirstTryCount ?? 0);
  readonly playtimeMs = computed(() => this.current()?.playtimeMs ?? 0);
  readonly eventSeed = computed(() => {
    const run = this.current();
    if (run?.seed === undefined) return null;
    const seed = deriveEventSeed(run.seed, run.eventIndex);
    return this.round() ? deriveEventSeed(seed, this.round()) : seed;
  });

  readonly layoutOrdinal=computed(()=>{
    const r=this.current();
    return r?this.runStore.attemptOrdinal(r.themeId,r.episodeId)+this.round():0;
  });

  get runId(): string {
    return this.current()?.runId ?? '';
  }

  configure(): void {
    this.generation++;
    this.section = undefined;
    this.queued = null;
    this.queuedFinish = null;
    this.interactionReaders.clear();
    this.current.set(null);
    this.dataError.set(false);
    this.lastEventAt = null;
    this.statisticsSent = false;
    this.saving = false;
    this.retry = null;
    this.variant = null;
    this.unreported = null;
    this.reported.set(null);
    this.saveFailed.set(false);
    this.isDisplaced.set(false);
  }

  startAt(
    themeId: string,
    episodeId: string,
    releaseId: string,
    eventCount: number,
    previous: StoredRun | null,
    resume: boolean,
    section?: RoundSection,
    taskSets?: TaskSetBindings,
    adaptation?: import('../../services/learning-adapt').Adaptation,
    gameProfile?: import('../../services/learning-adapt').GameProfile,
  ): void {
    this.configure();
    this.section = section;
    this.write(themeId, () =>
      this.runStore.startSeedFor(themeId, episodeId, releaseId, eventCount, previous, resume, taskSets, adaptation, gameProfile),
    );
  }

  proceed(end = false): void {
    const step = this.current();
    const section = this.section;
    if (!step || !section || !this.boundary() || this.saving || this.retry) return;
    const next = end ? { ...step, eventIndex: section.end + 1, cursor: playing() }
      : repeat(step, section);
    this.write(step.themeId, () => this.runStore.save(next, tokenOf(step), null));
  }

  succeeded(index: number): boolean {
    const run = this.current();
    const section = run?.cursor?.section;
    const sourceInSection = !!this.section && index >= this.section.start && index <= this.section.end;
    return !!run && index < run.eventIndex && sourceInSection === !!section &&
      !!run.results?.some(r => r.step === index && r.round === this.round() && r.correct === true);
  }

  present(phase: 'visible' | 'covered' | 'blocked', data?: MissionData, due?: number): void {
    const step = this.current();
    if (!step || this.saving || this.retry || this.isDisplaced()) return;
    const previous = step.cursor?.phase ?? 'playing';
    if (previous !== 'playing' && !(previous === 'covered' && phase === 'visible')) return;
    const cursor: StepState = { ...playing(step.cursor?.section, this.round()), phase,
      ...(due === undefined ? {} : { due }) };
    const next = { ...step, cursor, ...(data ? { data } : {}) };
    this.write(step.themeId, () => this.runStore.save(next, tokenOf(step), null));
  }

  /** Eingaben gehören zum aktuellen Slot. Bei schnellen Änderungen genügt der jüngste Stand. */
  trackInteraction(fields: Record<string, { (): DataValue; set(value: DataValue): void }>): void {
    const saved = this.cursor()?.interaction;
    if (saved) {
      for (const [key, field] of Object.entries(fields)) {
        if (Object.hasOwn(saved, key)) field.set(saved[key]);
      }
    }
    const owner = inject(DestroyRef);
    const slot = this.slot();
    const read=()=>Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,field()]));
    const key={};
    this.interactionReaders.set(key,{slot,read,owner});
    owner.onDestroy(()=>this.interactionReaders.delete(key));
    let initial = true;
    effect(() => {
      const interaction = read();
      if (!initial) untracked(() => {
        if (!owner.destroyed && slot === this.slot()) this.persistInteraction(interaction);
      });
      initial = false;
    });
  }

  private persistInteraction(interaction: DataObject, pending = false): void {
    const step = this.current();
    if (!step || this.isDisplaced() || (!pending && this.queuedFinish)) return;
    if (this.saving || this.retry) {
      this.queued = () => this.persistInteraction(interaction, true);
      return;
    }
    const cursor = { ...playing(step.cursor?.section, this.round()), interaction };
    this.write(step.themeId, () => this.runStore.save({ ...step, cursor }, tokenOf(step), null), true);
  }

  /** Ein Simulationsbild wird erst nach atomarer lokaler Journalbuchung sichtbar.
   * Im Gegensatz zu trackInteraction werden hier keine neueren Bilder zusammengeworfen. */
  async commitInteraction(interaction: DataObject, notify = true): Promise<boolean> {
    const step = this.current();
    if (!step || this.saving || this.retry || this.isDisplaced()) return false;
    const generation = this.generation;
    const slot = this.slot();
    this.saving = true;
    let committed = false;
    try {
      const cursor = { ...playing(step.cursor?.section, this.round()), interaction };
      const result = await this.runStore.save({ ...step, cursor }, tokenOf(step), null, undefined, undefined, notify);
      if (generation !== this.generation || slot !== this.slot()) return false;
      if (!result.ok || !result.save.state.run) {
        if (!result.ok && (result.error === 'run' || result.error === 'release')) this.isDisplaced.set(true);
        return false;
      }
      const saved = result.save.state.run;
      this.current.set({ ...step, step: saved.step, stepRevision: saved.stepRevision, cursor: saved.cursor });
      committed = true;
      this.saving = false;
      this.drainPending();
      return true;
    } catch {
      return false;
    } finally {
      if (generation === this.generation && !committed) this.saving = false;
    }
  }

  /** Snapshot live fields before a route/page lifecycle can destroy the event.
   * A queued deliberate finish remains authoritative over any older cursor. */
  checkpointActiveInteraction():void {
    const current=this.current();
    if(!current||this.isDisplaced()||this.queuedFinish){this.flushInteraction();return;}
    const stored=current.cursor?.interaction??{};
    const interaction:DataObject={...stored};
    let active=false;
    for(const reader of this.interactionReaders.values()){
      if(reader.owner.destroyed||reader.slot!==this.slot())continue;
      Object.assign(interaction,reader.read());active=true;
    }
    if(active&&JSON.stringify(interaction)!==JSON.stringify(stored))this.persistInteraction(interaction);
    this.flushInteraction();
  }

  async prepareExit(extraPending:()=>boolean=()=>false):Promise<boolean> {
    this.checkpointActiveInteraction();
    await new Promise<void>(resolve=>setTimeout(resolve,0));
    this.checkpointActiveInteraction();
    return settleGameCheckpoint(()=>this.saving||(!this.retry&&(!!this.queued||!!this.queuedFinish))||extraPending(),()=>this.flushInteraction());
  }

  flushInteraction(): void {
    const current = this.current();
    if (current) this.runStore.notifyPending(current.themeId);
  }

  /**
   * Wählt die Vergabe einer Auswahl und sichert sie, bevor der Schritt sie zeigt. Gleicher Lauf, gleicher Schritt
   * und gleicher Bestand ergeben dieselbe Wahl. Nach dem Neuladen gilt die gesicherte.
   */
  offerAward(choice: AwardChoice, rules: WorldRules): void {
    const step = this.current();
    if (!step || step.cursor?.award !== undefined || this.retry || this.isDisplaced()) return;
    if (this.saving) {
      this.queued = () => this.offerAward(choice, rules);
      return;
    }
    const seed = this.eventSeed();
    const world = this.runStore.worldProgress();
    const available = world && eligibleAwards(choice, rules, world, step.pendingRewards ?? []);
    if (seed === null || !available) {
      this.dataError.set(true);
      return;
    }
    const cursor: StepState = {
      ...playing(step.cursor?.section, this.round()),
      award: pickAward(choice, available, seed),
    };
    this.write(step.themeId, () => this.runStore.save({ ...step, cursor }, tokenOf(step), null), true);
  }

  rememberVariant(eventId: string, poolItemId: string): void {
    this.variant = { eventId, poolItemId };
  }

  /** Jede eingesetzte Komponente behält genau ihren Schritt, auch in verzögerten Rückrufen. */
  bindFinish(output?: () => DataOutput | undefined): (outcome: EventOutcome) => void {
    const slot = this.slot();
    const component = inject(DestroyRef);
    return (outcome) => {
      if (component.destroyed || slot !== this.slot()) return;
      const submit = (): void => {
        if (!component.destroyed && slot === this.slot()) this.finish(outcome, this.current(), output?.());
      };
      if (this.saving || this.retry) this.queuedFinish ??= submit;
      else submit();
    };
  }

  finish(outcome: EventOutcome, step: StoredRun | null, output?: DataOutput): void {
    if (
      !step ||
      step !== this.current() ||
      this.saving ||
      this.retry ||
      this.isDisplaced() ||
      step.eventIndex >= (step.eventCount ?? 0)
    )
      return;
    const section = step.cursor?.section;
    const last = section && step.eventIndex === section.end;
    const between = last && (section.count === 'free' || this.round() + 1 < section.count);
    const updated = recordOutcome(step, { ...outcome, round: this.round() }, !between);
    if (updated === step) return;
    let data;
    try {
      data = interactionData(outcome, output, step.data);
    } catch {
      this.dataError.set(true);
      return;
    }
    const now = performance.now();
    const gap = this.lastEventAt === null ? 0 : Math.min(now - this.lastEventAt, MAX_GAP_MS);
    this.lastEventAt = now;
    const next = {
      ...updated,
      cursor: between ? { ...playing(section, this.round()), phase: 'between' as const }
        : last || !section ? playing() : playing(section, this.round()),
      ...(data ? { data } : {}),
      themeId: step.themeId,
      playtimeMs: (step.playtimeMs ?? 0) + Math.round(gap),
      ...(step.elapsedMs === undefined
        ? {}
        : { elapsedMs: step.elapsedMs + Math.round(now - this.startedAt) }),
    };
    const variant = this.variant;
    if (outcome.kind === 'scored') {
      this.unreported = {
        runId: step.runId,
        slot: this.slot(),
        step: step.eventIndex,
        round: this.round(),
        outcome,
        durationMs: Math.min(Math.round(now - this.startedAt), MAX_STEP_MS),
        occurredAt: new Date().toISOString(),
        ...this.narration.taskHearing(),
      };
    }
    this.write(step.themeId, () => this.runStore.save(next, tokenOf(step), variant, outcome.assemblyProject, outcome.heroRoster, true, outcome.hillGarage));
  }

  attemptDuration():number {return Math.max(0,Math.min(MAX_STEP_MS,Math.round(performance.now()-this.startedAt)));}

  secure(): RunToken | null {
    return tokenOf(this.current());
  }

  retrySave(themeId: string): void {
    if (this.retry) this.write(themeId, this.retry.operation, this.retry.partial);
  }

  markStatisticsSent(): boolean {
    if (this.statisticsSent) return false;
    this.statisticsSent = true;
    return true;
  }

  /** Die Bühne sieht ausschließlich lokal gesicherte Schritte. */
  private write(themeId: string, operation: () => Promise<DispatchResult>, partial = false): void {
    if (this.saving) return;
    const generation = this.generation;
    this.saving = true;
    this.saveFailed.set(false);
    const failed = ():void => {
      if (generation !== this.generation) return;
      this.saving = false;
      this.retry = {operation, partial};
      this.saveFailed.set(true);
    };
    void Promise.resolve().then(operation).then((result) => {
      if (generation !== this.generation) return;
      this.saving = false;
      if (!result.ok || !result.save.state.run) {
        if (!result.ok && (result.error === 'run' || result.error === 'release')) {
          this.isDisplaced.set(true);
        } else {
          failed();
        }
        return;
      }
      this.retry = null;
      const saved = result.save.state.run;
      const previous = this.current();
      if (partial && previous) {
        this.current.set({ ...previous, step: saved.step, stepRevision: saved.stepRevision, cursor: saved.cursor });
        this.drainPending();
      } else {
        this.queued = null;
        this.queuedFinish = null;
        this.variant = null;
        // Eine feste Runde ist keine zweite Startentscheidung. Erst den
        // Runden-Cursor sichern, dann das nächste Event sichtbar starten.
        // Auch ältere Speicherstände am früheren Start-/Zwischen-Gate
        // durchlaufen denselben Übergang; Freispiel behält die Ende-Wahl.
        const section = this.section;
        const step: StoredRun = { themeId, ...saved };
        const next = section && step.eventIndex === section.start && !step.cursor?.section
          ? { ...step, cursor: playing(section) }
          : section && section.count !== 'free' && step.cursor?.phase === 'between'
            ? repeat(step, section) : null;
        if (next) {
          this.write(themeId, () => this.runStore.save(next, tokenOf(step), null));
          return;
        }
        this.startedAt = performance.now();
        this.narration.startTask();
        this.current.set(step);
        if (this.unreported) {
          this.reported.set(this.unreported);
          this.unreported = null;
        }
      }
    }, failed);
  }

  /** Finish is never overwritten by a later cursor autosave. Persist any
   * already queued input first, then deliver the final outcome exactly once. */
  private drainPending():void {
    if (this.saving || this.retry || this.isDisplaced()) return;
    const queued = this.queued;
    this.queued = null;
    if (queued) queued();
    if (this.saving || this.retry) return;
    const finish = this.queuedFinish;
    this.queuedFinish = null;
    finish?.();
  }
}
