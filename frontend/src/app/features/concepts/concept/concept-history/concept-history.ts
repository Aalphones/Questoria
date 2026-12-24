import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import type { DocumentVersion, OldConceptVersion } from '../../../../models/document.types';
import { apiError } from '../../../../services/api-error';
import { ConceptService } from '../../../../services/concept.service';
import { MarkdownView } from '../../../../ui/markdown-view/markdown-view';

@Component({
  selector: 'qst-concept-history',
  imports: [DatePipe, MarkdownView],
  templateUrl: './concept-history.html',
  styleUrl: './concept-history.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConceptHistory {
  private readonly service = inject(ConceptService);
  private readonly destroyRef = inject(DestroyRef);

  readonly conceptId = input.required<string>();
  readonly versions = input.required<readonly DocumentVersion[]>();
  readonly currentVersion = input.required<number>();
  readonly readOnly = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly restore = output<OldConceptVersion>();

  /** Nach jedem Speichern oder Wiederherstellen klappt die alte Fassung wieder zu. */
  protected readonly shown = linkedSignal<number, OldConceptVersion | null>({
    source: () => this.currentVersion(),
    computation: () => null,
  });
  protected readonly error = signal('');

  protected opened(version: number): OldConceptVersion | null {
    const old = this.shown();
    if (old?.version === version) return old;
    return null;
  }

  protected async show(version: number): Promise<void> {
    this.error.set('');
    try {
      const old = await firstValueFrom(
        this.service.version(this.conceptId(), version).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.shown.set(old);
    } catch (error) {
      this.error.set(apiError(error, 'Die Fassung konnte nicht geladen werden.'));
    }
  }
}
