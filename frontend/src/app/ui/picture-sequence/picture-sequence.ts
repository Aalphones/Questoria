import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import type { PictureSequence, WorldRelease } from '../../models/content.types';
import { ContentService } from '../../services/content.service';
import { GameSound } from '../../services/game-sound.service';
import { NarrationService } from '../../services/narration.service';
import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

interface SequenceImage {
  readonly id: string;
  readonly url: string;
}

/**
 * Spielt eine Bilderfolge einmal ab und bleibt auf dem Schlussbild stehen. Bei reduzierter Bewegung
 * steht das Schlussbild sofort. Fehlende Bilder fallen aus, ohne ein einziges Bild verschwindet die
 * ganze Fläche. Der Klang schweigt, solange jemand spricht.
 */
@Component({
  selector: 'qst-picture-sequence',
  imports: [ReadAloudButton],
  templateUrl: './picture-sequence.html',
  styleUrl: './picture-sequence.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.picture-sequence-host--missing]': 'isMissing()' },
})
export class PictureSequencePlayer {
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly narration = inject(NarrationService);

  readonly sequence = input.required<PictureSequence>();
  readonly release = input.required<WorldRelease>();
  /** Aus, wenn daneben schon eine eigene Stimme spricht. Der Name für Hilfsmittel bleibt. */
  readonly isNarrated = input(true);

  private readonly isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** `true` geladen, `false` nicht ladbar. */
  private readonly settled = signal<ReadonlyMap<string, boolean>>(new Map());
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopSound: (() => void) | null = null;

  protected readonly shownId = signal<string | null>(null);
  protected readonly images = computed<readonly SequenceImage[]>(() => {
    const { frames, still_asset_id } = this.sequence();
    const moving = this.isStill ? [] : frames.map(({ sprite_asset_id }) => sprite_asset_id);

    return [...new Set([...moving, still_asset_id])].map((id: string) => ({
      id,
      url: this.content.assetUrl(this.release(), id),
    }));
  });
  private readonly isReady = computed<boolean>(() =>
    this.images().every(({ id }: SequenceImage) => this.settled().has(id)),
  );
  protected readonly isMissing = computed<boolean>(() =>
    this.images().every(({ id }: SequenceImage) => this.settled().get(id) === false),
  );
  protected readonly descriptionUrl = computed<string | undefined>(() =>
    this.urlOf(this.sequence().description_audio_path),
  );
  private readonly soundUrl = computed<string | undefined>(() =>
    this.urlOf(this.sequence().sound_asset_id),
  );

  constructor() {
    effect(() => {
      const url = this.soundUrl();
      if (url !== undefined) untracked(() => this.sound.preload(url));
    });
    effect(() => {
      if (this.isReady()) untracked(() => this.play());
    });
    effect(() => {
      if (this.narration.spokenLine() !== null) this.silence();
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.silence();
    });
  }

  play(): void {
    if (this.isMissing()) return;
    clearTimeout(this.timer);
    this.silence();
    const url = this.soundUrl();
    if (url !== undefined && this.narration.spokenLine() === null) {
      this.stopSound = this.sound.playFile(url);
    }
    this.showFrame(0);
  }

  protected settle(id: string, isLoaded: boolean): void {
    this.settled.update((settled: ReadonlyMap<string, boolean>) =>
      new Map(settled).set(id, isLoaded),
    );
  }

  private showFrame(index: number): void {
    const { frames, still_asset_id } = this.sequence();
    const playable = this.isStill
      ? []
      : frames.filter(({ sprite_asset_id }) => this.isLoaded(sprite_asset_id));
    const frame = playable[index];

    if (frame === undefined) {
      // Fehlt nur das Schlussbild, bleibt das letzte Bild der Folge stehen.
      if (this.isLoaded(still_asset_id)) this.shownId.set(still_asset_id);
      return;
    }

    this.shownId.set(frame.sprite_asset_id);
    this.timer = setTimeout(() => this.showFrame(index + 1), frame.duration_ms);
  }

  private isLoaded(id: string): boolean {
    return this.settled().get(id) === true;
  }

  private silence(): void {
    this.stopSound?.();
    this.stopSound = null;
  }

  private urlOf(assetId: string | undefined): string | undefined {
    return assetId === undefined ? undefined : this.content.assetUrl(this.release(), assetId);
  }
}
