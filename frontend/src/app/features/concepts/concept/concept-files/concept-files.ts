import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import type { ConceptFile } from '../../../../models/document.types';
import { apiError } from '../../../../services/api-error';
import { ConceptService } from '../../../../services/concept.service';
import { ConfirmDialog } from '../../../../ui/confirm-dialog/confirm-dialog';

/** Größte Datei, die der Server überhaupt annimmt (3D-Modell). Kleinere Grenzen meldet er selbst. */
const MAX_BYTES = 20 * 1024 * 1024;

@Component({
  selector: 'qst-concept-files',
  imports: [ConfirmDialog],
  templateUrl: './concept-files.html',
  styleUrl: './concept-files.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConceptFiles {
  private readonly service = inject(ConceptService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  readonly conceptId = input.required<string>();
  readonly files = input.required<readonly ConceptFile[]>();
  readonly readOnly = input.required<boolean>();
  readonly added = output<ConceptFile>();
  readonly removed = output<string>();

  protected readonly busy = signal(false);
  protected readonly status = signal('');
  protected readonly error = signal('');

  protected url(file: ConceptFile): string {
    return this.service.fileUrl(this.conceptId(), file.file_id);
  }

  protected kind(file: ConceptFile): 'image' | 'audio' | 'model' {
    if (file.mime.startsWith('image/')) return 'image';
    if (file.mime.startsWith('audio/')) return 'audio';
    return 'model';
  }

  protected size(file: ConceptFile): string {
    if (file.bytes < 1024 * 1024) return `${Math.max(1, Math.round(file.bytes / 1024))} KB`;
    return `${(file.bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
  }

  protected async upload(picker: HTMLInputElement): Promise<void> {
    const chosen = Array.from(picker.files ?? []);
    // Sonst meldet der Browser dieselbe Datei beim nächsten Mal nicht.
    picker.value = '';
    if (!chosen.length || this.busy()) return;

    const id = this.conceptId();
    const failures: string[] = [];
    this.busy.set(true);
    this.error.set('');
    for (const file of chosen) {
      if (file.size > MAX_BYTES) {
        failures.push(`${file.name}: größer als 20 MB.`);
        continue;
      }
      this.status.set(`${file.name} wird hochgeladen …`);
      try {
        const saved = await firstValueFrom(this.service.addFile(id, file).pipe(takeUntilDestroyed(this.destroyRef)));
        this.added.emit(saved);
      } catch (error) {
        failures.push(`${file.name}: ${apiError(error, 'Hochladen fehlgeschlagen.')}`);
      }
    }
    this.status.set(failures.length < chosen.length ? 'Hochgeladen.' : '');
    this.error.set(failures.join(' '));
    this.busy.set(false);
  }

  protected async remove(file: ConceptFile): Promise<void> {
    if (this.busy() || !(await this.confirmDialog().ask(`„${file.name}“ entfernen?`, 'Entfernen'))) return;

    this.busy.set(true);
    this.error.set('');
    this.status.set('');
    try {
      await firstValueFrom(
        this.service.deleteFile(this.conceptId(), file.file_id).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.removed.emit(file.file_id);
      this.status.set('Entfernt.');
    } catch (error) {
      this.error.set(apiError(error, 'Die Datei konnte nicht entfernt werden.'));
    } finally {
      this.busy.set(false);
    }
  }
}
