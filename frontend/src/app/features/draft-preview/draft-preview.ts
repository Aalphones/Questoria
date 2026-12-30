import { entryStep } from '../../services/world-type.rules';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, map, switchMap } from 'rxjs';

import { ContentService } from '../../services/content.service';
import { DraftPreviewService, PREVIEW_PROFILE_ID } from '../../services/draft-preview.service';
import { GameStateService } from '../../services/game-state.service';
import { SavegameService } from '../../services/savegame.service';
import { ContentError } from '../../ui/content-error/content-error';

/**
 * Einstieg über den Link des Agenten (`/draft-preview/:token`): öffnet die Vorschau, wählt die erste
 * Lernstufe und springt auf die Karte der Welt oder direkt in die genannte Mission. Der Spielstand
 * dieser Vorschau liegt nur im Speicher.
 */
@Component({
  selector: 'qst-draft-preview',
  imports: [ContentError],
  templateUrl: './draft-preview.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftPreviewEntry implements OnInit {
  private readonly preview = inject(DraftPreviewService);
  private readonly content = inject(ContentService);
  private readonly savegame = inject(SavegameService);
  private readonly game = inject(GameStateService);
  private readonly router = inject(Router);

  readonly token = input.required<string>();
  protected readonly failed = signal(false);

  ngOnInit(): void {
    this.preview
      .start(this.token())
      .pipe(
        switchMap((session) =>
          forkJoin({
            world: this.content.getWorldConfig({
              world_id: session.world_id,
              release_id: session.release_id,
            }),
            loaded: this.savegame.ensureLoaded(PREVIEW_PROFILE_ID),
          }).pipe(map(({ world }) => ({ session, world }))),
        ),
      )
      .subscribe({
        next: ({ session, world }) => {
          this.game.setActiveTheme(session.world_id);
          const level = world.difficulty_levels[0]?.id;
          if (level !== undefined) {
            this.game.setActiveDifficultyLevel(level);
          }
          const root = ['theme', session.world_id];
          void this.savegame
            .visit(session.world_id, session.release_id, { episodeId: null, nodeId: null })
            .then(() =>
              this.router.navigate(
                session.mission_id === null
                  ? [...root, entryStep(world.world_type)]
                  : [...root, 'episode', session.mission_id],
                { replaceUrl: true },
              ),
            );
        },
        error: () => this.failed.set(true),
      });
  }
}
