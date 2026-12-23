import { ProbeAudio } from './probe-audio';
import { LineId } from './probe-lines';

/** Spielt die Aufnahme zu einer Zeile. Ohne Aufnahme bleibt es bei der Sprechblase. */
export class ProbeVoices {
  private readonly decoded = new Map<LineId, Promise<AudioBuffer>>();
  private source: AudioBufferSourceNode | null = null;
  /** Zählt mit, damit eine spät geladene Aufnahme keine neuere Zeile übertönt. */
  private turn = 0;

  constructor(
    private readonly audio: ProbeAudio,
    private readonly recordingOf: (id: LineId) => Promise<ArrayBuffer | null>,
  ) {}

  /** @returns Länge in Sekunden, `null`, wenn nichts zu hören ist. */
  async say(id: LineId): Promise<number | null> {
    this.stop();

    const turn = this.turn;
    const context = this.audio.running;

    if (context === null) {
      return null;
    }

    const buffer = await this.bufferOf(context, id);

    if (buffer === null || turn !== this.turn) {
      return null;
    }

    const source = context.createBufferSource();

    source.buffer = buffer;
    source.connect(this.audio.outputOf(context));
    source.start();
    this.source = source;

    return buffer.duration;
  }

  stop(): void {
    this.turn++;
    this.source?.stop();
    this.source = null;
  }

  private async bufferOf(context: AudioContext, id: LineId): Promise<AudioBuffer | null> {
    try {
      let decoding = this.decoded.get(id);

      if (decoding === undefined) {
        const recording = await this.recordingOf(id);

        if (recording === null) {
          return null;
        }

        // Das Entschlüsseln verbraucht die Daten, deshalb bekommt es eine Kopie.
        decoding = context.decodeAudioData(recording.slice(0));
        this.decoded.set(id, decoding);
      }

      return await decoding;
    } catch {
      // Eine unlesbare Aufnahme darf das Spiel nicht aufhalten.
      this.decoded.delete(id);

      return null;
    }
  }
}
