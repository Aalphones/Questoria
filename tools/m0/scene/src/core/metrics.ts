import type { Options, Renderer } from './renderer.ts';
import type { Game } from './game.ts';

declare const __BUILD__: string;
export const build = __BUILD__;
export function heap(): number | null {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return memory ? memory.usedJSHeapSize / 1048576 : null;
}

export function distribution(frames: number[]) {
  const sorted = [...frames].sort((a, b) => a - b);
  const percentile = (q: number): number | null => sorted[Math.ceil(q * sorted.length) - 1] ?? null;
  return { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max: percentile(1) };
}

export type Stage = 'baked' | 'dynamic' | 'iso' | 'switches' | 'free';
export class Measurement {
  frames: number[] = [];
  duration = 0;
  switches: { heap_mb: number | null; load_ms: number }[] = [];
  start = heap();
  drawCalls = 0;
  triangles = 0;
  stage: Stage;
  constructor(stage: Stage) {
    this.stage = stage;
  }

  sample(ms: number, renderer: Renderer): void {
    this.frames.push(ms);
    this.duration += ms;
    const stats = renderer.stats();
    this.drawCalls = Math.max(this.drawCalls, stats.drawCalls);
    this.triangles = Math.max(this.triangles, stats.triangles);
  }

  async send(
    renderer: string,
    adapter: Renderer,
    canvas: HTMLCanvasElement,
    id: string,
    notes: string,
    options: Options,
    cold: number,
    warm: number | null,
    game: Game,
  ): Promise<void> {
    const gl = canvas.getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const device = {
      id,
      userAgent: navigator.userAgent,
      devicePixelRatio,
      width: canvas.width,
      height: canvas.height,
      gpu: ext ? gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    };
    const result = {
      renderer,
      renderer_version: adapter.version,
      device,
      build,
      ...options,
      stage: this.stage,
      load_ms: { cold, warm },
      frame_ms: distribution(this.frames),
      spikes_over_100ms: this.frames.filter((ms) => ms > 100).length,
      draw_calls: this.drawCalls,
      triangles: this.triangles,
      heap_mb: { start: this.start, end: heap() },
      scene_switches: { count: this.switches.length, samples: this.switches },
      duration_s: this.duration / 1000,
      run: this.stage === 'free' ? 'free' : 'replay',
      ...game.result(),
      notes,
    };
    const response = await fetch('/__m0/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
    if (!response.ok) throw new Error('Messdatei abgelehnt (HTTP ' + response.status + ')');
  }
}
