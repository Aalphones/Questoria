const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'material-raster-probe.ts')],bundle:true,write:false,platform:'node',format:'cjs',external:['@napi-rs/canvas']});
new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
