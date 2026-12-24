import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { Guide } from '../../../models/document.types';
import type { UnsavedChanges } from '../../../routing/unsaved-changes.guard';
import { apiError, errorStatus } from '../../../services/api-error';
import { AuthService } from '../../../services/auth.service';
import { GuideService } from '../../../services/guide.service';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { MarkdownView } from '../../../ui/markdown-view/markdown-view';
import { PageFrame } from '../../../ui/page-frame/page-frame';
import { GuideEditor } from './guide-editor/guide-editor';

@Component({
  selector: 'qst-guide',
  imports: [ConfirmDialog, DatePipe, GuideEditor, MarkdownView, PageFrame],
  templateUrl: './guide.html',
  styleUrl: './guide.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
})
export class GuidePage implements UnsavedChanges {
  private readonly service = inject(GuideService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);
  private readonly editor = viewChild(GuideEditor);

  readonly slug = input.required<string>();

  protected readonly isAdmin = computed(() => this.auth.currentUser()?.is_admin === true);
  protected readonly guide = signal<Guide | null>(null);
  protected readonly isEditing = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  constructor() {
    effect(() => {
      const slug = this.slug();
      untracked(() => void this.open(slug));
    });
  }

  canLeave(): boolean | Promise<boolean> {
    if (!this.editor()?.isDirty()) return true;

    return this.confirmDialog().ask(
      'Deine Änderungen sind noch nicht gespeichert. Trotzdem weggehen?',
      'Verwerfen',
    );
  }

  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.editor()?.isDirty()) event.preventDefault();
  }

  protected async open(slug: string): Promise<void> {
    this.guide.set(null);
    this.isEditing.set(false);
    this.loading.set(true);
    this.loadError.set('');
    this.error.set('');
    this.notice.set('');
    try {
      const guide = await firstValueFrom(this.service.get(slug).pipe(takeUntilDestroyed(this.destroyRef)));
      if (this.slug() === slug) this.guide.set(guide);
    } catch (error) {
      if (errorStatus(error) === 404) this.loadError.set('Diesen Leitfaden gibt es nicht.');
      else this.loadError.set(apiError(error, 'Der Leitfaden konnte nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected edit(): void {
    this.notice.set('');
    this.isEditing.set(true);
  }

  protected saved(guide: Guide): void {
    this.guide.set(guide);
    this.isEditing.set(false);
    this.notice.set('Gespeichert.');
  }

  protected async cancel(): Promise<void> {
    if (await this.canLeave()) this.isEditing.set(false);
  }

  protected async archive(guide: Guide): Promise<void> {
    if (this.busy()) return;
    const isConfirmed = await this.confirmDialog().ask(
      `„${guide.title}“ archivieren? Danach liest ihn kein Agent mehr.`,
      'Archivieren',
    );
    if (!isConfirmed) return;

    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.service.archive(guide.slug).pipe(takeUntilDestroyed(this.destroyRef)));
      await this.router.navigate(['/guides']);
    } catch (error) {
      this.error.set(apiError(error, 'Der Leitfaden konnte nicht archiviert werden.'));
    } finally {
      this.busy.set(false);
    }
  }
}
