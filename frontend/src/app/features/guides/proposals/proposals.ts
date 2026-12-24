import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { GuideProposal } from '../../../models/document.types';
import { apiError } from '../../../services/api-error';
import { GuideService } from '../../../services/guide.service';
import { PageFrame } from '../../../ui/page-frame/page-frame';

@Component({
  selector: 'qst-proposals',
  imports: [DatePipe, PageFrame, RouterLink],
  templateUrl: './proposals.html',
  styleUrl: './proposals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Proposals implements OnInit {
  private readonly service = inject(GuideService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly proposals = signal<GuideProposal[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.proposals.set(
        await firstValueFrom(this.service.proposals().pipe(takeUntilDestroyed(this.destroyRef))),
      );
    } catch (error) {
      this.error.set(apiError(error, 'Die Vorschläge konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }
}
