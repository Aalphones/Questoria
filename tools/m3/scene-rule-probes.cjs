const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
for(const file of ['hill-stability-probe.mts','attention-probe.mts']){
 const {outputFiles}=esbuild.buildSync({entryPoints:[path.join(__dirname,file)],bundle:true,write:false,platform:'node',format:'cjs'});
 new Function('require',outputFiles[0].text)(require);
}
