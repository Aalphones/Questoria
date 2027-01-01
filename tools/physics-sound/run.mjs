import {build} from '../../frontend/node_modules/esbuild/lib/main.js';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {unlink} from 'node:fs/promises';
const target=fileURLToPath(new URL('./probe.generated.mjs',import.meta.url));
try{await build({entryPoints:[fileURLToPath(new URL('./probe.ts',import.meta.url))],outfile:target,bundle:true,platform:'node',format:'esm',target:'node22'});await import(pathToFileURL(target).href);}finally{await unlink(target).catch(()=>{});}
