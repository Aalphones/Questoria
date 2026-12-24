import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { WorldContext } from '../../models/content.types';
import { ContentService } from '../../services/content.service';
import { NarrationService } from '../../services/narration.service';
import { SaveStatus } from '../hud/save-status/save-status';
import { Icon } from '../icon/icon';
import { IconName } from '../icon/icon-paths';
import { MainButton } from '../main-button/main-button';
import { RoundButton } from '../round-button/round-button';

interface Way {
  readonly label: string;
  readonly icon: IconName;
  readonly link: readonly string[];
}

/**
 * Der Knopf oben links und das Menü dahinter, auf jedem Spielbildschirm gleich. Den Fokus fängt
 * und gibt der modale Dialog des Browsers zurück, ebenso schließt er bei Escape.
 */
@Component({
  selector: 'qst-game-menu',
  imports: [Icon, MainButton, RoundButton, RouterLink, SaveStatus],
  templateUrl: './game-menu.html',
  styleUrl: './game-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameMenu {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Ohne Welt, also auf der Galaxie, entfallen die Wege. */
  readonly world = input<WorldContext | null>(null);
  /** Während einer Mission heißt derselbe Knopf „Pause“. */
  readonly isPause = input(false);

  protected readonly triggerIcon = computed<IconName>(() => {
    if (this.isPause()) {
      return 'pause';
    }

    return 'menu';
  });
  protected readonly triggerLabel = computed<string>(() => {
    if (this.isPause()) {
      return 'Pause';
    }

    return 'Menü';
  });

  /** Ein Weg steht nur da, wenn es ihn in dieser Welt gibt. */
  protected readonly ways = computed<readonly Way[]>(() => {
    const world = this.world();
    if (world === null) {
      return [];
    }

    const root = ['/theme', world.world_id];
    const ways: Way[] = [{ label: 'Karte', icon: 'map', link: [...root, 'timeline'] }];
    if (this.content.rulesFor(world.world_id, world.release_id)?.base !== undefined) {
      ways.push({ label: 'Stadt', icon: 'city', link: [...root, 'base'] });
    }
    ways.push({ label: 'Andere Welt', icon: 'leave', link: ['/'] });

    return ways;
  });

  protected readonly soundOn = this.narration.soundOn;
  protected readonly isListening = computed<boolean>(() => this.narration.mode() === 'listen');

  protected open(): void {
    this.dialog().nativeElement.showModal();
  }

  /** Auch nach einem Weg: Führt er auf den Bildschirm, der schon offen ist, bliebe das Menü sonst stehen. */
  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected toggleSound(): void {
    this.narration.toggleSound();
  }

  protected toggleListening(): void {
    if (this.isListening()) {
      this.narration.setMode('read');
    } else {
      this.narration.setMode('listen');
    }
  }
}
