// Optional raster backend for technical CPU rendering, deliberately not a gameplay dependency.
const {createCanvas,Image}=require(process.env['RALLY_CANVAS_MODULE']??'@napi-rs/canvas');
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {RallyRenderer} from '../../frontend/src/app/features/events/micro-rally/rally-render';
import {isRallyConfig,makeTrack,startRace,stepRace} from '../../frontend/src/app/features/events/micro-rally/rally.rules';
const cfg=JSON.parse(readFileSync('data/_authoring/schemas/v2/mechanics.json','utf8')).mechanics.micro_rally.examples.diorama_materialien.operations[0].definition.events[0].config;
async function main(){
assert(isRallyConfig(cfg));Object.assign(globalThis,{Image,devicePixelRatio:1});
const colors=['#27973a','#d03b32','#9c306e','#3359e0'],names=['rally_ground_tile.webp','rally_dirt_tile.webp','rally_gravel_tile.webp','rally_wood_tile.webp'];
const urls=new Map<string,string>();names.forEach((name,i)=>{const canvas=createCanvas(64,64);const g=canvas.getContext('2d');g.fillStyle=colors[i];g.fillRect(0,0,64,64);g.fillStyle='#202020';for(let j=0;j<4;j++)g.fillRect(j*16,j*16,3,3);urls.set(name,canvas.toDataURL());});
const canvas=createCanvas(960,600),g=canvas.getContext('2d'),original=g.createPattern.bind(g),transforms:any[]=[];let creates=0;
g.createPattern=function(...args:any[]){creates++;const p=original(...args as [any,any]);if(p){const transform=p.setTransform.bind(p);p.setTransform=(m:any)=>{transforms.push(m);transform(m);};}return p;};
const host={get width(){return canvas.width},set width(v:number){canvas.width=v},get height(){return canvas.height},set height(v:number){canvas.height=v},getBoundingClientRect:()=>({width:960,height:600}),getContext:()=>g};
const track=makeTrack(cfg),r=new RallyRenderer(host as any,id=>urls.get(id)??'');let state=startRace(track,0,true);r.draw(track,state,false);await new Promise(resolve=>setTimeout(resolve,200));r.draw(track,state,false);
const ramp=cfg.ramps[0],near={...state,cars:state.cars.map((car,i)=>i===0?{...car,x:ramp.x,y:ramp.y}:car)};r.reset();r.draw(track,near,false);
const pixels=g.getImageData(0,0,canvas.width,canvas.height).data,counts=[0,0,0,0];for(let i=0;i<pixels.length;i+=4){const [a,b,c]=pixels.subarray(i,i+3);if(b>a*1.7&&b>c*1.6)counts[0]++;else if(a>b*2&&a>c*2)counts[1]++;else if(a>b*1.8&&c>b*1.5&&a<c*2)counts[2]++;else if(c>a*1.8&&c>b*1.5)counts[3]++;}assert(counts.every(n=>n>20),JSON.stringify(counts));assert.equal(creates,4);assert.equal(transforms.length,4);
const samples:number[]=[];for(let i=0;i<120;i++){state=stepRace(track,state,{steer:0,throttle:1,brake:0,drift:false,assistLane:1});const at=performance.now();r.draw(track,state,false);g.getImageData(0,0,1,1);samples.push(performance.now()-at);}
samples.sort((a,b)=>a-b);
const classicConfig={...cfg};delete classicConfig.ground_texture;delete classicConfig.road_texture;delete classicConfig.edge_texture;delete classicConfig.ramp_texture;delete classicConfig.edge_style;delete classicConfig.lane_markings;const classicTrack=makeTrack(classicConfig),classicRenderer=new RallyRenderer(host as any,id=>urls.get(id)??'');let classic=startRace(classicTrack,0,true);const baseline:number[]=[];for(let i=0;i<120;i++){classic=stepRace(classicTrack,classic,{steer:0,throttle:1,brake:0,drift:false,assistLane:1});const at=performance.now();classicRenderer.draw(classicTrack,classic,false);g.getImageData(0,0,1,1);baseline.push(performance.now()-at);}baseline.sort((a,b)=>a-b);assert.deepEqual(classic,state);console.log('PASS '+JSON.stringify({creates,counts,p95:samples[Math.floor(samples.length*.95)],max:samples.at(-1),legacyP95:baseline[Math.floor(baseline.length*.95)],legacyMax:baseline.at(-1),canvas:[canvas.width,canvas.height],raster:'Skia CPU @napi-rs/canvas'}));
}main().catch(e=>{console.error(e);process.exitCode=1;});
