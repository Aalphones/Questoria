const assert=require('node:assert/strict');const path=require('node:path');const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'../../frontend/src/app/features/events/strategy/strategy-shell-state.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
const m={exports:{}};new Function('module','exports',result.outputFiles[0].text)(m,m.exports);const {shellDisclosure}=m.exports;
assert.deepEqual(shellDisclosure(true,true,false),{togglePanel:false,drawerOpen:true},'collapsed current section opens, does not toggle off');
assert.deepEqual(shellDisclosure(true,true,true),{togglePanel:true,drawerOpen:false},'open current section closes');
assert.deepEqual(shellDisclosure(true,false,true),{togglePanel:true,drawerOpen:true},'switching sections keeps drawer visible');
assert.deepEqual(shellDisclosure(true,false,false),{togglePanel:true,drawerOpen:true},'new section opens');
for(const current of [false,true])for(const open of [false,true])assert.deepEqual(shellDisclosure(false,current,open),{togglePanel:true,drawerOpen:true},'desktop always toggles');
console.log('Responsive drawer: current-section reveal, close, switch, desktop toggle verified.');
