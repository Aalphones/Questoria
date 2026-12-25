import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import type { PictureSequence, WorldRelease } from '../../../models/content.types';
import { NarrationService } from '../../../services/narration.service';
import { MainButton } from '../../../ui/main-button/main-button';
import { PictureSequencePlayer } from '../../../ui/picture-sequence/picture-sequence';
import { RoundButton } from '../../../ui/round-button/round-button';

export interface DiscoveryScene {
  readonly name: string;
  readonly sequence: PictureSequence;
}

/**
 * Die kleine Szene hinter einem Motiv auf der Karte, beliebig oft wiederholbar. Sie bucht nichts.
 * Der Browser gibt den Fokus beim Schließen an das Motiv zurück.
 */
@Component({
  selector: 'qst-discovery-dialog',
  imports: [MainButton, PictureSequencePlayer, RoundButton],
  templateUrl: './discovery-dialog.html',
  styleUrl: './discovery-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscoveryDialog {
  private readonly narration = inject(NarrationService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly release = input.required<WorldRelease>();

  /** Nur mit offenem Dialog gesetzt. Beim Schließen verschwindet der Abspieler, und alles schweigt. */
  protected readonly scene = signal<DiscoveryScene | null>(null);

  show(scene: DiscoveryScene): void {
    this.scene.set(scene);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
  }

  protected end(): void {
    this.narration.stop();
    this.scene.set(null);
  }
}
