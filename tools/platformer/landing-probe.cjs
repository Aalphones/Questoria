// Actual fixed-step stage, pose and renderer path (headless canvas spy, no device gameplay).
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');
const compiled=esbuild.buildSync({stdin:{contents:`export * from './platformer-stage';export * from './level';export * from './pose';export * from './climb-look';export * from './figure-art';export * from './platformer.types';`,resolveDir:path.join(__dirname,'../../frontend/src/app/features/events/platformer'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const bundled={exports:{}};new Function('module','exports',compiled.outputFiles[0].text)(bundled,bundled.exports);
const {PlatformerStage,LANDING_STEPS,parseLevel,heroPose,climbLook,firstImageUrls,FigureArtist,isPlatformerConfig}=bundled.exports;
const fixture=require('./physics-pilot.json');const level=parseLevel(fixture.level);
const frames={runCount:3,stride:2,hasJump:true,hasLanding:true};
const step=(stage,jump=false,run=0)=>stage.step({run,isJumpHeld:jump});
function land(stage){
  const first=step(stage,true);assert(first.some(e=>e.kind==='jump'));assert(!stage.frame(1).landing);
  let sawAir=false;
  for(let i=0;i<180;i++){
    const events=step(stage);if(!stage.state.isGrounded){sawAir=true;assert(!stage.frame(1).landing);}
    if(events.some(e=>e.kind==='land')){assert(sawAir);assert(stage.state.isGrounded);assert(stage.frame(1).landing);return;}
  }
  throw Error('actual jump never landed');
}
const stage=new PlatformerStage(level,{},false,false);
assert(!stage.frame(1).landing);step(stage);assert(!stage.frame(1).landing,'initial placement is not a landing');
land(stage);
for(const reduced of [false,true]){
  const pose=heroPose({...stage.state,velocityX:4},frames,stage.state.x,0,reduced,true);
  assert.equal(pose.frame,'landing');assert.equal(pose.stretch,1);assert.equal(pose.tilt,0);
  assert.equal(heroPose({...stage.state,velocityX:4},{...frames,hasLanding:false},stage.state.x,0,reduced,true).frame,'run');
  assert.equal(heroPose({...stage.state,isGrounded:false},frames,stage.state.x,0,reduced,true).frame,'jump');
}
for(let i=1;i<LANDING_STEPS;i++){step(stage);assert(stage.frame(1).landing,'grounded landing phase must persist exact fixed ticks');}
step(stage);assert(!stage.frame(1).landing,'landing must end');
land(stage);step(stage,true);assert(!stage.frame(1).landing,'new jump cancels landing immediately');
stage.place({...stage.state,isGrounded:true,velocityX:0,velocityY:0});assert(!stage.frame(1).landing,'manual place/checkpoint cannot create landing');
const art={hero:{idle:{sprite:'nox-idle.webp'},run:[{sprite:'nox-run.webp'}],jump:{sprite:'nox-jump.webp'},landing:{sprite:'nox-land.webp'},stride:2}};
assert(isPlatformerConfig({...fixture,look:art}));assert(isPlatformerConfig({...fixture,look:{hero: {...art.hero,landing:undefined}}}));
assert(!isPlatformerConfig({...fixture,look:{hero:{...art.hero,landing:{prop:'wrong.webp'}}}}));
const urls=climbLook(art,id=>id);assert(firstImageUrls(urls).includes('nox-land.webp'));
const images=new Map(['nox-idle.webp','nox-run.webp','nox-jump.webp','nox-land.webp'].map(id=>[id,{id,naturalHeight:256}]));
const draws=[];const ctx={save(){},restore(){},translate(){},scale(){},rotate(){},drawImage:(...a)=>draws.push(a)};
const imageAccess={image:id=>images.get(id)??null,outlineOf:()=>({height:240,width:100})};
const sprites={anchored:(im,scale)=>({canvas:im.id,width:100*scale,height:(im.id==='nox-land.webp'?190:240)*scale})};
const actor=new FigureArtist(ctx,{},urls,imageAccess,sprites,false);
const state={...stage.state,isGrounded:true,velocityX:3,skills:{hasLantern:false},fallSteps:0};
actor.paintHero(state,{x:2,y:4},{size:1,stretch:.65},0,true);
assert.equal(draws.at(-1)[0],'nox-land.webp');assert.equal(draws.at(-1)[2]+draws.at(-1)[4],0,'actual landing draws at unchanged foot baseline');
images.delete('nox-land.webp');actor.paintHero(state,{x:2,y:4},{size:1,stretch:1},0,true);assert.equal(draws.at(-1)[0],'nox-run.webp','missing art falls back to actual legacy locomotion');
console.log(`PASS real airborne→ground landing event, ${LANDING_STEPS} fixed-step phase, no false placement/restart, jump interruption, reduced motion, optional image preload, actual renderer baseline and legacy fallback.`);
