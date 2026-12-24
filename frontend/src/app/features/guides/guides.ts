import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { GuideProposal, GuideSummary } from '../../models/document.types';
import { apiError } from '../../services/api-error';
import { AuthService } from '../../services/auth.service';
import { GuideService } from '../../services/guide.service';
import { PageFrame } from '../../ui/page-frame/page-frame';

@Component({
  selector: 'qst-guides',
  imports: [DatePipe, PageFrame, RouterLink],
  templateUrl: './guides.html',
  styleUrl: './guides.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Guides implements OnInit {
  private readonly service = inject(GuideService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isAdmin = computed(() => this.auth.currentUser()?.is_admin === true);
  protected readonly guides = signal<GuideSummary[]>([]);
  protected readonly openProposals = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.load();
    if (this.isAdmin()) void this.countProposals();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.guides.set(await firstValueFrom(this.service.list().pipe(takeUntilDestroyed(this.destroyRef))));
    } catch (error) {
      this.error.set(apiError(error, 'Die Designregeln konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  private async countProposals(): Promise<void> {
    try {
      const proposals: GuideProposal[] = await firstValueFrom(
        this.service.proposals().pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.openProposals.set(proposals.length);
    } catch {
      // Ohne Zahl bleibt der Link stehen, die Vorschlagsseite meldet den Fehler selbst.
      this.openProposals.set(null);
    }
  }
}
