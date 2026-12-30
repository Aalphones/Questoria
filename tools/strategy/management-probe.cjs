const esbuild=require('../../frontend/node_modules/esbuild');
const path=require('node:path');
for(const name of ['management-probe.ts','management-ops-probe.ts','management-analytics-probe.ts','management-market-probe.ts']) {
 const result=esbuild.buildSync({entryPoints:[path.join(__dirname,name)],bundle:true,write:false,platform:'node',format:'cjs'});
 const m={exports:{}}; new Function('module','exports','require','__dirname',result.outputFiles[0].text)(m,m.exports,require,__dirname);
}
