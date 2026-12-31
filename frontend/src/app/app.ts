import { BoardNavigation } from './features/events/assembly/board-navigation';
import { InputModeService } from './services/input-mode.service';
import { ChangeDetectionStrategy, Component, afterNextRender, DestroyRef, inject, ElementRef } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { suppressPlayBrowserGesture } from './ui/play-browser-gesture';
import { attachPlayFeedback } from './ui/play-feedback';
import { DraftPreviewService } from './services/draft-preview.service';
import { GameSound } from './services/game-sound.service';
import { MusicService } from './services/music.service';
import { WorldLookService } from './services/world-look.service';
import { DraftPreviewBanner } from './ui/draft-preview-banner/draft-preview-banner';

@Component({
  selector: 'qst-root',
  imports: [RouterOutlet, DraftPreviewBanner],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.app--preview]': 'preview.active()',
    '[style]': 'worldLook.variables()',
    '(contextmenu)': 'guardBrowserGesture($event)',
    '(dragstart)': 'guardBrowserGesture($event)',
  },
})
export class App {
  protected readonly preview = inject(DraftPreviewService);
  protected readonly worldLook = inject(WorldLookService);

  protected guardBrowserGesture(event: Event): void {
    if (suppressPlayBrowserGesture(event.target, event.type)) event.preventDefault();
  }

  constructor() {
    // Beide lauschen ab dem Start auf die erste Berührung, auch wenn noch kein Screen sie braucht.
    inject(MusicService);
    inject(GameSound);
    const input=inject(InputModeService),router=inject(Router),host=inject(ElementRef<HTMLElement>),destroy=inject(DestroyRef);
    afterNextRender(()=>{
      destroy.onDestroy(attachPlayFeedback(host.nativeElement));
      const stage=(host.nativeElement as HTMLElement).querySelector<HTMLElement>('main.stage');
      if(!stage)return;
      const detach=new BoardNavigation(stage,false,{blocked:()=>input.mode()!=='gamepad'||!!document.querySelector('dialog:modal')||
        !(/^(?:\/|\/sammlung|\/profile|\/theme\/[^/]+\/(?:timeline|map(?:\/[^/]+)?|level|collection))$/.test(router.url.split('?')[0]))}).attach();
      destroy.onDestroy(detach);
    });

  }
}
