import { Service, signal } from '@angular/core';

import { PauseWay } from '../../ui/game-menu/game-menu.types';

/**
 * Verbindet das Pausenmenü mit dem laufenden Event. Wer eine Uhr oder Spielschleife hat, hält sie
 * an, solange die Pause offen ist, und kann sie selbst öffnen.
 */
@Service()
export class StagePause {
  readonly isOpen = signal(false);
  private backArmed=false;

  /** Native dialog Back may close the menu instead of sending popstate.
   * Keep the exit armed until a deliberate game/menu interaction or the next
   * Back navigation, so there is no endless pause-close-pause loop. */
  allowBack(open:()=>void):boolean {
    if(this.isOpen()||this.backArmed){this.backArmed=false;return true;}
    open();this.backArmed=this.isOpen();return false;
  }
  deliberateInput():void{this.backArmed=false;}

  /** Optional explicit resume of the already-running scene; never starts a new one. */
  readonly resumeAction = signal<(() => void) | null>(null);
  /** Wege des laufenden Events. Es räumt sie beim Verlassen wieder ab. */
  readonly ways = signal<readonly PauseWay[]>([]);
}
