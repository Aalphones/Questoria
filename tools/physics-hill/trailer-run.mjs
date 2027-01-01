import {build} from '../../frontend/node_modules/esbuild/lib/main.js';
import {fileURLToPath} from 'node:url';
import {unlinkSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const base=fileURLToPath(new URL('.',import.meta.url)),file=base+'trailer-probe-generated.mjs';
try{await build({entryPoints:[base+'trailer-probe.ts'],outfile:file,bundle:true,platform:'node',format:'esm',target:'node22',plugins:[{name:'existing-journal-stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:fileURLToPath(new URL('../m3/ng-stub.ts',import.meta.url))}));b.onResolve({filter:/save-journal$/},()=>({path:fileURLToPath(new URL('../m3/journal-stub.ts',import.meta.url))}));}}]});const run=spawnSync(process.execPath,[file],{stdio:'inherit'});if(run.status!==0)process.exitCode=run.status??1;}finally{try{unlinkSync(file)}catch{}}
