import { ProbeAudio } from './probe-audio';

/**
 * Hintergrundmusik aus WebAudio, ohne Klangdateien: sechzehn Takte in C-Dur, passend zur
 * Tonleiter der Fäden. Bass und Akkorde laufen immer, Melodie und Rassel nur beim Laufen.
 */

const BEATS_PER_MINUTE = 112;
const FAST_BEATS_PER_MINUTE = 140;
const VOLUME = 0.85;

const NOTES_PER_BAR = 8;
/** Anteil der ersten Achtel am Schlag: über der Hälfte schwingt es. */
const SWING_SHARE = 0.6;

/** So weit im Voraus liegen die Noten fest — mehr als ein langes Bild, weniger als hörbar. */
const LOOKAHEAD_SECONDS = 0.15;
const RESTART_DELAY_SECONDS = 0.05;
const LAYER_FADE_SECONDS = 0.25;
const STOP_FADE_SECONDS = 0.04;
/** Kurz stehen bleiben, etwa bei einer Landung, unterbricht die Melodie nicht. */
const RUN_MEMORY_SECONDS = 0.7;

const MIDDLE_C_HERTZ = 261.63;

/** Pause. */
const REST = null;

interface Bar {
  /** Grundton in Halbtönen über dem eingestrichenen C. */
  readonly root: number;
  readonly isMinor: boolean;
  /** Acht Achtel, in Halbtönen über dem zweigestrichenen C. */
  readonly melody: readonly (number | null)[];
}

const BARS: readonly Bar[] = [
  { root: 0, isMinor: false, melody: [4, REST, 7, REST, 9, 7, 4, REST] },
  { root: -3, isMinor: true, melody: [0, REST, 4, REST, 2, 0, REST, REST] },
  { root: 5, isMinor: false, melody: [-3, REST, 0, REST, 5, 4, 0, REST] },
  { root: -5, isMinor: false, melody: [2, REST, REST, -1, 2, REST, -5, REST] },
  { root: 0, isMinor: false, melody: [4, REST, 7, REST, 9, 11, 12, REST] },
  { root: 4, isMinor: true, melody: [11, REST, 7, REST, 4, REST, REST, REST] },
  { root: 5, isMinor: false, melody: [9, 7, 5, REST, 9, REST, 5, REST] },
  { root: -5, isMinor: false, melody: [7, REST, 5, REST, 2, REST, REST, REST] },
  { root: 5, isMinor: false, melody: [5, REST, 9, REST, 12, REST, 9, REST] },
  { root: -5, isMinor: false, melody: [11, REST, 7, REST, 2, REST, REST, REST] },
  { root: 4, isMinor: true, melody: [7, REST, 4, REST, -1, REST, 4, REST] },
  { root: -3, isMinor: true, melody: [9, REST, 4, REST, 0, REST, REST, REST] },
  { root: 2, isMinor: true, melody: [5, REST, 2, REST, 5, 9, REST, REST] },
  { root: -5, isMinor: false, melody: [7, 5, 2, REST, -1, REST, 2, REST] },
  { root: 0, isMinor: false, melody: [4, REST, REST, 0, -5, REST, 0, REST] },
  { root: -5, isMinor: false, melody: [2, REST, 4, REST, 2, REST, REST, REST] },
];

interface Mixer {
  readonly context: AudioContext;
  readonly master: GainNode;
  /** Melodie und Rassel. */
  readonly runLayer: GainNode;
  readonly noise: AudioBuffer;
}

export interface Note {
  readonly wave: OscillatorType;
  readonly hertz: number;
  readonly start: number;
  readonly seconds: number;
  readonly volume: number;
}

export class ProbeMusic {
  private mixer: Mixer | null = null;
  /** Nächste Achtel, gezählt vom Anfang der sechzehn Takte. */
  private position = 0;
  private nextNoteSeconds = 0;
  private lastRunSeconds = -Infinity;

  constructor(
    private readonly audio: ProbeAudio,
    private isOn: boolean,
  ) {}

  setOn(isOn: boolean): void {
    this.isOn = isOn;
  }

  /** Aus der Bildschleife: ohne eigenen Zeitgeber kann nach dem Verlassen nichts weiterspielen. */
  advance(isRunning: boolean, isFast: boolean): void {
    const context = this.audio.running;

    if (context === null || !this.isOn) {
      return;
    }

    const mixer = this.mixerFor(context);
    const now = context.currentTime;

    if (isRunning) {
      this.lastRunSeconds = now;
    }

    const hasMelody = now - this.lastRunSeconds < RUN_MEMORY_SECONDS;

    mixer.master.gain.setTargetAtTime(VOLUME, now, STOP_FADE_SECONDS);
    mixer.runLayer.gain.setTargetAtTime(hasMelody ? 1 : 0, now, LAYER_FADE_SECONDS);

    // Nach einer Pause geht es an derselben Stelle weiter, ohne Versäumtes nachzuholen.
    if (this.nextNoteSeconds < now) {
      this.nextNoteSeconds = now + RESTART_DELAY_SECONDS;
    }

    while (this.nextNoteSeconds < now + LOOKAHEAD_SECONDS) {
      this.playPosition(mixer, isFast);
    }
  }

