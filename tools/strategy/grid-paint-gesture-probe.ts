import assert from 'node:assert/strict';
import {StrategyGestures} from '../../frontend/src/app/features/events/strategy/strategy-gestures';
const w=new EventTarget(),d=new EventTarget();Object.assign(globalThis,{window:w,document:d});
class View extends EventTarget{ids=new Set<number>();getBoundingClientRect(){return {left:0,top:0,width:200,height:200};}setPointerCapture(id:number){this.ids.add(id)}hasPointerCapture(id:number){return this.ids.has(id)}releasePointerCapture(id:number){this.ids.delete(id)}}
const v=new View(),events:any[]=[];let mode=true;
const g=new StrategyGestures({tap:(p,i)=>events.push(['tap',p,i]),pan:(x,y)=>events.push(['pan',x,y]),zoom:(f,a)=>events.push(['zoom',f,a]),paintMode:()=>mode,paint:(s,complete)=>events.push(['paint',s,complete])});
const dispose=g.attach(v as any);
const fire=(target:EventTarget,type:string,id:number,x:number,y:number,kind='touch',button=0)=>{const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,clientX:x,clientY:y,pointerType:kind,button,shiftKey:false});target.dispatchEvent(e);assert(e.defaultPrevented||!['pointerdown','pointermove'].includes(type));};
fire(v,'pointerdown',1,10,10);fire(w,'pointermove',1,70,10);fire(w,'pointerup',1,90,10);assert.equal(events.filter(x=>x[0]==='paint'&&x[2]).length,1);assert.equal(events.filter(x=>x[0]==='pan').length,0);
events.length=0;fire(v,'pointerdown',2,10,10,'mouse');fire(w,'pointermove',2,60,60,'mouse');fire(w,'pointercancel',2,60,60,'mouse');assert.equal(events.filter(x=>x[0]==='paint'&&x[2]).length,0);assert(events.some(x=>x[0]==='paint'&&x[1]===null));
events.length=0;fire(v,'pointerdown',3,20,20);fire(v,'pointerdown',4,40,40);fire(w,'pointermove',4,60,60);fire(w,'pointerup',4,60,60);fire(w,'pointerup',3,20,20);assert(events.some(x=>x[0]==='zoom'));assert.equal(events.filter(x=>x[0]==='paint'&&x[2]).length,0);
events.length=0;fire(v,'pointerdown',5,20,20,'mouse');fire(w,'pointermove',5,70,30,'mouse');fire(w,'pointerup',5,300,30,'mouse');assert.equal(events.filter(x=>x[0]==='paint'&&x[2]).length,0);
events.length=0;fire(v,'pointerdown',6,20,20,'mouse');fire(w,'pointerup',6,20,20,'mouse');assert.equal(events.filter(x=>x[0]==='tap').length,1);
mode=false;events.length=0;fire(v,'pointerdown',7,20,20);fire(w,'pointermove',7,90,20);fire(w,'pointerup',7,90,20);assert(events.some(x=>x[0]==='pan'));assert.equal(events.filter(x=>x[0]==='paint').length,0);dispose();console.log('Pointer paint release, mouse/touch, cancel, pinch, outside rejection, tap and pan PASS');
