import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { MaterialSource, Shortfall } from '../../../services/base-view.rules';

/**
 * Sagt zu jedem fehlenden Material, woher es kommt. Eine Mission wird nur verlinkt, wenn sie schon
 * spielbar ist, sonst steht sie als Text da.
 */
@Component({
  selector: 'qst-shortfalls',
  imports: [RouterLink],
  templateUrl: './shortfalls.html',
  styleUrl: './shortfalls.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shortfalls {
  readonly themeId = input.required<string>();
  readonly shortfalls = input.required<readonly Shortfall[]>();

  protected episodeLink(source: MaterialSource): readonly string[] | null {
    return source.kind === 'mission' && source.isReachable
      ? ['/theme', this.themeId(), 'episode', source.episodeId]
      : null;
  }

  protected sourceText(source: MaterialSource): string {
    if (source.kind === 'production') return `Produktion: ${source.name}`;
    const repeat = source.isRepeatable ? 'wiederholbar' : 'einmalig';
    const lock = source.isReachable ? '' : ', noch verschlossen';

    return `Mission „${source.name}“ (${repeat}${lock})`;
  }
}
