import { build } from '../../frontend/node_modules/esbuild/lib/main.js';
import { gzipSync,brotliCompressSync } from 'node:zlib';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
for (const spec of ['@dimforge/rapier2d-deterministic','@dimforge/rapier2d-deterministic-compat','box2d3-wasm/compat']) {
 try{
  const result=await build({stdin:{contents:`export const load = () => import(${JSON.stringify(spec)});`,resolveDir:process.cwd()},bundle:true,format:'esm',splitting:true,minify:true,platform:'browser',target:'es2022',write:false,outdir:'out',metafile:true,external:['node:*']});
  let bytes=0,gzip=0,brotli=0;const files=result.outputFiles.map(f=>{bytes+=f.contents.length;gzip+=gzipSync(f.contents).length;brotli+=brotliCompressSync(f.contents).length;return [f.path.split('/').pop(),f.contents.length]});
  let wasmPath=spec==='box2d3-wasm/compat'?'node_modules/box2d3-wasm/build/dist/es/compat/Box2D.compat.wasm':null; // box2d URL asset emitted manually via deployment/config, not part of esbuild output
  const wasm=wasmPath?readFileSync(wasmPath):null;
  console.log(JSON.stringify({spec,files,bytes,gzip,brotli,wasmBytes:wasm?.length??0,wasmGzip:wasm?gzipSync(wasm).length:0,wasmBrotli:wasm?brotliCompressSync(wasm).length:0,initialBytes:result.outputFiles.find(f=>f.path.endsWith('stdin.js'))?.contents.length}));
 } catch(e){console.log(JSON.stringify({spec,error:e.errors?.map(x=>x.text)??String(e)}));}
}
