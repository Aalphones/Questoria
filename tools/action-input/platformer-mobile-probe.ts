import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startsInTouchMode } from '../../frontend/src/app/services/input-mode.service';
import { PlatformerCamera } from '../../frontend/src/app/features/events/platformer/camera';
import { readLevel } from '../../frontend/src/app/features/events/platformer/platformer.types';

const source=readFileSync('frontend/src/app/features/events/platformer/platformer.ts','utf8');
const template=readFileSync('frontend/src/app/features/events/platformer/platformer.html','utf8');
const css=readFileSync('frontend/src/app/features/events/platformer/platformer.scss','utf8');
// Link the geometry and modality checks to the actual hosted stage and menu.
assert(source.includes('hasPads = computed(() => this.inputMode.showTouchControls())'));
assert(source.includes("const finger = device === 'mouse' && !override"));
assert(source.includes('game.setFingerMode(finger, explicitOverride)'));
assert(template.includes('showButtonPads() && !assistedRun().enabled'));
assert(template.includes('Zu Fingersteuerung wechseln') && template.includes('qst-mechanic-options'));
assert(template.includes('[compact]="true"'));
assert(css.includes('--control-deck:calc(clamp(76px,20vw,112px)'));
assert(css.includes('width:min(58%,20rem)') && css.includes('min-width:36%'));
assert(css.includes('block-size:calc(100% - var(--control-deck))'));
const pilot=JSON.parse(readFileSync('tools/platformer/physics-pilot.json','utf8'));
const level=readLevel(pilot.level);
const hero={x:level.start.column+.5,y:level.start.row+1,facing:1 as const,isMoving:false,isGrounded:true};
assert.equal(hero.x,2.5);
assert.equal(hero.y,8);
const ball=pilot.physics_profile.world.bodies.find((body:{id:string})=>body.id==='ball');
const ballX=ball.position.x/.5;
assert.equal(ballX,6);
assert(startsInTouchMode(true,false,true,true,5));
assert(startsInTouchMode(false,false,true,false,5));
assert(startsInTouchMode(false,false,false,true,5));
assert(!startsInTouchMode(false,true,false,true,10));
assert(!startsInTouchMode(false,false,true,false,0));
for(const [width,height] of [[360,740],[390,700],[800,360],[1914,906],[320,568]]){
  const portrait=height>width;
  const deck=portrait?Math.max(76,Math.min(width*.2,112)):0;
  const canvasHeight=height-deck;
  for(const ratio of [1,2,2.625,3])for(const reduced of [false,true]){
    const camera=new PlatformerCamera(level,reduced);
    camera.resize(width,canvasHeight,ratio);camera.snap(hero);
    assert(Math.abs(camera.tileSize*ratio-Math.round(camera.tileSize*ratio))<1e-8);
    assert(camera.left>=0 && camera.left+camera.viewColumns<=level.columns+1e-8);
    const x=(hero.x-camera.left)*camera.tileSize;
    const feet=(hero.y-camera.top)*camera.tileSize;
    assert(x>0 && x<width && feet>0 && feet<canvasHeight);
    if(portrait){
      assert(camera.tileSize>=Math.min(width/6,canvasHeight/11)-.5);
      assert((ballX-.8-camera.left)*camera.tileSize>=0);
      assert((ballX+.8-camera.left)*camera.tileSize<=width+.5);
      assert(camera.viewRows<14);
      assert(width*.58+width*.36<width);
    }else assert(Math.abs(camera.tileSize-Math.min(canvasHeight/11,width/10))<=.5);
    const next={...hero,x:10,isMoving:true};
    for(let i=0;i<60;i++)camera.follow(next,1/60);
    assert(camera.left<next.x && camera.left+camera.viewColumns>next.x);
  }
  console.log(`${width}×${height}: deck=${deck}px; tile target=${Math.min(canvasHeight/11,width/(portrait?6:10)).toFixed(1)}px`);
}
console.log('Platformer mobile: initial phone/hybrid modes and real pilot 40 viewport/DPR/reduced-motion cases PASS');
