import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector,
  afterNextRender, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import { apiError, errorStatus } from '../../../services/api-error';
import { stageFor } from '../../../services/learning-adapt';
import type { Recent, Stage } from '../../../services/learning-adapt';
import { UserAdminService } from '../../../services/user-admin.service';
import type { LearningObjective, LearningRule, ManagedUser } from '../../../services/user-admin.service';
import { InfoHint } from '../../../ui/info-hint/info-hint';
import { RoundButton } from '../../../ui/round-button/round-button';

const STAGE_LABELS: Readonly<Record<Stage, string>> = { 1: 'leicht', 2: 'mittel', 3: 'schwer' };
const MODE_LABELS: Readonly<Record<Recent['mode'], string>> = {
  read: 'gelesen',
  heard: 'gehört',
  assisted: 'unterstützt',
};

/** Blatt mit dem Lernstand eines Spielers; die Stufe rechnet der Browser mit `stageFor`. */
@Component({
  selector: 'qst-learning-sheet',
  imports: [InfoHint, RoundButton],
  templateUrl: './learning-sheet.html',
  styleUrl: './learning-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LearningSheet {
  private readonly admin = inject(UserAdminService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  protected readonly user = signal<ManagedUser | null>(null);
  protected readonly objectives = signal<readonly LearningObjective[]>([]);
  protected readonly gameRule = signal<LearningRule>('auto');
  protected readonly loading = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly ruleError = signal('');
  protected readonly notice = signal('');
  protected readonly stageLabels = STAGE_LABELS;

  open(user: ManagedUser): void {
    const profileId = user.profile_id;
    if (profileId === null) return;
    this.user.set(user);
    this.objectives.set([]);
    this.gameRule.set('auto');
    this.error.set('');
    this.ruleError.set('');
    this.notice.set('');
    this.dialog().nativeElement.showModal();
    afterNextRender(() => this.heading().nativeElement.focus(), { injector: this.injector });
    void this.load(profileId);
  }

  protected clear(): void {
    this.user.set(null);
    this.objectives.set([]);
    this.gameRule.set('auto');
    this.busy.set(null);
  }

  protected reload(): void {
    const profileId = this.user()?.profile_id;
    if (profileId !== null && profileId !== undefined) void this.load(profileId);
  }

  protected async load(profileId: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const state=await firstValueFrom(this.admin.learningState(profileId).pipe(takeUntilDestroyed(this.destroyRef)));
      if(this.user()?.profile_id!==profileId)return;
      this.objectives.set(state.objectives);
      this.gameRule.set(state.game_rule??'auto');
    } catch (error) {
      this.error.set(learningError(error, 'Der Lernstand konnte nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected stage(objective: LearningObjective): Stage {
    return stageFor(objective.evidence_recent ?? objective.recent, objective.rule);
  }

  protected title(objective: LearningObjective): string {
    return objective.title ?? objective.objective_id;
  }

  protected modeLabel(mode: Recent['mode']): string {
    return MODE_LABELS[mode];
  }

  protected async saveGameRule(select:HTMLSelectElement):Promise<void>{
    const profileId=this.user()?.profile_id;
    if(profileId===null||profileId===undefined||this.busy()!==null)return;
    const rule=parseRule(select.value);
    if(rule===undefined||rule===this.gameRule())return;
    this.busy.set('game-rule');
    this.ruleError.set('');this.notice.set('');
    try{
      const saved=await firstValueFrom(this.admin.setGameRule(profileId,rule).pipe(takeUntilDestroyed(this.destroyRef)));
      if(this.user()?.profile_id===profileId){this.gameRule.set(saved);this.notice.set('Spielstufe gespeichert.');}
    }catch(error){
      select.value=String(this.gameRule());this.ruleError.set(learningError(error,'Spielstufe konnte nicht gespeichert werden.'));
    }finally{this.busy.set(null);}
  }

  protected async saveRule(objective: LearningObjective, select: HTMLSelectElement): Promise<void> {
    const profileId = this.user()?.profile_id;
    if (profileId === null || profileId === undefined || this.busy() !== null) return;
    const rule = parseRule(select.value);
    if (rule === undefined || rule === objective.rule) return;
    this.busy.set(objective.objective_id);
    this.ruleError.set('');
    this.notice.set('');
    try {
      const saved = await firstValueFrom(
        this.admin.setLearningRule(profileId, objective.objective_id, rule).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.objectives.update((objectives: readonly LearningObjective[]) => objectives.map((entry: LearningObjective) =>
        entry.objective_id === objective.objective_id ? { ...entry, rule: saved } : entry));
      this.notice.set('Stufe gespeichert.');
    } catch (error) {
      select.value = String(objective.rule);
      this.ruleError.set(learningError(error, 'Die Stufe konnte nicht gespeichert werden. Versuche es noch einmal.'));
    } finally {
      this.busy.set(null);
    }
  }
}

function parseRule(value: string): LearningRule | undefined {
  if (value === 'auto') return 'auto';
  const numeric = Number(value);
  return numeric === 1 || numeric === 2 || numeric === 3 ? numeric : undefined;
}

function learningError(error: unknown, fallback: string): string {
  if (errorStatus(error) === 404) return 'Das Profil ist nicht mehr verfügbar.';
  return apiError(error, fallback);
}
