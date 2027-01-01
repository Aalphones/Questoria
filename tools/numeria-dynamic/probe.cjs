const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
for(const name of ['grid-candidate-probe.ts','strips-candidate-probe.ts']) {
  const result=esbuild.buildSync({entryPoints:[path.join(__dirname,name)],bundle:true,write:false,platform:'node',format:'cjs'});
  new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
}
