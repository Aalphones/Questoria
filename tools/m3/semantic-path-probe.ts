import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appendChain, chainAnswer, emptyChain, finishChain, isSemanticPathConfig, matchedChain, restoreChain, retractChain, type SemanticPathConfig } from '../../frontend/src/app/features/events/semantic-path/semantic-path.rules';
import { chainHitOrder, gridAdjacent, gridNeighbor } from '../../frontend/src/app/models/learning/path-topology';
import { neighbor, isLogicConfig } from '../../frontend/src/app/features/events/logic-path/logic-path.rules';
import { validBoardConfig } from '../../frontend/src/app/features/events/assembly/assembly.rules';
const fixtures = JSON.parse(readFileSync('tools/m3/semantic-path-fixture.json','utf8')) as {name:string;config:SemanticPathConfig;paths:{path:string[];match:string|null}[]}[];
for(const f of fixtures){assert.ok(isSemanticPathConfig(f.config),f.name);for(const p of f.paths)assert.equal(matchedChain(f.config.chain,p.path),p.match,f.name+' '+p.path.join());}
const c=fixtures[0].config.chain;
let s=emptyChain();s={...s,path:appendChain(c,s.path,'a1')};s={...s,path:appendChain(c,s.path,'b')};s={...s,path:appendChain(c,s.path,'a1')};assert.deepEqual(s.path,['a1','b','a1']);
assert.deepEqual(retractChain(s.path),['a1','b']);assert.equal(s.attempts,0);
let r=finishChain(c,s);assert.equal(r.result,'found');assert.deepEqual(r.state.path,[]);assert.equal(r.state.found.length,1);
let d=finishChain(c,{...r.state,path:['a2','b','a1']});assert.equal(d.result,'already');assert.equal(d.state.attempts,0);
let wrong=finishChain(c,{...d.state,path:['a1','a2']});assert.equal(wrong.result,'wrong');assert.equal(wrong.state.attempts,1);assert.deepEqual(wrong.state.path,['a1','a2']);
let final=finishChain(c,{...wrong.state,path:['c','a2','b']});assert.equal(final.result,'done');assert.deepEqual(chainAnswer(c,final.state),['aba','cab']);assert.equal(finishChain(c,final.state).state,final.state);
assert.deepEqual(restoreChain(c,JSON.parse(JSON.stringify(final.state))),final.state);
assert.equal(restoreChain(c,{path:['unknown'],found:[{id:'aba',path:['a1','b','a1']},{id:'aba',path:['a1','b','a1']},{id:'cab',path:['a1','b','a1']}],done:true,attempts:-1}).done,false);
assert.equal(finishChain(c,emptyChain()).result,'incomplete');
for(const f of fixtures){const bad=structuredClone(f.config) as any;bad.chain.nodes[0].id='missing';assert.equal(isSemanticPathConfig(bad),false);}
const grid=fixtures[1].config.chain;assert.deepEqual(appendChain(grid,['la'],'ne'),['la']);
const free=structuredClone(fixtures[0].config) as any;free.chain.rule.approved[0].variants[0].witness=['a2','b','a2'];assert.equal(isSemanticPathConfig(free),false);
const graph=structuredClone(fixtures[2].config) as any;graph.chain.topology.edges.push(['d2','d1']);graph.chain.topology.directed=false;assert.equal(isSemanticPathConfig(graph),false);
const sums=structuredClone(fixtures[3].config) as any;sums.chain.rule.target=8000000;assert.equal(isSemanticPathConfig(sums),false);
const targets=[{id:'b',left:30,top:0,right:40,bottom:10},{id:'a',left:10,top:0,right:20,bottom:10},{id:'miss',left:20,top:20,right:30,bottom:30}];
assert.deepEqual(chainHitOrder({x:0,y:5},{x:50,y:5},targets),['a','b']);assert.deepEqual(chainHitOrder({x:50,y:5},{x:0,y:5},targets),['b','a']);
assert.deepEqual(chainHitOrder({x:0,y:40},{x:50,y:40},targets),[]);
assert.equal(gridNeighbor(0,1,3,9),1);assert.equal(neighbor(2,1,3,9),-1);assert.equal(gridAdjacent([0,0],[1,1]),false);assert.equal(gridAdjacent([0,0],[1,1],true),true);
assert.ok(isLogicConfig({question:'Weg',mode:'robot',board:['SG','..'],direction:1,commands:['forward'],max_commands:2,max_steps:4,solution:['forward']}));
assert.ok(validBoardConfig({mode:'segment',question:'Silben',segments:['A','B'],cuts:[[1]]}));
assert.ok(validBoardConfig({mode:'sequence',question:'Reihe',parts:[{id:'a',label:'A'}],slots:[{id:'s',x:.5,y:.5}],solutions:[['a']]}));
console.log('PASS semantic path shared fixture, graph/reuse/ordered equivalence/sum, explicit finish/dedup/restore, segment hit order and existing board/logic regressions');
const spokenConfig={...fixtures[0].config,feedback_correct_audio_path:'correct.mp3',feedback_wrong_audio_path:'wrong.mp3'};
assert(isSemanticPathConfig(spokenConfig));assert.deepEqual(chainAnswer(spokenConfig.chain,final.state),chainAnswer(c,final.state));
console.log('PASS optional spoken fields preserve semantic path state and answers.');
// Test fixture only: these invented filenames are not generated or published speech.
const blend=JSON.parse(readFileSync('tools/m3/phoneme-blend-fixture.json','utf8'));
assert(isSemanticPathConfig(blend));
const {phonemeCanAppend,phonemeHint,phonemeTarget,phonemeEvidence}=await import('../../frontend/src/app/features/events/semantic-path/semantic-path.rules');
const expected=['m1','a1','m2','a2'];assert.deepEqual(phonemeTarget(blend.chain),expected);
const guided={...blend,phoneme_blend:{...blend.phoneme_blend,phase:'guided'}};
let bs=emptyChain();assert(!phonemeCanAppend(guided,bs.path,'sch'));
for(const key of expected){assert(phonemeCanAppend(guided,bs.path,key));assert.equal(phonemeHint(blend.chain,bs.path),key);bs={...bs,path:appendChain(blend.chain,bs.path,key)};}
assert(!bs.done);assert.equal(bs.attempts,0);assert.equal(appendChain(blend.chain,bs.path,'m1'),bs.path);
const ok=finishChain(blend.chain,bs);assert.equal(ok.result,'done');assert.deepEqual(restoreChain(blend.chain,JSON.parse(JSON.stringify(ok.state))),ok.state);
const alt=finishChain(blend.chain,{...emptyChain(),path:['m2','a2','m1','a1']});assert.equal(alt.result,'done');
assert.equal(phonemeHint(blend.chain,['sch']),null);assert.equal(finishChain(blend.chain,{...emptyChain(),path:['sch','a1']}).result,'incomplete');
const badSequence=finishChain(blend.chain,{...emptyChain(),path:['sch','a1','m1','a2']});assert.equal(badSequence.state.attempts,1);
assert(!phonemeEvidence('guided',false,false,0));assert(!phonemeEvidence('practice',false,false,0));assert(!phonemeEvidence('independent',true,false,0));assert(!phonemeEvidence('independent',false,true,0));assert(phonemeEvidence('independent',false,false,1));
for(const mutate of [(b:any)=>delete b.chain.nodes[0].audio_path,(b:any)=>b.chain.nodes[2].audio_path='wrong.mp3',(b:any)=>b.chain.rule.approved[0].audio_path=b.chain.nodes[0].audio_path,(b:any)=>b.phoneme_blend.known_tokens=['m','a'],(b:any)=>b.phoneme_blend.chunks[0].tokens=['a','m'],(b:any)=>b.chain.nodes[0].uses=2,(b:any)=>delete b.phoneme_blend.result_sprite,(b:any)=>b.phoneme_blend.mic=true]){const bad=structuredClone(blend);mutate(bad);assert(!isSemanticPathConfig(bad));}
const strokeTargets=expected.map((id,i)=>({id,left:20*i+5,right:20*i+15,top:0,bottom:10}));assert.deepEqual(chainHitOrder({x:0,y:5},{x:80,y:5},strokeTargets),expected);
console.log('PASS phoneme test-only fixture: repeated token IDs, SCH one token, native touch path ordering, guidance, explicit check, alternate repeated IDs, reload, evidence gating and invalid media/config.');
