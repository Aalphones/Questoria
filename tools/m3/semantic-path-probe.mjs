import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from '../../frontend/node_modules/esbuild/lib/main.js';
const dir=await mkdtemp(join(tmpdir(),'semantic-path-probe-'));
try {
  const file=join(dir,'probe.mjs');await build({entryPoints:['tools/m3/semantic-path-probe.ts'],bundle:true,format:'esm',platform:'node',outfile:file});
  const r=spawnSync(process.execPath,[file],{stdio:'inherit'});if(r.status!==0)process.exitCode=r.status??1;
}finally{await rm(dir,{recursive:true,force:true});}
