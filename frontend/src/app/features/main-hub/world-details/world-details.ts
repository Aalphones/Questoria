import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, viewChild } from '@angular/core';

import { InstalledTheme, WorldConfig } from '../../../models/content.types';
import { conditionHint } from '../../../services/achievement.rules';
import { AchievementService } from '../../../services/achievement.service';
import { ContentService } from '../../../services/content.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { MainButton } from '../../../ui/main-button/main-button';
import { RoundButton } from '../../../ui/round-button/round-button';
import { ReportWorld } from '../report-world/report-world';

/** „Mehr“ neben dem Weltnamen: Autor, Beschreibung, Erfolge und „Welt melden“. */
@Component({
  selector: 'qst-world-details',
  imports: [ImageSlot, MainButton, ReportWorld, RoundButton],
  templateUrl: './world-details.html',
  styleUrl: './world-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorldDetails {
  private readonly content = inject(ContentService);
  private readonly achievements = inject(AchievementService);

  readonly theme = input.required<InstalledTheme>();
  /** `null`, solange die Weltdaten fehlen. Dann entfallen Beschreibung und Erfolge. */
  readonly world = input<WorldConfig | null>(null);
  /** Ohne eigenen Knopf öffnet der Bildschirm den Dialog über `show()`. */
  readonly hasTrigger = input(true);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  show(): void {
    this.dialog().nativeElement.showModal();
  }

  protected readonly entries = computed<readonly AchievementEntry[]>(() => {
    const theme = this.theme();
    const world = this.world();

    if (world === null) {
      return [];
    }

    const unlockedKeys = this.achievements.unlockedByTheme()[theme.world_id] ?? new Set<string>();

    return (world.achievements ?? []).map((achievement): AchievementEntry => ({
      key: achievement.key,
      title: achievement.title,
      iconUrl: this.content.assetUrl(theme, achievement.icon),
      isUnlocked: unlockedKeys.has(achievement.key),
      hint: conditionHint(achievement.condition, world),
    }));
  });
}

interface AchievementEntry {
  readonly key: string;
  readonly title: string;
  readonly iconUrl: string;
  readonly isUnlocked: boolean;
  /** Nur für offene Erfolge gedacht, damit klar ist, was zu tun ist. */
  readonly hint: string;
}
