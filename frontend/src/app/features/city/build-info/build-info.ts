import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import { stateIcon, type BuildInfo as BuildInfoView } from '../../../services/build-menu.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import type { IconName } from '../../../ui/icon/icon-paths';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { RoundButton } from '../../../ui/round-button/round-button';
import { Benefits } from '../../base/benefits/benefits';
import { Price } from '../../base/price/price';

/** Alles zu einem Gebäude des Baumenüs: Wirkung, Kosten, Größe und warum es gerade nicht geht. */
@Component({
  selector: 'qst-build-info',
  imports: [Benefits, Icon, Price, ReadAloudButton, RoundButton],
  templateUrl: './build-info.html',
  styleUrl: './build-info.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildInfo {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly info = input.required<BuildInfoView>();
  readonly hasIdeas = input(false);

  readonly built = output<string>();
  readonly ideaOpened = output<string>();
  readonly closed = output<void>();

  protected readonly blockedIcon = computed<IconName>(() => stateIcon(this.info().option) ?? 'lock');
  /** Vorgelesen wird, was dasteht: die Beschreibung und der Grund. */
  protected readonly spoken = computed<string>(() => {
    const { option, text, reason } = this.info();

    return [`${option.name}.`, text, reason].filter((part: string | null) => part !== null).join(' ');
  });
  protected readonly audioUrl = computed<string | undefined>(() => {
    const { audioAssetId, reason } = this.info();

    // Die Aufnahme kennt den Grund nicht, dann spricht die Stimme des Geräts alles.
    return audioAssetId === undefined || reason !== null
      ? undefined
      : this.content.assetUrl(this.release(), audioAssetId);
  });
  protected readonly planId = computed<string | null>(() =>
    this.hasIdeas() ? (this.info().option.blocker?.planId ?? null) : null,
  );
}
