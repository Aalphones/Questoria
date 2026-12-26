import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { DEVELOPMENT_TYPES } from '../../../models/development.types';
import type { ProposalAction, ProposalDetail as Proposal, ProposalJob, ProposalPage } from '../../../models/development.types';
import { apiError, errorStatus } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { InfoHint } from '../../../ui/info-hint/info-hint';
import { MarkdownView } from '../../../ui/markdown-view/markdown-view';
import { PageFrame } from '../../../ui/page-frame/page-frame';
import { DecisionDialog } from '../decision-dialog/decision-dialog';
import type { DecisionInput } from '../decision-dialog/decision-dialog';
import { JOB_STATUS_LABELS, JOB_TYPE_LABELS, proposalDecision, proposalState } from '../development.labels';

interface JobRow {
  readonly id: string;
  readonly title: string;
  readonly details: string;
  /** Medienaufträge haben keine eigene Seite in der Auftragszentrale. */
  readonly isLinked: boolean;
}

const ACTION_LABELS: Readonly<Record<ProposalAction, string>> = {
  accept: 'Annehmen',
  reject: 'Ablehnen',
  release_plan: 'Plan freigeben',
};

@Component({
  selector: 'qst-proposal-detail',
  imports: [DatePipe, DecisionDialog, InfoHint, MarkdownView, PageFrame, RouterLink],
  templateUrl: './proposal-detail.html',
  styleUrl: './proposal-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposalDetail {
  private readonly service = inject(DevelopmentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required(DecisionDialog);
  /** Zählt die Ladevorgänge: Eine späte Antwort darf keine andere Seite überschreiben. */
  private loadSequence = 0;

  readonly id = input.required<string>();

  protected readonly actionLabels = ACTION_LABELS;
  protected readonly page = signal<ProposalPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly state = computed(() => {
    const page = this.page();

    return page ? proposalState(page.proposal) : '';
  });
  protected readonly jobs = computed<readonly JobRow[]>(() =>
    (this.page()?.proposal.jobs ?? []).map((job: ProposalJob): JobRow => ({
      id: job.job_id,
      title: job.title,
      details: `${JOB_TYPE_LABELS[job.type]} · ${JOB_STATUS_LABELS[job.status]}`,
      isLinked: DEVELOPMENT_TYPES.some((type: string) => type === job.type),
    })),
  );
  protected readonly progress = computed(() => {
    const jobs = (this.page()?.proposal.jobs ?? []).filter((job: ProposalJob) => job.status !== 'cancelled');
    const ready = jobs.filter((job: ProposalJob) => job.status === 'ready').length;

    return jobs.length === 0 ? '' : `${ready} von ${jobs.length} Aufträgen fertig`;
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.page.set(null);
        this.loading.set(true);
        void this.load();
      });
    });
  }

  protected async load(): Promise<void> {
    this.loadSequence += 1;
    const sequence = this.loadSequence;
    this.error.set('');
    try {
      const page = await firstValueFrom(this.service.proposal(this.id()).pipe(takeUntilDestroyed(this.destroyRef)));
      if (sequence === this.loadSequence) this.page.set(page);
    } catch (error) {
      if (sequence !== this.loadSequence) return;
      this.error.set(
        errorStatus(error) === 404
          ? 'Diesen Vorschlag gibt es nicht, oder du darfst ihn nicht sehen.'
          : apiError(error, 'Der Vorschlag konnte nicht geladen werden. Versuche es noch einmal.'),
      );
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected ask(proposal: Proposal, action: ProposalAction): void {
    const decision = proposalDecision(action, proposal.title, proposal.priority);
    this.dialog().ask(decision, async ({ note, priority }: DecisionInput) => {
      const page = await firstValueFrom(this.service.decideProposal(proposal.proposal_id, action, note, priority));
      if (page.proposal.proposal_id === this.id()) this.page.set(page);
      void this.service.loadWaiting();
    });
  }
}
