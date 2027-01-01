import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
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
  readonly assistance=input(true);
  readonly externalReplay=input(false);
  readonly replayRequested=output<void>();

  protected readonly available = computed(()=>this.narration.canSpeak(this.text(),this.audioUrl()));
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
    if (!this.available()) return;
    if (!this.soundOn()) {
      this.toast().show('Ton ist aus');
    } else if(this.externalReplay()) {this.replayRequested.emit();
    } else if (!this.replay() && this.isSpeaking()) {
      this.narration.stop();
    } else {
      if(this.assistance())this.narration.markAssisted();else this.narration.markHeard();
      this.narration.speak(this.text(), this.audioUrl(),event=>{if(event==='error')this.toast().show('Vorlesen gerade nicht verfügbar');});
    }
  }
}
