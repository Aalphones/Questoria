import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import type { Guide } from '../../../../models/document.types';
import { apiError, errorStatus } from '../../../../services/api-error';
import { GuideService } from '../../../../services/guide.service';
import { MarkdownView } from '../../../../ui/markdown-view/markdown-view';

@Component({
  selector: 'qst-guide-editor',
  imports: [MarkdownView, ReactiveFormsModule],
  templateUrl: './guide-editor.html',
  styleUrl: './guide-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuideEditor implements OnInit {
  private readonly service = inject(GuideService);
  private readonly destroyRef = inject(DestroyRef);

  readonly guide = input.required<Guide>();
  readonly saved = output<Guide>();
  readonly cancelled = output<void>();

  protected readonly form = inject(FormBuilder).nonNullable.group({ title: '', summary: '', body: '', note: '' });
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly hasConflict = signal(false);
  protected readonly newer = signal<Guide | null>(null);

  /** Fassung, auf der der Text im Formular aufbaut. */
  private base: Guide | null = null;

  ngOnInit(): void {
    this.base = this.guide();
    const { title, summary, body } = this.base;
    this.form.reset({ title, summary, body, note: '' });
  }

  isDirty(): boolean {
    const { title, summary, body, note } = this.form.getRawValue();

    return (
      this.base !== null &&
      (title !== this.base.title || summary !== this.base.summary || body !== this.base.body || note !== '')
    );
  }

  protected async save(): Promise<void> {
    const base = this.base;
    if (!base || this.busy()) return;

    this.busy.set(true);
    this.error.set('');
    try {
      const guide = await firstValueFrom(
        this.service
          .save(base.slug, { ...this.form.getRawValue(), expected_version: base.current_version })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.base = null;
      this.saved.emit(guide);
    } catch (error) {
      if (errorStatus(error) === 409) this.hasConflict.set(true);
      else this.error.set(apiError(error, 'Speichern ist fehlgeschlagen. Dein Text ist noch da.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async showNewer(): Promise<void> {
    try {
      this.newer.set(
        await firstValueFrom(this.service.get(this.guide().slug).pipe(takeUntilDestroyed(this.destroyRef))),
      );
    } catch (error) {
      this.error.set(apiError(error, 'Die neue Fassung konnte nicht geladen werden.'));
    }
  }

  /** Der eigene Text bleibt, das nächste Speichern legt ihn als Fassung über die neue. */
  protected keepOwnText(newer: Guide): void {
    this.base = newer;
    this.hasConflict.set(false);
    this.newer.set(null);
  }
}
