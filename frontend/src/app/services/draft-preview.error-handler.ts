import { ErrorHandler, inject } from '@angular/core';

import { DraftPreviewService } from './draft-preview.service';

/**
 * Wie der Standard-Handler, meldet in einer Entwurfsvorschau aber zusätzlich jeden unbehandelten
 * Fehler an den Agenten (`get_preview_report`). Außerhalb der Vorschau ändert sich nichts.
 */
export class DraftPreviewErrorHandler implements ErrorHandler {
  private readonly preview = inject(DraftPreviewService);

  handleError(error: unknown): void {
    console.error(error);
    if (this.preview.active()) {
      this.preview.report('client_error', error instanceof Error ? error.message : String(error));
    }
  }
}
