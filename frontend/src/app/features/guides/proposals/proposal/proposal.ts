import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Observable } from 'rxjs';

import type { Guide, GuideProposal, ProposalDecision } from '../../../../models/document.types';
import { apiError, errorStatus } from '../../../../services/api-error';
import { GuideService } from '../../../../services/guide.service';
import { PageFrame } from '../../../../ui/page-frame/page-frame';
import { diffLines } from './line-diff';

@Component({
  selector: 'qst-proposal',
  imports: [DatePipe, PageFrame, ReactiveFormsModule, RouterLink],
  templateUrl: './proposal.html',
  styleUrl: './proposal.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Proposal implements OnInit {
  private readonly service = inject(GuideService);
  private readonly destroyRef = inject(DestroyRef);

  readonly proposalId = input.required<string>();

  protected readonly reason = inject(FormBuilder).nonNullable.control('');
  protected readonly proposal = signal<GuideProposal | null>(null);
  /** Gültige Fassung des Leitfadens, `null` bei einem neuen. */
  protected readonly current = signal<Guide | null>(null);
  protected readonly decision = signal<ProposalDecision | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly isStale = computed(() => {
    const proposal = this.proposal();

    return proposal !== null && proposal.base_version !== proposal.current_version;
  });
  protected readonly rows = computed(() => diffLines(this.current()?.body ?? '', this.proposal()?.body ?? ''));

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const proposals = await this.wait(this.service.proposals());
      const proposal = proposals.find((entry: GuideProposal) => entry.proposal_id === this.proposalId());
      if (!proposal) {
        this.proposal.set(null);
        this.loadError.set('Diesen Vorschlag gibt es nicht oder er ist schon entschieden.');
        return;
      }
      this.current.set(proposal.current_version > 0 ? await this.wait(this.service.get(proposal.slug)) : null);
      this.proposal.set(proposal);
    } catch (error) {
      this.loadError.set(apiError(error, 'Der Vorschlag konnte nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async decide(decision: 'approve' | 'reject'): Promise<void> {
    const proposal = this.proposal();
    if (!proposal || this.busy()) return;
    const reason = decision === 'reject' ? this.reason.value.trim() : '';
    if (decision === 'reject' && !reason) {
      this.error.set('Schreib kurz, warum du ablehnst. Der Vorschlagende liest das.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      this.decision.set(await this.wait(this.service.decide(proposal.proposal_id, decision, reason)));
    } catch (error) {
      // Inzwischen geändert oder schon entschieden: Der Vergleich muss neu aufgebaut werden.
      if (errorStatus(error) === 409) await this.load();
      this.error.set(apiError(error, 'Die Entscheidung konnte nicht gespeichert werden.'));
    } finally {
      this.busy.set(false);
    }
  }

  private wait<T>(request: Observable<T>): Promise<T> {
    return firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
  }
}
