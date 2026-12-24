import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import type { DifficultyLevel, WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';

/** Anzeigetexte und optionales Bild einer Lernstufe. */
interface LevelCard {
  id: string;
  label: string;
  description: string | null;
  imageUrl: string | null;
  imageLabel: string;
}

/**
 * Reine Darstellung — die Lernstufen einer Welt als Auswahlkarten.
 *
 * Nennt eine Stufe ein Bild, steht es oben auf der Karte; nennt sie keins,
 * bleibt die Karte ohne Bildfläche (ADR-018).
 */
@Component({
  selector: 'qst-difficulty-picker',
  imports: [ImageSlot],
  templateUrl: './difficulty-picker.html',
  styleUrl: './difficulty-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DifficultyPicker {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly levels = input.required<DifficultyLevel[]>();
  readonly selectedLevelId = input<string | null>(null);
  readonly disabled = input(false);
  readonly chosen = output<string>();

  protected readonly cards = computed<LevelCard[]>(() => {
    const levels: DifficultyLevel[] = this.levels();
    const release = this.release();

    return levels.map((level: DifficultyLevel) => ({
      id: level.id,
      label: level.label,
      description: level.description ?? null,
      imageUrl: level.image === undefined ? null : this.content.assetUrl(release, level.image),
      imageLabel: level.image_label ?? '',
    }));
  });
}
