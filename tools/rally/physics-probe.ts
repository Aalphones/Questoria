import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAR_BODY_LENGTH,CAR_BODY_WIDTH,DT,aiInput,carVehicle,isRallyConfig,makeTrack,raceVehicle,rank,readRallySave,resolveVehicleCollisions,restoreRace,startRace,stepRace,type Car,type DriverInput,type RallyConfig,type RaceState} from '../../frontend/src/app/features/events/micro-rally/rally.rules';

// Pass the active release's array of configs to test the real authored races.
const source = process.argv[2];
const catalog=JSON.parse(readFileSync('data/_authoring/schemas/v2/mechanics.json','utf8'));
const example=catalog.mechanics.micro_rally.examples.gartenrennen.operations[0].definition.events[0].config as RallyConfig;
const configs:RallyConfig[]=source?JSON.parse(readFileSync(source,'utf8')):[example];
const c={...(configs.find(x=>x.id==='rc_7')??example),mode:'race',opponents:1,obstacles:undefined,ramps:undefined,pickups:undefined} as RallyConfig;
const t=makeTrack(c),state=startRace(t,0),d=t.gates[0].direction,normal={x:-d.y,y:d.x},origin=t.gates[0].center;
const base=state.cars[0],theta=Math.atan2(d.y,d.x),radius=CAR_BODY_WIDTH/2,axle=(CAR_BODY_LENGTH-CAR_BODY_WIDTH)/2;
const car=(x:number,y:number,vx:number,vy:number,angle=0,z=0):Car=>({...base,x:origin.x+d.x*x+normal.x*y,y:origin.y+d.y*x+normal.y*y,angle:theta+angle,vx:d.x*vx+normal.x*vy,vy:d.y*vx+normal.y*vy,z});
const advance=(a:Car):Car=>({...a,x:a.x+a.vx*DT,y:a.y+a.vy*DT});
const distance=(a:Car,b:Car)=>Math.min(...[-axle,0,axle].flatMap(x=>[-axle,0,axle].map(y=>Math.hypot((a.x+Math.cos(a.angle)*x)-(b.x+Math.cos(b.angle)*y),(a.y+Math.sin(a.angle)*x)-(b.y+Math.sin(b.angle)*y)))));
const resolve=(a:Car,b:Car,p=[advance(a),advance(b)])=>resolveVehicleCollisions(t,{...state,cars:[a,b]},p,1);
const along=(a:Car,b:Car)=>(b.x-a.x)*d.x+(b.y-a.y)*d.y;
const assertSolid=(a:Car,b:Car)=>assert(distance(a,b)>=CAR_BODY_WIDTH-.025,`penetration ${distance(a,b)}`);
// Reproduce the live RC17 lock: two fast cars in front-side contact. They must
// continue forward, not remain at identical coordinates while telemetry says 12m/s.
let pair=[car(-5,0,12,0),car(-5.4,1.49,12,-.05)];
for(let i=0;i<20;i++){const old=pair;pair=resolve(old[0],old[1]);assert(along(old[0],pair[0])>.14);assert(along(old[1],pair[1])>.14);assertSolid(pair[0],pair[1]);}
// Restored older start-grid positions are compatible and separated on the next step.
pair=resolve(car(-5,0,0,0),car(-5,1.35,0,0));assertSolid(pair[0],pair[1]);
// Rear-end, perpendicular and angled contacts at 1/60s and real engine speeds.
for(const [a,b] of [
 [car(-CAR_BODY_LENGTH-.10,0,18,0),car(0,0,5,0)],
 [car(-(CAR_BODY_WIDTH+axle+.10),0,18,0),car(0,0,0,0,Math.PI/2)],
 [car(-(CAR_BODY_WIDTH+axle+.08),0,17,0),car(0,0,-1,0,Math.PI/3)],
]){const p=resolve(a,b);assertSolid(p[0],p[1]);assert(p[0].collisions>0&&p[1].collisions>0);assert(along({...a,x:0,y:0},{...a,x:p[0].vx,y:p[0].vy})<Math.hypot(a.vx,a.vy));assert(Math.hypot(p[1].vx-b.vx,p[1].vy-b.vy)>1);}
// Jumping clear above a rival is permitted; same-height landing/contact is solid.
const airborne=car(-CAR_BODY_LENGTH-.10,0,18,0,0,1.2),ground=car(0,0,0,0);
assert.deepEqual(resolve(airborne,ground),[advance(airborne),advance(ground)]);
pair=resolve({...airborne,z:.2},ground);assertSolid(pair[0],pair[1]);assert(pair[0].collisions>0);
// Two chassis slide past opposite ends; both endpoints have a positive gap,
// but their rounded noses graze between ticks (relative sliding speed 36 m/s).
const ga=car(-3,0,0,-18),gb=car(-3+CAR_BODY_LENGTH-.006,-.30,0,18);
const ga1=advance(ga),gb1=advance(gb),mid=(x:Car,y:Car)=>({...x,x:(x.x+y.x)/2,y:(x.y+y.y)/2});
assert(distance(ga,gb)>CAR_BODY_WIDTH+.012);assert(distance(ga1,gb1)>CAR_BODY_WIDTH+.012);
assert(distance(mid(ga,ga1),mid(gb,gb1))<CAR_BODY_WIDTH);
const grazing=resolve(ga,gb);assert(Math.hypot(grazing[0].vx-ga.vx,grazing[0].vy-ga.vy)+Math.hypot(grazing[1].vx-gb.vx,grazing[1].vy-gb.vy)>1e-4);assertSolid(grazing[0],grazing[1]);
const swept=1;
let races=0,allFinished=0,nearContacts=0,maxLag=0;
for(const config of configs.filter(x=>x.mode==='race')){
 assert(isRallyConfig(config));const track=makeTrack(config);
 for(const assist of [true,false]){
  let s=startRace(track,0,assist);
  assert.equal(raceVehicle(config,s,1).speed,carVehicle(config,s,0).speed);
  assert.equal(raceVehicle(config,s,1).acceleration,carVehicle(config,s,0).acceleration);
  for(let n=0;n<config.time_limit*60&&s.result==='running';n++){
   const old=s,p=aiInput(track,s.cars[0],carVehicle(config,s,0),0,1,s.cars,s.ticks);
   const input:DriverInput=assist?{...p,assistLane:(Math.floor(n/300)%3) as 0|1|2}:{...p,throttle:n%420<36?0:1,brake:n%420<12?.45:0};
   s=stepRace(track,s,input);for(let i=0;i<s.cars.length;i++)assert(s.cars[i].crossed>=old.cars[i].crossed&&s.cars[i].crossed<=old.cars[i].crossed+1);
   if(s.ticks===301){const saved=JSON.stringify(s);assert.deepEqual(readRallySave(saved),s);const restored=restoreRace(track,saved);assert.deepEqual(restored,s);assert.deepEqual(stepRace(track,restored!,input),stepRace(track,s,input));}
   for(const bot of s.cars.slice(1))if(Math.abs(bot.z-s.cars[0].z)<.7&&distance(s.cars[0],bot)<CAR_BODY_WIDTH+.15)nearContacts++;
  }
  races++;if(s.result==='finished')allFinished++;
  const lag=Math.max(...s.cars.slice(1).map(x=>s.cars[0].crossed-x.crossed));maxLag=Math.max(maxLag,lag);
  console.log(config.id,assist?'assist':'manual-varied',s.result,s.ticks/60,rank(track,s),s.cars.map(x=>[x.crossed,Math.round(x.bestLap/6)/10,x.collisions]));
  if(source){assert.equal(s.result,'finished',config.id);assert(lag<=3,`${config.id} bot lag ${lag}`);}
 }
}
console.log(`RC physics: ${swept} between-tick grazing contacts, rear/side/angled/airborne/old-save and shared-momentum PASS; ${allFinished}/${races} races finished; max bot lag ${maxLag} checkpoints; ${nearContacts} near-contact ticks; exact save roundtrip.`);
