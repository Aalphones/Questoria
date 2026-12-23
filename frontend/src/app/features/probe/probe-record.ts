import { ProbeAudio } from './probe-audio';
import { createNoise, pitch, playNote } from './probe-music';

/**
 * Die Platte im Atelier: ein langsamer Walzer mit leisem Knistern, aus WebAudio. Er klingt anders
 * als die Laufmusik, damit der Plattenspieler etwas Eigenes mitbringt.
 */

const BEATS_PER_MINUTE = 92;
const BEATS_PER_BAR = 3;
const VOLUME = 0.8;
const LOOKAHEAD_SECONDS = 0.15;
const RESTART_DELAY_SECONDS = 0.05;
const STOP_FADE_SECONDS = 0.04;
/** Knackser je Schlag, verteilt über den Schlag. */
const CRACKLES: readonly number[] = [0.13, 0.58, 0.81];

interface Bar {
  /** Grundton in Halbtönen über dem eingestrichenen C. */
  readonly root: number;
  readonly isMinor: boolean;
  /** Drei Viertel, in Halbtönen über dem eingestrichenen C. `null` ist eine Pause. */
  readonly melody: readonly (number | null)[];
}

const BARS: readonly Bar[] = [
  { root: -7, isMinor: false, melody: [9, null, 12] },
  { root: -3, isMinor: true, melody: [16, 14, 12] },
  { root: -10, isMinor: true, melody: [14, null, 9] },
  { root: -12, isMinor: false, melody: [12, null, null] },
  { root: -7, isMinor: false, melody: [9, 12, 17] },
  { root: -5, isMinor: false, melody: [19, null, 17] },
  { root: -8, isMinor: true, melody: [16, 14, 11] },
  { root: -12, isMinor: false, melody: [12, null, null] },
];

interface Mixer {
  readonly context: AudioContext;
  readonly master: GainNode;
  readonly noise: AudioBuffer;
}

export class ProbeRecord {
  private mixer: Mixer | null = null;
  private beat = 0;
  private nextBeatSeconds = 0;

  constructor(
    private readonly audio: ProbeAudio,
    private isOn: boolean,
  ) {}

  setOn(isOn: boolean): void {
    this.isOn = isOn;

    if (!isOn) {
      this.hush();
    }
  }

  /** Aus der Schleife des Ateliers, wie bei der Laufmusik ohne eigenen Zeitgeber. */
  advance(): void {
    const context = this.audio.running;

    if (context === null || !this.isOn) {
      return;
    }

    const mixer = this.mixerFor(context);
    const now = context.currentTime;

    mixer.master.gain.setTargetAtTime(VOLUME, now, STOP_FADE_SECONDS);

    if (this.nextBeatSeconds < now) {
      this.nextBeatSeconds = now + RESTART_DELAY_SECONDS;
    }

    while (this.nextBeatSeconds < now + LOOKAHEAD_SECONDS) {
      this.playBeat(mixer);
    }
  }

  hush(): void {
    this.mixer?.master.gain.setTargetAtTime(0, this.mixer.context.currentTime, STOP_FADE_SECONDS);
  }

  private playBeat(mixer: Mixer): void {
    const { context, master } = mixer;
    const bar = BARS[Math.floor(this.beat / BEATS_PER_BAR) % BARS.length];
    const beatInBar = this.beat % BEATS_PER_BAR;
    const start = this.nextBeatSeconds;
    const beatSeconds = 60 / BEATS_PER_MINUTE;

    if (bar !== undefined) {
      if (beatInBar === 0) {
        playNote(context, master, {
          wave: 'sine',
          hertz: pitch(bar.root),
          start,
          seconds: beatSeconds * 1.4,
          volume: 0.2,
        });
      } else {
        for (const interval of [bar.isMinor ? 3 : 4, 7]) {
          playNote(context, master, {
            wave: 'triangle',
            hertz: pitch(bar.root + 12 + interval),
            start,
            seconds: beatSeconds * 0.45,
            volume: 0.045,
          });
        }
      }

      const note = bar.melody[beatInBar];

      if (typeof note === 'number') {
        playNote(context, master, {
          wave: 'triangle',
          hertz: pitch(note),
          start,
          seconds: beatSeconds * 1.3,
          volume: 0.11,
        });
      }
    }

    for (const share of CRACKLES) {
      this.crackle(mixer, start + share * beatSeconds, 0.01 + 0.012 * ((this.beat + share) % 1));
    }

    this.nextBeatSeconds += beatSeconds;
    this.beat = (this.beat + 1) % (BARS.length * BEATS_PER_BAR);
  }

  private crackle(mixer: Mixer, start: number, volume: number): void {
    const source = mixer.context.createBufferSource();
    const gain = mixer.context.createGain();

    source.buffer = mixer.noise;
    gain.gain.value = volume;
    source.connect(gain).connect(mixer.master);
    source.start(start, 0, 0.006);
  }

  private mixerFor(context: AudioContext): Mixer {
    if (this.mixer?.context === context) {
      return this.mixer;
    }

    const master = context.createGain();

    master.gain.value = 0;
    master.connect(this.audio.outputOf(context));
    this.mixer = { context, master, noise: createNoise(context) };

    return this.mixer;
  }
}
