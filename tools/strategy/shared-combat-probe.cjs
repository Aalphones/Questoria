const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'shared-combat-probe.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
