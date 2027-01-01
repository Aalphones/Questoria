import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseLevel} from '../../frontend/src/app/features/events/platformer/level';
import {startState,step} from '../../frontend/src/app/features/events/platformer/physics';
import {PlatformerDynamicLayer} from '../../frontend/src/app/features/events/platformer/dynamic-layer';
import {platformerSpec,type PlatformerPhysicsProfile} from '../../frontend/src/app/features/events/platformer/dynamic-profile';
import {PhysicsFeedback,contactSamples,materialTimbre,sampleCue} from '../../frontend/src/app/services/physics/contact-feedback';
import {driveSound,SILENT_DRIVING} from '../../frontend/src/app/services/vehicle-audio.rules';
import type {ContactEvent,PhysicsSpec} from '../../frontend/src/app/services/physics/physics-types';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
const base={key:'wheel',kind:'slide' as const,material:'soil',speed:2,slip:2,load:20,point:{x:1,y:2}};
assert(!sampleCue({...base,speed:0}));assert(!sampleCue({...base,load:0}));assert(!sampleCue({...base,slip:0}));
assert(sampleCue({...base,load:50})!.gain>sampleCue(base)!.gain);
assert(sampleCue({...base,speed:6})!.rate>sampleCue(base)!.rate);
assert.notEqual(materialTimbre('wood').frequency,materialTimbre('metal').frequency);
assert.notEqual(sampleCue({...base,material:'ice'})!.rate,sampleCue(base)!.rate);
assert(!sampleCue({...base,load:NaN}));
const gate=new PhysicsFeedback();assert.equal(gate.consume(1,[base,base]).length,1);assert.equal(gate.consume(1,[base]).length,0);
for(let i=2;i<31;i++)assert.equal(gate.consume(i,[base]).length,0);
assert.equal(gate.consume(31,[base]).length,1);assert.equal(gate.consume(32,[{...base,speed:0}]).length,0);
const impact={key:'impact',kind:'impact' as const,material:'wood',speed:3,impulse:4};
assert(sampleCue({...impact,impulse:10})!.gain>sampleCue(impact)!.gain);
assert(sampleCue({key:'roll',kind:'roll',material:'wood',speed:2,load:25}));
assert(sampleCue({key:'joint',kind:'joint',material:'wood',speed:.8}));
assert(!sampleCue({key:'joint',kind:'joint',material:'wood',speed:0}));
const event:ContactEvent<2>={id:'2/car_0/cone/contact',tick:2,pair:['car_0','cone'],materials:['chassis','cone'],phase:'contact',sensor:false,normalImpulse:5,tangentImpulse:2,relativeSpeed:3,slip:1,load:300};
assert.equal(contactSamples([event],'car_0')[0].material,'cone');assert.equal(contactSamples([{...event,materials:['wood','platformer_terrain']}])[0].material,'platformer_terrain');assert.equal(contactSamples([{...event,relativeSpeed:3,slip:3}])[0].speed,0);assert.equal(contactSamples([event],'other').length,0);
assert.equal(contactSamples([{...event,sensor:true},{...event,phase:'end'}]).length,0);
const frame={active:true,speed:5,maxSpeed:10,throttle:1,brake:1,grounded:true,slip:1,load:1};
assert(driveSound('engine',SILENT_DRIVING,frame,1/60).brake);
assert(!driveSound('engine',SILENT_DRIVING,{...frame,contactDriven:true},1/60).brake);
const spec:PhysicsSpec<2>={version:1,dimension:2,gravity:{x:0,y:-9.81},materials:[{id:'soil',density:1,friction:.8,restitution:0},{id:'wood',density:1,friction:.7,restitution:0}],bodies:[{id:'ground',kind:'static',position:{x:0,y:0},rotation:0,shape:{kind:'box',half:{x:5,y:.25}},material:'soil'},{id:'ball',kind:'dynamic',position:{x:0,y:3},rotation:0,shape:{kind:'circle',radius:.45},material:'wood',mass:{value:3,center:{x:0,y:0},inertia:.3},ccd:true}],joints:[]};
const world=await createRapier2dBackend(async()=>solver).create(spec,'profile');const actual=new PhysicsFeedback();let impacts=0,lastImpact=0,late=0,maxGain=0;
for(let i=0;i<600;i++){
 const frame=world.step([]),cues=actual.consume(frame.tick,contactSamples(frame.contacts));
 for(const c of cues){if(c.kind==='impact'){impacts++;lastImpact=frame.tick;maxGain=Math.max(maxGain,c.gain);if(frame.tick>350)late++;}}
 assert.equal(actual.consume(frame.tick,contactSamples(frame.contacts)).length,0);
}
assert(impacts>0);assert.equal(late,0);assert(maxGain>.05);assert(lastImpact<350);world.dispose();
console.log({impacts,lastImpact,late,maxGain});
console.log('Real Core contact-driven sound gains, material/velocity/slip/load differences, sleep, dedup and legacy braking passed. No device hearing claimed.');

const pilot=JSON.parse(readFileSync(new URL('../platformer/physics-pilot.json',import.meta.url),'utf8')) as {level:string[];physics_profile:PlatformerPhysicsProfile};
const level=parseLevel(pilot.level),profile={...pilot.physics_profile,contact_sounds:[{material:'wood',impact_sound_asset_id:'wood-hit.wav',slide_sound_asset_id:'wood-roll.wav'},{material:'platformer_terrain',impact_sound_asset_id:'soil-hit.ogg'}]};
platformerSpec(profile,level);
for(const bad of [{material:'wood'},{material:'unknown',impact_sound_asset_id:'hit.wav'},{material:'wood',impact_sound_asset_id:'wrong.png'},{material:'wood',impact_sound_asset_id:'https://example.net/hit.wav'}])assert.throws(()=>platformerSpec({...profile,contact_sounds:[bad]},level));
assert.throws(()=>platformerSpec({...profile,contact_sounds:[profile.contact_sounds[0],profile.contact_sounds[0]]},level));
const layer=await PlatformerDynamicLayer.create(profile,level,()=>null,undefined,createRapier2dBackend(async()=>solver));
let hero=startState(level),realRoll=0,realImpact=0;const gameplayGate=new PhysicsFeedback();
for(let i=0;i<420;i++){
 hero=step(hero,{run:1,isJumpHeld:false},level,layer).state;layer.advance();
 const frame=layer.contactFrame();const cues=gameplayGate.consume(frame.tick,[...contactSamples(frame.contacts),...layer.rollingSamples()]);
 for(const c of cues){if(c.kind==='roll')realRoll++;if(c.kind==='impact')realImpact++;}
}
assert(realRoll+realImpact>0,'actual platformer contact motion produces sound cues');layer.restore();assert.equal(layer.contactFrame().contacts.length,0);assert.equal(layer.rollingSamples().length,0);layer.dispose();
console.log({realRoll,realImpact});console.log('Real platformer pilot contact and restore plus guarded material sound profile passed.');
