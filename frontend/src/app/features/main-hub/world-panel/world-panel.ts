import { worldTypeLabel } from '../../../services/world-type.rules';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, viewChild } from '@angular/core';

import type { InstalledTheme, WorldConfig } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import type { TrophyTally } from '../../../services/trophy.rules';
import { NightButton } from '../../../ui/night-button/night-button';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { WorldDetails } from '../world-details/world-details';

/** Fußfeld der Galaxie zur gewählten Welt: Logo, Genre, Trophäen, ein Satz und „Los geht's!“. */
@Component({
  selector: 'qst-world-panel',
  imports: [NightButton, ReadAloudButton, WorldDetails],
  templateUrl: './world-panel.html',
  styleUrl: './world-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorldPanel {
  private readonly content = inject(ContentService);
  private readonly details = viewChild.required(WorldDetails);

  readonly theme = input.required<InstalledTheme>();
  /** `null`, solange die Weltdaten fehlen. */
  readonly world = input<WorldConfig | null>(null);
  readonly trophies = input<TrophyTally | null>(null);
  /** Eigentümer, Sichtbarkeit und Sperre einer fremden Welt. */
  readonly note = input('');

  readonly started = output<void>();

  protected readonly typeLabel = computed(() => worldTypeLabel(this.world()?.world_type ?? this.theme().world_type));
  protected readonly playLabel = computed(() => this.typeLabel() === 'Single-Game' ? 'Spielen' : this.typeLabel() === 'Helden-RPG' ? 'Zum Team' : "Los geht's!");
  protected readonly logoUrl = computed<string | null>(() => this.mediaUrl(this.theme().logo));
  protected readonly audioUrl = computed<string | undefined>(
    () => this.mediaUrl(this.theme().description_audio_path) ?? undefined,
  );

  protected showDetails(): void {
    this.details().show();
  }

  private mediaUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.theme(), assetId);
  }
}
