import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { DraftPreviewService } from './services/draft-preview.service';
import { DraftPreviewBanner } from './ui/draft-preview-banner/draft-preview-banner';

@Component({
  selector: 'qst-root',
  imports: [RouterOutlet, DraftPreviewBanner],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.app--preview]': 'preview.active()' },
})
export class App {
  protected readonly preview = inject(DraftPreviewService);
}
