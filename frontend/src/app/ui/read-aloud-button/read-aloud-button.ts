import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';

import { NarrationService } from '../../services/narration.service';
import { Icon } from '../icon/icon';
import { Toast } from '../toast/toast';

/**
 * Steht an allem, was gesprochen wird: spricht seine Zeile, leuchtet, solange sie zu hören ist,
 * und hält sie beim zweiten Tipp an. Geht auch im Modus „Selbst lesen“, nur „Ton aus“ sperrt ihn.
 */
@Component({
  selector: 'qst-read-aloud-button',
  imports: [Icon, Toast],
  templateUrl: './read-aloud-button.html',
  styleUrl: './read-aloud-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadAloudButton {
  private readonly narration = inject(NarrationService);
  private readonly toast = viewChild.required(Toast);

  readonly text = input.required<string>();
  readonly audioUrl = input<string>();
  readonly replay = input(false);

  protected readonly soundOn = this.narration.soundOn;
  protected readonly spokenEverything = this.narration.spokenEverything;
  protected readonly isSpeaking = computed<boolean>(() => {
    const line = this.narration.spokenLine();

    return line !== null && line.text === this.text() && line.audioUrl === this.audioUrl();
  });
  protected readonly label = computed<string>(() => {
    if (this.replay()) {
      return 'Noch einmal anhören';
    }
    if (this.isSpeaking()) {
      return 'Vorlesen anhalten';
    }

    return 'Vorlesen';
  });

  protected toggle(): void {
    if (!this.soundOn()) {
      this.toast().show('Ton ist aus');
    } else if (!this.replay() && this.isSpeaking()) {
      this.narration.stop();
    } else {
      this.narration.markAssisted();
      this.narration.speak(this.text(), this.audioUrl());
    }
  }
}
