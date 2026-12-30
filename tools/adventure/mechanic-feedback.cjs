// Exercise the real compiled pure-domain/animation helpers without browser playtests.
// cd repository && node tools/adventure/mechanic-feedback.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');
const result = esbuild.buildSync({
  stdin: {
    contents: `export * from './events/pokemon-catch/pokemon-catch.types';
      export * from './events/image-search/image-search.types';
      export * from './events/gesture/path-match';
      export * from './events/platformer/pose';
      export * from './events/platformer/effects';`,
    resolveDir: path.join(__dirname, '../../frontend/src/app/features'),
    loader:'ts',
  },
  bundle:true, write:false, platform:'node', format:'cjs',
});
const bundled={exports:{}};
new Function('module','exports', result.outputFiles[0].text)(bundled,bundled.exports);
const {landingQuality,hitTarget,translatedTarget,motionPosition,matchesGesture,heroPose,PlatformerEffects}=bundled.exports;
assert.equal(landingQuality(0,0,20,40),'Volltreffer');
assert.equal(landingQuality(10,0,20,40),'Treffer');
assert.equal(landingQuality(18,30,20,40),null);
assert.equal(landingQuality(0,0,0,40),null);
assert.equal(landingQuality(28,0,40,80),'Treffer'); // assistance enlarges same ring
const a={x:20,y:25,radius:2,label:'near'};
const b={x:25,y:25,radius:6,label:'far'};
assert.equal(hitTarget([b,a],21,25,.5625,4),a); // closest actual object
assert.equal(hitTarget([a],23,25,.5625),null);
assert.equal(hitTarget([a],23,25,.5625,4),a); // minimum touch target
const polygon={label:'polygon',x:10,y:10,radius:1,shape:'polygon',polygon:[[9,9],[11,9],[11,11],[9,11]],
  layer:{sprite:'test',x:10,y:10,width:5,height:5}};
const moving=translatedTarget(polygon,motionPosition(polygon.layer,[{x:30,y:20,duration_ms:1000}],500));
assert.equal(hitTarget([moving],20,15,1),moving);
assert.equal(hitTarget([moving],10,10,1,7),null); // polygon geometry remains exact
const pathPoints=[[.15,.75],[.3,.25],[.5,.15],[.7,.25],[.85,.75]];
const spell={path:pathPoints,guide:'trace'};
assert(matchesGesture(pathPoints,spell));
assert(!matchesGesture([[.15,.75],[.5,.15]],spell));
assert(!matchesGesture([[.15,.75],[.16,.75]],spell));
const running={isGrounded:true,velocityX:5,facing:1};
const frames={runCount:4,stride:2,hasJump:true};
assert.equal(heroPose(running,frames,0,0,false).runIndex,0);
assert.equal(heroPose(running,frames,1,0,false).runIndex,2);
assert.equal(heroPose({...running,isGrounded:false,velocityY:-13},frames,1,0,false).frame,'jump');
assert.notEqual(heroPose({...running,isGrounded:false,velocityY:-13},frames,1,0,false).tilt,
  heroPose({...running,isGrounded:false,velocityY:13},frames,1,0,false).tilt);
const effects=new PlatformerEffects(false);
effects.wave('magic',{x:3,y:4});
effects.burst('magic',{x:3,y:4});
assert.equal(effects.visibleWaves().length,1);
assert.equal(effects.visibleParticles().length,12);
effects.advance(.33,false);
assert(effects.visibleWaves()[0].progress>.5);
effects.advance(.35,false);
assert.equal(effects.visibleWaves().length,0);
assert.equal(effects.visibleParticles().length,0);
const reduced=new PlatformerEffects(true);
reduced.wave('magic',{x:3,y:4});
reduced.burst('magic',{x:3,y:4});
assert.equal(reduced.visibleWaves().length,0);
assert.equal(reduced.visibleParticles().length,0);
console.log('24 technische Prüfungen für Fangring, Treffernähe, Bewegungskoordinaten, Zauber, Laufphasen, Effektlebensdauer/Bewegungsreduktion bestanden.');
