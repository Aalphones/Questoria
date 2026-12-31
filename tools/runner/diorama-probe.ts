import {strict as assert} from 'node:assert';
import {RunnerRenderer} from '../../frontend/src/app/features/events/runner/runner-render';
import {RunnerMotion} from '../../frontend/src/app/features/events/runner/runner-projection';
import {advance,startRunner,isRunnerConfig,type RunnerConfig} from '../../frontend/src/app/features/events/runner/runner.rules';
const calls:{kind:string,args:any[]}[]=[];
class FakeImage {
  src='';complete=true;naturalWidth=256;naturalHeight=256;
}
(globalThis as any).Image=FakeImage;
(globalThis as any).devicePixelRatio=1;
// Real pixel buffers for the background layer, no dependency on browser rasterization.
let groundPixels:Uint8ClampedArray|null=null,groundDraws=0;
(globalThis as any).document={createElement(){
  let source='';
  return {width:0,height:0,tag:'ground-buffer',getContext(){return {
    drawImage(image:FakeImage){source=image.src;calls.push({kind:'atlas',args:[image]})},
    getImageData(_x:number,_y:number,w:number,h:number){
      const data=new Uint8ClampedArray(w*h*4);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=(y*w+x)*4,v=source==='road.webp'?100+Math.round(65*Math.sin(y*Math.PI/32)):90+Math.round(55*Math.cos(x*Math.PI/24));
        data[i]=v;data[i+1]=v;data[i+2]=v;data[i+3]=255;
      }return {data};
    },
    createImageData(w:number,h:number){return {data:new Uint8ClampedArray(w*h*4)}},
    putImageData(data:{data:Uint8ClampedArray}){groundPixels=data.data.slice();groundDraws++}
  }}};
}};
const context=new Proxy({}, {get(_target,name){if(name==='createLinearGradient')return()=>({addColorStop(){}});if(name==='measureText')return()=>({width:24});return (...args:any[])=>{calls.push({kind:String(name),args})}},set(){return true}});
const canvas={clientWidth:960,clientHeight:540,width:0,height:0,getContext:()=>context} as unknown as HTMLCanvasElement;
const renderer=new RunnerRenderer(canvas,id=>id);
const c:RunnerConfig={profile:'ground',title:'Diorama',speed:2,length:36,health:3,rows:[{at:4,pieces:[{lane:1,kind:'pickup',amount:1,sprite:'pickup.webp',label:'Festkiste'}]},{at:8,pieces:[{lane:2,kind:'overhang',sprite:'bar.webp'}]}],background:'scene.webp',road_texture:{texture_asset_id:'road.webp',meters:3,role:'background'},side_texture:{texture_asset_id:'grass.webp',meters:2},player_animation:{idle:{sprite:'idle.webp'},slide:[{sprite:'slideA.webp'},{sprite:'slideB.webp'}]},scenery:[{sprite:'tree.webp'}]};
assert(isRunnerConfig(c));
assert(!isRunnerConfig({...c,road_texture:{texture_asset_id:'evil.svg',meters:3}}));
assert(!isRunnerConfig({...c,player_animation:{slide:[]}}));
const s=startRunner(c),motion=new RunnerMotion();
const draw=(state:ReturnType<typeof startRunner>)=>{calls.length=0;renderer.draw(c,state,motion.reset(state),false,true);return calls.slice()};
let result=draw(s);
const imageCalls=(id:string)=>result.filter(x=>x.kind==='drawImage'&&x.args[0]?.src===id);
assert(imageCalls('scene.webp').length===1);
assert(result.filter(x=>x.kind==='atlas'&&['road.webp','grass.webp'].includes(x.args[0]?.src)).length===2);
assert(result.filter(x=>x.kind==='drawImage'&&x.args[0]?.tag==='ground-buffer').length===1);
assert(groundPixels!==null&&groundDraws===1);
assert(imageCalls('tree.webp').length>0&&imageCalls('pickup.webp').length>0);
assert(!result.some(x=>x.kind==='fillText'&&x.args[0]==='Festkiste'));
const roadFirst=groundPixels;
const slid=advance(c,s,['down']);assert(slid.slide>0);
result=draw(slid);assert(imageCalls('slideA.webp').length===1);
let later=slid;for(let i=0;i<9;i++)later=advance(c,later,[]);
result=draw(later);assert(imageCalls('slideB.webp').length===1);
assert(imageCalls('idle.webp').length===0);
assert.notDeepEqual(groundPixels,roadFirst); // world phase changes the actual rendered pixel layer
assert(!result.some(x=>x.kind==='atlas')); // cached, not re-read per frame
assert(imageCalls('slideB.webp').every(x=>x.args[3]===x.args[4])); // square raster stays square, never stretched
calls.length=0;renderer.draw({...c,scenery:[],show_piece_labels:true},s,motion.reset(s),false,true);
assert(calls.some(x=>x.kind==='fillText'&&x.args[0]==='Festkiste'));
assert(!calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='tree.webp'));
const both={...c,rows:[{at:4,pieces:[{lane:0 as const,kind:'pickup' as const,amount:1,sprite:'missed.webp'},{lane:1 as const,kind:'pickup' as const,amount:1,sprite:'picked.webp'}]}]};
const crossed={...startRunner(both),distance:430,row:1,pickups:1};
renderer.retireCollected(0,both.rows[0].pieces[1]);
calls.length=0;renderer.draw(both,crossed,motion.reset(crossed),false,true);
assert(calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='missed.webp'),'missed lane stays visible until offscreen');
assert(!calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='picked.webp'),'only the actual collected pickup disappears');
renderer.clearCollects();
calls.length=0;renderer.draw(both,crossed,motion.reset(crossed),false,true);
assert(calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='picked.webp'));
const cameraScene:RunnerConfig={...c,speed:5,length:90,rows:[{at:22,pieces:[{lane:1,kind:'pickup',amount:1,sprite:'near.webp'}]},{at:34,pieces:[{lane:1,kind:'pickup',amount:1,sprite:'distant.webp'}]}]};
const cameraState=startRunner(cameraScene);
calls.length=0;renderer.draw(cameraScene,cameraState,motion.reset(cameraState),false,true);
assert(calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='near.webp'));
assert(!calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='distant.webp'),'compact cuts actual distant actor drawing');
calls.length=0;renderer.draw({...cameraScene,camera_profile:'wide'},cameraState,motion.reset(cameraState),false,true);
assert(calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='distant.webp'),'wide retains the distant actor');
console.log('Runner actual renderer: road/side raster, world phase, single background, authored props, labels opt-in, real slide frame progression and aspect ratio PASS');
