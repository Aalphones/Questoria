import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyGridTurn,gridAssessmentEvidence,gridReplay,isPlayableGridConfig,matchCells,placement,readGridReplay,restoreGrid,startGrid} from '../../frontend/src/app/features/events/grid-puzzle/grid-puzzle.rules';
import {isGridPuzzleConfig,type GridMove,type GridPuzzleConfig,type GridState} from '../../frontend/src/app/features/events/grid-puzzle/grid-puzzle.types';
import {quantityValue} from '../../frontend/src/app/models/learning/quantity-rules';
import {assessedSubmission,recipeCandidate,recipeSelectionCanContinue} from '../../frontend/src/app/features/events/grid-puzzle/grid-puzzle-recipes';
const examples=Object.values(JSON.parse(readFileSync('data/_authoring/schemas/v2/mechanics.json','utf8')).mechanics.grid_puzzle.examples).map((e:any)=>e.operations[0].definition.events[0].config as GridPuzzleConfig);
for(const c of examples){assert(isPlayableGridConfig(c),c.title);assert.deepEqual(startGrid(c),startGrid(c));}
const match={...examples[0],width:5,height:5,goal:{type:'score',target:100000} as const,palette:[{id:'a',label:'A'},{id:'b',label:'B'},{id:'c',label:'C'},{id:'d',label:'D'},{id:'bomb',label:'Bombe',match_kind:'a',special:'row' as const}],spawn:['a','b','c','d']};
// Five tiles at the crossing are each counted once, not six. No duplicate clears.
const cross=Array(25).fill(null);[7,11,12,13,17].forEach((i,j)=>cross[i]={id:j+1,kind:'a'});assert.deepEqual(matchCells(match,cross),[7,11,12,13,17]);
let validRuns=0,cascades=0;for(let seed=0;seed<25;seed++){
  const c={...match,seed};let s=startGrid(c),moves:GridMove[]=[];assert.equal(s.result,'running');assert.equal(matchCells(c,s.board).length,0);
  for(let turn=0;turn<8&&s.result==='running';turn++){
    const invalid=applyGridTurn(c,s,{type:'swap',from:0,to:24});assert.strictEqual(invalid.state,s);assert.deepEqual(invalid.effects,[]);
    let found=false;for(let a=0;a<25&&!found;a++)for(const b of [a+1,a+5]){const m:GridMove={type:'swap',from:a,to:b},before=JSON.stringify(s),n=applyGridTurn(c,s,m);assert.equal(JSON.stringify(s),before);if(n.state===s)continue;assert.deepEqual(n,applyGridTurn(c,s,m));assert(n.effects.length<12*25*3);for(const e of n.effects.filter(e=>e.type==='clear'))assert.equal(new Set(e.cells).size,e.cells.length);if(n.state.combo>1)cascades++;moves.push(m);s=n.state;found=true;validRuns++;break;}assert(found);
    assert.deepEqual(restoreGrid(c,gridReplay(moves))?.state,s);
  }
}
assert(validRuns>100&&cascades>0);
const special:GridPuzzleConfig={...match,initial:['a','b','c','d','a','b','c','d','a','b','a','bomb','b','d','c','c','d','a','b','d','d','a','c','b','a']};
const specialStart=startGrid(special);assert.equal(specialStart.result,'running');const specialTurn=applyGridTurn(special,specialStart,{type:'swap',from:12,to:17});assert.deepEqual(specialTurn.effects.find(e=>e.type==='clear')?.cells,[10,11,12,13,14]);assert(specialTurn.state.collected['bomb']===1);
const lastTurn=applyGridTurn({...special,max_turns:1},specialStart,{type:'swap',from:12,to:17});assert.equal(lastTurn.state.result,'lost');assert.strictEqual(applyGridTurn(special,lastTurn.state,{type:'swap',from:12,to:17}).state,lastTurn.state);
const block:GridPuzzleConfig={...examples[1],width:3,height:3,tray_size:1,shapes:[{id:'s',kind:'glass',cells:[[0,0]]}],initial:[null,'glass',null,'glass',null,'glass',null,'glass',null],goal:{type:'score',target:100}};
let bs=startGrid(block);const bad=applyGridTurn(block,bs,{type:'place',slot:0,at:1,rotation:0});assert.strictEqual(bad.state,bs);const placed=applyGridTurn(block,bs,{type:'place',slot:0,at:4,rotation:0});assert.equal(placed.effects.find(e=>e.type==='clear')?.cells.length,5);assert.equal(placed.state.collected['glass'],5);assert.equal(placed.state.combo,1);assert.equal(placed.state.score,11);assert.deepEqual(restoreGrid(block,gridReplay([{type:'place',slot:0,at:4,rotation:0}]))?.state,placed.state);
const shape:GridPuzzleConfig={...block,shapes:[{id:'two',kind:'glass',cells:[[0,0],[1,0]],rotatable:true}],initial:Array(9).fill(null),mask:['...','.#.','...']};bs=startGrid(shape);assert.equal(placement(shape,bs,0,2,0),null);assert.equal(placement(shape,bs,0,1,1),null);assert.deepEqual(placement(shape,bs,0,0,1),[0,3]);
assert.equal(startGrid({...shape,initial:['glass','glass','glass','glass',null,'glass','glass','glass',null]}).result,'lost');
const slide:GridPuzzleConfig={...examples[2],initial:['n2','n2','n2','n2',...Array(12).fill(null)],goal:{type:'reach',kind:'n16'}};const ss=startGrid(slide),sl=applyGridTurn(slide,ss,{type:'slide',direction:'left'});assert.equal(sl.state.board[0]?.kind,'n4');assert.equal(sl.state.board[1]?.kind,'n4');assert.equal(sl.state.board.filter(t=>t?.kind==='n8').length,0);assert.equal(sl.effects.filter(e=>e.type==='spawn').length,1);assert.equal(sl.state.score,8);assert.deepEqual(restoreGrid(slide,gridReplay([{type:'slide',direction:'left'}]))?.state,sl.state);
const noOp={...slide,initial:['n2',...Array(15).fill(null)]};const ns=startGrid(noOp);assert.strictEqual(applyGridTurn(noOp,ns,{type:'slide',direction:'left'}).state,ns);assert.strictEqual(applyGridTurn(noOp,ns,{type:'slide',direction:'up'}).state,ns);
const locked={...slide,initial:Array.from({length:16},(_,i)=>(i+Math.floor(i/4))%2?'n2':'n4')};assert.equal(startGrid(locked).result,'lost');
const merge:GridPuzzleConfig={...examples[3],assessment:undefined,recipes:[...examples[3].recipes!,{id:'split',inputs:['ten'],outputs:['five','five'],conserve_value:true}],goal:{type:'score',target:2}};const ms=startGrid(merge);const bundle=recipeCandidate(merge,ms,merge.recipes![0])!;const merged=applyGridTurn(merge,ms,bundle);const split=recipeCandidate(merge,merged.state,merge.recipes![1])!;const result=applyGridTurn(merge,merged.state,split);assert.equal(result.state.result,'won');const total=(s:GridState)=>quantityValue(s.board.flatMap(t=>t?[{count:1,value:merge.palette.find(k=>k.id===t.kind)!.value!}]:[]));assert.equal(total(ms),10);assert.equal(total(merged.state),10);assert.equal(total(result.state),10);assert.strictEqual(applyGridTurn(merge,result.state,split).state,result.state);assert.deepEqual(restoreGrid(merge,gridReplay([bundle,split]))?.state,result.state);
assert(!isGridPuzzleConfig({...merge,recipes:[{id:'wrong',inputs:['five'],outputs:['ten'],conserve_value:true}]}));
const words:GridPuzzleConfig={title:'Silben',mode:'merge',width:3,height:3,seed:1,palette:[{id:'ra',label:'Ra'},{id:'be',label:'be'},{id:'rabe',label:'Rabe'}],initial:['ra','be',null,null,null,null,null,null,null],recipes:[{id:'rabe',inputs:['ra','be'],outputs:['rabe'],ordered:true}],goal:{type:'reach',kind:'rabe'},max_turns:3};const ws=startGrid(words);assert.strictEqual(applyGridTurn(words,ws,{type:'recipe',recipe:'rabe',input:[1,0],output:[0]}).state,ws);const word=applyGridTurn(words,ws,{type:'recipe',recipe:'rabe',input:[0,1],output:[0]});assert.equal(word.state.result,'won');
const assessed=examples[3],as=startGrid(assessed),unconfirmed=recipeCandidate(assessed,as,assessed.recipes![0])!;
assert.strictEqual(applyGridTurn(assessed,as,unconfirmed).state,as);assert.deepEqual(gridAssessmentEvidence(assessed,[unconfirmed],0),[]);
assert.equal(assessedSubmission(assessed,as,[0,3]),null);const confirmed=assessedSubmission(assessed,as,[0,1])!;assert.equal(confirmed.confirmed,true);const ans=applyGridTurn(assessed,as,confirmed);assert.equal(ans.state.result,'won');assert.deepEqual(gridAssessmentEvidence(assessed,[confirmed],2),[{item:0,question:assessed.assessment!.question,given:'5 + 5',expected:'5 + 5',correct:true,retries:2}]);assert.deepEqual(restoreGrid(assessed,gridReplay([confirmed]))?.state,ans.state);
const assessedWords=examples[4],aw=startGrid(assessedWords);assert.equal(assessedSubmission(assessedWords,aw,[1,0]),null);const awMove=assessedSubmission(assessedWords,aw,[0,1])!;assert.equal(applyGridTurn(assessedWords,aw,awMove).state.result,'won');assert.equal(gridAssessmentEvidence(assessedWords,[awMove],0)[0].given,'Ra + be');assert.deepEqual(gridAssessmentEvidence(words,[{type:'recipe',recipe:'rabe',input:[0,1],output:[0]}],0),[]);assert(!isGridPuzzleConfig({...slide,assessment:assessed.assessment}));
assert.equal(readGridReplay('{"version":1,"moves":[{"type":"swap","from":-1,"to":0}]}'),null);assert.equal(restoreGrid(merge,gridReplay([bundle,bundle])),null);assert(!isGridPuzzleConfig({...slide,seed:1.5}));assert(!isGridPuzzleConfig({...shape,mask:['...','...']}));
console.log(`Grid Core PASS: ${validRuns} deterministic accepted match turns/${cascades} cascades, overlap dedup, seeded reload, invalid no mutation, masks/rotations/combo, 2048 once per turn/no-op/deadboard, shared arithmetic split and exact ordered recipe, bounded replay`);
const audibleGrid={...assessed,palette:assessed.palette.map(k=>({...k,audio_path:'token.mp3'}))};
assert(isGridPuzzleConfig(audibleGrid));assert.deepEqual(startGrid(audibleGrid),startGrid(assessed));
assert(!isGridPuzzleConfig({...audibleGrid,palette:audibleGrid.palette.map(k=>({...k,audio_path:'wrong.png'}))}));
console.log('PASS optional spoken tile label metadata has no effect on game state and rejects non-audio.');

