import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../frontend/node_modules/esbuild/lib/main.js';
// Bundle the real modules as in the other Node probes; TypeScript's extensionless
// imports are resolved by the application bundler and are not directly runnable.
const compiled=await build({stdin:{contents:`export {transferQuantity} from './features/events/math-workbench/math-workbench.types';export {FingerDragPreview,railIndex,touchSlop} from './ui/pick-place/pointer-drag';`,resolveDir:path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../frontend/src/app'),loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false});
const bundled={exports:{}};new Function('module','exports',compiled.outputFiles[0].text)(bundled,bundled.exports);
const {transferQuantity,FingerDragPreview,railIndex,touchSlop}=bundled.exports;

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
const source={ownerDocument:doc,querySelector(selector){assert.equal(selector,'[data-drag-art] img');return null;},getBoundingClientRect:()=>({left:10,top:15,width:92,height:54}),cloneNode:()=>ghost};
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
// Sprite branch: the real image, not its oversized outer touch hitbox or card,
// is cloned. This is the actual production path for image-based learning items.
const spriteGhost={style:{},inert:false,attrs:{},setAttribute(key,value){this.attrs[key]=value;},remove(){removed++}};
doc.createElement=tag=>{assert.equal(tag,'img');return spriteGhost;};
const art={complete:true,naturalWidth:200,naturalHeight:100,currentSrc:'private-test-sprite.webp',src:'fallback.webp',getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
const spriteSource={ownerDocument:doc,querySelector(selector){assert.equal(selector,'[data-drag-art] img');return art;},cloneNode(){assert.fail('must not clone card chrome');}};
preview.begin(spriteSource,{x:20,y:30});
assert.equal(appended,spriteGhost);assert.equal(spriteGhost.src,art.currentSrc);assert.equal(spriteGhost.style.width,'100px');assert.equal(spriteGhost.style.height,'50px');
assert.equal(spriteGhost.inert,true);assert.equal(spriteGhost.style.pointerEvents,'none');assert.equal(spriteGhost.style.left,'0px');assert.equal(spriteGhost.style.top,'25px');
preview.move({x:100,y:110});assert.equal(spriteGhost.style.left,'80px');assert.equal(spriteGhost.style.top,'105px');preview.stop();assert.equal(removed,2);
console.log('PASS learning-touch: quantity/rail, native preview fallback and actual sprite-only drag fit/offset/hit isolation.');
