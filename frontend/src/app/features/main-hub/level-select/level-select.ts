import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { WorldContext } from '../../../models/content.types';
import { GameStateService } from '../../../services/game-state.service';
import { ProfileService } from '../../../services/profile.service';
import { ContentError } from '../../../ui/content-error/content-error';
import { Hud } from '../../../ui/hud/hud';
import { DifficultyPicker } from '../difficulty-picker/difficulty-picker';

/**
 * Eigener Screen unter `theme/:themeId/level` — zog aus dem Main-Hub-Screen
 * um, weil es in Meilenstein 1 noch keinen Router gab (`difficulty-picker`
 * bleibt dabei unverändert).
 */
@Component({
  selector: 'qst-level-select',
  imports: [Hud, ContentError, DifficultyPicker],
  templateUrl: './level-select.html',
  styleUrl: './level-select.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelSelect {
  private readonly router = inject(Router);
  private readonly gameState = inject(GameStateService);
  private readonly profileService = inject(ProfileService);

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);

  readonly activeDifficultyLevel = this.gameState.activeDifficultyLevel;

  chooseDifficultyLevel(levelId: string): void {
    this.gameState.setActiveDifficultyLevel(levelId);

    const activeProfileId = this.gameState.activeProfileId();

    // Wie im Welt-Resolver: die Ablage im Profil ist ein bester Versuch, kein
    // blockierender Schritt (Plan Phase 4, Checkliste „selected_level ... PATCH").
    if (activeProfileId !== null) {
      this.profileService.update(activeProfileId, { selected_level: levelId }).subscribe({
        // Absichtlich leer: ein Fehlschlag ist kein Grund, die Navigation zu
        // blockieren — beim nächsten Wechsel wird es erneut versucht.
        error: (): void => undefined,
      });
    }

    void this.router.navigate(['theme', this.themeId(), 'timeline']);
  }
}
