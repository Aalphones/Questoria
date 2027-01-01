import { BoardNavigation } from './features/events/assembly/board-navigation';
import { InputModeService } from './services/input-mode.service';
import { ChangeDetectionStrategy, Component, afterNextRender, DestroyRef, inject, ElementRef, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';

import { suppressPlayBrowserGesture } from './ui/play-browser-gesture';
import { attachPlayFeedback } from './ui/play-feedback';
import { DraftPreviewService } from './services/draft-preview.service';
import { GameSound } from './services/game-sound.service';
import { MusicService } from './services/music.service';
import { WorldLookService } from './services/world-look.service';
import { DraftPreviewBanner } from './ui/draft-preview-banner/draft-preview-banner';
import { SwUpdate } from '@angular/service-worker';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { safeUpdateRoute } from './services/app-update.rules';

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
  private readonly router=inject(Router);
  protected readonly updateReady=signal(false);
  protected readonly updateSafe=signal(false);
  private checkingUpdate=false;

  protected reloadUpdate():void {
    if(this.updateReady()&&safeUpdateRoute(this.router.url)&&!this.preview.active()&&!document.querySelector('dialog:modal'))location.reload();
  }


  protected guardBrowserGesture(event: Event): void {
    if (suppressPlayBrowserGesture(event.target, event.type)) event.preventDefault();
  }

  constructor() {
    // Beide lauschen ab dem Start auf die erste Berührung, auch wenn noch kein Screen sie braucht.
    inject(MusicService);
    inject(GameSound);
    const input=inject(InputModeService),router=inject(Router),host=inject(ElementRef<HTMLElement>),destroy=inject(DestroyRef);
    const updates=inject(SwUpdate);
    if(updates.isEnabled){
      updates.versionUpdates.pipe(takeUntilDestroyed(destroy)).subscribe(event=>{
        if(event.type==='VERSION_READY')this.updateReady.set(true);
      });
      const check=()=>{
        const safe=safeUpdateRoute(router.url)&&!this.preview.active();
        this.updateSafe.set(safe);
        if(!safe||document.hidden||this.checkingUpdate||this.updateReady())return;
        this.checkingUpdate=true;
        void updates.checkForUpdate().then(ready=>{if(ready)this.updateReady.set(true);},()=>{/* offline; the next safe visit retries */}).finally(()=>this.checkingUpdate=false);
      };
      router.events.pipe(takeUntilDestroyed(destroy)).subscribe(event=>{if(event instanceof NavigationStart)this.updateSafe.set(false);else if(event instanceof NavigationEnd)check();});
      afterNextRender(check);
      document.addEventListener('visibilitychange',check);
      destroy.onDestroy(()=>document.removeEventListener('visibilitychange',check));
    }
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
