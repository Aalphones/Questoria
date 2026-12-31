const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'component-probe.ts')],nodePaths:[path.join(__dirname,'../../frontend/node_modules')],bundle:true,write:false,platform:'node',format:'cjs'});
new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
