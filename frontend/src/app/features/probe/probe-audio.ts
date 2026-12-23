/** Die eine Tonausgabe, die sich Geräusche und Musik teilen. */
export class ProbeAudio {
  private context: AudioContext | null = null;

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
  }
}
