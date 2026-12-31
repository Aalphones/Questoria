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
assert(imageCalls('road.webp').length>30&&imageCalls('grass.webp').length>30);
assert(imageCalls('tree.webp').length>0&&imageCalls('pickup.webp').length>0);
assert(!result.some(x=>x.kind==='fillText'&&x.args[0]==='Festkiste'));
const roadFirst=imageCalls('road.webp').map(x=>x.args.slice(1,5));
const slid=advance(c,s,['down']);assert(slid.slide>0);
result=draw(slid);assert(imageCalls('slideA.webp').length===1);
let later=slid;for(let i=0;i<9;i++)later=advance(c,later,[]);
result=draw(later);assert(imageCalls('slideB.webp').length===1);
assert(imageCalls('idle.webp').length===0);
assert.notDeepEqual(imageCalls('road.webp').map(x=>x.args.slice(1,5)),roadFirst);
assert(imageCalls('slideB.webp').every(x=>x.args[3]===x.args[4])); // square raster stays square, never stretched
calls.length=0;renderer.draw({...c,scenery:[],show_piece_labels:true},s,motion.reset(s),false,true);
assert(calls.some(x=>x.kind==='fillText'&&x.args[0]==='Festkiste'));
assert(!calls.some(x=>x.kind==='drawImage'&&x.args[0]?.src==='tree.webp'));
console.log('Runner actual renderer: road/side raster, world phase, single background, authored props, labels opt-in, real slide frame progression and aspect ratio PASS');
