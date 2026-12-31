import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {isRallyConfig,isRallyMaterial,makeTrack,startRace,stepRace,restoreRace,type RallyConfig} from '../../frontend/src/app/features/events/micro-rally/rally.rules';
import {RallyRenderer} from '../../frontend/src/app/features/events/micro-rally/rally-render';
import {materialTransform} from '../../frontend/src/app/features/events/micro-rally/rally-materials';
const catalog=JSON.parse(readFileSync('data/_authoring/schemas/v2/mechanics.json','utf8'));const example=(name:string)=>catalog.mechanics.micro_rally.examples[name].operations[0].definition.events[0].config;
const old=example('gartenrennen'),config=example('diorama_materialien');assert(isRallyConfig(old));assert(isRallyConfig(config));
assert(isRallyMaterial({...config.road_texture,role:'background'}));assert(!isRallyMaterial({...config.road_texture,role:'sprite'}));assert(!isRallyMaterial({...config.road_texture,meters:0}));assert(!isRallyMaterial({...config.road_texture,texture_asset_id:'bad.svg'}));assert(!isRallyMaterial({...config.road_texture,anything:true}));assert(!isRallyConfig({...config,lane_markings:'weird'}));
const oldTrack=makeTrack(old),track=makeTrack(config);let s=startRace(track,0,true),legacy=startRace(oldTrack,0,true);const input={steer:0,throttle:1,brake:0,drift:false,assistLane:1 as const};
for(let i=0;i<600;i++){s=stepRace(track,s,input);legacy=stepRace(oldTrack,legacy,input);}assert.deepEqual(s,legacy);assert.deepEqual(restoreRace(track,JSON.stringify(s)),s);
assert.deepEqual(materialTransform({texture_asset_id:'x.png',meters:4},512,256),{a:4/512,b:0,c:0,d:4/512,e:0,f:0});
// Exercise actual renderer entry point, including loaded/unloaded assets,
// pattern reuse, camera/size changes and mandatory assisted-lane guides.
const transforms:any[]=[],created:string[]=[],used=new Set<string>(),strokes:string[]=[];let ready=false;
class MockImage{src='';get complete(){return ready}get naturalWidth(){return ready?512:0}get naturalHeight(){return ready?256:0}}
Object.assign(globalThis,{Image:MockImage,devicePixelRatio:1.75});
const noop=()=>{};const ctx=new Proxy({strokeStyle:'',fillStyle:'',createPattern:(img:MockImage,repeat:string)=>{assert.equal(repeat,'repeat');created.push(img.src);return {id:img.src,setTransform:(m:any)=>transforms.push(m)};},stroke(){const style=this.strokeStyle as any;if(typeof style?.id==='string')used.add(style.id);else strokes.push(style);},fillRect(){const style=this.fillStyle as any;if(typeof style?.id==='string')used.add(style.id);},createLinearGradient:()=>({addColorStop:noop})},{get(t,p){return Reflect.get(t,p)??noop;},set(t,p,v){return Reflect.set(t,p,v);}}) as any;
let w=950,h=620;const canvas={width:0,height:0,getBoundingClientRect:()=>({width:w,height:h}),getContext:()=>ctx} as any;
const renderer=new RallyRenderer(canvas,id=>id);renderer.draw(track,s,false);assert.equal(created.length,0);ready=true;renderer.draw(track,s,false);assert.equal(created.length,4);assert.equal(used.size,4);assert.deepEqual(transforms.map(x=>x.a).sort(),[2/512,3/512,4/512,6/512]);assert(strokes.includes('#8de8d9'));
const before=JSON.stringify(s),samples:number[]=[];for(let i=0;i<500;i++){if(i===250){w=620;h=950;}const at=performance.now();renderer.draw(track,s,i%2===0);samples.push(performance.now()-at);}assert.equal(created.length,4);assert.equal(transforms.length,4);assert.equal(JSON.stringify(s),before);samples.sort((a,b)=>a-b);renderer.dispose();
const classic=new RallyRenderer(canvas,id=>id);classic.draw(oldTrack,legacy,false);assert.equal(created.length,4);classic.dispose();
const noMark={...config,lane_markings:'none'} as RallyConfig;const noMarkTrack=makeTrack(noMark),normal=startRace(noMarkTrack,0,false);strokes.length=0;new RallyRenderer(canvas,id=>id).draw(noMarkTrack,normal,false);assert(!strokes.includes('#f5e3bb65'));strokes.length=0;new RallyRenderer(canvas,id=>id).draw(noMarkTrack,startRace(noMarkTrack,0,true),false);assert(strokes.includes('#8de8d9'));
console.log(`RC material renderer: 4 world-anchored repeat patterns cached, all used; fallback and assist visible; original/new physics 600 ticks and exact restore PASS; mock render CPU p95 ${samples[Math.floor(samples.length*.95)].toFixed(3)} ms (not real raster/GPU time).`);
