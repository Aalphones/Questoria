import { entryStep } from '../../services/world-type.rules';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, map, switchMap, of, firstValueFrom } from 'rxjs';

import { ContentService } from '../../services/content.service';
import { DraftPreviewService, PREVIEW_PROFILE_ID, type DraftPreviewSession } from '../../services/draft-preview.service';
import { GameStateService } from '../../services/game-state.service';
import { SavegameService } from '../../services/savegame.service';
import { ContentError } from '../../ui/content-error/content-error';
import type { WorldContext } from '../../models/content.types';
import { runStrategyProbe, type StrategyProbeReport } from '../../services/strategy-core/creator-probe';
import { eventRefOf, resolveEventConfig } from '../episode/resolve-event-config';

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
  protected readonly probe = signal<StrategyProbeReport|null>(null);
  protected readonly probeError = signal<string|null>(null);

  private async runProbe(session:DraftPreviewSession,world:WorldContext):Promise<void>{
    try{
      const plan=session.strategy_probe!;
      let config:unknown;
      if(session.mission_id===null){
        config=world.single_game?.kind==='strategy_simulation'?world.single_game.config:null;
      }else{
        const episode=await firstValueFrom(this.content.getEpisode(world,session.mission_id));
        const event=plan.event_index===undefined?episode.events.find(e=>e.type==='strategy_simulation'):episode.events[plan.event_index];
        if(event?.type!=='strategy_simulation')throw Error('Kein Strategieereignis an dieser Position.');
        const ref=eventRefOf(event.config);
        if(ref===null)config=event.config;else{
          const file=await firstValueFrom(this.content.getEvent(world,ref));
          // Constant deterministic selection: no profile, no learning history.
          config=resolveEventConfig(event.config,file,event.type,world.difficulty_levels[0]?.id??'',()=>0,[]).config;
        }
      }
      const report=await runStrategyProbe(config,plan);
      this.probe.set(report);
      this.preview.report('strategy_probe',JSON.stringify({...report,rejected:report.rejected.slice(0,5),rejected_count:report.rejected.length}));
    }catch(error){
      const message=error instanceof Error?error.message:'Technischer Ablauf nicht möglich.';
      this.probeError.set(message);this.preview.report('strategy_probe',JSON.stringify({error:message.slice(0,300)}));
    }
  }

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
            loaded: session.strategy_probe ? of(null) : this.savegame.ensureLoaded(PREVIEW_PROFILE_ID),
          }).pipe(map(({ world }) => ({ session, world }))),
        ),
      )
      .subscribe({
        next: ({ session, world }) => {
          if(session.strategy_probe){void this.runProbe(session,world);return;}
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
