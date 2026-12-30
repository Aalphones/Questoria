import assert from 'node:assert/strict';
import { transferQuantity } from '../../frontend/src/app/features/events/math-workbench/math-workbench.types.ts';
import { FingerDragPreview, railIndex, touchSlop } from '../../frontend/src/app/ui/pick-place/pointer-drag.ts';

const config={question:'Mengen',groups:[{label:'Einer',initial:2,capacity:5},{label:'Zweier',initial:1,capacity:3,weight:2}],inventory:6};
assert.deepEqual(transferQuantity(config,[2,1],-1,1),[2,2]); // reserve feeds weighted destination
assert.equal(transferQuantity(config,[2,2],-1,0),null); // no reserve remains
assert.deepEqual(transferQuantity(config,[2,2],1,-1),[2,1]); // weighted refund
assert.deepEqual(transferQuantity(config,[2,1],0,1),[0,2]); // valid exchange retains weight
assert.equal(transferQuantity(config,[1,1],0,1),null); // insufficient units for exact exchange
assert.equal(transferQuantity({...config,inventory:undefined},[2,1],-1,0),null);
assert.equal(transferQuantity(config,[0,0],0,-1),null);
assert.equal(transferQuantity(config,[5,0],-1,0),null); // destination full
assert.equal(railIndex(0,0,100,10),0);
assert.equal(railIndex(100,0,100,10),9);
assert(touchSlop('touch')>0);

// Lightweight DOM double: verifies actual viewport preview lifecycle and that
// the cloned visual cannot intercept the target selected under the finger.
let appended=null,removed=0;
const style={setProperty(key,value){this[key]=value;}};
const ghost={style,inert:false,attrs:{},removeAttribute(){},querySelectorAll(){return[];},
 setAttribute(key,value){this.attrs[key]=value;},remove(){removed++}};
const doc={fullscreenElement:null,body:{append(el){appended=el}},defaultView:{getComputedStyle(){return Object.assign(['--look-paper'],{getPropertyValue:()=> '#fff',font:'16px sans-serif'})}}};
const source={ownerDocument:doc,getBoundingClientRect:()=>({left:10,top:15,width:92,height:54}),cloneNode:()=>ghost};
const preview=new FingerDragPreview();
preview.begin(source,{x:20,y:25});
assert.equal(appended,ghost);
assert.equal(ghost.inert,true);
assert.equal(ghost.style.pointerEvents,'none');
assert.equal(ghost.style.position,'fixed');
assert.equal(ghost.style.width,'92px');
assert.equal(ghost.style['--look-paper'],'#fff');
assert.equal(ghost.style.left,'10px');
preview.move({x:100,y:110});
assert.equal(ghost.style.left,'90px');
assert.equal(ghost.style.top,'100px');
preview.stop();preview.stop();
assert.equal(removed,1);
console.log('learning-touch: assertions passed');
