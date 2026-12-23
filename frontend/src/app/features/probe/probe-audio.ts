/** Die eine Tonausgabe, die sich Geräusche und Musik teilen. */
export class ProbeAudio {
  private context: AudioContext | null = null;
  /** Hier laufen Geräusche, Musik und Stimmen zusammen: so schaltet ein Knopf alles stumm. */
  private master: GainNode | null = null;

  constructor(private isOn: boolean) {}

  setOn(isOn: boolean): void {
    this.isOn = isOn;

    if (this.master !== null) {
      this.master.gain.value = isOn ? 1 : 0;
    }
  }

  outputOf(context: AudioContext): GainNode {
    if (this.master?.context !== context) {
      this.master = context.createGain();
      this.master.gain.value = this.isOn ? 1 : 0;
      this.master.connect(context.destination);
    }

    return this.master;
  }

  /**
   * Nur vorhanden, wenn wirklich Ton herauskommt. Sonst würden sich die Klänge aufstauen und
   * später alle zugleich ertönen.
   */
  get running(): AudioContext | null {
    if (this.context?.state !== 'running') {
      return null;
    }

    return this.context;
  }

  /** Der Browser erlaubt Ton erst nach einer Geste, auf dem Telefon auch wieder nach einer Pause. */
  unlock(): void {
    this.context ??= new AudioContext();

    if (this.context.state !== 'running') {
      // Lehnt der Browser ab, bleibt es still; die nächste Geste versucht es erneut.
      this.context.resume().catch(() => undefined);
    }
  }

  close(): void {
    this.context?.close().catch(() => undefined);
    this.context = null;
    this.master = null;
  }
}
