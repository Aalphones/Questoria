const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'management-conservation-probe.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
const m={exports:{}};new Function('module','exports','require','__dirname',result.outputFiles[0].text)(m,m.exports,require,__dirname);
