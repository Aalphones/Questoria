import { readdir, readFile } from 'node:fs/promises';

const results = new URL('../results/', import.meta.url);
const devices = process.argv.slice(2);
const files = (await readdir(results)).filter((file) => file.endsWith('.json')).sort();
const measurements = [];
for (const file of files) {
  const measurement = JSON.parse(await readFile(new URL(file, results), 'utf8'));
  if (devices.length === 0 || devices.includes(measurement.device.id)) {
    measurements.push({ file, ...measurement });
  }
}

if (measurements.length === 0 || devices.some((device) => !measurements.some((run) => run.device.id === device))) {
  throw new Error('Messdateien für die angefragten Geräte fehlen.');
}

const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const value = (amount) => amount == null ? 'offen' : number.format(amount);
const values = (amounts) => amounts.map(value).join(' / ');
const tableRow = (cells) => console.log('| ' + cells.join(' | ') + ' |');
const header = (cells) => {
  tableRow(cells);
  tableRow(cells.map(() => '---'));
};
const stages = ['baked', 'dynamic', 'iso', 'free', 'switches'];
measurements.sort((a, b) => a.device.id.localeCompare(b.device.id)
  || stages.indexOf(a.stage) - stages.indexOf(b.stage)
  || a.renderer.localeCompare(b.renderer));

header(['Gerät', 'Etappe', 'Renderer', 'Kalt / warm (ms)', 'p50 / p95 / p99 / max (ms)', '>100 ms', 'Draw Calls / Dreiecke', 'Heap Start → Ende (MiB)', 'Datei']);
for (const run of measurements.filter((entry) => entry.stage !== 'switches')) {
  tableRow([
    run.device.id, run.stage, run.renderer,
    values([run.load_ms.cold, run.load_ms.warm]),
    values([run.frame_ms.p50, run.frame_ms.p95, run.frame_ms.p99, run.frame_ms.max]),
    value(run.spikes_over_100ms), values([run.draw_calls, run.triangles]),
    value(run.heap_mb.start) + ' → ' + value(run.heap_mb.end), run.file,
  ]);
}

console.log();
header(['Gerät', 'Renderer', 'Kalt / letzter Wechsel (ms)', 'Heap Start → Ende (MiB)', 'Heap je Wechsel in Reihenfolge (MiB)', 'Datei']);
for (const run of measurements.filter((entry) => entry.stage === 'switches')) {
  tableRow([
    run.device.id, run.renderer, values([run.load_ms.cold, run.load_ms.warm]),
    value(run.heap_mb.start) + ' → ' + value(run.heap_mb.end),
    values(run.scene_switches.samples.map((sample) => sample.heap_mb)), run.file,
  ]);
}
