import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { WorldContext } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import { GameStateService } from '../../../services/game-state.service';
import { offersLevelChoice } from '../../../services/progress.rules';
import { SavegameService } from '../../../services/savegame.service';
import { ContentError } from '../../../ui/content-error/content-error';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';
import { DifficultyPicker } from '../difficulty-picker/difficulty-picker';

/**
 * Eigener Screen unter `theme/:themeId/level` — zog aus dem Main-Hub-Screen
 * um, weil es in Meilenstein 1 noch keinen Router gab (`difficulty-picker`
 * bleibt dabei unverändert).
 */
@Component({
  selector: 'qst-level-select',
  imports: [ContentError, DifficultyPicker, ImageSlot, RoundButton],
  templateUrl: './level-select.html',
  styleUrl: './level-select.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '' },
})
export class LevelSelect {
  private readonly router = inject(Router);
  private readonly content = inject(ContentService);
  private readonly gameState = inject(GameStateService);
  private readonly saves = inject(SavegameService);

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  readonly activeDifficultyLevel = this.gameState.activeDifficultyLevel;
  protected readonly isSaving = signal(false);
  protected readonly canChoose = computed(() => {
    const world = this.world();
    return world !== null && offersLevelChoice(world);
  });
  protected readonly background = computed(() => {
    const world = this.world();
    const tile = world?.arc_overview.tiles[0] ?? world?.maps[0]?.tiles[0];
    return world && tile ? this.content.assetUrl(world, tile.background) : null;
  });

  /** Ohne Wahl wird die einzige Stufe gesetzt und der Bildschirm übersprungen. */
  private readonly skipWithoutChoice = effect(() => {
    const world = this.world();
    const [only] = world?.difficulty_levels ?? [];
    if (world && only && !offersLevelChoice(world)) {
      // Das Sichern liest den Spielstand; verfolgt, löste jeder Zug den Effekt und die Navigation erneut aus.
      untracked(() => void this.chooseDifficultyLevel(only.id, true));
    }
  });

  /** `isSkipped`: Der Bildschirm war nie zu sehen und bleibt nicht im Verlauf. */
  async chooseDifficultyLevel(levelId: string, isSkipped = false): Promise<void> {
    if (this.isSaving()) return;
    this.gameState.setActiveDifficultyLevel(levelId);

    const world = this.world();
    if (!world) return;
    // Der Wächter der Karte liest die Stufe aus dem Spielstand, sie muss vorher dort stehen.
    this.isSaving.set(true);
    try {
      await this.saves.visit(this.themeId(), world.release_id, { episodeId: null, nodeId: null });
      await this.router.navigate(['theme', this.themeId(), 'timeline'], { replaceUrl: isSkipped });
    } finally {
      this.isSaving.set(false);
    }
  }
}
