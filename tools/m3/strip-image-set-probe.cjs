const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.resolve(__dirname,'../../frontend/src/app/features/events/assembly/assembly.rules.ts')],bundle:true,format:'cjs',platform:'node',write:false});
const out={exports:{}};new Function('module','exports',result.outputFiles[0].text)(out,out.exports);
const {stripIllustration,stripCropPart}=out.exports;
const config={mode:'contour',labelled_pieces:true,illustration:'a.png',image_sets:[{illustration:'a.png'},{illustration:'b.webp'}],slots:[...Array(5)].map((_,i)=>({id:'s'+i,accept:['p'+i],y:(i+.5)/5})).reverse()};
for(let n=0;n<100;n++){assert.equal(stripIllustration(config,n),n%2?'b.webp':'a.png');for(let i=0;i<5;i++){assert.deepEqual(stripCropPart(config,{id:'p'+i,label:'x'}).crop,[0,i,1,5,0]);}}
assert.equal(stripIllustration({...config,image_sets:undefined},5),'a.png');assert.equal(stripCropPart({...config,image_sets:undefined},{id:'p0'}).crop,undefined);
const schema=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../data/_authoring/schemas/v2/content.schema.json'),'utf8')).$defs.puzzle_config.properties.image_sets;
assert.equal(schema.items.properties.illustration.$ref,'#/$defs/relativeMedia');assert.equal(schema.minItems,2);assert.equal(schema.uniqueItems,true);
const t=fs.readFileSync(path.resolve(__dirname,'../../frontend/src/app/features/events/assembly/assembly.html'),'utf8');
assert.equal((t.match(/class="strip-picture crop"/g)||[]).length,3);assert.equal((t.match(/\[style.background-image\]="cropImage\(item\)"/g)||[]).length,6);
assert(t.includes('url(illustration()')&&t.includes('done() && photoGrid() && illustration()'));
console.log('PASS 100 stable alternating attempts × 5 registered crops (shuffled slot order), legacy static artwork, all three strip render paths and full illustration schema refs');
