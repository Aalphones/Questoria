import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { ProposalSummary } from '../../../models/development.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { proposalState } from '../development.labels';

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

  protected readonly rows = signal<readonly Row[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set('');
    try {
      const proposals = await firstValueFrom(this.service.proposals().pipe(takeUntilDestroyed(this.destroyRef)));
      this.rows.set(proposals.map((proposal: ProposalSummary) => this.toRow(proposal)));
    } catch (error) {
      this.error.set(apiError(error, 'Die Vorschläge konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  private toRow(proposal: ProposalSummary): Row {
    const counts = proposal.job_counts;
    const total = Object.entries(counts).reduce(
      (sum: number, [status, count]: [string, number]) => (status === 'cancelled' ? sum : sum + count),
      0,
    );
    const drafts = counts.draft ?? 0;
    const details = [
      proposalState(proposal),
      `Priorität ${proposal.priority}`,
      ...(total > 0 ? [`${counts.ready ?? 0} von ${total} Aufträgen fertig`] : []),
      ...(drafts > 0 && proposal.status === 'accepted' ? ['Freigabe steht aus'] : []),
    ];

    return { id: proposal.proposal_id, title: proposal.title, details: details.join(' · ') };
  }
}
