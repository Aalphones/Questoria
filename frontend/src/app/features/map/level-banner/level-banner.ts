import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { RewardLine } from '../../../services/level-goals.rules';
import { NightButton } from '../../../ui/night-button/night-button';
import { TrophyIcon } from '../../../ui/trophy-icon/trophy-icon';
import type { BannerView } from '../map.rules';

/** Die Karte zum gewählten Knoten: Bild, Ziele mit Belohnung und der Startknopf. */
@Component({
  selector: 'qst-level-banner',
  imports: [NgTemplateOutlet, NightButton, TrophyIcon],
  templateUrl: './level-banner.html',
  styleUrl: './level-banner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelBanner {
  readonly view = input.required<BannerView>();
  /** Baut aus der Asset-ID eines Materials oder einer Karte die Adresse. */
  readonly assetUrl = input.required<(assetId: string) => string>();

  readonly started = output<void>();

  /** Ohne Ziele steht die Belohnung für sich. */
  protected readonly isRated = computed<boolean>(() => this.view().goals.length > 0);

  protected imageUrl(line: RewardLine): string | null {
    return line.image === null ? null : this.assetUrl()(line.image);
  }
}
