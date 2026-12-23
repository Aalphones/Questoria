import { PlatformerEvent } from '../events/platformer/physics';
import { ProbeAudio } from './probe-audio';

/** Fadentöne steigen, solange der nächste Faden innerhalb dieser Zeit kommt. */
const THREAD_RUN_SECONDS = 2;
const THREAD_BASE_HERTZ = 523.25;
/** Dur-Tonleiter über zwei Oktaven, in Halbtönen. */
const THREAD_SCALE: readonly number[] = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];

/** Grundtöne der Häuser eines Abschnitts, in Halbtönen. */
const HOUSE_ROOTS: readonly number[] = [0, 5, 7, -5, 12];

/** Landungen darunter bleiben still, sonst klackt jede kleine Stufe. */
const AUDIBLE_LANDING_SPEED = 8;

interface Tone {
  readonly wave: OscillatorType;
  readonly fromHertz: number;
  readonly toHertz: number;
  readonly seconds: number;
  readonly volume: number;
  readonly delaySeconds?: number;
}

/** Kurze Töne aus WebAudio, ohne Klangdateien. */
export class ProbeSounds {
  private threadStep = 0;
  private lastThreadSeconds = -Infinity;

  constructor(private readonly audio: ProbeAudio) {}

  play(event: PlatformerEvent): void {
    switch (event.kind) {
      case 'jump':
        this.tone({ wave: 'triangle', fromHertz: 280, toHertz: 520, seconds: 0.12, volume: 0.16 });
        break;
      case 'land':
        if (event.speed > AUDIBLE_LANDING_SPEED) {
          this.tone({ wave: 'sine', fromHertz: 150, toHertz: 70, seconds: 0.09, volume: 0.22 });
        }
        break;
      case 'bounce':
        this.tone({ wave: 'sine', fromHertz: 200, toHertz: 760, seconds: 0.26, volume: 0.26 });
        break;
      case 'thread':
        this.playThread();
        break;
      case 'button':
        this.chime([659.25, 880, 1318.5], 0.08);
        break;
      case 'checkpoint':
        this.chime([392, 523.25], 0.09);
        break;
      case 'box':
        this.tone({ wave: 'square', fromHertz: 220, toHertz: 330, seconds: 0.08, volume: 0.07 });

        if (event.content === 'threads') {
          this.chime([783.99, 987.77, 1174.66], 0.09);
        } else {
          this.tone({ wave: 'sine', fromHertz: 330, toHertz: 990, seconds: 0.35, volume: 0.14 });
        }

        break;
      case 'power':
        this.chime([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.055);
        break;
      case 'powerEnd':
        this.chime([783.99, 523.25], 0.1);
        break;
      case 'crate':
        this.tone({ wave: 'sawtooth', fromHertz: 190, toHertz: 55, seconds: 0.16, volume: 0.16 });
        break;
      case 'fold':
        this.tone({ wave: 'triangle', fromHertz: 620, toHertz: 240, seconds: 0.1, volume: 0.16 });
        break;
      case 'fall':
        this.tone({ wave: 'triangle', fromHertz: 420, toHertz: 110, seconds: 0.28, volume: 0.18 });
        break;
      case 'bridge':
        this.chime([392, 493.88, 587.33, 783.99], 0.07);
        break;
      case 'door':
        this.chime([523.25, 783.99], 0.12);
        break;
    }
  }

  /** Jedes Haus antwortet mit seinem eigenen Dreiklang. */
  playHouse(index: number): void {
    const semitones = HOUSE_ROOTS[index % HOUSE_ROOTS.length] ?? 0;

    this.chime(
      [0, 4, 7, 12].map(
        (interval: number) => THREAD_BASE_HERTZ * 2 ** ((semitones + interval) / 12),
      ),
      0.13,
    );
  }

  private playThread(): void {
    const now = this.audio.running?.currentTime ?? 0;

    if (now - this.lastThreadSeconds > THREAD_RUN_SECONDS) {
      this.threadStep = 0;
    } else {
      this.threadStep = Math.min(this.threadStep + 1, THREAD_SCALE.length - 1);
    }

    this.lastThreadSeconds = now;

    const hertz = THREAD_BASE_HERTZ * 2 ** ((THREAD_SCALE[this.threadStep] ?? 0) / 12);

    this.tone({ wave: 'triangle', fromHertz: hertz, toHertz: hertz, seconds: 0.2, volume: 0.2 });
  }

  private chime(hertz: readonly number[], spacingSeconds: number): void {
    hertz.forEach((frequency: number, index: number) =>
      this.tone({
        wave: 'triangle',
        fromHertz: frequency,
        toHertz: frequency,
        seconds: 0.28,
        volume: 0.18,
        delaySeconds: index * spacingSeconds,
      }),
    );
  }

  private tone(tone: Tone): void {
    const context = this.audio.running;

    if (context === null) {
      return;
    }

    const start = context.currentTime + (tone.delaySeconds ?? 0);
    const end = start + tone.seconds;
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = tone.wave;
    oscillator.frequency.setValueAtTime(tone.fromHertz, start);
    oscillator.frequency.exponentialRampToValueAtTime(tone.toHertz, end);
    gain.gain.setValueAtTime(tone.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(gain).connect(this.audio.outputOf(context));
    oscillator.start(start);
    oscillator.stop(end);
  }
}
