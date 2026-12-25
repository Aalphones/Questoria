import { DOCUMENT } from '@angular/common';
import { DestroyRef, Service, inject } from '@angular/core';

import { NarrationService } from './narration.service';

const PITCHES_HZ = [262, 294, 330, 392, 440] as const;
const TONE_SECONDS = 0.25;
const FADE_SECONDS = 0.04;
const PEAK_GAIN = 0.25;

/**
 * Kurze, im Browser erzeugte Spieltöne. Der `AudioContext` entsteht erst bei der ersten Berührung,
 * vorher lässt ihn der Browser nicht klingen. Kennt der Browser ihn nicht, bleibt das Spiel stumm.
 */
@Service()
export class GameSound {
  private readonly document = inject(DOCUMENT);
  private readonly narration = inject(NarrationService);
  private readonly playing = new Set<OscillatorNode>();
  private context: AudioContext | null = null;

  constructor() {
    const wake = (): void => this.wake();
    this.document.addEventListener('pointerdown', wake, { capture: true });
    this.document.addEventListener('keydown', wake, { capture: true });
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('pointerdown', wake, { capture: true });
      this.document.removeEventListener('keydown', wake, { capture: true });
    });
  }

  /** @param step Tonhöhe von 0 (tief) bis 4 (hoch) */
  tone(step: number): void {
    const pitch = PITCHES_HZ[step];
    if (!this.narration.soundOn() || pitch === undefined) return;
    this.wake();
    const context = this.context;
    if (context === null) return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    const end = start + TONE_SECONDS;
    oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + FADE_SECONDS);
    gain.gain.setValueAtTime(PEAK_GAIN, end - 2 * FADE_SECONDS);
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(gain).connect(context.destination);
    oscillator.addEventListener('ended', () => {
      gain.disconnect();
      this.playing.delete(oscillator);
    });
    this.playing.add(oscillator);
    oscillator.start(start);
    oscillator.stop(end);
  }

  stop(): void {
    for (const oscillator of this.playing) {
      oscillator.stop();
      oscillator.disconnect();
    }
    this.playing.clear();
  }

  private wake(): void {
    const contextCtor = this.document.defaultView?.AudioContext;
    if (!this.narration.soundOn() || contextCtor === undefined) return;

    try {
      this.context ??= new contextCtor();
    } catch {
      // Ohne Tonausgabe läuft das Spiel weiter.
      return;
    }
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
  }
}
