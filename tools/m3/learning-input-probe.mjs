/** Bundle with frontend/node_modules/.bin/esbuild --bundle --platform=node
 * to resolve TypeScript extensionless imports. Tests the shared semantic data
 * operations and wiring; device/browser event dispatch belongs to the board
 * navigation probe, not a simulated game result. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keypadEdit, matchesAcceptedAnswer } from '../../frontend/src/app/features/events/text-input/text-input.types.ts';
import { transferQuantity, strokeCells, clockDragMinute } from '../../frontend/src/app/features/events/math-workbench/math-workbench.types.ts';
import { railIndex } from '../../frontend/src/app/ui/pick-place/pointer-drag.ts';

const dir='frontend/src/app/features/events';
const source=(mechanic,extension='ts')=>readFileSync(`${dir}/${mechanic}/${mechanic}.${extension}`,'utf8');
for(const mechanic of ['attention','data-step','light-sequence','logic-path','math-workbench','memory','multiple-choice','number-line','sorting','text-input','word-match']){
  assert(source(mechanic).includes('learningControls('), mechanic+' must bind the common semantic navigation');
}
const attention=source('attention','html');
assert(attention.includes('hitSize(item)'));
assert(attention.includes('data-gamepad-default'));
assert(attention.includes('targetCancel($event)'));
assert(source('attention').includes('Math.max(44'));
assert(source('data-step','html').includes('data-gamepad-default'));
assert(source('data-step').includes('filter(item=>!item.hidden'));
assert(source('light-sequence').includes('compactTouch?.addEventListener'));
assert(source('logic-path','html').includes('visibleCommands()'));
assert(source('memory','html').includes('data-gamepad-target'));
assert(source('memory').includes('!this.isMatched(cards[next])'));
assert(source('multiple-choice').includes('this.clearSelections();return true;'));
assert(source('number-line','html').includes('keydown.space'));
assert(source('sorting').includes('this.pickPlace.clearSelection()'));
assert(source('word-match').includes('old===pairIndex?null:pairIndex'));
const math=source('math-workbench');
assert(math.includes('rollbackGesture()'));
assert(math.includes('this.saved.set(history[history.length-1])'));
assert(source('math-workbench','html').includes('keydown.arrowright)="instrumentStep(1);'));
const text=source('text-input');
assert(text.includes("this.inputDevice.mode()==='gamepad'"));
assert(text.includes('qwertzuiopüasdfghjklöäyxcvbnmß'));
assert(source('text-input','html').includes('controller-keyboard'));
assert.deepEqual(keypadEdit('Rpunzel',1,1,'a'),{value:'Rapunzel',caret:2});
assert.deepEqual(keypadEdit('Baum!',4,5,null),{value:'Baum',caret:4});
assert.deepEqual(keypadEdit('Apfel',1,3,'u'),{value:'Auel',caret:2});
assert(matchesAcceptedAnswer('Rapunzel',{accepted_answers:['rapunzel'],case_sensitive:false}));
assert(!matchesAcceptedAnswer('Rapunzel',{accepted_answers:['rapunzel'],case_sensitive:true}));
assert.deepEqual(transferQuantity({groups:[{label:'Vorrat',initial:2,capacity:4},{label:'Korb',initial:0,capacity:2}]},[2,0],0,1),[1,1]);
assert.equal(railIndex(0,0,100,10),0);
assert.equal(railIndex(99,0,100,10),9);
assert(strokeCells(0,3,4).includes(3));
assert.equal(clockDragMinute(59,59,0,0,720),60);
console.log('PASS 11 learning entry point bindings, controller text edit, semantic quantity/rail/paint/clock and cancellation wiring');
