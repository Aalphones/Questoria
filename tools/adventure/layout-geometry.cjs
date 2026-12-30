const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'../../frontend/src/app/features/events/image-search/pointer-geometry.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {fitScene,coverZoom,clampScenePan,panAtFocalPoint}=mod.exports;
const portrait={width:350,height:640},landscape={width:670,height:270},desktop={width:1250,height:720};
for(const view of [portrait,landscape,desktop]){
  const aspect=16/9, fit=fitScene(view,aspect);
  assert(Math.abs(fit.width/fit.height-aspect)<1e-8);
  assert(fit.width<=view.width+1e-8&&fit.height<=view.height+1e-8);
  assert.deepEqual(clampScenePan({x:10000,y:-10000},view,aspect,1),{x:0,y:-0});
  const zoom=coverZoom(view,aspect,4);
  assert(zoom>=1&&zoom<=4);
  const pan=clampScenePan({x:1e6,y:-1e6},view,aspect,zoom);
  assert.equal(pan.x,Math.max(0,(fit.width*zoom-view.width)/2));
  assert.equal(pan.y,-Math.max(0,(fit.height*zoom-view.height)/2));
  assert.deepEqual(panAtFocalPoint({x:0,y:0},1,2,{x:20,y:-10},{x:20,y:-10}),{x:-20,y:10});
}
assert.equal(coverZoom(portrait,16/9,1),1);
console.log('Responsive authored-aspect viewport, overview, cover and exact pan edges passed.');
