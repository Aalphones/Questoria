const WINDOW_FRAMES = 600;
const REPORT_EVERY_SECONDS = 0.5;
const SLOW_SHARE = 0.05;

/** Misst die Bilddauern der letzten rund zehn Sekunden für `?messen=1`. */
export class FrameMeter {
  private readonly durations: number[] = [];
  private secondsSinceReport = 0;

  /** Liefert höchstens zweimal je Sekunde einen neuen Text, sonst `null`. */
  record(frameSeconds: number): string | null {
    this.durations.push(frameSeconds);
    this.secondsSinceReport += frameSeconds;

    if (this.durations.length > WINDOW_FRAMES) {
      this.durations.shift();
    }

    if (this.secondsSinceReport < REPORT_EVERY_SECONDS) {
      return null;
    }

    this.secondsSinceReport = 0;

    return this.summary();
  }

  private summary(): string {
    const slowestFirst = [...this.durations].sort(
      (first: number, second: number) => second - first,
    );
    const slowCount = Math.max(Math.round(slowestFirst.length * SLOW_SHARE), 1);
    const rate = Math.round(1 / average(slowestFirst));
    const slowMilliseconds = Math.round(average(slowestFirst.slice(0, slowCount)) * 1000);

    return `${rate} Bilder/s · langsamste 5 %: ${slowMilliseconds} ms`;
  }
}

function average(values: readonly number[]): number {
  return values.reduce((sum: number, value: number) => sum + value, 0) / values.length;
}
