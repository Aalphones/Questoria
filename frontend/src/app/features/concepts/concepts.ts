import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { ConceptSummary } from '../../models/document.types';
import { apiError } from '../../services/api-error';
import { AuthService } from '../../services/auth.service';
import { ConceptService } from '../../services/concept.service';
import { PageFrame } from '../../ui/page-frame/page-frame';

@Component({
  selector: 'qst-concepts',
  imports: [DatePipe, PageFrame, RouterLink],
  templateUrl: './concepts.html',
  styleUrl: './concepts.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Concepts implements OnInit {
  private readonly service = inject(ConceptService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isAdmin = computed(() => this.auth.currentUser()?.is_admin === true);
  protected readonly showsAll = this.service.showsAll;
  protected readonly ownAccount = computed(() => String(this.auth.currentUser()?.id ?? ''));
  protected readonly worldTitles = toSignal(this.service.worldTitles(), {
    initialValue: new Map<string, string>(),
  });
  protected readonly concepts = signal<ConceptSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  private request = 0;

  ngOnInit(): void {
    void this.load();
  }

  protected toggleAll(isAll: boolean): void {
    this.showsAll.set(isAll);
    void this.load();
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.error.set('');
    try {
      const isAll = this.isAdmin() && this.showsAll();
      const concepts = await firstValueFrom(this.service.list(isAll).pipe(takeUntilDestroyed(this.destroyRef)));
      // Wer schnell umschaltet, soll nicht die Antwort von vorher sehen.
      if (request === this.request) this.concepts.set(concepts);
    } catch (error) {
      if (request === this.request) {
        this.error.set(apiError(error, 'Die Konzepte konnten nicht geladen werden. Versuche es noch einmal.'));
      }
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }
}
