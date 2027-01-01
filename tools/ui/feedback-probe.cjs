// CPU-only regression of the actual delegated input feedback; no browser/device required.
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');
const entry = `import * as h from './src/app/services/haptics'; import * as f from './src/app/ui/play-feedback'; export {h,f};`;
const output = esbuild.buildSync({stdin:{contents:entry,resolveDir:path.resolve(__dirname,'../../frontend'),sourcefile:'feedback-test.ts'},bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
let now=1000, reduced=false, coarse=true;const values=[];const store=new Map();
Object.defineProperties(globalThis,{navigator:{value:{vibrate:n=>{values.push(n);return true;}},configurable:true},performance:{value:{now:()=>now},configurable:true},matchMedia:{value:q=>({matches:q.includes('reduced-motion')?reduced:coarse}),configurable:true},localStorage:{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},configurable:true}});
class Target { constructor({enabled=true,canvas=false,group=true}={}){this.enabled=enabled;this.canvas=canvas;this.group=group;this.attrs=new Set();} closest(sel){if(sel.includes('button,summary'))return this;if(sel.includes('data-game-surface'))return this.group?this:null;if(sel.includes(':disabled'))return this.enabled?null:this;return null;} hasAttribute(name){return name==='data-board-canvas'&&this.canvas||this.attrs.has(name);} matches(){return false;} setAttribute(k){this.attrs.add(k);} removeAttribute(k){this.attrs.delete(k);} }
class Events { constructor(){this.listeners={};this.hidden=false;} addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);} emit(name,e={}){for(const fn of this.listeners[name]??[])fn(e);} }
globalThis.Element=Target;globalThis.window=new Events();globalThis.document=new Events();
const m={exports:{}};Function('module','exports',output)(m,m.exports);const {h,f}=m.exports;
const root=new Events();const detach=f.attachPlayFeedback(root);const button=new Target();const disabled=new Target({enabled:false});const canvas=new Target({canvas:true});const outside=new Target({group:false});
assert.equal(f.feedbackTarget(disabled),null);assert.equal(f.feedbackTarget(canvas),null);assert.equal(f.feedbackTarget(outside),null);assert.equal(f.feedbackTarget(button),button);
const down=(target=button,pointerType='touch')=>root.emit('pointerdown',{target,pointerType,button:0,isPrimary:true,pointerId:1,clientX:0,clientY:0});
const up=(target=button)=>window.emit('pointerup',{target,pointerId:1});const click=(target=button,detail=1)=>root.emit('click',{target,detail,defaultPrevented:false});
h.pulseHaptic();assert.deepEqual(values,[]);h.setHapticTouch(true);
down();assert(button.hasAttribute('data-qst-pressed'));root.emit('pointerdown',{target:button,pointerType:'touch',button:0,isPrimary:false,pointerId:2,clientX:0,clientY:0});assert(button.hasAttribute('data-qst-pressed'));window.emit('pointercancel',{pointerId:2});assert(button.hasAttribute('data-qst-pressed'));up();assert(!button.hasAttribute('data-qst-pressed'));click();assert.deepEqual(values,[12]);
now+=200;down();h.pulseHaptic(18);now+=200;up();click();assert.deepEqual(values,[12,18]); // no double explicit + generic
now+=200;down();window.emit('pointermove',{pointerId:1,clientX:30,clientY:0});up();click();assert.deepEqual(values,[12,18]);assert(!button.hasAttribute('data-qst-pressed'));
now+=200;down();window.emit('pointercancel',{pointerId:1});assert(!button.hasAttribute('data-qst-pressed'));
now+=200;down(disabled);up(disabled);click(disabled);assert.deepEqual(values,[12,18]);
now+=200;h.setHapticTouch(false);down(button,'mouse');up();click();h.pulseHaptic();assert.deepEqual(values,[12,18]);
root.emit('keydown',{target:button,key:'Enter',repeat:false});assert(button.hasAttribute('data-qst-pressed'));window.emit('keyup');assert(!button.hasAttribute('data-qst-pressed'));
click(button,0);assert(button.hasAttribute('data-qst-pressed'));window.emit('blur');assert(!button.hasAttribute('data-qst-pressed'));
h.setHapticTouch(true);reduced=true;now+=200;h.pulseHaptic();assert.deepEqual(values,[12,18]);reduced=false;coarse=false;h.pulseHaptic();assert.deepEqual(values,[12,18]);
coarse=true;h.setHapticsEnabled(false);assert.equal(values.at(-1),0);now+=200;h.pulseHaptic();assert.equal(values.length,3);h.setHapticsEnabled(true);h.pulseHaptic(1000);assert.equal(values.at(-1),60);
const count=h.hapticPulseCount();h.pulseHaptic();assert.equal(h.hapticPulseCount(),count);detach();console.log('PASS actual tactile delegation, explicit deduplication, drag/disabled/canvas/keyboard/desktop/reduced-motion/preference/cooldown');
