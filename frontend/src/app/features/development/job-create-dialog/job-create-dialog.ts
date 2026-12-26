import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { DEVELOPMENT_TYPES } from '../../../models/development.types';
import type { DevelopmentType, ProposalSummary } from '../../../models/development.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { InfoHint } from '../../../ui/info-hint/info-hint';
import { RoundButton } from '../../../ui/round-button/round-button';
import { JOB_TYPE_LABELS } from '../development.labels';

/** Einzelner Auftrag ohne Plan, sofort offen. Nur für den Betreiber. */
@Component({
  selector: 'qst-job-create-dialog',
  imports: [InfoHint, ReactiveFormsModule, RoundButton],
  templateUrl: './job-create-dialog.html',
  styleUrl: './job-create-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobCreateDialog {
  private readonly service = inject(DevelopmentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly created = output<void>();

  protected readonly types = DEVELOPMENT_TYPES;
  protected readonly typeLabels = JOB_TYPE_LABELS;
  protected readonly priorities: readonly number[] = [1, 2, 3, 4, 5];
  protected readonly form = inject(FormBuilder).nonNullable.group({
    type: ['implement' as DevelopmentType],
    title: ['', Validators.required],
    description: ['', Validators.required],
    acceptance: ['', Validators.required],
    priority: [3],
    proposal: [''],
  });
  protected readonly proposals = signal<readonly ProposalSummary[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async open(): Promise<void> {
    this.error.set('');
    this.dialog().nativeElement.showModal();
    try {
      const proposals = await firstValueFrom(this.service.proposals().pipe(takeUntilDestroyed(this.destroyRef)));
      this.proposals.set(proposals.filter((proposal: ProposalSummary) => proposal.status === 'accepted'));
    } catch (error) {
      this.error.set(apiError(error, 'Die Vorschläge konnten nicht geladen werden.'));
    }
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    const { proposal, priority, ...job } = this.form.getRawValue();
    if (!job.title.trim() || !job.description.trim() || !job.acceptance.trim()) {
      this.error.set('Fülle Titel, Beschreibung und Abnahmekriterien aus.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      const input = { ...job, priority: Number(priority), ...(proposal ? { proposal_id: proposal } : {}) };
      await firstValueFrom(this.service.createJob(input).pipe(takeUntilDestroyed(this.destroyRef)));
      this.form.reset();
      this.close();
      this.created.emit();
    } catch (error) {
      this.error.set(apiError(error, 'Der Auftrag konnte nicht angelegt werden.'));
    } finally {
      this.busy.set(false);
    }
  }
}
