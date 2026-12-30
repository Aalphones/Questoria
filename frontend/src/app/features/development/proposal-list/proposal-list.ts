import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { ProposalSummary } from '../../../models/development.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { proposalState } from '../development.labels';

type ProposalFilter = 'open' | 'done' | 'rejected';

interface Row {
  readonly id: string;
  readonly title: string;
  readonly details: string;
}

@Component({
  selector: 'qst-proposal-list',
  imports: [RouterLink],
  templateUrl: './proposal-list.html',
  styleUrl: './proposal-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposalList implements OnInit {
  private readonly service = inject(DevelopmentService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly proposals = signal<readonly ProposalSummary[]>([]);
  protected readonly filter = signal<ProposalFilter>('open');
  protected readonly openCount = computed(() => this.proposals().filter((proposal) => this.isOpen(proposal)).length);
  protected readonly doneCount = computed(() => this.proposals().filter((proposal) => proposal.done).length);
  protected readonly rejectedCount = computed(() => this.proposals().filter((proposal) => proposal.status === 'rejected').length);
  protected readonly rows = computed(() =>
    this.proposals()
      .filter((proposal) => this.filter() === 'open'
        ? this.isOpen(proposal)
        : this.filter() === 'done' ? proposal.done : proposal.status === 'rejected')
      .map((proposal) => this.toRow(proposal)),
  );
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set('');
    try {
      const proposals = await firstValueFrom(this.service.proposals().pipe(takeUntilDestroyed(this.destroyRef)));
      this.proposals.set(proposals);
    } catch (error) {
      this.error.set(apiError(error, 'Die Vorschläge konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  private isOpen(proposal: ProposalSummary): boolean {
    return !proposal.done && proposal.status !== 'rejected';
  }

  private toRow(proposal: ProposalSummary): Row {
    const counts = proposal.job_counts;
    const total = Object.entries(counts).reduce(
      (sum: number, [status, count]: [string, number]) => (status === 'cancelled' ? sum : sum + count),
      0,
    );
    const details = [
      proposalState(proposal),
      `Priorität ${proposal.priority}`,
      ...(total > 0 ? [`${counts.ready ?? 0} von ${total} Aufträgen fertig`] : []),
    ];

    return { id: proposal.proposal_id, title: proposal.title, details: details.join(' · ') };
  }
}