  /** Pause: die wenigen schon festgelegten Noten verklingen sofort. */
  hush(): void {
    this.mixer?.master.gain.setTargetAtTime(0, this.mixer.context.currentTime, STOP_FADE_SECONDS);
  }

  restart(): void {
    this.position = 0;
  }

  private playPosition(mixer: Mixer, isFast: boolean): void {
    const bar = BARS[Math.floor(this.position / NOTES_PER_BAR) % BARS.length];
    const eighth = this.position % NOTES_PER_BAR;
    const isOffbeat = eighth % 2 === 1;
    const beatSeconds = 60 / (isFast ? FAST_BEATS_PER_MINUTE : BEATS_PER_MINUTE);

    if (bar !== undefined) {
      this.playBar(mixer, bar, eighth, beatSeconds);
    }

    this.nextNoteSeconds += beatSeconds * (isOffbeat ? 1 - SWING_SHARE : SWING_SHARE);
    this.position = (this.position + 1) % (BARS.length * NOTES_PER_BAR);
  }

  private playBar(mixer: Mixer, bar: Bar, eighth: number, beatSeconds: number): void {
    const start = this.nextNoteSeconds;
    const { master, runLayer } = mixer;

    if (eighth % 4 === 0) {
      // Grundton und Quinte im Wechsel. Tiefer gäbe ein Telefonlautsprecher nichts mehr wieder.
      const interval = eighth === 0 ? 0 : 7;

      playNote(mixer.context, master, {
        wave: 'triangle',
        hertz: pitch(bar.root + interval - 12),
        start,
        seconds: beatSeconds * 0.9,
        volume: 0.26,
      });
    }

    if (eighth % 4 === 2 || eighth === 7) {
      for (const interval of [0, bar.isMinor ? 3 : 4, 7]) {
        playNote(mixer.context, master, {
          wave: 'triangle',
          hertz: pitch(bar.root + interval),
          start,
          seconds: 0.16,
          volume: 0.07,
        });
      }
    }

    this.playShaker(mixer, start, eighth % 2 === 1 ? 0.05 : 0.025);

    const melodyNote = bar.melody[eighth] ?? REST;

    if (melodyNote === REST) {
      return;
    }

    const hertz = pitch(melodyNote + 12);

    // Ein leiser Oberton macht aus dem Ton eine kleine Spieluhr.
    playNote(mixer.context, runLayer, { wave: 'sine', hertz, start, seconds: 0.5, volume: 0.13 });
    playNote(mixer.context, runLayer, {
      wave: 'sine',
      hertz: hertz * 4,
      start,
      seconds: 0.12,
      volume: 0.025,
    });
  }

  private playShaker(mixer: Mixer, start: number, volume: number): void {
    const { context, noise, runLayer } = mixer;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();

    source.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = 6000;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.05);
    source.connect(filter).connect(gain).connect(runLayer);
    source.start(start);
  }

  private mixerFor(context: AudioContext): Mixer {
    if (this.mixer?.context === context) {
      return this.mixer;
    }

    const master = context.createGain();
    const runLayer = context.createGain();

    master.gain.value = 0;
    runLayer.gain.value = 0;
    runLayer.connect(master);
    master.connect(this.audio.outputOf(context));
    this.mixer = { context, master, runLayer, noise: createNoise(context) };

    return this.mixer;
  }
}

export function pitch(semitones: number): number {
  return MIDDLE_C_HERTZ * 2 ** (semitones / 12);
}

export function playNote(context: AudioContext, target: AudioNode, note: Note): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const end = note.start + note.seconds;

  oscillator.type = note.wave;
  oscillator.frequency.value = note.hertz;
  gain.gain.setValueAtTime(0, note.start);
  // Ein kurzer Anstieg statt eines Sprungs, sonst knackt jede Note.
  gain.gain.linearRampToValueAtTime(note.volume, note.start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  oscillator.connect(gain).connect(target);
  oscillator.start(note.start);
  oscillator.stop(end);
}

export function createNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.06), context.sampleRate);
  const samples = buffer.getChannelData(0);

  for (let index = 0; index < samples.length; index++) {
    samples[index] = Math.random() * 2 - 1;
  }

  return buffer;
}
