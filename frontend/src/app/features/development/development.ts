import { ChangeDetectionStrategy, Component, computed, inject, input, viewChild } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { DevelopmentService } from '../../services/development.service';
import { InfoHint } from '../../ui/info-hint/info-hint';
import { PageFrame } from '../../ui/page-frame/page-frame';
import { CityOverview } from './city-overview/city-overview';
import { JobBoard } from './job-board/job-board';
import { MediaJobs } from './media-jobs/media-jobs';
import { ProposalList } from './proposal-list/proposal-list';
import { WorkerOverviewPage } from './worker-overview/worker-overview';

/** Auftragszentrale: Vorschläge, Auftragstafel und Stadtbeiträge, je eine eigene Adresse. */
@Component({
  selector: 'qst-development',
  imports: [CityOverview, InfoHint, JobBoard, MediaJobs, PageFrame, ProposalList, RouterLink, WorkerOverviewPage],
  templateUrl: './development.html',
  styleUrl: './development.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Development implements OnInit {
  private readonly service = inject(DevelopmentService);
  private readonly auth = inject(AuthService);

  /** Kommt aus den Daten der Route. */
  readonly view = input<'proposals' | 'jobs' | 'media' | 'city' | 'worker'>('proposals');

  protected readonly board = viewChild(JobBoard);
  protected readonly isOperator = computed(() => this.auth.currentUser()?.is_admin === true);

  ngOnInit(): void {
    void this.service.loadWaiting();
  }
}
