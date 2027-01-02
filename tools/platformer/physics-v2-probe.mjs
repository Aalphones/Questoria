import { build } from '../../frontend/node_modules/esbuild/lib/main.js';
import { fileURLToPath } from 'node:url';
import { unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const base=fileURLToPath(new URL('.',import.meta.url));
const file=base+'physics-v2-probe-generated.mjs';
try {
  await build({entryPoints:[base+'physics-v2-probe.ts'],outfile:file,bundle:true,platform:'node',format:'esm',target:'node22'});
  const run=spawnSync(process.execPath,[file],{stdio:'inherit'});
  if(run.status!==0)process.exitCode=run.status??1;
} finally {try {unlinkSync(file)}catch{}}