import {resolveEventConfig} from '../../frontend/src/app/features/episode/resolve-event-config';
import {deriveRunSeed,deriveEventSeed,seededRandom} from '../../frontend/src/app/services/variation';
const learningPools=JSON.parse(readFileSync('tools/grid-puzzle/learning-pools-test-fixture.json','utf8'));
for(const [world,file] of Object.entries(learningPools) as any){
  const pool=file.variants.start.pool,goals=new Set(pool.map((c:any)=>c.goal.kind));
  assert.equal(pool.length,10);assert(goals.size>=8);
  for(const raw of pool){const {id,...c}=raw as GridPuzzleConfig&{id:string};assert(isPlayableGridConfig(c),id);assert(c.question&&!c.assessment);
    const original=startGrid(c);let state=original,moves:GridMove[]=[];
    const order=world==='lexoria'?[c.recipes![1],c.recipes![0]]:c.recipes!;
    for(const recipe of order){const move=recipeCandidate(c,state,recipe);assert(move,id+' '+recipe.id);const r=applyGridTurn(c,state,move!);assert.notStrictEqual(r.state,state);state=r.state;moves.push(move!);}
    assert.equal(state.result,'won',id);
    assert.deepEqual(restoreGrid(c,gridReplay(moves))?.state,state);
    assert.deepEqual(gridAssessmentEvidence(c,moves,0),[]);
    if(world==='lexoria'){const foil=applyGridTurn(c,original,recipeCandidate(c,original,c.recipes![1])!);assert.notEqual(foil.state.result,'won');}
  }
  let recent:string[]=[],seen=new Set();
  for(let attempt=1;attempt<=200;attempt++){
    const seed=deriveEventSeed(deriveRunSeed(1,file.event_id,attempt),0),pick=()=>resolveEventConfig({ref:file.event_id},file,'grid_puzzle','start',seededRandom(seed),recent);
    const r=pick();assert.deepEqual(pick(),r);assert(!recent.includes(r.usedPoolItemId!));assert(isPlayableGridConfig(r.config));seen.add(r.usedPoolItemId);recent=[...recent,r.usedPoolItemId!].slice(-3);
  }
  assert.equal(seen.size,10)
}
console.log('PASS 20 genuine lexical/quantitative learning boards, alternative recipe before target remains solvable, conserved quantities, unassessed replay and deterministic variant history.');

const prefix:GridPuzzleConfig={...words,palette:[...words.palette,{id:'x',label:'X'}],initial:['ra','be','ra','x',null,null,null,null,null],recipes:[{id:'three',inputs:['ra','be','ra'],outputs:['rabe'],ordered:true}]};
const ps=startGrid(prefix);assert(recipeSelectionCanContinue(prefix,ps,[0,1]));assert(!recipeSelectionCanContinue(prefix,ps,[1,0]));assert(!recipeSelectionCanContinue(prefix,ps,[0,3]));assert(!recipeSelectionCanContinue(prefix,ps,[0,0]));assert(recipeSelectionCanContinue({...prefix,recipes:[{...prefix.recipes![0],ordered:false}]},ps,[1,0]));assert(!recipeSelectionCanContinue({...prefix,assessment:{recipe_id:'three',question:'Test'}},ps,[0,1]));console.log('PASS casual recipe partial continuation versus impossible mixed pair; assessed recipes remain explicit.');
