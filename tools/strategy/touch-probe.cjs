const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './services/strategy-core/simulation';export * from './features/events/strategy/strategy-target';export * from './features/events/strategy/strategy-gestures';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {initialStrategy,command,restoreStrategy,approachTarget,StrategyGestures}=mod.exports;
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'fixture.json'),'utf8'));
const s=initialStrategy(c),hero=s.troops.find(e=>e.side==='player'),enemy=s.troops.find(e=>e.side==='enemy');
const before=JSON.stringify(s);
const point=approachTarget(c,s,hero,enemy);
assert(point);assert.notDeepEqual(point,{x:enemy.x,y:enemy.y});
assert(Math.abs(point.x-enemy.x)+Math.abs(point.y-enemy.y)<=c.units.find(u=>u.id===hero.type).range);
const moved=command(c,s,{kind:'move',seq:s.sequence+1,troop:hero.id,...point});
assert(moved.ok);assert.deepEqual(restoreStrategy(c,JSON.stringify(moved.state)),moved.state);assert.equal(JSON.stringify(s),before);
assert.equal(approachTarget(c,s,hero,hero),null);
const closed={...c,blocked:[...c.blocked,...Array.from({length:c.rows},(_,y)=>({x:5,y}))]};
assert.equal(approachTarget(closed,s,hero,enemy),null);
global.window=new EventTarget();global.document=new EventTarget();document.hidden=false;
class View extends EventTarget{getBoundingClientRect(){return {left:20,top:10,width:100,height:100};}setPointerCapture(){throw Error('capture failed');}hasPointerCapture(){return false;}}
const view=new View(),taps=[],pans=[],zooms=[];
const gestures=new StrategyGestures({tap:p=>taps.push(p),pan:(x,y)=>pans.push([x,y]),zoom:(f,a)=>zooms.push([f,a])});const dispose=gestures.attach(view);
function emit(target,type,id,x,y){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,clientX:x,clientY:y,button:0,pointerType:'touch'});target.dispatchEvent(e);}
emit(view,'pointerdown',1,30,30);emit(window,'pointerup',1,30,30);assert.deepEqual(taps,[{x:10,y:20}]);
emit(view,'pointerdown',2,30,30);emit(window,'pointermove',2,80,40);emit(window,'pointerup',2,130,40);assert.deepEqual(pans.at(-1),[50,10]);assert.equal(taps.length,1);
emit(view,'pointerdown',3,35,35);emit(view,'pointerdown',4,75,35);emit(window,'pointermove',4,95,35);emit(window,'pointerup',4,95,35);emit(window,'pointerup',3,35,35);assert(zooms.at(-1)[0]>1);assert.equal(taps.length,1);
emit(view,'pointerdown',5,35,35);window.dispatchEvent(new Event('blur'));emit(window,'pointerup',5,35,35);assert.equal(taps.length,1);
emit(view,'pointerdown',6,35,35);document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));emit(window,'pointerup',6,35,35);assert.equal(taps.length,1);
dispose();
console.log('Strategy: map fallback tap/pan/pinch/cancel, legal approach target using replayable movement, blocked route and unchanged snapshot passed.');
