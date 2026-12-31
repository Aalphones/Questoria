import {strict as assert} from 'node:assert';
import {performance} from 'node:perf_hooks';
import {RunnerProjection} from '../../frontend/src/app/features/events/runner/runner-projection';
import {groundMip,groundBufferSize,MAX_GROUND_PIXELS,renderGround,type GroundSurface} from '../../frontend/src/app/features/events/runner/runner-ground';
import type {RunnerConfig} from '../../frontend/src/app/features/events/runner/runner.rules';

const c:RunnerConfig={profile:'ground',title:'Filter probe',speed:8,length:300,health:3,rows:[],curves:[]};
const rgba=new Uint8ClampedArray(128*128*4);
function makeSurface(pattern:(x:number,y:number)=>number,meters:number,aspect=1):GroundSurface{
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const i=(y*128+x)*4,v=pattern(x,y);
    rgba[i]=v;rgba[i+1]=v;rgba[i+2]=v;rgba[i+3]=255;
  }
  return {mip:groundMip(rgba,aspect),material:{texture_asset_id:'synthetic.webp',meters}};
}
// One-pixel repeating black/white horizontal bands stress exactly the old one-row sample.
const stripe=makeSurface((_x,y)=>y%2?255:0,2);
assert.equal(stripe.mip.levels.length,8);
assert(Math.abs(stripe.mip.average[0]-128)<=1);
const coarse=makeSurface((x,y)=>Math.round(128+72*Math.sin(x*Math.PI/48)*Math.cos(y*Math.PI/48)),3,1.4);
const base=[128,128,128] as const;
const width=390,height=844,p0=new RunnerProjection(c,0,width,height),top=p0.at(p0.groundFarDistance).y;
const size=groundBufferSize(width,height-top),pixels=()=>new Uint8ClampedArray(size.width*size.height*4);
assert(size.width*size.height<=MAX_GROUND_PIXELS);
for(const [w,h] of [[1280,720],[1920,1080],[320,1200],[10000,5000],[5000,10],[10,5000]]){
  const n=groundBufferSize(w,h);assert(n.width*n.height<=MAX_GROUND_PIXELS&&n.width<=240&&n.height<=220);
}
const draw=(distance:number,side:GroundSurface|null,road:GroundSurface|null,reduced=false,curve=false)=>{
  const p=new RunnerProjection(curve?{...c,curves:undefined}:c,distance,width,height,reduced),data=pixels();
  renderGround(data,size.width,size.height,p,top,side,road,base,base,reduced);
  return data;
};
let previous:Uint8ClampedArray|null=null,maxDelta=0,legacyDelta=0,legacyPrevious:Uint8ClampedArray|null=null;
const legacy=(distance:number)=>{
  const p=new RunnerProjection(c,distance,width,height),old=pixels();
  for(let y=0;y<size.height;y++){
    const py=top+(y+.5)*(height-top)/size.height,z=p.worldAtY(py),row=Math.floor(((z%2+2)%2)/2*128);
    for(let x=0;x<size.width;x++)old[(y*size.width+x)*4]=row%2?255:0;
  }
  return old;
};
for(let i=0;i<120;i++){
  const distance=2+i*c.speed/60;
  const buffer=draw(distance,stripe,stripe),old=legacy(distance);
  if(previous&&legacyPrevious)for(let y=0;y<size.height;y++)for(let x=0;x<size.width;x++){
    const j=(y*size.width+x)*4;
    if(buffer[j+3]!==255)continue; // horizon fade is deterministic and separately checked
    maxDelta=Math.max(maxDelta,Math.abs(buffer[j]-previous[j]));
    legacyDelta=Math.max(legacyDelta,Math.abs(old[j]-legacyPrevious[j]));
  }
  previous=buffer;legacyPrevious=old;
}
assert.equal(legacyDelta,255);
assert(maxDelta<=1,'Nyquist checkerboard must converge to average, not flash');
const first=draw(2,coarse,coarse),again=draw(2,coarse,coarse);
assert.deepEqual(first,again,'same geometry and camera yields byte-identical frame');
const later=draw(2.15,coarse,coarse);
assert.notDeepEqual(first,later,'authored near texture moves in world space');
let min=255,max=0;for(let i=0;i<first.length;i+=4)if(first[i+3]===255){min=Math.min(min,first[i]);max=Math.max(max,first[i]);}
assert(max-min>10,'near material retains discernible art; it was not simply flattened');
const flat=draw(2,coarse,coarse,true),flatLater=draw(2.15,coarse,coarse,true);
assert.deepEqual(flat,flatLater,'reduced-motion straight ground keeps only a stable average tint');
const curved=draw(7.25,coarse,stripe,false,true);
const firstAlpha=curved[3];assert(firstAlpha<255);
for(let y=0;y<size.height;y++){
  const alpha=curved[(y*size.width)*4+3];
  assert(alpha>=firstAlpha);
  if(y>Math.ceil(size.height*.12))assert(alpha===255,'no holes beyond horizon fade');
  for(let x=1;x<size.width;x++)assert.equal(curved[(y*size.width+x)*4+3],alpha);
}
const absent=draw(0,null,null);assert(absent[(absent.length-4)]===128);
const start=performance.now();for(let i=0;i<60;i++)draw(2+i*.13,coarse,stripe,false,true);
const ms=(performance.now()-start)/60;
console.log('Runner ground pixel probe: single-row historic alias delta='+legacyDelta+', mip/temporal filter delta='+maxDelta+', near luminance span='+(max-min)+', max ground pixels='+MAX_GROUND_PIXELS+', tested '+size.width+'×'+size.height+', CPU raster mean '+ms.toFixed(2)+' ms/frame; deterministic frames, moving near art, smooth alpha, reduced motion PASS');
