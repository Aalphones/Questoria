import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {automaticBoard, completedBoard} from '../../frontend/src/app/features/events/assembly/assembly.rules.ts';
const segment={mode:'segment',question:'Silben',segments:['A','N','N','A'],cuts:[[2]]};
assert(automaticBoard(segment));
assert(!completedBoard(segment,[],[]));
assert(!completedBoard(segment,[],[1]));
assert(completedBoard(segment,[],[2]));
assert(!automaticBoard({...segment,allow_incomplete:true}));
assert(!automaticBoard(segment,true));
const seq={mode:'sequence',question:'Ordnen',parts:[{id:'a',label:'A'},{id:'b',label:'B'}],slots:[{id:'1',x:.3,y:.5},{id:'2',x:.7,y:.5}],solutions:[['a','b']]};
const piece=(id,part,slot)=>({id,part,slot,x:.5,y:.5,angle:0,scale:1,mirror:false});
assert(automaticBoard(seq));
assert(!completedBoard(seq,[piece('a','a','1')],[]));
assert(!completedBoard(seq,[piece('a','a','2'),piece('b','b','1')],[]));
assert(completedBoard(seq,[piece('a','a','1'),piece('b','b','2')],[]));
assert(!automaticBoard({mode:'free_design',question:'Bauen'}));
assert(!automaticBoard({...seq,mode:'assembly',allow_incomplete:true}));
for(const event of ['assembly','math-workbench','creative','trace-path']){
 const html=readFileSync(new URL('../../frontend/src/app/features/events/'+event+'/'+event+'.html',import.meta.url),'utf8');
 assert(html.includes('details task-card-options'));
 assert(!html.includes('Prüfen'));
}
console.log('PASS guided sequence/segment acceptance, explicit free/embedded completion, shared options in four workbenches.');
