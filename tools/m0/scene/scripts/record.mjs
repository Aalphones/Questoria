import { writeFileSync } from 'node:fs';
import meta from '../public/fixture/meta.json' with { type: 'json' };
import { recordRoute } from '../src/core/autopilot.ts';

const recording = recordRoute(meta);
writeFileSync(
  new URL('../replays/standard.json', import.meta.url),
  '[\n' + recording.map((change) => JSON.stringify(change)).join(',\n') + '\n]\n',
);
