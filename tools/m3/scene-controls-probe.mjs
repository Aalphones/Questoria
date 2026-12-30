import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measuredPour,instrumentSolved} from '../../frontend/src/app/features/events/math-workbench/math-workbench.types.ts';
const fill={instrument:'fill',question:'7 Liter',min:0,max:10,initial:0,increment:1,target_value:7};
let level=0;
for(const step of [2,2,2,1])level=measuredPour(fill,level,step);
assert(instrumentSolved(fill,level));
assert.equal(measuredPour(fill,9,2),null);assert.equal(measuredPour(fill,0,-1),null);
assert.equal(measuredPour(fill,7,-1),6);assert.equal(measuredPour(fill,5,.5),null);
assert.equal(measuredPour({...fill,increment:2,scale:2},4,2),8);
const base=new URL('../../frontend/src/app/features/events/',import.meta.url);
for(const [event,file] of [['runner','runner'],['lane-tower','lane-tower'],['squad-battle','squad'],['card-duel','card-duel'],['micro-rally','micro-rally'],['strategy','strategy']]){
 const html=readFileSync(new URL(event+'/'+file+'.html',base),'utf8');
 assert(html.includes('qst-solved-transition'),event);
 assert(!/\(click\)="(?:done|finish|complete)\(\)"[^>]*>Weiter/.test(html),event);
}
const hill=readFileSync(new URL('hill-climb/hill-climb.html',base),'utf8');
assert(!hill.includes('Ergebnis übernehmen'));assert(!hill.includes('Losfahren'));assert(hill.includes("s.phase==='driving'||s.phase==='ready'"));
const data=readFileSync(new URL('data-step/data-step.html',base),'utf8');assert(!data.includes('Weiter'));assert(data.includes('visual-reveal'));
console.log('PASS measured 1/2 pours, exact target, overflow rejection, drain, shared terminal transition wiring, hill gas-ready and data-step automatic reveal.');
