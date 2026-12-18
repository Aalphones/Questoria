import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { DraftPreviewService } from '../../services/draft-preview.service';

/**
 * Hinweis über der ganzen App, solange eine Entwurfsvorschau läuft. Er lässt sich nicht ausblenden;
 * die Vorschau endet nur über „Vorschau beenden“ oder den Ablauf des Links.
 */
@Component({
  selector: 'qst-draft-preview-banner',
  templateUrl: './draft-preview-banner.html',
  styleUrl: './draft-preview-banner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftPreviewBanner {
  protected readonly preview = inject(DraftPreviewService);
}
