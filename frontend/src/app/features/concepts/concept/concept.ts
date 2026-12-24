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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import type { Observable } from 'rxjs';

import type { Concept, ConceptFile, OldConceptVersion } from '../../../models/document.types';
import type { UnsavedChanges } from '../../../routing/unsaved-changes.guard';
import { apiError, errorStatus } from '../../../services/api-error';
import { AuthService } from '../../../services/auth.service';
import { ConceptService } from '../../../services/concept.service';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { MarkdownView } from '../../../ui/markdown-view/markdown-view';
import { PageFrame } from '../../../ui/page-frame/page-frame';
import { ConceptFiles } from './concept-files/concept-files';
import { ConceptHistory } from './concept-history/concept-history';

/** Kennung in der Adresse für ein Konzept, das noch nicht gespeichert ist. */
const NEW_ID = 'new';

@Component({
  selector: 'qst-concept',
  imports: [ConceptFiles, ConceptHistory, ConfirmDialog, MarkdownView, PageFrame, ReactiveFormsModule],
  templateUrl: './concept.html',
  styleUrl: './concept.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
})
export class ConceptPage implements UnsavedChanges {
  private readonly service = inject(ConceptService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  readonly id = input.required<string>();

  protected readonly form = inject(FormBuilder).nonNullable.group({ title: '', body: '' });
  private readonly draft = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  /** Stand auf dem Server, auf dem der Text im Formular aufbaut. */
  protected readonly concept = signal<Concept | null>(null);
  /** Fassung vom Server, nachdem das Speichern an einer fremden Änderung gescheitert ist. */
  protected readonly newer = signal<Concept | null>(null);
  protected readonly mode = signal<'read' | 'edit'>('read');
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly hasConflict = signal(false);

  protected readonly title = computed(() => this.draft().title);
  protected readonly body = computed(() => this.draft().body);
  protected readonly isNew = computed(() => this.id() === NEW_ID);
  protected readonly isReadOnly = computed(() => {
    const concept = this.concept();

    return concept !== null && concept.account_id !== String(this.auth.currentUser()?.id);
  });
  protected readonly isDirty = computed(() => {
    const { title, body } = this.draft();
    const concept = this.concept();

    return !this.isReadOnly() && (title !== (concept?.title ?? '') || body !== (concept?.body ?? ''));
  });
  protected readonly worldTitles = toSignal(this.service.worldTitles(), {
    initialValue: new Map<string, string>(),
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.open(id));
    });
  }

  canLeave(): boolean | Promise<boolean> {
    if (!this.isDirty()) return true;

    return this.confirmDialog().ask(
      'Deine Änderungen sind noch nicht gespeichert. Trotzdem weggehen?',
      'Verwerfen',
    );
  }

  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.isDirty()) event.preventDefault();
  }

  protected async open(id: string): Promise<void> {
    // Nach dem ersten Speichern wechselt nur die Adresse, das Konzept ist schon da.
    if (this.concept()?.concept_id === id) return;

    this.adopt(null);
    this.error.set('');
    this.notice.set('');
    this.loadError.set('');
    this.mode.set(id === NEW_ID ? 'edit' : 'read');
    this.loading.set(id !== NEW_ID);
    if (id === NEW_ID) return;

    try {
      const concept = await this.wait(this.service.get(id));
      if (this.id() === id) this.adopt(concept);
    } catch (error) {
      if (errorStatus(error) === 404) this.loadError.set('Dieses Konzept gibt es nicht.');
      else this.loadError.set(apiError(error, 'Das Konzept konnte nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    if (this.busy() || this.isReadOnly()) return;
    const { title, body } = this.form.getRawValue();
    if (!title.trim()) {
      this.mode.set('edit');
      this.error.set('Gib dem Konzept einen Titel.');
      return;
    }
    const concept = this.concept();
    const request = concept
      ? this.service.update(concept.concept_id, concept.current_version, { title, body })
      : this.service.create({ title, body });

    const saved = await this.write(request, 'Gespeichert.');
    if (saved && !concept) {
      await this.router.navigate(['/concepts', saved.concept_id], { replaceUrl: true });
    }
  }

  protected async restore(old: OldConceptVersion): Promise<void> {
    const concept = this.concept();
    if (!concept || this.busy()) return;
    if (this.isDirty()) {
      const isConfirmed = await this.confirmDialog().ask(
        'Dein ungespeicherter Text geht beim Wiederherstellen verloren.',
        'Wiederherstellen',
      );
      if (!isConfirmed) return;
    }
    const request = this.service.update(concept.concept_id, concept.current_version, {
      title: old.title,
      body: old.body,
      note: `Fassung ${old.version} wiederhergestellt`,
    });
    if (await this.write(request, `Fassung ${old.version} ist wiederhergestellt.`)) this.mode.set('read');
  }

  protected async showNewer(): Promise<void> {
    const concept = this.concept();
    if (!concept) return;
    try {
      this.newer.set(await this.wait(this.service.get(concept.concept_id)));
    } catch (error) {
      this.error.set(apiError(error, 'Die neue Fassung konnte nicht geladen werden.'));
    }
  }

  /** Der eigene Text bleibt, das nächste Speichern legt ihn als Fassung über die neue. */
  protected keepOwnText(newer: Concept): void {
    this.concept.set(newer);
    this.clearConflict();
  }

  protected takeNewer(newer: Concept): void {
    this.adopt(newer);
  }

  protected addFile(file: ConceptFile): void {
    this.concept.update((concept: Concept | null) => concept && { ...concept, files: [...concept.files, file] });
  }

  protected removeFile(fileId: string): void {
    this.concept.update(
      (concept: Concept | null) =>
        concept && { ...concept, files: concept.files.filter((file: ConceptFile) => file.file_id !== fileId) },
    );
  }

  protected async deleteConcept(): Promise<void> {
    const concept = this.concept();
    if (!concept || this.busy()) return;
    const isConfirmed = await this.confirmDialog().ask(
      `„${concept.title}“ mit allen Fassungen und Dateien endgültig löschen?`,
      'Löschen',
    );
    if (!isConfirmed) return;

    this.busy.set(true);
    this.error.set('');
    try {
      await this.wait(this.service.delete(concept.concept_id));
      this.adopt(null);
      await this.router.navigate(['/concepts']);
    } catch (error) {
      this.error.set(apiError(error, 'Das Konzept konnte nicht gelöscht werden.'));
    } finally {
      this.busy.set(false);
    }
  }

  private async write(request: Observable<Concept>, success: string): Promise<Concept | null> {
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const saved = await this.wait(request);
      this.adopt(saved);
      this.notice.set(success);

      return saved;
    } catch (error) {
      // Beim Anlegen heißt 409 „zu viele Konzepte“, erst danach „inzwischen geändert“.
      if (errorStatus(error) === 409 && this.concept()) this.hasConflict.set(true);
      else this.error.set(apiError(error, 'Speichern ist fehlgeschlagen. Dein Text ist noch da.'));

      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private adopt(concept: Concept | null): void {
    this.concept.set(concept);
    this.form.reset({ title: concept?.title ?? '', body: concept?.body ?? '' });
    this.clearConflict();
  }

  private clearConflict(): void {
    this.hasConflict.set(false);
    this.newer.set(null);
  }

  private wait<T>(request: Observable<T>): Promise<T> {
    return firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
  }
}
