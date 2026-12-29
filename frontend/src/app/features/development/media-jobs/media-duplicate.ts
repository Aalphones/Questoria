import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import type { MediaDuplicateReport } from '../../../models/development.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { DecisionDialog } from '../decision-dialog/decision-dialog';

@Component({
  selector: 'qst-media-duplicate',
  imports: [DecisionDialog, ReactiveFormsModule],
  templateUrl: './media-duplicate.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaDuplicate {
  private readonly service = inject(DevelopmentService);
  private readonly dialog = viewChild.required(DecisionDialog);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    asset: ['', Validators.required],
    keep: ['', Validators.required],
  });
  protected readonly report = signal<MediaDuplicateReport | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async inspect(): Promise<void> {
    if (this.form.invalid || this.busy()) return;
    const { asset, keep } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set('');
    this.report.set(null);
    try {
      this.report.set(await firstValueFrom(this.service.inspectMediaDuplicate(asset.trim(), keep.trim())));
    } catch (error) {
      this.error.set(apiError(error, 'Das Duplikat konnte nicht geprüft werden.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected confirm(report: MediaDuplicateReport): void {
    this.dialog().ask({
      title: 'Medien-Duplikat löschen',
      explanation: `Das Medium ${report.asset_id} wird nach erneuter Referenzprüfung gelöscht. ${report.keep_asset_id} bleibt erhalten.`,
      confirmLabel: 'Duplikat löschen',
      isNoteRequired: false,
      noteLength: 0,
    }, async () => {
      this.report.set(await firstValueFrom(this.service.removeMediaDuplicate(report.asset_id, report.keep_asset_id)));
    });
  }
}
