import {strict as assert} from 'node:assert';
import {RunnerProjection} from '../../frontend/src/app/features/events/runner/runner-projection';
import {advance,compileRunnerConfig,isRunnerConfig,startRunner,type RunnerConfig,type Command} from '../../frontend/src/app/features/events/runner/runner.rules';

const c:RunnerConfig={profile:'ground',title:'Mühlenplatz camera',length:90,speed:5,health:5,required_collect:5,curves:[{at:0,offset:0},{at:32,offset:.55},{at:64,offset:-.35},{at:90,offset:0}],rows:[
  {at:12,pieces:[{lane:1,kind:'pickup',amount:1},{lane:0,kind:'pickup',amount:1}]},
  {at:24,pieces:[{lane:2,kind:'pickup',amount:1},{lane:0,kind:'block'}]},
  {at:36,pieces:[{lane:0,kind:'pickup',amount:1},{lane:1,kind:'pickup',amount:1}]},
  {at:48,pieces:[{lane:1,kind:'overhang'},{lane:2,kind:'pickup',amount:1}]},
  {at:60,pieces:[{lane:0,kind:'pickup',amount:1},{lane:1,kind:'pickup',amount:1}]},
  {at:72,pieces:[{lane:2,kind:'block'},{lane:1,kind:'pickup',amount:1}]},
  {at:84,pieces:[{lane:0,kind:'pickup',amount:1},{lane:2,kind:'pickup',amount:1}]}
]};
assert(isRunnerConfig(c));assert(isRunnerConfig({...c,camera_profile:'compact'}));assert(isRunnerConfig({...c,camera_profile:'wide'}));
assert(!isRunnerConfig({...c,camera_profile:'extreme'}));assert(!isRunnerConfig({...c,camera_profile:null}));
assert.equal(compileRunnerConfig({...c,camera_profile:'wide'})?.camera_profile,'wide');
const wideCamera=new RunnerProjection({...c,camera_profile:'wide'},0,390,844);
const compactCamera=new RunnerProjection(c,0,390,844);
assert.equal(wideCamera.range,36);assert.equal(compactCamera.range,26);
assert(Math.abs(wideCamera.groundFarDistance-84.6)<1e-8);
assert(Math.abs(compactCamera.groundFarDistance-35.1)<1e-8);
assert(compactCamera.bodyHeight>wideCamera.bodyHeight);
assert(compactCamera.at(0).y>wideCamera.at(0).y);
assert(compactCamera.at(compactCamera.farDistance).y>wideCamera.at(wideCamera.farDistance).y);
for(const [w,h] of [[320,568],[390,844],[768,1024],[844,390],[1920,1080]]){
 for(const profile of ['ground','flight','troop'] as const)for(let speed=2;speed<=16;speed++){
  for(const reduced of [false,true]){
   const p=new RunnerProjection({...c,profile,speed,camera_profile:'compact'},40,w,h,reduced);
   const v=new RunnerProjection({...c,profile,speed,camera_profile:'wide'},40,w,h,reduced);
   // All authored speeds retain at least 5.2 s nominal sight (3.25s at 1.6x boost);
   // the entire outer 10% fades, leaving at least 2.925s fully opaque even at boost.
   assert(p.range/speed>=5.2-1e-10);
   assert(p.range*.9/(speed*1.6)>=2.925-1e-10);
   assert(p.range<v.range);assert(p.groundFarDistance<v.groundFarDistance);
   assert.equal(p.frontVisibility(p.farDistance),0);
   assert(Math.abs(p.frontVisibility(p.distance+p.range*.9)-1)<1e-10);
   assert(Math.abs(p.frontVisibility(p.distance+p.range*.95)-.5)<1e-9);
   assert.equal(p.frontVisibility(p.farDistance+.01),0);
   for(const rel of [0,p.range*.5,p.range,p.groundFarDistance-p.distance]){
    const center=p.at(p.distance+rel),left=p.at(p.distance+rel,0),right=p.at(p.distance+rel,2);
    assert(left.x<center.x&&center.x<right.x);
    assert(Math.abs(p.worldAtY(center.y)-(p.distance+rel))<1e-9);
   }
   assert(p.at(p.groundFarDistance).y<p.at(p.farDistance).y,'raster should extend beyond the far actors');
  }
 }
}
// A valid Mühlenplatz route yields the exact same deterministic progression and resource counts.
let a=startRunner(c),b=startRunner({...c,camera_profile:'wide'});
const route=[1,2,1,2,1,1,2];
while(a.result==='running'){
 const target=route[a.row]??a.lane,row=c.rows[a.row],cmd:Command[]=[];
 if(row&&row.at*100-a.distance<=400)for(let lane=a.lane;lane!==target;lane+=target>lane?1:-1)cmd.push(target>lane?'right':'left');
 a=advance(c,a,cmd);b=advance({...c,camera_profile:'wide'},b,cmd);
 assert.deepEqual(a,b);
}
assert.equal(a.result,'success');assert.equal(a.pickups,7);
console.log('Runner compact camera: Mühlenplatz visible 36→26 m, far ground 84.6→35.1 m; 450 projection/responsive cases, 2.925s minimum full-opacity reaction at boost, exact progress/collision parity PASS');
