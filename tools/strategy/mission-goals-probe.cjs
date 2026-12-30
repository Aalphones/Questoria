const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'mission-goals-probe.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
