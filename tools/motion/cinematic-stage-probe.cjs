const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './features/events/storybook/cinematic-stage';export * from './features/events/storybook/cinema-camera';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {validStagePage,stageOrder,stageCues,sampleStageActor,cinemaCamera}=mod.exports;
const config=require('./cinematic-stage-fixture.json'),page=config.pages[0];assert(validStagePage(page,true));assert(!validStagePage(page,false));
const [hero,mountains,plane]=page.stage.objects;
assert.deepEqual(stageOrder(page.stage.objects).map(a=>a.id),['mountains','plane','hero']);
assert.deepEqual(stageOrder([{...hero,z:0},{...plane,z:0}]).map(a=>a.id),['hero','plane']);
const p=(actor,t,reduced=false,pan={x:0,y:0})=>sampleStageActor(actor,t,page.duration_ms,reduced,pan);
assert.equal(p(hero,500).position.x,31.5);assert.equal(p(hero,1500).position.x,41.5);assert.equal(p(hero,4001).sprite,'hero_wave.png');assert.equal(p(hero,8000).visible,true);
assert.equal(p(plane,299).visible,false);assert.equal(p(plane,300).visible,true);assert.equal(p(plane,5401).visible,false);
assert.deepEqual(p(hero,1500,true).position,{x:35,y:76});assert.equal(p(hero,2000,true).position.x,48);
assert.equal(p(hero,2000,false,{x:.1,y:0}).position.x,42);assert.equal(p(mountains,2000,false,{x:.1,y:0}).position.x,58);
assert.equal(p(hero,3000).anchor.y,1);assert.match(p(hero,4001).motion.transform,/translate\(-50%,-100%\).*scale\(1.12\)/);
const cues=(a,b)=>stageCues(page,a,b).map(c=>c.id);
assert.deepEqual(cues(-1,2600),['ambient.wav','plane.wav','second.wav','third.wav']);assert.deepEqual(cues(-1,0),['ambient.wav']);assert.deepEqual(cues(0,0),[]);assert.deepEqual(cues(0,1200),['plane.wav']);assert.deepEqual(cues(1200,2500),['second.wav','third.wav']);assert.deepEqual(cues(2500,3000),[]);assert.deepEqual(cues(2600,100),[]);assert.deepEqual(cues(2600,6000),[]);
for(const change of [p=>p.stage.objects.push(p.stage.objects[0]),p=>p.stage.objects[0].keys[1].at_ms=1000,p=>p.stage.objects[0].keys[0].x=500,p=>p.stage.objects[0].keys[0].script='alert(1)',p=>p.stage.objects[0].keys[0].sprite='https://invalid/img.png',p=>p.stage.cues[0].at_ms=5900,p=>p.segments[0].at_ms=3000,p=>p.layers=[],p=>delete p.duration_ms,p=>p.stage.objects[0].frames[0].sprite='x.svg']){const invalid=structuredClone(page);change(invalid);assert(!validStagePage(invalid,true),JSON.stringify(invalid));}
const old=structuredClone(page);delete old.stage;for(const s of old.segments)delete s.at_ms;assert(validStagePage(old,false));old.segments[0].at_ms=0;assert(!validStagePage(old,true));
for(const [w,h] of [[320,550],[430,900],[820,1180],[1024,768],[1600,900]]){
 for(const t of [0,.5,1]){const r=cinemaCamera(w,h,1600,900,page.camera.start,page.camera.end,t);assert(r.x>=0&&r.y>=0&&r.x+r.width<=w+.00001&&r.y+r.height<=h+.00001);assert(Math.abs(r.width/r.height-16/9)<.00001);}
}
console.log('PASS stage schema bounds, exact anchored multi-keyframe interpolation, discrete poses, motion/reduced motion, depth/order, pause+seek+replay cue crossing, legacy and containment geometry.');
