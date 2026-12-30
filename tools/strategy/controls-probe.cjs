const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './services/strategy-core/simulation';export * from './services/strategy-core/terrain';export * from './features/events/strategy/strategy-gestures';export * from './features/events/strategy/strategy-selection';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const m=mod.exports;
const config=JSON.parse(fs.readFileSync(path.join(__dirname,'fixture.json'),'utf8'));config.starting_units.push({id:'hero2',type:'guard',side:'player',x:2,y:4});assert(m.isStrategyConfig(config));
const init=m.initialStrategy(config),ids=['hero','hero2'];
for(const c of [config,{...config,terrain:{tiles:[],movement:[],fortifications:[],collapse:'retreat'}}]){
  assert(m.isStrategyConfig(c));const s=m.initialStrategy(c);
  const move=m.command(c,s,{kind:'formation',seq:1,troops:ids,x:5,y:3,pattern:'line'});assert(move.ok,JSON.stringify(move));
  const destinations=move.state.troops.filter(u=>ids.includes(u.id)).map(u=>`${u.targetX},${u.targetY}`);assert.equal(new Set(destinations).size,2);
  assert.deepEqual(m.restoreStrategy(c,JSON.stringify(move.state)),move.state);
  const attack=m.command(c,s,{kind:'formation',seq:1,troops:ids,x:9,y:1,target:'foe-a'});assert(attack.ok,JSON.stringify(attack));
  const foe=s.troops.find(u=>u.id==='foe-a');for(const u of attack.state.troops.filter(u=>ids.includes(u.id)))assert(m.terrainDistance(c,{...u,x:u.targetX,y:u.targetY},foe)<=c.units.find(d=>d.id===u.type).range);
  assert.deepEqual(m.restoreStrategy(c,JSON.stringify(attack.state)),attack.state);
  assert.equal(m.command(c,s,{kind:'formation',seq:1,troops:ids,x:2,y:3,target:'hero'}).ok,false);
  assert.equal(m.command(c,s,{kind:'formation',seq:1,troops:['hero','foe-a'],x:5,y:3}).ok,false);
  assert.deepEqual(s,m.initialStrategy(c));
  const view={...attack.state,view:{zoom:1,x:0,y:0,selected:'hero',build:null,groups:{'1':ids},selection:ids}};assert.deepEqual(m.restoreStrategy(c,JSON.stringify(view)),view);
  view.view.groups={'0':ids};assert.equal(m.readStrategySnapshot(JSON.stringify(view),c),null);
}
const hidden={...config,development:{fog:{unit_range:1,building_range:1}}},h=m.initialStrategy(hidden);assert.equal(m.command(hidden,h,{kind:'formation',seq:1,troops:ids,x:9,y:1,target:'foe-a'}).ok,false);
assert.deepEqual(m.rectangleSelection(config,init.troops,{from:{x:3,y:5},to:{x:1,y:2}}),ids);
assert.deepEqual(m.brushSelection(config,init.troops,{x:2.5,y:2},{x:2.5,y:5}),ids);
assert.deepEqual(m.rectangleSelection(config,[...init.troops.map(u=>u.id==='hero2'?{...u,embarkedOn:'hero'}:u)],{from:{x:1,y:2},to:{x:10,y:6}}),['hero']);
assert.deepEqual(m.extendSelection(['a'],['a','b'],true),['a','b']);assert.deepEqual(m.toggleSelection(['a','b'],'a'),['b']);assert.equal(m.extendSelection([],Array.from({length:20},(_,i)=>'u'+i),true).length,12);
assert.deepEqual(m.cleanControlGroups({'1':['hero','gone'],'0':['hero'],'9':['gone']},new Set(ids)),{'1':['hero']});
global.window=new EventTarget();global.document=new EventTarget();document.hidden=false;
class View extends EventTarget{getBoundingClientRect(){return {left:20,top:10,width:100,height:100};}setPointerCapture(){throw Error('capture failed');}hasPointerCapture(){return false;}}
const view=new View(),taps=[],pans=[],zooms=[],bands=[],orders=[],brush=[];let armed=false;
const g=new m.StrategyGestures({tap:(p,input)=>taps.push([p,input]),pan:(x,y)=>pans.push([x,y]),zoom:(f,a)=>zooms.push([f,a]),marquee:(b,d)=>bands.push([b,d]),order:p=>orders.push(p),touchMarquee:()=>armed,brush:(s,d)=>brush.push([s,d])});const dispose=g.attach(view);
function emit(target,type,id,x,y,button=0,pointerType='mouse',shiftKey=false){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,clientX:x,clientY:y,button,pointerType,shiftKey});target.dispatchEvent(e);return e;}
emit(view,'pointerdown',1,30,30,0,'mouse',true);emit(window,'pointermove',1,80,40);emit(window,'pointerup',1,80,40);assert.equal(pans.length,0);assert.deepEqual(bands.find(x=>x[1]),[{from:{x:10,y:20},to:{x:60,y:30},extend:true},true]);
emit(view,'pointerdown',2,30,30,0,'mouse',true);emit(window,'pointerup',2,30,30);assert.deepEqual(taps.at(-1),[{x:10,y:20},{mouse:true,shift:true}]);
emit(view,'pointerdown',3,35,35,2);emit(window,'pointerup',3,35,35,2);assert.deepEqual(orders,[{x:15,y:25}]);assert(emit(view,'contextmenu',3,35,35,2).defaultPrevented);
emit(view,'pointerdown',4,35,35,1);emit(window,'pointermove',4,75,35,1);emit(window,'pointerup',4,75,35,1);assert.deepEqual(pans.at(-1),[40,0]);
armed=true;emit(view,'pointerdown',5,35,35,0,'touch');emit(window,'pointermove',5,55,45,0,'touch');emit(window,'pointerup',5,55,45,0,'touch');assert(brush.some(x=>x[1]));assert.equal(pans.length,1);
const completed=brush.filter(x=>x[1]).length;emit(view,'pointerdown',6,35,35,0,'touch');emit(view,'pointerdown',7,75,35,0,'touch');emit(window,'pointermove',7,95,35,0,'touch');emit(window,'pointerup',7,95,35,0,'touch');emit(window,'pointerup',6,35,35,0,'touch');assert(zooms.at(-1)[0]>1);assert.equal(brush.filter(x=>x[1]).length,completed);
emit(view,'pointerdown',8,35,35);window.dispatchEvent(new Event('blur'));emit(window,'pointerup',8,35,35);assert.equal(taps.length,1);
const wheel=new Event('wheel',{cancelable:true});Object.assign(wheel,{clientX:35,clientY:35,deltaY:-1});view.dispatchEvent(wheel);assert(wheel.defaultPrevented&&zooms.at(-1)[0]>1);dispose();
console.log('RTS controls: desktop selection/Shift/order/pan/wheel, touch brush/pinch/cancel, capped own selection/control-group cleanup, valid flat+terrain formation attack/movement, exact replay and cosmetic slot validation passed.');
